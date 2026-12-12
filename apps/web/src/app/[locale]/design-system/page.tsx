import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { ComponentPlayground } from "./component-playground";
import { StatePlayground } from "./state-playground";

export const metadata: Metadata = {
  title: "Design system",
  description: "Token warna, tipografi, komponen, dan state dasar Kerjain Aja Dulu.",
};

const blueScale = [
  ["blue-50", "#eff6ff", "bg-blue-50"],
  ["blue-100", "#dbeafe", "bg-blue-100"],
  ["blue-200", "#bfdbfe", "bg-blue-200"],
  ["blue-300", "#93c5fd", "bg-blue-300"],
  ["blue-400", "#60a5fa", "bg-blue-400"],
  ["blue-500", "#3b82f6", "bg-blue-500"],
  ["blue-600", "#2563eb", "bg-blue-600"],
  ["blue-700", "#1d4ed8", "bg-blue-700"],
  ["blue-800", "#1e40af", "bg-blue-800"],
  ["blue-900", "#1e3a8a", "bg-blue-900"],
  ["blue-950", "#172554", "bg-blue-950"],
] as const;

const skyScale = [
  ["sky-50", "#f0f9ff", "bg-sky-50"],
  ["sky-100", "#e0f2fe", "bg-sky-100"],
  ["sky-200", "#bae6fd", "bg-sky-200"],
  ["sky-300", "#7dd3fc", "bg-sky-300"],
  ["sky-400", "#38bdf8", "bg-sky-400"],
  ["sky-500", "#0ea5e9", "bg-sky-500"],
  ["sky-600", "#0284c7", "bg-sky-600"],
  ["sky-700", "#0369a1", "bg-sky-700"],
  ["sky-800", "#075985", "bg-sky-800"],
  ["sky-900", "#0c4a6e", "bg-sky-900"],
  ["sky-950", "#082f49", "bg-sky-950"],
] as const;

const slateScale = [
  ["slate-50", "#f8fafc", "bg-slate-50"],
  ["slate-100", "#f1f5f9", "bg-slate-100"],
  ["slate-200", "#e2e8f0", "bg-slate-200"],
  ["slate-300", "#cbd5e1", "bg-slate-300"],
  ["slate-400", "#94a3b8", "bg-slate-400"],
  ["slate-500", "#64748b", "bg-slate-500"],
  ["slate-600", "#475569", "bg-slate-600"],
  ["slate-700", "#334155", "bg-slate-700"],
  ["slate-800", "#1e293b", "bg-slate-800"],
  ["slate-900", "#0f172a", "bg-slate-900"],
  ["slate-950", "#020617", "bg-slate-950"],
] as const;

const semanticColors = [
  ["Primary", "#2563EB", "bg-primary"],
  ["Accent", "#0EA5E9", "bg-sky-500"],
  ["Success", "#16A34A", "bg-success"],
  ["Warning", "#D97706", "bg-warning"],
  ["Danger", "#DC2626", "bg-danger"],
  ["Muted", "slate-100 / slate-800", "bg-muted"],
] as const;

const contrastRows = [
  ["Primary text on white", "#2563EB / #FFFFFF", "5.2:1"],
  ["Body text on background (light)", "#475569 / #F8FAFC", "7.3:1"],
  ["Primary text on background (dark)", "#3B82F6 / #020617", "5.5:1"],
  ["Muted text on background (dark)", "#94A3B8 / #020617", "7.9:1"],
] as const;

