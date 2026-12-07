import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Checkbox } from "./checkbox.js";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "./field.js";
import { Input } from "./input.js";

const meta = {
  title: "Components/Field",
  component: Field,
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const VerticalAndErrors: Story = {
  render: () => (
    <FieldSet className="w-80">
      <FieldLegend>Workspace</FieldLegend>
      <FieldDescription>Publicly shown on shared links.</FieldDescription>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="field-name">Name</FieldLabel>
          <Input id="field-name" defaultValue="Acme Studio" />
        </Field>
        <Field data-invalid="true">
          <FieldLabel htmlFor="field-slug">Slug</FieldLabel>
          <Input id="field-slug" aria-invalid="true" defaultValue="bad slug!" />
          <FieldError errors={[{ message: "Use lowercase letters and hyphens only." }]} />
        </Field>
        <FieldSeparator>Options</FieldSeparator>
        <Field orientation="horizontal">
          <Checkbox id="field-public" defaultChecked />
          <FieldContent>
            <FieldLabel htmlFor="field-public">
              <FieldTitle>Allow read-only links</FieldTitle>
            </FieldLabel>
            <FieldDescription>Anyone with the link can view snapshots.</FieldDescription>
          </FieldContent>
        </Field>
      </FieldGroup>
    </FieldSet>
  ),
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText("Name");
    await userEvent.clear(input);
    await userEvent.type(input, "Studio North");
    await expect(input).toHaveValue("Studio North");
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "Use lowercase letters and hyphens only.",
    );
  },
};
