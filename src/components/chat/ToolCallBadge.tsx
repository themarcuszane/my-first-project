"use client";

import { Loader2 } from "lucide-react";

interface ToolCallBadgeProps {
  toolName: string;
  state: string;
  input: unknown;
}

function getLabel(toolName: string, input: unknown): string {
  const args = input as Record<string, any> | null | undefined;
  if (!args) return toolName;

  if (toolName === "str_replace_editor") {
    const { command, path } = args;
    switch (command) {
      case "create":
        return `Creating ${path}`;
      case "str_replace":
      case "insert":
        return `Editing ${path}`;
      case "view":
        return `Reading ${path}`;
      default:
        return path ?? toolName;
    }
  }

  if (toolName === "file_manager") {
    const { command, path, new_path } = args;
    switch (command) {
      case "rename":
        return `Renaming ${path}${new_path ? ` → ${new_path}` : ""}`;
      case "delete":
        return `Deleting ${path}`;
      default:
        return path ?? toolName;
    }
  }

  return toolName;
}

export function ToolCallBadge({ toolName, state, input }: ToolCallBadgeProps) {
  const isDone = state === "output-available" || state === "output-error";
  const label = getLabel(toolName, input);

  return (
    <div className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 bg-neutral-50 rounded-lg text-xs border border-neutral-200">
      {isDone ? (
        <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
      ) : (
        <Loader2 className="w-3 h-3 animate-spin text-blue-600 shrink-0" />
      )}
      <span className="text-neutral-700">{label}</span>
    </div>
  );
}

export { getLabel };
