import { ApiError } from "@/lib/api/client";

interface WorkspaceMessageTranslator {
  (key: string): string;
  has(key: string): boolean;
}

export function workspaceErrorMessage(error: unknown, t: WorkspaceMessageTranslator): string {
  if (error instanceof ApiError) {
    const code = error.problem.code;

    if (code && t.has(`errors.${code}`)) {
      return t(`errors.${code}`);
    }

    if (error.status === 0) {
      return t("errors.network");
    }

    if (error.status === 401) {
      return t("errors.UNAUTHENTICATED");
    }

    if (error.status === 403) {
      return t("errors.FORBIDDEN");
    }

    if (error.status === 404) {
      return t("errors.NOT_FOUND");
    }

    if (error.status === 409) {
      return t("errors.CONFLICT");
    }

    return error.message.length > 0 ? error.message : t("errors.generic");
  }

  return t("errors.generic");
}
