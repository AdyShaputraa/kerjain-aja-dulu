"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from "@/lib/api/notifications";
import { workspaceKeys } from "@/lib/api/workspace";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

import type { NotificationPreference, NotificationType } from "@/lib/api/notifications";

const TYPES: NotificationType[] = ["mention", "assignment", "comment", "due_date", "sprint"];

function NotificationPreferencesSettings() {
  const t = useTranslations("Settings");
  const queryClient = useQueryClient();
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.notificationPreferences(),
    queryFn: () => fetchNotificationPreferences(organizationId ?? ""),
    enabled: Boolean(organizationId),
  });
  const mutation = useMutation({
    mutationFn: (input: { type: NotificationType; inApp?: boolean; email?: boolean }) =>
      updateNotificationPreferences(organizationId ?? "", [input]),
    onSuccess: (preferences) => {
      queryClient.setQueryData(workspaceKeys.notificationPreferences(), preferences);
      toast.success(t("notifications.saved"));
    },
    onError: () => toast.error(t("errors.generic")),
  });

  if (query.isLoading) {
    return <LoadingState label={t("notifications.loading")} rows={5} />;
  }

  if (query.isError) {
    return (
      <ErrorState
        title={t("notifications.errorTitle")}
        description={t("notifications.errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const preferences = query.data ?? [];
  const byType = new Map(preferences.map((preference) => [preference.type, preference]));

  function update(type: NotificationType, channel: "inApp" | "email", value: boolean): void {
    mutation.mutate({ type, [channel]: value });
  }

  return (
    <section className="max-w-3xl space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t("notifications.heading")}</h2>
        <p className="text-sm text-muted-foreground">{t("notifications.description")}</p>
      </div>

      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {TYPES.map((type) => {
          const preference: NotificationPreference = byType.get(type) ?? {
            type,
            inApp: true,
            email: true,
            updatedAt: "",
          };

          return (
            <li key={type} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div>
                <p className="text-sm font-medium">{t(`notificationTypes.${type}`)}</p>
                <p className="text-xs text-muted-foreground">
                  {t(`notificationTypes.${type}Hint`)}
                </p>
              </div>
              <label className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={preference.inApp}
                  disabled={mutation.isPending}
                  onChange={(event) => update(type, "inApp", event.target.checked)}
                />
                {t("notifications.inApp")}
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={preference.email}
                  disabled={mutation.isPending}
                  onChange={(event) => update(type, "email", event.target.checked)}
                />
                {t("notifications.email")}
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export { NotificationPreferencesSettings };
