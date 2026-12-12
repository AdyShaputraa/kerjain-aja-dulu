"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

interface NewProjectButtonProps {
  label?: string;
}

function NewProjectButton({ label }: NewProjectButtonProps) {
  const t = useTranslations("Dashboard");

  return (
    <Button size="sm" onClick={() => toast.info(t("newProjectSoon"))} title={t("newProjectSoon")}>
      <Plus aria-hidden="true" />
      {label ?? t("newProject")}
    </Button>
  );
}

export { NewProjectButton };
