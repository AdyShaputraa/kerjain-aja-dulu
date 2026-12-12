"use client";

import { useMemo } from "react";

import { cn } from "@/lib/utils";

import type { ReactNode } from "react";

const SAFE_URL_PREFIX = /^(?:https?:\/\/|mailto:)/i;
const HTTP_URL_PREFIX = /^https?:\/\//i;

/**
 * Markdown links may only use http, https, or mailto. Everything else is
 * rendered as plain text, so javascript: and data: URLs never become anchors.
 */
export function sanitizeMarkdownUrl(value: string): string | null {
  const trimmed = value.trim();

  if (!SAFE_URL_PREFIX.test(trimmed)) {
    return null;
  }

  if (HTTP_URL_PREFIX.test(trimmed)) {
    try {
      new URL(trimmed);
    } catch {
      return null;
    }
  }

  return trimmed;
}

function inlineNodes(text: string, prefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let buffer = "";
  let index = 0;
  let key = 0;

  function flush(): void {
    if (buffer.length === 0) {
      return;
    }

    nodes.push(buffer);
    buffer = "";
  }

  function push(node: ReactNode): void {
    flush();
    nodes.push(node);
    key += 1;
  }

  while (index < text.length) {
    const char = text[index] ?? "";

    if (char === "\\" && index + 1 < text.length) {
      buffer += text[index + 1];
      index += 2;
      continue;
    }

    if (char === "`") {
      const end = text.indexOf("`", index + 1);

      if (end > index + 1) {
        push(
          <code
            key={`${prefix}-code-${key}`}
            className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
          >
            {text.slice(index + 1, end)}
          </code>,
        );
        index = end + 1;
        continue;
      }
    }

    if (text.startsWith("**", index) || text.startsWith("__", index)) {
      const marker = text.slice(index, index + 2);
      const end = text.indexOf(marker, index + 2);

      if (end > index + 2) {
        push(
          <strong key={`${prefix}-strong-${key}`}>
            {inlineNodes(text.slice(index + 2, end), `${prefix}-strong-${key}`)}
          </strong>,
        );
        index = end + 2;
        continue;
      }
    }

    if (text.startsWith("~~", index)) {
      const end = text.indexOf("~~", index + 2);

      if (end > index + 2) {
        push(
          <del key={`${prefix}-del-${key}`}>
            {inlineNodes(text.slice(index + 2, end), `${prefix}-del-${key}`)}
          </del>,
        );
        index = end + 2;
        continue;
      }
    }

    if (char === "*" || char === "_") {
      const end = text.indexOf(char, index + 1);

      if (end > index + 1) {
        push(
          <em key={`${prefix}-em-${key}`}>
            {inlineNodes(text.slice(index + 1, end), `${prefix}-em-${key}`)}
          </em>,
        );
        index = end + 1;
        continue;
      }
    }

    if (char === "[") {
      const labelEnd = text.indexOf("](", index + 1);
      const urlEnd = labelEnd >= 0 ? text.indexOf(")", labelEnd + 2) : -1;

      if (labelEnd > index + 1 && urlEnd > labelEnd + 2) {
        const label = text.slice(index + 1, labelEnd);
        const href = sanitizeMarkdownUrl(text.slice(labelEnd + 2, urlEnd));

        if (href !== null) {
          push(
            <a
              key={`${prefix}-link-${key}`}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline underline-offset-2"
            >
              {inlineNodes(label, `${prefix}-link-${key}`)}
            </a>,
          );
          index = urlEnd + 1;
          continue;
        }
      }
    }

    buffer += char;
    index += 1;
  }

  flush();

  return nodes;
}