function ScaleRow({
  name,
  scale,
}: {
  name: string;
  scale: readonly (readonly [string, string, string])[];
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{name}</h3>
      <div className="grid grid-cols-6 overflow-hidden rounded-md border border-border sm:grid-cols-11">
        {scale.map(([step, hex, className]) => (
          <div key={step} className="space-y-1">
            <div className={`h-12 w-full ${className}`} title={`${step} ${hex}`} />
            <p className="px-1 pb-1 text-[10px] leading-tight text-muted-foreground">{step}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DesignSystemPage() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-12 px-6 py-12">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
              Design system
            </p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Token, komponen, dan state dasar
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Fondasi UI memakai token CSS di <code className="font-mono">packages/ui</code>,
              komponen bergaya shadcn/ui, dan next-themes. Semua warna, radius, shadow, dan durasi
              mengikuti satu sumber yang sama di light dan dark mode.
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <section className="space-y-4" aria-labelledby="palette-heading">
        <div className="space-y-1">
          <h2 id="palette-heading" className="text-xl font-semibold tracking-tight">
            Palet warna
          </h2>
          <p className="text-sm text-muted-foreground">
            Primary <code className="font-mono">#2563EB</code>, accent sky{" "}
            <code className="font-mono">#0EA5E9</code>, neutral slate, dan warna semantik.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {semanticColors.map(([label, value, className]) => (
            <div key={label} className="overflow-hidden rounded-lg border border-border bg-card">
              <div className={`h-16 w-full ${className}`} />
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <p className="text-sm font-medium">{label}</p>
                <p className="font-mono text-xs text-muted-foreground">{value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-5 rounded-lg border border-border bg-card p-5">
          <ScaleRow name="Blue 50–950" scale={blueScale} />
          <ScaleRow name="Sky 50–950" scale={skyScale} />
          <ScaleRow name="Slate 50–950" scale={slateScale} />
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="foundation-heading">
        <div className="space-y-1">
          <h2 id="foundation-heading" className="text-xl font-semibold tracking-tight">
            Tipografi, radius, dan gerak
          </h2>
          <p className="text-sm text-muted-foreground">
            Inter untuk teks, radius 8–12px, shadow lembut, dan transisi 150–200ms.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <article className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">Tipografi</h3>
            <p className="text-2xl font-semibold tracking-tight">Kerjain Aja Dulu</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Body 14–16px dengan line-height 1.5–1.75. Maksimal 70 karakter per baris untuk
              keterbacaan.
            </p>
            <p className="font-mono text-xs text-muted-foreground">Inter · system fallback</p>
          </article>
          <article className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">Radius</h3>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col items-center gap-1">
                <div className="size-12 rounded-sm bg-primary" />
                <span className="text-xs text-muted-foreground">sm 8px</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <div className="size-12 rounded-md bg-primary" />
                <span className="text-xs text-muted-foreground">md 10px</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <div className="size-12 rounded-lg bg-primary" />
                <span className="text-xs text-muted-foreground">lg 12px</span>
              </div>
            </div>
          </article>
          <article className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h3 className="text-sm font-semibold">Shadow dan gerak</h3>
            <div className="rounded-md bg-card p-3 shadow-soft ring-1 ring-border">
              <p className="text-xs text-muted-foreground">shadow-soft</p>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              150ms untuk hover/focus, 200ms untuk transisi tema. Reduced motion dimatikan otomatis
              lewat media query.
            </p>
          </article>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="components-heading">
        <div className="space-y-1">
          <h2 id="components-heading" className="text-xl font-semibold tracking-tight">
            Komponen
          </h2>
          <p className="text-sm text-muted-foreground">
            Button, Input, Dialog, Dropdown, dan Toast siap dipakai halaman fitur.
          </p>
        </div>
        <ComponentPlayground />
      </section>

      <section className="space-y-4" aria-labelledby="states-heading">
        <div className="space-y-1">
          <h2 id="states-heading" className="text-xl font-semibold tracking-tight">
            State loading, empty, dan error
          </h2>
          <p className="text-sm text-muted-foreground">
            Skeleton mempertahankan tinggi area agar tidak ada layout shift besar, empty state
            memberi aksi, dan error state menyediakan retry.
          </p>
        </div>
        <StatePlayground />
      </section>

      <section className="space-y-4" aria-labelledby="a11y-heading">
        <div className="space-y-1">
          <h2 id="a11y-heading" className="text-xl font-semibold tracking-tight">
            Aksesibilitas
          </h2>
          <p className="text-sm text-muted-foreground">
            Kontras teks minimum 4.5:1, fokus terlihat, dan semua komponen bisa dioperasikan
            keyboard.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Pasangan</th>
                  <th className="px-4 py-3 font-semibold">Rasio</th>
                </tr>
              </thead>
              <tbody>
                {contrastRows.map(([label, pair, ratio]) => (
                  <tr key={label} className="border-t border-border">
                    <td className="px-4 py-3">
                      <p className="font-medium">{label}</p>
                      <p className="font-mono text-xs text-muted-foreground">{pair}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-success">{ratio}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">Keyboard:</span> Tab memindahkan fokus,
              Enter/Space mengaktifkan tombol, Esc menutup dialog dan dropdown, panah menavigasi
              menu.
            </li>
            <li>
              <span className="font-medium text-foreground">Screen reader:</span> loading memakai{" "}
              <code className="font-mono">role=&quot;status&quot;</code> dan{" "}
              <code className="font-mono">aria-busy</code>; error memakai{" "}
              <code className="font-mono">role=&quot;alert&quot;</code>; dialog punya judul dan
              deskripsi.
            </li>
            <li>
              <span className="font-medium text-foreground">Fokus:</span> ring 2px memakai token{" "}
              <code className="font-mono">--ring</code> dengan offset agar terlihat di kedua tema.
            </li>
            <li>
              <span className="font-medium text-foreground">Gerak:</span> preferensi{" "}
              <code className="font-mono">prefers-reduced-motion</code> mematikan animasi dan
              transisi.
            </li>
          </ul>
        </div>
      </section>
    </main>
  );
}
