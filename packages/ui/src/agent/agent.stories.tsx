import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { CodeSnippet, DataTable, DocPage, DocSection } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "../components/field.js";
import { Input } from "../components/input.js";
import { NativeSelect, NativeSelectOption } from "../components/native-select.js";
import { Textarea } from "../components/textarea.js";
import { buildArdManifest, serializeArdManifest } from "./ard.js";
import { agentHeaderRules } from "./files.js";
import { buildLlmsTxt, checkLlmsTxt, type LlmsTxtInput } from "./llms-txt.js";
import { useWebMcpTool } from "./use-webmcp-tool.js";
import { getModelContext, webMcpFormProps, webMcpParamProps } from "./webmcp.js";

const llms: LlmsTxtInput = {
  name: "Example Co",
  summary: "Example Co builds booking software for dental clinics in Ohio.",
  baseUrl: "https://example.com",
  sections: [
    {
      title: "Product",
      links: [
        { title: "Booking", url: "/booking", description: "Online booking for patients." },
        { title: "Pricing", url: "/pricing" },
      ],
    },
  ],
  optional: [{ title: "llms-full.txt", url: "/llms-full.txt", description: "Every page as Markdown." }],
};

const ard = buildArdManifest({
  publisher: "example.com",
  baseUrl: "https://example.com",
  entries: [
    {
      name: "website",
      kind: "organization",
      displayName: "Example Co",
      type: "application/ld+json",
      data: { "@context": "https://schema.org", "@type": "Organization", name: "Example Co", url: "https://example.com/" },
      representativeQueries: ["Who makes booking software for dental clinics?", "Example Co"],
    },
    {
      name: "website",
      kind: "price-list",
      displayName: "Example Co prices",
      type: "application/pdf",
      url: "/prices.pdf",
      representativeQueries: ["Example Co pricing", "How much does dental booking software cost?"],
    },
  ],
});