function isBlockStart(line: string): boolean {
  return (
    /^\s*$/.test(line) ||
    /^```/.test(line) ||
    /^#{1,6}\s+/.test(line) ||
    /^>\s?/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+[.)]\s+/.test(line) ||
    /^\s*(?:[-*_])\s*(?:[-*_])\s*(?:[-*_])\s*$/.test(line)
  );
}

/**
 * Renders a safe subset of Markdown to React nodes. Raw HTML is never parsed:
 * it is emitted as escaped text, so untrusted descriptions cannot inject XSS.
 */
export function renderMarkdown(source: string): ReactNode[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";

    if (/^\s*$/.test(line)) {
      index += 1;
      continue;
    }

    const fence = /^\s*```/.exec(line);

    if (fence) {
      const code: string[] = [];
      index += 1;

      while (index < lines.length && !/^\s*```/.test(lines[index] ?? "")) {
        code.push(lines[index] ?? "");
        index += 1;
      }

      index += 1;
      blocks.push(
        <pre
          key={`block-${key}`}
          className="overflow-x-auto rounded-md bg-muted px-3 py-2 text-xs leading-relaxed"
        >
          <code>{code.join("\n")}</code>
        </pre>,
      );
      key += 1;
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);

    if (heading) {
      const level = heading[1]?.length ?? 1;
      const content = inlineNodes(heading[2]?.trim() ?? "", `heading-${key}`);
      const className =
        level <= 2 ? "text-lg font-semibold tracking-tight" : "text-base font-semibold";

      blocks.push(
        level <= 2 ? (
          <h3 key={`block-${key}`} className={className}>
            {content}
          </h3>
        ) : (
          <h4 key={`block-${key}`} className={className}>
            {content}
          </h4>
        ),
      );
      key += 1;
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];

      while (index < lines.length && /^>\s?/.test(lines[index] ?? "")) {
        quoted.push((lines[index] ?? "").replace(/^>\s?/, ""));
        index += 1;
      }

      blocks.push(
        <blockquote
          key={`block-${key}`}
          className="border-l-2 border-border pl-3 text-muted-foreground italic"
        >
          {inlineNodes(quoted.join(" "), `quote-${key}`)}
        </blockquote>,
      );
      key += 1;
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ReactNode[] = [];

      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index] ?? "")) {
        const content = (lines[index] ?? "").replace(/^\s*[-*+]\s+/, "");
        items.push(
          <li key={`item-${key}-${items.length}`}>
            {inlineNodes(content, `ul-${key}-${items.length}`)}
          </li>,
        );
        index += 1;
      }

      blocks.push(
        <ul key={`block-${key}`} className="list-disc space-y-1 pl-5">
          {items}
        </ul>,
      );
      key += 1;
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: ReactNode[] = [];

      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index] ?? "")) {
        const content = (lines[index] ?? "").replace(/^\s*\d+[.)]\s+/, "");
        items.push(
          <li key={`item-${key}-${items.length}`}>
            {inlineNodes(content, `ol-${key}-${items.length}`)}
          </li>,
        );
        index += 1;
      }

      blocks.push(
        <ol key={`block-${key}`} className="list-decimal space-y-1 pl-5">
          {items}
        </ol>,
      );
      key += 1;
      continue;
    }

    if (/^\s*(?:[-*_])\s*(?:[-*_])\s*(?:[-*_])\s*$/.test(line)) {
      blocks.push(<hr key={`block-${key}`} className="border-border" />);
      key += 1;
      index += 1;
      continue;
    }

    const paragraph: string[] = [];

    while (index < lines.length && !isBlockStart(lines[index] ?? "")) {
      paragraph.push((lines[index] ?? "").trim());
      index += 1;
    }

    blocks.push(<p key={`block-${key}`}>{inlineNodes(paragraph.join(" "), `p-${key}`)}</p>);
    key += 1;
  }

  return blocks;
}

export function Markdown({
  source,
  className,
  emptyLabel,
}: {
  source: string;
  className?: string;
  emptyLabel?: string;
}) {
  const blocks = useMemo(() => renderMarkdown(source), [source]);

  if (blocks.length === 0) {
    return emptyLabel ? <p className="text-sm text-muted-foreground">{emptyLabel}</p> : null;
  }

  return (
    <div className={cn("space-y-3 text-sm leading-relaxed break-words", className)}>{blocks}</div>
  );
}
