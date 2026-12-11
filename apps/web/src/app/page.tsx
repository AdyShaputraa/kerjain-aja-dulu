import Link from "next/link";

import { ArrowRight } from "lucide-react";

import { APP_DESCRIPTION, APP_NAME } from "@kad/shared";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
        <p className="text-sm font-semibold tracking-tight">{APP_NAME}</p>
        <ThemeToggle />
      </header>
      <div className="flex flex-1 items-center justify-center p-6">
        <section className="max-w-2xl space-y-5">
          <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
            Workspace foundation
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">{APP_NAME}</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">{APP_DESCRIPTION}</p>
          <p className="text-sm text-muted-foreground">
            Next.js App Router, Tailwind CSS, design token, dan dark mode sudah aktif. Board,
            autentikasi, dan fitur produk menyusul pada epic berikutnya.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/dashboard">
                Buka workspace
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/design-system">Lihat design system</Link>
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