function LlmsTxtChecker() {
  const [text, setText] = useState("<!doctype html>\n<html><body><h1>Page not found</h1></body></html>");
  const problems = checkLlmsTxt(text);
  return (
    <Field>
      <FieldLabel htmlFor="llms-check">llms.txt to check</FieldLabel>
      <Textarea id="llms-check" rows={5} className="font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} />
      <div data-testid="llms-check-result" role="status" className="text-sm">
        {problems.length === 0 ? (
          <p className="text-foreground">Passes the llms-txt audit.</p>
        ) : (
          <ul className="list-disc pl-5 text-destructive">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}

function BookingForm() {
  // The same booking, as a tool a script registers: a no-op in a browser without WebMCP.
  useWebMcpTool({
    name: "get_opening_hours",
    description: "Opening hours of an Example Co clinic.",
    inputSchema: { type: "object", properties: { clinic: { type: "string", enum: ["columbus", "dayton"] } } },
    annotations: { readOnlyHint: true },
    execute: () => ({ weekdays: "08:00-18:00" }),
  });
  return (
    <form
      {...webMcpFormProps({ name: "book_appointment", description: "Book a check-up at an Example Co clinic." })}
      onSubmit={(e) => e.preventDefault()}
      className="flex max-w-md flex-col gap-4 rounded-lg border border-border bg-card p-4 text-card-foreground"
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="clinic">Clinic</FieldLabel>
          <NativeSelect id="clinic" name="clinic" required {...webMcpParamProps("The clinic to book at.")}>
            <NativeSelectOption value="columbus">Columbus</NativeSelectOption>
            <NativeSelectOption value="dayton">Dayton</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="date">Date</FieldLabel>
          <Input id="date" name="date" type="date" required {...webMcpParamProps("The day, as YYYY-MM-DD.")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="notes">Notes</FieldLabel>
          <Textarea id="notes" name="notes" {...webMcpParamProps("Anything the clinic should know.")} />
          <FieldDescription>Optional.</FieldDescription>
        </Field>
      </FieldGroup>
      <Button type="submit" className="self-start">
        Book
      </Button>
    </form>
  );
}

function AgentGuidelines() {
  const webMcp = typeof document !== "undefined" && getModelContext() !== undefined;
  return (
    <DocPage
      eyebrow="Agent"
      title="Agent files and WebMCP"
      summary="@angleos/ui/agent builds the files AI agents read on a site (/llms.txt, /llms-full.txt and /.well-known/ard.json), the headers to serve them with, and WebMCP tools. Each builder throws if its output would fail the matching Lighthouse 13.8 Agentic Browsing audit."
    >
      <DocSection
        title="llms.txt"
        description="buildLlmsTxt() writes the llmstxt.org format: an H1, a one-line summary as a blockquote, then H2 sections of links, with Optional last. The llms-txt audit wants an H1, a Markdown link and 50 characters or more, served as something other than HTML."
      >
        <CodeSnippet label="/llms.txt" code={buildLlmsTxt(llms)} />
        <LlmsTxtChecker />
      </DocSection>

      <DocSection
        title="ard.json"
        description="buildArdManifest() writes an Agentic Resource Discovery (ARD v0.91) manifest. Each entry gets an identifier urn:air:<publisher>:<name>:<kind> and has either a url or inline data, never both. A page points to it with ardLinkTag() in its head."
      >
        <CodeSnippet label="/.well-known/ard.json" code={serializeArdManifest(ard)} />
      </DocSection>

      <DocSection
        title="WebMCP"
        description="webMcpFormProps() turns a form into a tool an agent can fill in and submit; each named field is a parameter, described by its label or by webMcpParamProps(). useWebMcpTool() registers a tool from script while a component is mounted. Chrome 159 has WebMCP behind --enable-features=WebMCP; other browsers ignore both."
      >
        <p data-testid="webmcp-support" className="text-sm text-muted-foreground">
          {webMcp ? "This browser has WebMCP: the form below is a tool now." : "This browser has no WebMCP."}
        </p>
        <BookingForm />
        <CodeSnippet
          label="A tool from script"
          code={`useWebMcpTool({
  name: "get_opening_hours",
  description: "Opening hours of an Example Co clinic.",
  inputSchema: { type: "object", properties: { clinic: { type: "string" } } },
  annotations: { readOnlyHint: true },
  execute: ({ clinic }) => hours(clinic),
});`}
        />
      </DocSection>

      <DocSection
        title="Serving them"
        description="writeAgentFiles() in @angleos/ui/agent/build writes the files into a build's output. headersFile() gives these headers as a _headers file and nextHeaders() as next.config's headers()."
      >
        <DataTable
          headers={["Path", "Headers"]}
          rows={agentHeaderRules({ linkHeader: true }).map((rule) => [
            <code key="p" className="font-mono text-xs">
              {rule.path}
            </code>,
            <code key="h" className="font-mono text-xs whitespace-pre-wrap">
              {Object.entries(rule.headers)
                .map(([name, value]) => `${name}: ${value}`)
                .join("\n")}
            </code>,
          ])}
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Agent files and WebMCP",
  component: AgentGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AgentGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

// The generated files on the page, the form's WebMCP attributes as the browser sees them, and the checker's verdict
// on a fallback HTML page, then on a valid file.
export const Guidelines: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/^# Example Co/)).toBeInTheDocument();
    await expect(canvas.getByText(/"identifier": "urn:air:example\.com:website:organization"/)).toBeInTheDocument();

    const form = canvasForm(canvas.getByRole("button", { name: "Book" }));
    await expect(form).toHaveAttribute("toolname", "book_appointment");
    await expect(form).toHaveAttribute("tooldescription", "Book a check-up at an Example Co clinic.");
    await expect(canvas.getByLabelText("Date")).toHaveAttribute("toolparamdescription", "The day, as YYYY-MM-DD.");

    const result = canvas.getByTestId("llms-check-result");
    await expect(result).toHaveTextContent(/HTML page/);
    const field = canvas.getByLabelText("llms.txt to check");
    await userEvent.clear(field);
    // Pasted: userEvent.type() reads "[" as the start of a key name.
    await userEvent.paste("# Example Co\n\n- [Booking](https://example.com/booking): Online booking for patients.");
    await waitFor(() => expect(result).toHaveTextContent("Passes the llms-txt audit."));
  },
};

function canvasForm(button: HTMLElement) {
  const form = button.closest("form");
  if (!form) throw new Error("The Book button isn't in a form.");
  return form;
}
