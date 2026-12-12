import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Markdown, sanitizeMarkdownUrl } from "@/lib/markdown";

describe("markdown rendering", () => {
  it("renders the supported markdown subset", () => {
    render(
      <Markdown
        source={[
          "# Plan",
          "",
          "Some **bold** and *italic* text with `code`.",
          "",
          "- First",
          "- Second",
          "",
          "[Docs](https://example.com/docs)",
        ].join("\n")}
      />,
    );

    expect(screen.getByRole("heading", { name: "Plan" })).toBeInTheDocument();
    expect(screen.getByText("bold").tagName).toBe("STRONG");
    expect(screen.getByText("italic").tagName).toBe("EM");
    expect(screen.getByText("code").tagName).toBe("CODE");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    const link = screen.getByRole("link", { name: "Docs" });

    expect(link).toHaveAttribute("href", "https://example.com/docs");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("renders raw HTML as escaped text instead of executing it", () => {
    const { container } = render(
      <Markdown source={'Hello <script>alert("xss")</script> <img src=x onerror="alert(1)">'} />,
    );

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain('<script>alert("xss")</script>');
  });

  it("does not create anchors for unsafe URLs", () => {
    render(<Markdown source={"[Click](javascript:alert(1)) and [Data](data:text/html,x)"} />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/javascript:alert/)).toBeInTheDocument();
  });

  it("only allows http, https, and mailto links", () => {
    expect(sanitizeMarkdownUrl("https://example.com")).toBe("https://example.com");
    expect(sanitizeMarkdownUrl("http://example.com")).toBe("http://example.com");
    expect(sanitizeMarkdownUrl("mailto:team@example.com")).toBe("mailto:team@example.com");
    expect(sanitizeMarkdownUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeMarkdownUrl("data:text/html,hi")).toBeNull();
    expect(sanitizeMarkdownUrl("/relative/path")).toBeNull();
    expect(sanitizeMarkdownUrl("//evil.example")).toBeNull();
  });

  it("renders an empty state label when the source is blank", () => {
    render(<Markdown source="   " emptyLabel="No description" />);

    expect(screen.getByText("No description")).toBeInTheDocument();
  });
});
