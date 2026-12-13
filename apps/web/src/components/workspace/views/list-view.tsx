"use client";

import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, List, LogIn } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { CardDetailDialog } from "@/components/workspace/card-details/card-detail-dialog";
import { labelColorValue } from "@/components/workspace/card-details/label-colors";
import { Breadcrumbs } from "@/components/workspace/breadcrumbs";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { APP_TIME_ZONE } from "@/i18n/routing";
import { ApiError } from "@/lib/api/client";
import { useProject } from "@/lib/workspace/use-workspace";
import {
  filtersToSearchParams,
  hasActiveViewFilters,
  viewSortToSearchParams,
  type ViewFilters,
  type ViewSortState,
} from "@/lib/views/filters";
import { useListView, useViewFilters } from "@/lib/views/use-views";

import { SharedViewFilterBar } from "./shared-filter-bar";
import { ViewTabs } from "./view-tabs";

import type { ViewListCard, ViewSortDirection, ViewSortField } from "@/lib/api/workspace";

interface ListViewProps {
  projectId: string;
  initialFilters: ViewFilters;
  initialSort: ViewSortState;
}

const COLUMNS: Array<{ field: ViewSortField; className: string }> = [
  { field: "title", className: "min-w-56" },
  { field: "assignee", className: "hidden md:table-cell" },
  { field: "due_date", className: "hidden sm:table-cell" },
  { field: "status", className: "" },
  { field: "updated_at", className: "hidden xl:table-cell" },
];

