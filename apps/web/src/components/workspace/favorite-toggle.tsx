"use client";

import { Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FavoriteToggleProps {
  favorite: boolean;
  label: string;
  onToggle: () => void;
  pending?: boolean;
  className?: string;
}

function FavoriteToggle({
  favorite,
  label,
  onToggle,
  pending = false,
  className,
}: FavoriteToggleProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={favorite}
      title={label}
      disabled={pending}
      onClick={onToggle}
      className={cn("size-9", favorite && "text-amber-500", className)}
    >
      <Star aria-hidden="true" className={cn(favorite && "fill-current")} />
    </Button>
  );
}

export { FavoriteToggle };
