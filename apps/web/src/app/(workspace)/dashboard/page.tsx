import { FolderKanban, ListTodo, Users } from "lucide-react";

import { EmptyState } from "@/components/states";

import { NewProjectButton } from "./new-project-button";

export const metadata = {
  title: "Dashboard",
};

const stats = [
  { label: "Proyek aktif", value: "0", icon: FolderKanban },
  { label: "Tugas terbuka", value: "0", icon: ListTodo },
  { label: "Anggota tim", value: "0", icon: Users },
];

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
          Dashboard
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Ringkasan pekerjaan</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Pantau proyek, tugas, dan anggota tim dari satu tempat. Data akan terisi setelah proyek
          pertama dibuat.
        </p>
      </header>

      <section aria-label="Ringkasan" className="grid gap-4 sm:grid-cols-3">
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
            Proyek
          </h2>
          <NewProjectButton />
        </div>
        <EmptyState
          title="Belum ada proyek"
          description="Buat proyek pertama untuk mulai membagi pekerjaan tim."
          action={<NewProjectButton label="Buat proyek pertama" />}
        />
      </section>
    </div>
  );
}
