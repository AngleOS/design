import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs.js";

const meta = {
  title: "Components/Tabs",
  component: Tabs,
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="overview" className="w-80">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
        <TabsTrigger value="settings">Settings</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="pt-2">
        Summary of recent changes.
      </TabsContent>
      <TabsContent value="activity" className="pt-2">
        Twelve events recorded today.
      </TabsContent>
      <TabsContent value="settings" className="pt-2">
        Workspace preferences.
      </TabsContent>
    </Tabs>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Activity" }));
    await expect(canvas.getByText("Twelve events recorded today.")).toBeVisible();
  },
};

export const LineVariant: Story = {
  render: () => (
    <Tabs defaultValue="code" className="w-80">
      <TabsList variant="line">
        <TabsTrigger value="code">Code</TabsTrigger>
        <TabsTrigger value="preview">Preview</TabsTrigger>
      </TabsList>
      <TabsContent value="code" className="pt-2">
        Source files and tests.
      </TabsContent>
      <TabsContent value="preview" className="pt-2">
        Live rendered preview.
      </TabsContent>
    </Tabs>
  ),
};

export const Vertical: Story = {
  render: () => (
    <Tabs defaultValue="general" orientation="vertical" className="w-80">
      <TabsList>
        <TabsTrigger value="general">General</TabsTrigger>
        <TabsTrigger value="security">Security</TabsTrigger>
      </TabsList>
      <TabsContent value="general" className="pl-2">
        General account settings.
      </TabsContent>
      <TabsContent value="security" className="pl-2">
        Two-factor authentication.
      </TabsContent>
    </Tabs>
  ),
};
