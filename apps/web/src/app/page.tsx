import { APP_DESCRIPTION, APP_NAME } from "@kad/shared";

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <section className="max-w-2xl space-y-5">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-sky-400">
          Workspace foundation
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">{APP_NAME}</h1>
        <p className="text-lg leading-relaxed text-slate-300">{APP_DESCRIPTION}</p>
        <p className="text-sm text-slate-400">
          Next.js App Router dan Tailwind CSS sudah aktif. Board, autentikasi, dan design system
          menyusul.
        </p>
      </section>
    </main>
  );
}
