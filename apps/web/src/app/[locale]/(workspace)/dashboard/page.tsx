import { FolderKanban, ListTodo, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { ApiStatus } from "@/components/api-status";
import { EmptyState } from "@/components/states";

import { NewProjectButton } from "./new-project-button";

export async function generateMetadata() {
  const t = await getTranslations("Dashboard");

  return {
    title: t("eyebrow"),
  };
}

export default async function DashboardPage() {
  const t = await getTranslations("Dashboard");

  const stats = [
    { label: t("stats.projects"), value: "0", icon: FolderKanban },
    { label: t("stats.tasks"), value: "0", icon: ListTodo },
    { label: t("stats.members"), value: "0", icon: Users },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
          {t("eyebrow")}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("description")}
        </p>
      </header>

      <ApiStatus />

      <section aria-label={t("eyebrow")} className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <article
              key={stat.label}
              className="flex items-center gap-3 rounded-lg border border-border bg-card p-4 shadow-soft"
            >
              <span className="grid size-10 place-items-center rounded-md bg-muted text-muted-foreground">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">{stat.label}</p>
                <p className="text-xl font-semibold">{stat.value}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section aria-labelledby="projects-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="projects-heading" className="text-lg font-semibold tracking-tight">
            {t("projectsHeading")}
          </h2>
          <NewProjectButton />
        </div>
        <EmptyState
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={<NewProjectButton label={t("newProjectFirst")} />}
        />
      </section>
    </div>
  );
}
