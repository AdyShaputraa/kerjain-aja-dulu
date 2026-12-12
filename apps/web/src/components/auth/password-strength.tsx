"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

function passwordScore(password: string): number {
  if (password.length === 0) {
    return 0;
  }

  let score = 0;

  if (password.length >= 12) {
    score += 1;
  }

  if (password.length >= 16) {
    score += 1;
  }

  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score += 1;
  }

  if (/\d/.test(password)) {
    score += 1;
  }

  if (/[^A-Za-z0-9]/.test(password)) {
    score += 1;
  }

  return Math.min(score, 4);
}

const labelKeys = ["weak", "weak", "fair", "good", "strong"] as const;

function PasswordStrength({ password }: { password: string }) {
  const t = useTranslations("Auth.passwordStrength");
  const score = passwordScore(password);

  if (password.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{t("label")}</span>
        <span className="font-medium">{t(labelKeys[score] ?? "weak")}</span>
      </div>
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              "h-1.5 rounded-full bg-muted",
              score >= segment && score <= 1 && "bg-danger",
              score >= segment && score === 2 && "bg-warning",
              score >= segment && score === 3 && "bg-sky-500",
              score >= segment && score === 4 && "bg-success",
            )}
          />
        ))}
      </div>
    </div>
  );
}

export { PasswordStrength, passwordScore };
