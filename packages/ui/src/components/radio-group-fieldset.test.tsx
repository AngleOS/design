import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RadioGroupFieldSet, type RadioGroupOption } from "./radio-group-fieldset.js";

type Reason = "bug" | "billing" | "other";

const reasonOptions: readonly RadioGroupOption<Reason>[] = [
  { value: "bug", label: "Something broke" },
  { value: "billing", label: "Billing question" },
  { value: "other", label: "Something else" },
];

const planOptions = [
  {
    value: "starter",
    label: "Starter",
    description: "Personal projects with up to 3 seats.",
  },
  {
    value: "team",
    label: "Team",
    description: "Shared workspaces with role controls.",
  },
  {
    value: "enterprise",
    label: "Enterprise",
    description: "Custom retention and dedicated support.",
    disabled: true,
  },
] as const;

function ControlledForm({ layout = "vertical" }: { layout?: "vertical" | "card" }) {
  const [reason, setReason] = useState<Reason | "">("");
  return (
    <RadioGroupFieldSet
      legend="What is it about?"
      options={reasonOptions}
      value={reason}
      onValueChange={setReason}
      layout={layout}
    />
  );
}

describe("RadioGroupFieldSet", () => {
  it("composes fieldset, legend, and RadioGroup with aria-labelledby", () => {
    const { container } = render(
      <RadioGroupFieldSet
        legend="Reason"
        options={reasonOptions}
        defaultValue="bug"
      />,
    );

    const fieldset = container.querySelector("fieldset");
    const legend = container.querySelector("legend");
    const group = screen.getByRole("radiogroup", { name: "Reason" });

    expect(fieldset).not.toBeNull();
    expect(legend).not.toBeNull();
    expect(legend?.id).toBeTruthy();
    expect(group).toHaveAttribute("aria-labelledby", legend?.id);
    expect(screen.getByRole("group", { name: "Reason" })).toBe(fieldset);
    expect(screen.getByRole("radio", { name: "Something broke" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Billing question" })).not.toBeChecked();
  });

  it("supports controlled selection starting from an empty string", async () => {
    const user = userEvent.setup();
    render(<ControlledForm />);

    const bug = screen.getByRole("radio", { name: "Something broke" });
    const billing = screen.getByRole("radio", { name: "Billing question" });

    expect(bug).not.toBeChecked();
    expect(billing).not.toBeChecked();

    await user.click(billing);
    expect(billing).toBeChecked();
    expect(bug).not.toBeChecked();
  });

  it("supports uncontrolled selection and keyboard arrow navigation", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <RadioGroupFieldSet
        legend="Reason"
        options={reasonOptions}
        defaultValue="bug"
        onValueChange={onValueChange}
      />,
    );

    const bug = screen.getByRole("radio", { name: "Something broke" });
    await user.tab();
    expect(bug).toHaveFocus();
    // Keep ArrowDown pressed until Radix's deferred roving-focus callback runs, then release.
    await user.keyboard("{ArrowDown>}{/ArrowDown}");

    const billing = screen.getByRole("radio", { name: "Billing question" });
    expect(billing).toHaveFocus();
    await user.click(billing);
    expect(billing).toBeChecked();
    expect(onValueChange).toHaveBeenCalledWith("billing");
  });

  it("wires fieldset description and external aria-describedby to the radiogroup", () => {
    render(
      <>
        <p id="extra-note">Applies to new runs only.</p>
        <RadioGroupFieldSet
          legend="Plan"
          description="You can switch plans later."
          aria-describedby="extra-note"
          options={planOptions}
          defaultValue="starter"
        />
      </>,
    );

    const group = screen.getByRole("radiogroup", { name: "Plan" });
    expect(group).toHaveAccessibleDescription("Applies to new runs only. You can switch plans later.");
  });

  it("wires per-option descriptions without polluting the radio accessible name", () => {
    for (const layout of ["vertical", "card"] as const) {
      const { unmount } = render(
        <RadioGroupFieldSet
          legend="Plan"
          layout={layout}
          options={planOptions}
          defaultValue="starter"
        />,
      );

      const starter = screen.getByRole("radio", { name: "Starter" });
      expect(starter).toHaveAccessibleDescription("Personal projects with up to 3 seats.");

      const team = screen.getByRole("radio", { name: "Team" });
      expect(team).toHaveAccessibleDescription("Shared workspaces with role controls.");

      unmount();
    }
  });

  it("renders error alert, marks fieldset and radios invalid, and appends error to aria-describedby", () => {
    const { container } = render(
      <RadioGroupFieldSet
        legend="Reason"
        description="Choose the closest match."
        error="Pick a reason."
        options={reasonOptions}
        value=""
        onValueChange={() => {}}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Pick a reason.");

    const fieldset = container.querySelector("fieldset");
    expect(fieldset).toHaveAttribute("data-invalid", "true");

    const group = screen.getByRole("radiogroup", { name: "Reason" });
    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group).toHaveAccessibleDescription("Choose the closest match. Pick a reason.");

    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).toHaveAttribute("aria-invalid", "true");
    }
  });

  it("supports invalid={true} without rendering an empty alert, and ignores empty string error", () => {
    const { rerender } = render(
      <RadioGroupFieldSet
        legend="Reason"
        error=""
        options={reasonOptions}
        defaultValue="bug"
      />,
    );

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Reason" })).not.toHaveAttribute("aria-invalid");

    rerender(
      <RadioGroupFieldSet
        legend="Reason"
        invalid
        options={reasonOptions}
        defaultValue="bug"
      />,
    );

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Reason" })).toHaveAttribute("aria-invalid", "true");
  });

  it("renders card layout where clicking the card description selects the radio once", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <RadioGroupFieldSet
        legend="Plan"
        layout="card"
        options={planOptions}
        defaultValue="starter"
        onValueChange={onValueChange}
      />,
    );

    expect(container.querySelector("fieldset")).toHaveAttribute("data-layout", "card");

    await user.click(screen.getByText("Shared workspaces with role controls."));
    expect(screen.getByRole("radio", { name: "Team" })).toBeChecked();
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("team");

    await user.click(screen.getByRole("radio", { name: "Starter" }));
    expect(screen.getByRole("radio", { name: "Starter" })).toBeChecked();
    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(onValueChange).toHaveBeenLastCalledWith("starter");

    const enterprise = screen.getByRole("radio", { name: "Enterprise" });
    expect(enterprise).toBeDisabled();
    await user.click(screen.getByText("Custom retention and dedicated support."));
    expect(enterprise).not.toBeChecked();
    expect(onValueChange).toHaveBeenCalledTimes(2);
  });

  it("disables all options when fieldset disabled is true", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <RadioGroupFieldSet
        legend="Reason"
        options={reasonOptions}
        defaultValue="bug"
        disabled
        onValueChange={onValueChange}
      />,
    );

    expect(container.querySelector("fieldset")).toBeDisabled();
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).toBeDisabled();
    }

    await user.click(screen.getByRole("radio", { name: "Billing question" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("scopes deterministic ids from id prop without colliding with the fieldset id", () => {
    const { container } = render(
      <RadioGroupFieldSet
        id="report-reason"
        legend="Reason"
        legendVariant="legend"
        description="Help us route your report."
        error="Pick a reason."
        options={reasonOptions}
      />,
    );

    expect(container.querySelector("fieldset")).toHaveAttribute("id", "report-reason");
    expect(container.querySelector("legend")).toHaveAttribute("id", "report-reason-legend");
    expect(container.querySelector("legend")).toHaveAttribute("data-variant", "legend");
    expect(container.querySelector("#report-reason-description")).toHaveTextContent(
      "Help us route your report.",
    );
    expect(container.querySelector("#report-reason-error")).toHaveTextContent("Pick a reason.");
    expect(container.querySelector("#report-reason-option-0")).toBe(
      screen.getByRole("radio", { name: "Something broke" }),
    );
  });

  it("forwards name, required, and renders accessible server markup", () => {
    const html = renderToStaticMarkup(
      <RadioGroupFieldSet
        id="plan-field"
        legend="Plan"
        description="Switch anytime."
        layout="card"
        name="plan"
        required
        defaultValue="starter"
        options={planOptions}
      />,
    );

    expect(html).toContain("<fieldset ");
    expect(html).toContain('id="plan-field"');
    expect(html).toContain('id="plan-field-legend"');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-labelledby="plan-field-legend"');
    expect(html).toContain('aria-describedby="plan-field-description"');
    expect(html).toContain('aria-required="true"');
    expect(html).toContain('name="plan"');
  });
});
