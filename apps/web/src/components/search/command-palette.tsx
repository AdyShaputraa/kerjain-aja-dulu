"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import type { SearchResult, SearchResultType } from "@/lib/api/search";
import { highlightSegments, searchResultHref } from "@/lib/search/highlight";
import { useGlobalSearch } from "@/lib/search/use-search";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const RESULT_TYPES: SearchResultType[] = ["project", "board", "card"];

function HighlightedText({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightSegments(text, query).map((segment, index) =>
        segment.match ? (
          <mark key={index} className="rounded bg-warning/25 px-0.5 text-foreground">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

function CommandPalette() {
  const t = useTranslations("Search");
  const router = useRouter();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const search = useGlobalSearch(organizationId, debouncedQuery, open);
  const flatResults = useMemo(
    () => RESULT_TYPES.flatMap((type) => search.results.filter((result) => result.type === type)),
    [search.results],
  );
  const tooShort = debouncedQuery.trim().length < 2;
  const showResults = !tooShort && flatResults.length > 0;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 250);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [debouncedQuery]);

  useEffect(() => {
    if (!open || !showResults) {
      return;
    }

    document.getElementById(`search-option-${activeIndex}`)?.scrollIntoView({
      block: "nearest",
    });
  }, [activeIndex, open, showResults]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function selectResult(result: SearchResult): void {
    router.push(searchResultHref(result));
    setOpen(false);
    setQuery("");
    setDebouncedQuery("");
  }

  function resultSubtitle(result: SearchResult): string {
    if (result.type === "project") {
      return t("types.project");
    }

    if (result.type === "board") {
      return result.projectName;
    }

    return [result.boardName, result.projectName].filter(Boolean).join(" · ");
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>): void {
    if (!showResults) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % flatResults.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + flatResults.length) % flatResults.length);
      return;
    }

    if (event.key === "Enter") {
      const result = flatResults[activeIndex];

      if (result) {
        event.preventDefault();
        selectResult(result);
      }
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative size-11 sm:size-10"
        aria-label={t("open")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Search aria-hidden="true" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-[12%] max-w-2xl translate-y-0 gap-0 overflow-hidden p-0"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder={t("placeholder")}
              aria-label={t("inputLabel")}
              role="combobox"
              aria-expanded={showResults}
              aria-controls="global-search-results"
              aria-activedescendant={showResults ? `search-option-${activeIndex}` : undefined}
              aria-autocomplete="list"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:block">
              {t("shortcut")}
            </kbd>
          </div>

          <div className="max-h-[60dvh] overflow-y-auto p-2">
            {tooShort ? (
              <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                {t("minCharacters")}
              </div>
            ) : search.isLoading ? (
              <div className="p-3">
                <LoadingState label={t("loading")} rows={4} />
              </div>
            ) : search.isError ? (
              <div className="p-2">
                <ErrorState
                  title={t("errorTitle")}
                  description={t("errorDescription")}
                  retryLabel={t("retry")}
                  onRetry={() => void search.refetch()}
                />
              </div>
            ) : flatResults.length === 0 ? (
              <EmptyState
                icon={Search}
                title={t("emptyTitle")}
                description={t("emptyDescription", { query: debouncedQuery })}
              />
            ) : (
              <div id="global-search-results" role="listbox" aria-label={t("resultsLabel")}>
                {RESULT_TYPES.map((type) => {
                  const group = flatResults.filter((result) => result.type === type);

                  if (group.length === 0) {
                    return null;
                  }

                  return (
                    <div key={type} role="group" aria-labelledby={`search-group-${type}`}>
                      <p
                        id={`search-group-${type}`}
                        className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase"
                      >
                        {t(`types.${type}`)}
                      </p>
                      <ul>
                        {group.map((result) => {
                          const index = flatResults.indexOf(result);
                          const active = index === activeIndex;

                          return (
                            <li key={`${result.type}-${result.id}`}>
                              <div
                                id={`search-option-${index}`}
                                role="option"
                                aria-selected={active}
                                tabIndex={-1}
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => selectResult(result)}
                                className={cn(
                                  "cursor-pointer rounded-md px-3 py-2 transition-colors",
                                  active ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                                )}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="truncate text-sm font-medium">
                                    <HighlightedText text={result.title} query={debouncedQuery} />
                                  </span>
                                  <span className="shrink-0 text-[11px] text-muted-foreground">
                                    {resultSubtitle(result)}
                                  </span>
                                </div>
                                {result.description ? (
                                  <p className="truncate text-xs text-muted-foreground">
                                    <HighlightedText
                                      text={result.description}
                                      query={debouncedQuery}
                                    />
                                  </p>
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span>{t("keyboardHint")}</span>
            <span aria-live="polite">
              {showResults ? t("resultCount", { count: flatResults.length }) : ""}
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export { CommandPalette };
