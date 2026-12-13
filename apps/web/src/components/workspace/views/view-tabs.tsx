"use client";

import { CalendarDays, List } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { filtersToSearchParams, type ViewFilters } from "@/lib/views/filters";

interface ViewTabsProps {
  projectId: string;
  active: "list" | "calendar";
  filters: ViewFilters;
}

function ViewTabs({ projectId, active, filters }: ViewTabsProps) {
  const t = useTranslations("Views");
  const query = filtersToSearchParams(filters).toString();
  const suffix = query ? `?${query}` : "";
  const listHref = `/projects/${projectId}/views/list${suffix}`;
  const calendarHref = `/projects/${projectId}/views/calendar${suffix}`;

  return (
    <div
      role="group"
      aria-label={t("viewSwitcherLabel")}
      className="inline-flex rounded-md border border-border bg-muted p-1"
    >
      <Button
        asChild
        size="sm"
        variant={active === "list" ? "secondary" : "ghost"}
        aria-current={active === "list" ? "page" : undefined}
      >
        <Link href={listHref}>
          <List aria-hidden="true" />
          {t("listTab")}
        </Link>
      </Button>
      <Button
        asChild
        size="sm"
        variant={active === "calendar" ? "secondary" : "ghost"}
        aria-current={active === "calendar" ? "page" : undefined}
      >
        <Link href={calendarHref}>
          <CalendarDays aria-hidden="true" />
          {t("calendarTab")}
        </Link>
      </Button>
    </div>
  );
}

export { ViewTabs };
