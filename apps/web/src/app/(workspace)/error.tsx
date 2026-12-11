"use client";

import { useEffect } from "react";

import { ErrorState } from "@/components/states";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl py-10">
      <ErrorState
        title="Gagal memuat halaman"
        description="Terjadi kesalahan saat mengambil data. Coba lagi tanpa meninggalkan halaman ini."
        onRetry={reset}
      />
    </div>
  );
}
