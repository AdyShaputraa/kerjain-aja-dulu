"use client";

import { CalendarDays, ChevronLeft, ChevronRight, LogIn } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { CardDetailDialog } from "@/components/workspace/card-details/card-detail-dialog";
import { Breadcrumbs } from "@/components/workspace/breadcrumbs";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { useProject } from "@/lib/workspace/use-workspace";
import {
  calendarDateLabel,
  calendarGrid,
  currentMonth,
  monthLabel,
  shiftMonth,
} from "@/lib/views/calendar";
import { filtersToSearchParams, hasActiveViewFilters, type ViewFilters } from "@/lib/views/filters";
import { useCalendarView, useViewFilters } from "@/lib/views/use-views";

import { SharedViewFilterBar } from "./shared-filter-bar";
import { ViewTabs } from "./view-tabs";

import type { ViewListCard } from "@/lib/api/workspace";

interface CalendarViewProps {
  projectId: string;
  initialFilters: ViewFilters;
  initialMonth: string;
}

function weekdayLabels(locale: string): string[] {
  const monday = Date.UTC(2024, 0, 1);

  return Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(
      new Date(monday + index * 24 * 60 * 60 * 1000),
    ),
  );
}

function CalendarView({ projectId, initialFilters, initialMonth }: CalendarViewProps) {
  const t = useTranslations("CalendarView");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const projectQuery = useProject(projectId);
  const filtersMeta = useViewFilters(projectId);
  const [month, setMonth] = useState(initialMonth);
  const calendar = useCalendarView(projectId, month, initialFilters);
  const [selectedCard, setSelectedCard] = useState<{ id: string; boardId: string } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    setMonth(initialMonth);
  }, [initialMonth]);

  const project = projectQuery.project;
  const self = filtersMeta.members.find(
    (member) => member.userId === projectQuery.session?.user.id,
  );
  const canEdit = (self?.effectiveRole ?? projectQuery.membership?.role ?? "viewer") !== "viewer";
  const grid = calendarGrid(month);
  const weekdays = weekdayLabels(locale);
  const label = monthLabel(month, locale);
  const cardsByDate = new Map((calendar.calendar?.days ?? []).map((day) => [day.date, day.cards]));
  const cards = calendar.calendar?.days.flatMap((day) => day.cards) ?? [];
  const activeFilters = hasActiveViewFilters(initialFilters);
  const weeks = Array.from(
    { length: Math.ceil((grid.leadingBlanks + grid.days.length) / 7) },
    (_, weekIndex) =>
      Array.from({ length: 7 }, (_, dayIndex) => {
        const index = weekIndex * 7 + dayIndex;

        return index < grid.leadingBlanks ? null : (grid.days[index - grid.leadingBlanks] ?? null);
      }),
  );

  function urlFor(nextMonth: string, filters: ViewFilters): string {
    const params = filtersToSearchParams(filters);

    if (nextMonth !== currentMonth()) {
      params.set("month", nextMonth);
    }

    const query = params.toString();

    return `${pathname}${query ? `?${query}` : ""}`;
  }

  function goToMonth(nextMonth: string): void {
    setMonth(nextMonth);
    setAnnouncement(t("monthChanged", { month: monthLabel(nextMonth, locale) }));
    router.replace(urlFor(nextMonth, initialFilters), { scroll: false });
  }

  function changeFilters(filters: ViewFilters): void {
    router.replace(urlFor(month, filters), { scroll: false });
  }

  if (projectQuery.isLoading || filtersMeta.isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={7} />
      </div>
    );
  }

  if (projectQuery.isError || filtersMeta.isError) {
    const error = projectQuery.error ?? filtersMeta.error;
    const authProblem =
      error instanceof ApiError &&
      (error.status === 401 || error.problem.code === "NO_ACTIVE_MEMBERSHIP");

    if (authProblem) {
      return (
        <div className="mx-auto w-full max-w-3xl">
          <EmptyState
            icon={LogIn}
            title={t("unauthenticatedTitle")}
            description={t("unauthenticatedDescription")}
            action={
              <Button asChild>
                <Link href="/login">{t("signIn")}</Link>
              </Button>
            }
          />
        </div>
      );
    }

    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="mx-auto w-full max-w-3xl">
          <EmptyState
            title={t("notFoundTitle")}
            description={t("notFoundDescription")}
            action={
              <Button asChild variant="outline">
                <Link href="/projects">{t("backToProjects")}</Link>
              </Button>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorState
          title={t("errorTitle")}
          description={t("errorDescription")}
          retryLabel={t("retry")}
          onRetry={() => {
            void projectQuery.refetch();
            void filtersMeta.refetch();
          }}
        />
      </div>
    );
  }

  if (!project) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Breadcrumbs
        label={t("breadcrumbsLabel")}
        items={[
          { label: t("dashboard"), href: "/dashboard" },
          { label: t("projects"), href: "/projects" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: t("heading") },
        ]}
      />

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {t("eyebrow", { key: project.key })}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("heading")}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViewTabs projectId={project.id} active="calendar" filters={initialFilters} />
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}`}>{t("backToProject")}</Link>
          </Button>
        </div>
      </header>

      <SharedViewFilterBar
        filters={initialFilters}
        members={filtersMeta.members}
        labels={filtersMeta.labels}
        customFields={filtersMeta.customFields}
        isFiltering={calendar.isFetching && !calendar.isLoading}
        onChange={changeFilters}
        onClear={() =>
          router.replace(urlFor(month, { assignee: [], label: [], custom: {} }), {
            scroll: false,
          })
        }
      />

      <section aria-labelledby="calendar-month-heading" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="calendar-month-heading" className="text-lg font-semibold tracking-tight">
            {label}
          </h2>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t("previousMonth")}
              onClick={() => goToMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => goToMonth(currentMonth())}
            >
              {t("today")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t("nextMonth")}
              onClick={() => goToMonth(shiftMonth(month, 1))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>

        {calendar.isLoading ? (
          <LoadingState label={t("loadingGrid")} rows={7} />
        ) : calendar.isError ? (
          <ErrorState
            title={t("calendarErrorTitle")}
            description={t("calendarErrorDescription")}
            retryLabel={t("retry")}
            onRetry={() => void calendar.refetch()}
          />
        ) : cards.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={activeFilters ? t("emptyFilteredTitle") : t("emptyTitle")}
            description={activeFilters ? t("emptyFilteredDescription") : t("emptyDescription")}
            action={
              activeFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    router.replace(urlFor(month, { assignee: [], label: [], custom: {} }), {
                      scroll: false,
                    })
                  }
                >
                  {t("clearFilters")}
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href={`/projects/${project.id}`}>{t("backToProject")}</Link>
                </Button>
              )
            }
          />
        ) : (
          <>
            <div
              role="grid"
              aria-label={t("monthGridLabel", { month: label })}
              className="hidden rounded-lg border border-border bg-card p-2 md:block"
            >
              <div role="row" className="grid grid-cols-7 gap-1">
                {weekdays.map((weekday) => (
                  <div
                    key={weekday}
                    role="columnheader"
                    className="px-1 py-1 text-center text-xs font-medium text-muted-foreground"
                  >
                    {weekday}
                  </div>
                ))}
              </div>
              {weeks.map((week, weekIndex) => (
                <div key={`week:${weekIndex}`} role="row" className="grid grid-cols-7 gap-1">
                  {week.map((cell, dayIndex) =>
                    cell === null ? (
                      <div
                        key={`blank:${weekIndex}:${dayIndex}`}
                        role="gridcell"
                        aria-hidden="true"
                      />
                    ) : (
                      <CalendarDayCell
                        key={cell.date}
                        date={cell.date}
                        day={cell.day}
                        label={calendarDateLabel(cell.date, locale)}
                        cards={cardsByDate.get(cell.date) ?? []}
                        onOpen={(card) => setSelectedCard({ id: card.id, boardId: card.boardId })}
                      />
                    ),
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-3 md:hidden">
              <h3 className="text-sm font-semibold">{t("agendaHeading")}</h3>
              <ul className="space-y-3">
                {(calendar.calendar?.days ?? [])
                  .filter((day) => day.cards.length > 0)
                  .map((day) => (
                    <li key={day.date} className="rounded-lg border border-border bg-card p-3">
                      <p className="text-sm font-medium">{calendarDateLabel(day.date, locale)}</p>
                      <ul className="mt-2 space-y-2">
                        {day.cards.map((card) => (
                          <li key={card.id}>
                            <CalendarCard
                              card={card}
                              onOpen={() => setSelectedCard({ id: card.id, boardId: card.boardId })}
                            />
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
              </ul>
            </div>
          </>
        )}
      </section>

      {selectedCard ? (
        <CardDetailDialog
          cardId={selectedCard.id}
          boardId={selectedCard.boardId}
          projectId={project.id}
          canEdit={canEdit}
          members={filtersMeta.members}
          open
          onOpenChange={(next) => {
            if (!next) {
              setSelectedCard(null);
            }
          }}
        />
      ) : null}
    </div>
  );
}

function CalendarDayCell({
  date,
  day,
  label,
  cards,
  onOpen,
}: {
  date: string;
  day: number;
  label: string;
  cards: ViewListCard[];
  onOpen(card: ViewListCard): void;
}) {
  const t = useTranslations("CalendarView");
  const visible = cards.slice(0, 3);
  const extra = cards.length - visible.length;

  return (
    <div
      role="gridcell"
      aria-label={label}
      className="min-h-24 rounded-md border border-border/70 bg-background p-1.5"
    >
      <p className="text-xs font-medium text-muted-foreground">{day}</p>
      <ul className="mt-1 space-y-1">
        {visible.map((card) => (
          <li key={card.id}>
            <CalendarCard card={card} onOpen={() => onOpen(card)} />
          </li>
        ))}
      </ul>
      {extra > 0 ? (
        <p
          className="mt-1 text-xs text-muted-foreground"
          aria-label={t("moreCards", { count: extra })}
        >
          +{extra}
        </p>
      ) : null}
      <span className="sr-only">{date}</span>
    </div>
  );
}

function CalendarCard({ card, onOpen }: { card: ViewListCard; onOpen(): void }) {
  const t = useTranslations("CalendarView");

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("openCard", { title: card.title })}
      className={
        card.completedAt
          ? "w-full rounded border border-border bg-muted/60 px-1.5 py-1 text-left text-xs outline-none line-through focus-visible:ring-2 focus-visible:ring-ring"
          : "w-full rounded border border-border bg-card px-1.5 py-1 text-left text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      }
    >
      <span className="block truncate font-medium">{card.title}</span>
      <span className="block truncate text-[11px] text-muted-foreground">
        {card.boardName} · {card.listName}
      </span>
    </button>
  );
}

export { CalendarView };
