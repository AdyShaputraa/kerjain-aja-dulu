"use client";

import { AtSign, Bell, CalendarRange, Clock, MessageCircle, UserPlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";
import type { NotificationType, WorkspaceNotification } from "@/lib/api/notifications";
import type { NotificationFilter } from "@/lib/api/workspace";
import {
  useNotificationMutations,
  useNotifications,
  useUnreadNotificationCount,
} from "@/lib/notifications/use-notifications";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<NotificationType, typeof Bell> = {
  mention: AtSign,
  assignment: UserPlus,
  comment: MessageCircle,
  due_date: Clock,
  sprint: CalendarRange,
};

function formatTime(value: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function NotificationBell() {
  const t = useTranslations("Notifications");
  const locale = useLocale();
  const router = useRouter();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const unread = useUnreadNotificationCount(organizationId, Boolean(organizationId));
  const list = useNotifications(organizationId, filter, Boolean(organizationId) && open);
  const mutations = useNotificationMutations(organizationId);
  const badge = unread.unreadCount > 99 ? "99+" : String(unread.unreadCount);

  function selectNotification(notification: WorkspaceNotification): void {
    if (!notification.readAt) {
      mutations.markRead.mutate(notification.id);
    }

    if (!notification.targetAvailable) {
      toast.error(t("targetMissing"));
      return;
    }

    if (notification.data.boardId) {
      setOpen(false);
      router.push(`/boards/${notification.data.boardId}`);

      return;
    }

    if (notification.data.projectId) {
      setOpen(false);
      router.push(`/projects/${notification.data.projectId}/sprints`);

      return;
    }

    toast.error(t("targetMissing"));
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative size-11 sm:size-10"
        aria-label={t("open", { count: unread.unreadCount })}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Bell aria-hidden="true" />
        {unread.unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-semibold text-white"
          >
            {badge}
          </span>
        ) : null}
      </Button>
      <span className="sr-only" aria-live="polite">
        {t("unreadAnnouncement", { count: unread.unreadCount })}
      </span>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          className="right-0 left-auto w-full border-r-0 border-l sm:w-96"
          closeLabel={t("close")}
        >
          <SheetHeader>
            <SheetTitle>{t("title")}</SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div role="group" aria-label={t("filtersLabel")} className="flex gap-1">
                  {(["all", "unread"] as const).map((value) => (
                    <Button
                      key={value}
                      size="sm"
                      variant={filter === value ? "secondary" : "ghost"}
                      aria-pressed={filter === value}
                      onClick={() => setFilter(value)}
                    >
                      {value === "all" ? t("filters.all") : t("filters.unread")}
                    </Button>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={unread.unreadCount === 0 || mutations.markAllRead.isPending}
                  onClick={() => mutations.markAllRead.mutate()}
                >
                  {t("markAllRead")}
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3">
              {list.isLoading ? (
                <LoadingState label={t("loading")} rows={3} />
              ) : list.isError ? (
                <ErrorState
                  title={t("errorTitle")}
                  description={t("errorDescription")}
                  retryLabel={t("retry")}
                  onRetry={() => void list.refetch()}
                />
              ) : list.notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title={filter === "unread" ? t("emptyUnreadTitle") : t("emptyTitle")}
                  description={
                    filter === "unread" ? t("emptyUnreadDescription") : t("emptyDescription")
                  }
                />
              ) : (
                <ul className="space-y-1">
                  {list.notifications.map((notification) => {
                    const Icon = TYPE_ICONS[notification.type];

                    return (
                      <li key={notification.id}>
                        <button
                          type="button"
                          onClick={() => selectNotification(notification)}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-md px-2 py-3 text-left transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                            !notification.readAt && "bg-accent/40",
                          )}
                        >
                          <span className="mt-0.5 rounded-full bg-primary/10 p-1.5 text-primary">
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span
                                className={cn(
                                  "text-sm",
                                  notification.readAt ? "font-medium" : "font-semibold",
                                )}
                              >
                                {notification.title}
                              </span>
                              {!notification.readAt ? (
                                <span
                                  className="mt-1 size-2 shrink-0 rounded-full bg-primary"
                                  aria-label={t("unread")}
                                />
                              ) : null}
                            </span>
                            <span className="mt-0.5 block text-sm text-muted-foreground">
                              {notification.body}
                            </span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {formatTime(notification.createdAt, locale)}
                            </span>
                            {!notification.targetAvailable ? (
                              <span className="mt-1 block text-xs text-danger">
                                {t("targetMissing")}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {list.hasNextPage ? (
                <div className="pt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={list.isFetchingNextPage}
                    onClick={() => void list.fetchNextPage()}
                  >
                    {list.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export { NotificationBell };
