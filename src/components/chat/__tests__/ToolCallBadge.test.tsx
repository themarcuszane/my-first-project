import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ToolCallBadge, getLabel } from "../ToolCallBadge";

describe("getLabel", () => {
  describe("str_replace_editor", () => {
    it("returns 'Creating <path>' for create command", () => {
      expect(getLabel("str_replace_editor", { command: "create", path: "/App.jsx" })).toBe("Creating /App.jsx");
    });

    it("returns 'Editing <path>' for str_replace command", () => {
      expect(getLabel("str_replace_editor", { command: "str_replace", path: "/components/Card.jsx" })).toBe("Editing /components/Card.jsx");
    });

    it("returns 'Editing <path>' for insert command", () => {
      expect(getLabel("str_replace_editor", { command: "insert", path: "/App.jsx" })).toBe("Editing /App.jsx");
    });

    it("returns 'Reading <path>' for view command", () => {
      expect(getLabel("str_replace_editor", { command: "view", path: "/App.jsx" })).toBe("Reading /App.jsx");
    });

    it("falls back to path for unknown command", () => {
      expect(getLabel("str_replace_editor", { command: "undo_edit", path: "/App.jsx" })).toBe("/App.jsx");
    });
  });

  describe("file_manager", () => {
    it("returns 'Renaming <path> → <new_path>' for rename command", () => {
      expect(getLabel("file_manager", { command: "rename", path: "/old.jsx", new_path: "/new.jsx" })).toBe("Renaming /old.jsx → /new.jsx");
    });

    it("returns 'Deleting <path>' for delete command", () => {
      expect(getLabel("file_manager", { command: "delete", path: "/App.jsx" })).toBe("Deleting /App.jsx");
    });
  });

  it("returns the toolName for unknown tools", () => {
    expect(getLabel("some_other_tool", { command: "run" })).toBe("some_other_tool");
  });

  it("returns the toolName when input is null", () => {
    expect(getLabel("str_replace_editor", null)).toBe("str_replace_editor");
  });
});

describe("ToolCallBadge", () => {
  it("shows the human-friendly label", () => {
    render(
      <ToolCallBadge
        toolName="str_replace_editor"
        state="output-available"
        input={{ command: "create", path: "/App.jsx" }}
      />
    );
    expect(screen.getByText("Creating /App.jsx")).toBeInTheDocument();
  });

  it("shows a spinner when not done", () => {
    const { container } = render(
      <ToolCallBadge
        toolName="str_replace_editor"
        state="input-available"
        input={{ command: "create", path: "/App.jsx" }}
      />
    );
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("shows a green dot when done", () => {
    const { container } = render(
      <ToolCallBadge
        toolName="str_replace_editor"
        state="output-available"
        input={{ command: "create", path: "/App.jsx" }}
      />
    );
    expect(container.querySelector(".bg-emerald-500")).toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("shows a green dot for output-error state", () => {
    const { container } = render(
      <ToolCallBadge
        toolName="str_replace_editor"
        state="output-error"
        input={{ command: "create", path: "/App.jsx" }}
      />
    );
    expect(container.querySelector(".bg-emerald-500")).toBeInTheDocument();
  });

  it("renders correctly for file_manager delete", () => {
    render(
      <ToolCallBadge
        toolName="file_manager"
        state="output-available"
        input={{ command: "delete", path: "/old.jsx" }}
      />
    );
    expect(screen.getByText("Deleting /old.jsx")).toBeInTheDocument();
  });
});
