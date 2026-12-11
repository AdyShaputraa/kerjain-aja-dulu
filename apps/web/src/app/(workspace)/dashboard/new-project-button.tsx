"use client";

import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

interface NewProjectButtonProps {
  label?: string;
}

function NewProjectButton({ label = "Proyek baru" }: NewProjectButtonProps) {
  return (
    <Button
      size="sm"
      onClick={() => toast.info("Form proyek menyusul di epic berikutnya")}
      title="Form proyek menyusul"
    >
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );
}

export { NewProjectButton };
