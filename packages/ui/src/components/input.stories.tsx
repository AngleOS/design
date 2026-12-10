import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Button } from "./button.js";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "./field.js";
import { Input } from "./input.js";

const meta = {
  title: "Components/Input",
  component: Input,
  args: { "aria-label": "Display name", placeholder: "Ada Lovelace" },
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="w-72">
      <Input {...args} />
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="flex w-72 flex-col gap-3">
      <Input aria-label="Default input" defaultValue="Editable value" />
      <Input aria-label="Invalid input" aria-invalid="true" defaultValue="Bad value" />
      <Input aria-label="Disabled input" disabled defaultValue="Disabled value" />
    </div>
  ),
};

// Each field says what it holds with `preset`, has a FieldLabel and a `name`, and sits in a form with a submit button:
// what password managers and the iOS and Android keyboards look for before they offer to fill it.
export const Presets: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-8">
      <form aria-label="Sign in" onSubmit={(event) => event.preventDefault()}>
        <FieldSet>
          <FieldLegend>Sign in</FieldLegend>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="preset-email">Email</FieldLabel>
              <Input id="preset-email" name="email" preset="email" autoComplete="username" />
            </Field>
            <Field>
              <FieldLabel htmlFor="preset-password">Password</FieldLabel>
              <Input id="preset-password" name="password" preset="current-password" />
            </Field>
            <Field>
              <FieldLabel htmlFor="preset-code">Code from your text message</FieldLabel>
              <Input id="preset-code" name="code" preset="one-time-code" />
            </Field>
            <Button type="submit">Sign in</Button>
          </FieldGroup>
        </FieldSet>
      </form>
      <form aria-label="Delivery address" onSubmit={(event) => event.preventDefault()}>
        <FieldSet>
          <FieldLegend>Delivery address</FieldLegend>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="preset-name">Full name</FieldLabel>
              <Input id="preset-name" name="name" preset="name" />
            </Field>
            <Field>
              <FieldLabel htmlFor="preset-street">Street address</FieldLabel>
              <Input id="preset-street" name="street" preset="street-address" />
            </Field>
            <Field>
              <FieldLabel htmlFor="preset-postcode">Postcode</FieldLabel>
              <Input id="preset-postcode" name="postcode" preset="postal-code" />
            </Field>
            <Field>
              <FieldLabel htmlFor="preset-tel">Phone</FieldLabel>
              <Input id="preset-tel" name="tel" preset="tel" />
            </Field>
            <Button type="submit">Save address</Button>
          </FieldGroup>
        </FieldSet>
      </form>
    </div>
  ),
  play: async ({ canvas }) => {
    const email = canvas.getByLabelText("Email");
    await expect(email).toHaveAttribute("type", "email");
    await expect(email).toHaveAttribute("autocomplete", "username");
    await expect(email).toHaveAttribute("autocapitalize", "none");
    await expect(canvas.getByLabelText("Password")).toHaveAttribute("type", "password");
    await expect(canvas.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
    const code = canvas.getByLabelText("Code from your text message");
    await expect(code).toHaveAttribute("inputmode", "numeric");
    await expect(code).toHaveAttribute("autocomplete", "one-time-code");
    await expect(canvas.getByLabelText("Full name")).toHaveAttribute("autocomplete", "name");
    await expect(canvas.getByLabelText("Street address")).toHaveAttribute("autocomplete", "street-address");
    await expect(canvas.getByLabelText("Postcode")).toHaveAttribute("autocapitalize", "characters");
    await expect(canvas.getByLabelText("Phone")).toHaveAttribute("type", "tel");
  },
};
