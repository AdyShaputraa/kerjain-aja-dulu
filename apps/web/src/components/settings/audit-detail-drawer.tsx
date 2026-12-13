"use client";

import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { AuditLog } from "@/lib/api/audit";

function AuditDetailDrawer({
  log,
  open,
  onOpenChange,
}: {
  log: AuditLog | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("Audit");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("detail.title")}</DialogTitle>
          <DialogDescription>{log?.action ?? ""}</DialogDescription>
        </DialogHeader>
        {log ? (
          <div className="space-y-4 text-sm">
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">{t("detail.actor")}</dt>
                <dd>{log.actorName ?? log.actorId ?? t("table.systemActor")}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("detail.entity")}</dt>
                <dd>
                  {log.entityType}
                  {log.entityId ? ` · ${log.entityId}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("detail.ip")}</dt>
                <dd className="font-mono text-xs">{log.ip ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("detail.userAgent")}</dt>
                <dd className="break-all text-xs">{log.userAgent ?? "—"}</dd>
              </div>
            </dl>
            <div className="space-y-1">
              <p className="text-muted-foreground">{t("detail.metadata")}</p>
              <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export { AuditDetailDrawer };
