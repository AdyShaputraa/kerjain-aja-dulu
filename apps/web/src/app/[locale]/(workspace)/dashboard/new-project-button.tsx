"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

interface NewProjectButtonProps {
  label?: string;
}

function NewProjectButton({ label }: NewProjectButtonProps) {
  const t = useTranslations("Dashboard");

  return (
    <Button asChild size="sm">
      <Link href="/projects">
        <Plus aria-hidden="true" />
        {label ?? t("newProject")}
      </Link>
    </Button>
  );
}

export { NewProjectButton };
