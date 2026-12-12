"use client";

import * as Sentry from "@sentry/nextjs";
import { RotateCcw } from "lucide-react";
import { useEffect } from "react";

import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="id">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-xs font-semibold tracking-[0.3em] text-danger uppercase">
            Error / Kesalahan
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Halaman gagal dimuat</h1>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Terjadi kesalahan yang tidak terduga dan sudah dilaporkan. Coba muat ulang halaman ini.
          </p>
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            Something went wrong. The error has been reported, please try again.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Coba lagi / Try again
            </button>
            <a
              href="/"
              className="inline-flex h-10 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              Kembali ke beranda / Back to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
