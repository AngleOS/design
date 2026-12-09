// An app's frame for the page shell's stories: the ShellProvider at its root (a link that stays on the story, the
// theme's mark, the path), the sidebar, and the PageColumn its pages render in, as an app's layout would set them.
import { FileText, Home, Settings } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { PageColumn } from "../src/components/page.js";
import { cn } from "../src/lib/utils.js";
import { ShellProvider } from "../src/components/shell.js";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "../src/components/sidebar.js";
import type { SidebarDefault } from "../src/lib/sidebar.js";
import { StoryBrandLogo } from "./brand-slots.js";

/** A router's link that stays on the story: a click goes nowhere, as a router's would go to its page. */
export function StoryLink({ href, onClick, ...props }: ComponentProps<"a">) {
  return (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
      {...props}
    />
  );
}

/** The theme's mark, placed and sized by className as an app's mark would be (the demo themes' ignore it). */
export function StoryMark({ className }: { className?: string }) {
  return (
    <span className={cn("flex w-fit items-center [&>svg]:h-full", className)}>
      <StoryBrandLogo className="h-full w-auto" />
    </span>
  );
}

const pages = [
  { title: "Home", href: "/", icon: Home },
  { title: "Files", href: "/files", icon: FileText },
  { title: "Settings", href: "/settings", icon: Settings },
];

/** The shell around a page story: pass path to mark where the page is. */
export function ShellFrame({ path, children }: { path?: string; children: ReactNode }) {
  return (
    <ShellProvider linkComponent={StoryLink} mark={StoryMark} path={path}>
      {children}
    </ShellProvider>
  );
}

/** An app's frame: the sidebar, and the page column beside it. */
export function AppFrame({
  path = "/",
  defaultOpen,
  children,
}: {
  path?: string;
  defaultOpen?: SidebarDefault;
  children: ReactNode;
}) {
  return (
    <ShellFrame path={path}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <Sidebar>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {pages.map((page) => (
                    <SidebarMenuItem key={page.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={page.href === "/" ? path === "/" : path.startsWith(page.href)}
                        tooltip={page.title}
                      >
                        <StoryLink href={page.href}>
                          <page.icon />
                          <span>{page.title}</span>
                        </StoryLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>
          <PageColumn>{children}</PageColumn>
        </SidebarInset>
      </SidebarProvider>
    </ShellFrame>
  );
}
