"use client";

import { useTranslations } from "next-intl";

import { presenceLabel, type PresenceUser } from "@/lib/realtime/realtime";
import { cn } from "@/lib/utils";

function initials(user: PresenceUser): string {
  const source = user.name?.trim() || user.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);

  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

interface PresenceAvatarsProps {
  users: PresenceUser[];
  currentUserId?: string;
  max?: number;
  className?: string;
}

function PresenceAvatars({ users, currentUserId, max = 5, className }: PresenceAvatarsProps) {
  const t = useTranslations("Realtime");
  const visible = users.slice(0, max);
  const hidden = users.length - visible.length;

  return (
    <div
      role="group"
      aria-label={t("presenceLabel")}
      className={cn("flex items-center", className)}
    >
      <div className="flex -space-x-2">
        {visible.map((user) => {
          const label = presenceLabel(user, currentUserId);

          return (
            <span
              key={user.userId}
              title={label}
              aria-label={label}
              className="grid size-8 place-items-center rounded-full border-2 border-white/80 bg-white/20 text-[11px] font-semibold text-white backdrop-blur-sm"
            >
              {initials(user)}
            </span>
          );
        })}
        {hidden > 0 ? (
          <span
            title={t("presenceMore", { count: hidden })}
            aria-label={t("presenceMore", { count: hidden })}
            className="grid size-8 place-items-center rounded-full border-2 border-white/80 bg-black/30 text-[11px] font-semibold text-white"
          >
            +{hidden}
          </span>
        ) : null}
      </div>
      <span className="sr-only" aria-live="polite">
        {t("presenceCount", { count: users.length })}
      </span>
    </div>
  );
}

export { PresenceAvatars };
