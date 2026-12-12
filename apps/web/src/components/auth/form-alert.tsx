"use client";

import { TriangleAlert } from "lucide-react";

interface FormAlertProps {
  message: string;
}

function FormAlert({ message }: FormAlertProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

export { FormAlert };
