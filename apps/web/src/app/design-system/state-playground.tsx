"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";

type DemoStatus = "loading" | "empty" | "error" | "ready";

const options: { value: DemoStatus; label: string }[] = [
  { value: "loading", label: "Loading" },
  { value: "empty", label: "Empty" },
  { value: "error", label: "Error" },
  { value: "ready", label: "Ready" },
];

function StatePlayground() {
  const [status, setStatus] = useState<DemoStatus>("loading");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  function retry() {
    setStatus("loading");
    timer.current = setTimeout(() => {
      setStatus("ready");
      toast.success("Data berhasil dimuat ulang");
    }, 700);
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Demo state">
        {options.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={status === option.value ? "default" : "outline"}
            aria-pressed={status === option.value}
            onClick={() => setStatus(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>

      <div className="min-h-40 rounded-md bg-muted/40 p-4">
        {status === "loading" ? <LoadingState label="Memuat daftar proyek" /> : null}
        {status === "empty" ? (
          <EmptyState
            title="Belum ada proyek"
            description="Buat proyek pertama untuk mulai mengatur pekerjaan tim."
            action={<Button size="sm">Buat proyek</Button>}
          />
        ) : null}
        {status === "error" ? (
          <ErrorState
            title="Gagal memuat proyek"
            description="Server tidak merespons. Coba lagi atau hubungi admin."
            onRetry={retry}
          />
        ) : null}
        {status === "ready" ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Daftar proyek</p>
            {["Website redesign", "Mobile onboarding", "Internal tooling"].map((project) => (
              <div
                key={project}
                className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm"
              >
                <span>{project}</span>
                <span className="text-xs text-muted-foreground">Aktif</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export { StatePlayground };
