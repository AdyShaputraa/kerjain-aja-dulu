"use client";

import { Bold, Code, Italic, Link2, List } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Markdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";

interface MarkdownEditorProps {
  value: string;
  onChange(value: string): void;
  readOnly: boolean;
  maxLength: number;
}

export function MarkdownEditor({ value, onChange, readOnly, maxLength }: MarkdownEditorProps) {
  const t = useTranslations("CardDetail");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editorId = useId();
  const [tab, setTab] = useState<"write" | "preview">("write");

  function replaceSelection(prefix: string, suffix: string, placeholder: string): void {
    const textarea = textareaRef.current;

    if (!textarea || readOnly) {
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;

    onChange(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  }

  function prefixLine(prefix: string, placeholder: string): void {
    const textarea = textareaRef.current;

    if (!textarea || readOnly) {
      return;
    }

    const start = textarea.selectionStart;
    const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const next = `${value.slice(0, lineStart)}${prefix}${value.slice(lineStart)}`;

    onChange(next.length > lineStart + prefix.length ? next : `${next}${placeholder}`);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(lineStart + prefix.length, lineStart + prefix.length);
    });
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }

    event.preventDefault();

    const next = tab === "write" ? "preview" : "write";

    setTab(next);
    requestAnimationFrame(() => {
      document.getElementById(`${editorId}-${next}-tab`)?.focus();
    });
  }

  const toolbar = [
    {
      key: "bold",
      label: t("editorBold"),
      icon: Bold,
      run: () => replaceSelection("**", "**", t("editorBoldPlaceholder")),
    },
    {
      key: "italic",
      label: t("editorItalic"),
      icon: Italic,
      run: () => replaceSelection("*", "*", t("editorItalicPlaceholder")),
    },
    {
      key: "list",
      label: t("editorList"),
      icon: List,
      run: () => prefixLine("- ", t("editorListPlaceholder")),
    },
    {
      key: "link",
      label: t("editorLink"),
      icon: Link2,
      run: () => replaceSelection("[", "](https://)", t("editorLinkPlaceholder")),
    },
    {
      key: "code",
      label: t("editorCode"),
      icon: Code,
      run: () => replaceSelection("`", "`", t("editorCodePlaceholder")),
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label={t("editorTabsLabel")} className="flex gap-1">
          {(["write", "preview"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              id={`${editorId}-${option}-tab`}
              aria-selected={tab === option}
              aria-controls={`${editorId}-panel`}
              tabIndex={tab === option ? 0 : -1}
              onClick={() => setTab(option)}
              onKeyDown={handleTabKeyDown}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                tab === option
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {option === "write" ? t("writeTab") : t("previewTab")}
            </button>
          ))}
        </div>

        {!readOnly && tab === "write" ? (
          <div className="flex items-center gap-1">
            {toolbar.map((item) => {
              const Icon = item.icon;

              return (
                <Button
                  key={item.key}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground"
                  aria-label={item.label}
                  onClick={item.run}
                >
                  <Icon aria-hidden="true" />
                </Button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div role="tabpanel" id={`${editorId}-panel`} aria-labelledby={`${editorId}-${tab}-tab`}>
        {tab === "write" ? (
          <>
            <label htmlFor={`${editorId}-textarea`} className="sr-only">
              {t("descriptionLabel")}
            </label>
            <textarea
              ref={textareaRef}
              id={`${editorId}-textarea`}
              value={value}
              readOnly={readOnly}
              maxLength={maxLength}
              rows={8}
              onChange={(event) => onChange(event.target.value)}
              placeholder={t("descriptionPlaceholder")}
              className="w-full resize-y rounded-md border border-input bg-card px-3 py-2 font-mono text-sm leading-relaxed text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 read-only:opacity-70"
            />
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">{t("descriptionHint")}</p>
              <p className="shrink-0 text-xs text-muted-foreground" aria-live="polite">
                {t("characters", { count: value.length, max: maxLength })}
              </p>
            </div>
          </>
        ) : (
          <div className="min-h-24 rounded-md border border-border bg-muted/30 px-3 py-2">
            <Markdown source={value} emptyLabel={t("previewEmpty")} />
          </div>
        )}
      </div>
    </div>
  );
}
