"use client";

import { useFormatter, useTranslations } from "next-intl";

import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useCardActivities } from "@/lib/board/use-collaboration";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

import type { WorkspaceActivity } from "@/lib/api/workspace";

const VERB_KEYS: Record<string, string> = {
  "board.created": "boardCreated",
  "board.updated": "boardUpdated",
  "board.archived": "boardArchived",
  "board.deleted": "boardDeleted",
  "list.created": "listCreated",
  "list.updated": "listUpdated",
  "list.moved": "listMoved",
  "list.archived": "listArchived",
  "card.created": "cardCreated",
  "card.updated": "cardUpdated",
  "card.moved": "cardMoved",
  "card.deleted": "cardDeleted",
  "card.assignee_added": "cardAssigneeAdded",
  "card.assignee_removed": "cardAssigneeRemoved",
  "card.label_added": "cardLabelAdded",
  "card.label_removed": "cardLabelRemoved",
  "card.subtask_created": "cardSubtaskCreated",
  "card.subtask_updated": "cardSubtaskUpdated",
  "card.subtask_completed": "cardSubtaskCompleted",
  "card.subtask_deleted": "cardSubtaskDeleted",
  "label.created": "labelCreated",
  "label.updated": "labelUpdated",
  "label.deleted": "labelDeleted",
  "comment.created": "commentCreated",
  "comment.updated": "commentUpdated",
  "comment.deleted": "commentDeleted",
  "comment.mentioned": "commentMentioned",
  "attachment.uploaded": "attachmentUploaded",
  "attachment.deleted": "attachmentDeleted",
  "card.sprint_changed": "cardSprintChanged",
  "card.backlog_reordered": "cardBacklogReordered",
  "sprint.created": "sprintCreated",
  "sprint.updated": "sprintUpdated",
  "sprint.deleted": "sprintDeleted",
  "sprint.started": "sprintStarted",
  "sprint.completed": "sprintCompleted",
};

function initials(name: string): string {
  const parts = name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function ActivityTimeline({ cardId }: { cardId: string }) {
  const t = useTranslations("CardDetail");
  const format = useFormatter();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const query = useCardActivities(organizationId, cardId, true);

  function describe(activity: WorkspaceActivity): string {
    const key = VERB_KEYS[activity.verb];

    return key ? t(`activities.${key}`) : activity.verb;
  }

  if (query.isLoading) {
    return <LoadingState label={t("activityLoading")} rows={3} />;
  }

  if (query.isError) {
    return (
      <ErrorState
        title={t("activityErrorTitle")}
        description={t("activityErrorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void query.refetch()}
      />
    );
  }

  if (query.activities.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("activityEmpty")}</p>;
  }

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {query.activities.map((activity) => {
          const actorName = activity.actor.name?.trim() || activity.actor.email;
          const fileName =
            typeof activity.metadata["fileName"] === "string"
              ? activity.metadata["fileName"]
              : null;

          return (
            <li key={activity.id} className="flex gap-2">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground"
              >
                {initials(actorName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs leading-relaxed">
                  <span className="font-medium">{actorName}</span>{" "}
                  <span className="text-muted-foreground">{describe(activity)}</span>
                  {fileName ? <span className="text-muted-foreground"> · {fileName}</span> : null}
                </p>
                <time dateTime={activity.createdAt} className="text-[11px] text-muted-foreground">
                  {format.dateTime(new Date(activity.createdAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </div>
            </li>
          );
        })}
      </ol>

      {query.hasNextPage ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? t("activityLoadingMore") : t("activityLoadMore")}
        </Button>
      ) : null}
    </div>
  );
}
