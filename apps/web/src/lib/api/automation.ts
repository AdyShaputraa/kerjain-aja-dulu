import { authenticatedRequest } from "@/lib/api/workspace";

export type AutomationActionType =
  "set_assignee" | "add_label" | "remove_label" | "send_notification";

export interface AutomationAction {
  type: AutomationActionType;
  userId?: string;
  labelId?: string;
  title?: string;
  body?: string;
}

export interface AutomationRule {
  id: string;
  projectId: string;
  name: string;
  triggerType: "card.moved";
  triggerConfig: { toListId: string; fromListId?: string };
  actions: AutomationAction[];
  enabled: boolean;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRun {
  id: string;
  ruleId: string;
  cardId: string | null;
  eventId: string;
  status: "success" | "failed";
  actionsResult: {
    type: AutomationActionType;
    status: "success" | "failed" | "skipped";
    message: string | null;
  }[];
  error: string | null;
  startedAt: string;
  finishedAt: string;
}

export interface CreateAutomationRuleInput {
  name: string;
  triggerConfig: { toListId: string; fromListId?: string };
  actions: AutomationAction[];
  enabled: boolean;
}

export function fetchAutomationRules(
  organizationId: string,
  projectId: string,
): Promise<AutomationRule[]> {
  return authenticatedRequest<{ rules: AutomationRule[] }>(
    organizationId,
    `/api/v1/projects/${projectId}/automation-rules`,
  ).then((response) => response.rules);
}

export function createAutomationRule(
  organizationId: string,
  projectId: string,
  input: CreateAutomationRuleInput,
): Promise<AutomationRule> {
  return authenticatedRequest<{ rule: AutomationRule }>(
    organizationId,
    `/api/v1/projects/${projectId}/automation-rules`,
    { method: "POST", body: input },
  ).then((response) => response.rule);
}

export function updateAutomationRule(
  organizationId: string,
  ruleId: string,
  input: Partial<CreateAutomationRuleInput>,
): Promise<AutomationRule> {
  return authenticatedRequest<{ rule: AutomationRule }>(
    organizationId,
    `/api/v1/automation-rules/${ruleId}`,
    { method: "PATCH", body: input },
  ).then((response) => response.rule);
}

export function deleteAutomationRule(organizationId: string, ruleId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/automation-rules/${ruleId}`, {
    method: "DELETE",
  });
}

export function fetchAutomationRuns(
  organizationId: string,
  ruleId: string,
  query: { status?: "success" | "failed"; cursor?: string; limit?: number } = {},
): Promise<{ runs: AutomationRun[]; nextCursor: string | null }> {
  const params = new URLSearchParams();

  if (query.status) {
    params.set("status", query.status);
  }

  if (query.cursor) {
    params.set("cursor", query.cursor);
  }

  params.set("limit", String(query.limit ?? 20));

  return authenticatedRequest<{ runs: AutomationRun[]; nextCursor: string | null }>(
    organizationId,
    `/api/v1/automation-rules/${ruleId}/runs?${params.toString()}`,
  );
}

export const automationKeys = {
  rules: (projectId: string) => ["automation", "rules", projectId] as const,
  runs: (ruleId: string) => ["automation", "runs", ruleId] as const,
};