function ListView({ projectId, initialFilters, initialSort }: ListViewProps) {
  const t = useTranslations("ListView");
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const projectQuery = useProject(projectId);
  const filtersMeta = useViewFilters(projectId);
  const [sort, setSort] = useState<ViewSortState>(initialSort);
  const list = useListView(projectId, initialFilters, sort);
  const [selectedCard, setSelectedCard] = useState<{ id: string; boardId: string } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    setSort(initialSort);
  }, [initialSort.sort, initialSort.direction]);

  const project = projectQuery.project;
  const self = filtersMeta.members.find(
    (member) => member.userId === projectQuery.session?.user.id,
  );
  const canEdit = (self?.effectiveRole ?? projectQuery.membership?.role ?? "viewer") !== "viewer";

  function updateUrl(filters: ViewFilters, nextSort: ViewSortState): void {
    const params = filtersToSearchParams(filters);
    const sortParams = viewSortToSearchParams(nextSort);

    sortParams.forEach((value, key) => params.set(key, value));
    const query = params.toString();

    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }

  function changeFilters(filters: ViewFilters): void {
    updateUrl(filters, sort);
  }

  function changeSort(field: ViewSortField): void {
    const direction: ViewSortDirection =
      sort.sort === field
        ? sort.direction === "asc"
          ? "desc"
          : "asc"
        : field === "updated_at"
          ? "desc"
          : "asc";
    const next = { sort: field, direction };

    setSort(next);
    setAnnouncement(t("sortedAnnouncement", { field: t(`columns.${field}`) }));
    updateUrl(initialFilters, next);
  }

  function sortIcon(field: ViewSortField) {
    if (sort.sort !== field) {
      return <ArrowUpDown className="size-3.5" aria-hidden="true" />;
    }

    return sort.direction === "asc" ? (
      <ArrowUp className="size-3.5" aria-hidden="true" />
    ) : (
      <ArrowDown className="size-3.5" aria-hidden="true" />
    );
  }

  function sortValue(field: ViewSortField): "ascending" | "descending" | "none" {
    if (sort.sort !== field) {
      return "none";
    }

    return sort.direction === "asc" ? "ascending" : "descending";
  }

  if (projectQuery.isLoading || filtersMeta.isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={6} />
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

  const activeFilters = hasActiveViewFilters(initialFilters);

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
            <List className="size-3.5" aria-hidden="true" />
            {t("eyebrow", { key: project.key })}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("heading")}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViewTabs projectId={project.id} active="list" filters={initialFilters} />
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}`}>
              <ArrowLeft aria-hidden="true" />
              {t("backToProject")}
            </Link>
          </Button>
        </div>
      </header>

      <SharedViewFilterBar
        filters={initialFilters}
        members={filtersMeta.members}
        labels={filtersMeta.labels}
        customFields={filtersMeta.customFields}
        isFiltering={list.isFetching && !list.isLoading}
        onChange={changeFilters}
        onClear={() => router.replace(pathname, { scroll: false })}
      />

      {list.isLoading ? (
        <LoadingState label={t("loadingTable")} rows={7} />
      ) : list.isError ? (
        <ErrorState
          title={t("tableErrorTitle")}
          description={t("tableErrorDescription")}
          retryLabel={t("retry")}
          onRetry={() => void list.refetch()}
        />
      ) : list.cards.length === 0 ? (
        <EmptyState
          icon={List}
          title={activeFilters ? t("emptyFilteredTitle") : t("emptyTitle")}
          description={activeFilters ? t("emptyFilteredDescription") : t("emptyDescription")}
          action={
            activeFilters ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => router.replace(pathname, { scroll: false })}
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
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">{t("tableLabel")}</caption>
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  {COLUMNS.map((column) => (
                    <th
                      key={column.field}
                      scope="col"
                      aria-sort={sortValue(column.field)}
                      className={`px-3 py-2 font-medium ${column.className}`}
                    >
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => changeSort(column.field)}
                        aria-label={t("sortBy", { field: t(`columns.${column.field}`) })}
                      >
                        {t(`columns.${column.field}`)}
                        {sortIcon(column.field)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.cards.map((card) => (
                  <ListViewRow
                    key={card.id}
                    card={card}
                    format={format}
                    onOpen={() => setSelectedCard({ id: card.id, boardId: card.boardId })}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              {t("showing", { shown: list.cards.length, total: list.total })}
            </p>
            {list.hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                {list.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
              </Button>
            ) : null}
          </div>
        </div>
      )}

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

function ListViewRow({
  card,
  format,
  onOpen,
}: {
  card: ViewListCard;
  format: ReturnType<typeof useFormatter>;
  onOpen(): void;
}) {
  const t = useTranslations("ListView");
  const done = card.completedAt !== null;
  const dueDate = card.dueDate ? new Date(card.dueDate) : null;
  const overdue = !done && dueDate !== null && dueDate.getTime() < Date.now();
  const dueLabel = (date: Date) =>
    format.dateTime(date, { dateStyle: "medium", timeZone: APP_TIME_ZONE });
  const assignees = card.assignees.map((assignee) => assignee.name ?? assignee.email).join(", ");

  return (
    <tr className="align-top">
      <td className="px-3 py-3">
        <button
          type="button"
          className="text-left font-medium break-words outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          onClick={onOpen}
        >
          {card.title}
        </button>
        <p className="text-xs text-muted-foreground">
          {card.boardName} · {card.listName}
        </p>
      </td>
      <td className="hidden px-3 py-3 text-sm text-muted-foreground md:table-cell">
        {assignees.length > 0 ? assignees : t("noAssignees")}
      </td>
      <td className="hidden px-3 py-3 lg:table-cell">
        {card.labels.length === 0 ? (
          <span className="text-sm text-muted-foreground">{t("noLabels")}</span>
        ) : (
          <ul className="flex flex-wrap gap-1">
            {card.labels.map((label) => (
              <li
                key={label.id}
                className="rounded-full border px-1.5 py-0.5 text-xs"
                style={{
                  borderColor: labelColorValue(label.color),
                  color: labelColorValue(label.color),
                }}
              >
                {label.name}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td className="hidden px-3 py-3 sm:table-cell">
        {dueDate ? (
          <span className={overdue ? "text-xs font-medium text-danger" : "text-xs"}>
            {dueLabel(dueDate)}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">{t("noDueDate")}</span>
        )}
      </td>
      <td className="px-3 py-3">
        <span
          className={
            done
              ? "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
              : "rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground"
          }
        >
          {done ? t("statusDone") : t("statusOpen")}
        </span>
      </td>
      <td className="hidden px-3 py-3 text-xs text-muted-foreground xl:table-cell">
        {format.dateTime(new Date(card.updatedAt), {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: APP_TIME_ZONE,
        })}
      </td>
    </tr>
  );
}

export { ListView };
