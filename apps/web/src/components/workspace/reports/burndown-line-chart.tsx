"use client";

import { useTranslations } from "next-intl";

import type { BurndownPoint } from "@/lib/api/reports";

const WIDTH = 600;
const HEIGHT = 200;
const PADDING = 24;

function linePath(points: BurndownPoint[], max: number): string {
  if (points.length === 0) {
    return "";
  }

  const step = points.length > 1 ? (WIDTH - PADDING * 2) / (points.length - 1) : 0;

  return points
    .map((point, index) => {
      const x = PADDING + step * index;
      const y = HEIGHT - PADDING - (point.remaining / max) * (HEIGHT - PADDING * 2);

      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function BurndownLineChart({ points }: { points: BurndownPoint[] }) {
  const t = useTranslations("Reports");
  const max = Math.max(1, ...points.map((point) => Math.max(point.remaining, point.total)));
  const path = linePath(points, max);
  const first = points[0];
  const last = points.at(-1);

  if (points.length === 0) {
    return (
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-semibold">{t("burndown.title")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("burndown.empty")}</p>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <header className="space-y-1">
        <h2 className="font-semibold">{t("burndown.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("burndown.description", { remaining: last?.remaining ?? 0 })}
        </p>
      </header>

      <svg
        role="img"
        aria-label={t("burndown.chartLabel", {
          from: first?.date ?? "",
          to: last?.date ?? "",
        })}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
      >
        <title>{t("burndown.title")}</title>
        <desc>{t("burndown.chartDescription")}</desc>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = HEIGHT - PADDING - fraction * (HEIGHT - PADDING * 2);

          return (
            <line
              key={fraction}
              x1={PADDING}
              x2={WIDTH - PADDING}
              y1={y}
              y2={y}
              className="stroke-border"
              strokeDasharray="4 6"
            />
          );
        })}
        <path
          d={path}
          fill="none"
          className="stroke-primary"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <text x={PADDING} y={HEIGHT - 4} className="fill-muted-foreground text-[10px]">
          {first?.date ?? ""}
        </text>
        <text
          x={WIDTH - PADDING}
          y={HEIGHT - 4}
          textAnchor="end"
          className="fill-muted-foreground text-[10px]"
        >
          {last?.date ?? ""}
        </text>
      </svg>

      <table className="sr-only">
        <caption>{t("burndown.tableCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("burndown.date")}</th>
            <th scope="col">{t("burndown.remaining")}</th>
            <th scope="col">{t("burndown.completed")}</th>
            <th scope="col">{t("burndown.total")}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <th scope="row">{point.date}</th>
              <td>{point.remaining}</td>
              <td>{point.completed}</td>
              <td>{point.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export { BurndownLineChart };
