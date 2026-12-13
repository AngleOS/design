"use client";

import { FileText, Plus } from "lucide-react";
import type { ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/dropdown-menu.js";
import { IconAction } from "../components/icon-action.js";

// The "+" dropdown for AIComposer when tools are passed without a custom plus control, split into its own chunk so
// apps providing their own plus slot (or no tools) don't bundle DropdownMenu via AIComposer.
export default function PlusDropdown({
  hasAttachments,
  full,
  onPickFiles,
  tools,
}: {
  hasAttachments: boolean;
  full: boolean;
  onPickFiles: () => void;
  tools: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconAction label="Add files and tools" className="rounded-full">
          <Plus />
        </IconAction>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top">
        {hasAttachments && (
          <DropdownMenuItem disabled={full} onSelect={onPickFiles}>
            <FileText />
            Add files
          </DropdownMenuItem>
        )}
        {tools}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
