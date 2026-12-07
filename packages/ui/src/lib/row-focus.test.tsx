import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { ConfirmDialog } from "../components/confirm-dialog.js";
import { focusAfterRow, useFocusAfterRow } from "./row-focus.js";

function ListRow({ children }: { children: ReactNode }) {
  const focus = useFocusAfterRow<HTMLDivElement>();
  return (
    <div role="listitem" {...focus}>
      {children}
    </div>
  );
}

function List({ confirm = false, outside = false }) {
  const [names, setNames] = useState(["Ada", "Bea", "Cy"]);
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState<string>();
  const remove = async (name: string) => {
    setPending(true);
    await Promise.resolve();
    setNames((all) => all.filter((n) => n !== name));
    setPending(false);
  };
  const dialog = { title: "Remove?", description: "", confirm: "Yes", confirming: "Removing…" };
  return (
    <section>
      <h2>People</h2>
      {names.length > 0 && (
        <div role="list">
          {names.map((name) => {
            const button = (
              <button type="button" disabled={pending}>
                Remove {name}
              </button>
            );
            return (
              <ListRow key={name}>
                <span>{name}</span>
                {confirm ? (
                  <ConfirmDialog trigger={button} {...dialog} onConfirm={() => remove(name)} />
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => (outside ? setAsking(name) : remove(name))}
                  >
                    Remove {name}
                  </button>
                )}
              </ListRow>
            );
          })}
        </div>
      )}
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setAsking(undefined)}
          {...dialog}
          onConfirm={() => remove(asking)}
        />
      )}
    </section>
  );
}

beforeEach(() => {
  document.body.focus();
});

const row = (name: string) => screen.getByText(name).closest("[role=listitem]");

// The focus moves on a timer once the row has gone: poll for it every millisecond, not every 50 (waitFor's default).
const soon = { interval: 1 };

describe.each([
  ["its button", {}],
  ["its confirm dialog", { confirm: true }],
  ["a dialog outside the list", { outside: true }],
])("a row deleted by %s", (_, props) => {
  async function remove(name: string) {
    await userEvent.click(screen.getByRole("button", { name: `Remove ${name}` }));
    const yes = screen.queryByRole("button", { name: "Yes" });
    if (yes) await userEvent.click(yes);
  }

  it("leaves the focus on the next row, then the one before, then the list's heading", async () => {
    render(<List {...props} />);

    await remove("Ada");
    await waitFor(() => expect(row("Bea")).toHaveFocus(), soon);
    await remove("Cy");
    await waitFor(() => expect(row("Bea")).toHaveFocus(), soon);
    await remove("Bea");
    await waitFor(
      () => expect(screen.getByRole("heading", { name: "People" })).toHaveFocus(),
      soon,
    );
  });
});

function Rows({ names }: { names: string[] }) {
  return (
    <>
      <input aria-label="Search" />
      <section>
        <h2>People</h2>
        <div role="list">
          {names.map((name) => (
            <ListRow key={name}>
              <span>{name}</span>
              <button type="button">Remove {name}</button>
            </ListRow>
          ))}
        </div>
      </section>
    </>
  );
}

// The focus moves on with a 0 ms timer, set as the row goes: one set after it runs after it.
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

describe("a row that goes while the focus is elsewhere", () => {
  it("doesn't take it from what took it before the row went", async () => {
    const { rerender } = render(<Rows names={["Ada", "Bea", "Cy"]} />);
    screen.getByRole("button", { name: "Remove Ada" }).focus();
    screen.getByRole("textbox").focus();
    screen.getByRole("textbox").blur();

    rerender(<Rows names={["Bea", "Cy"]} />);
    await nextTask();

    expect(document.body).toHaveFocus();
  });

  it("doesn't take it from what took it as the row went", async () => {
    const { rerender } = render(<Rows names={["Ada", "Bea", "Cy"]} />);
    screen.getByRole("button", { name: "Remove Ada" }).focus();

    rerender(<Rows names={["Bea", "Cy"]} />);
    screen.getByRole("textbox").focus();
    await nextTask();

    expect(screen.getByRole("textbox")).toHaveFocus();
  });
});

// A page of plain HTML, for focusAfterRow on its own.
function page(html: string) {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  onTestFinished(() => root.remove());
  return (selector: string) => root.querySelector(selector) as HTMLElement;
}

describe("focusAfterRow", () => {
  it("a button outside any row: the heading over it", () => {
    const find = page("<h2>Section</h2><div><button>Delete</button></div>");
    const focus = focusAfterRow(find("button"));
    find("button").remove();

    focus();

    expect(find("h2")).toHaveFocus();
  });

  it("a row whose next row has a tabindex of its own: the next row, which keeps it", () => {
    const find = page(
      '<ul><li id="ada"><button>Remove</button></li><li id="bea" tabindex="0">Bea</li></ul>',
    );
    const focus = focusAfterRow(find("button"));
    find("#ada").remove();

    focus();

    expect(find("#bea")).toHaveFocus();
    expect(find("#bea").getAttribute("tabindex")).toEqual("0");
  });

  it("the only row, with no heading over the list: leaves the focus where it is", () => {
    const find = page('<ul><li id="ada"><button>Remove</button></li></ul>');
    const focus = focusAfterRow(find("button"));
    find("ul").remove();

    focus();

    expect(document.body).toHaveFocus();
  });
});
