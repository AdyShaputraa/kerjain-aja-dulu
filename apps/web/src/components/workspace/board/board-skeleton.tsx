import { Skeleton } from "@/components/ui/skeleton";

function BoardSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      <div className="flex gap-4 overflow-hidden pb-4">
        {Array.from({ length: 3 }, (_, listIndex) => (
          <div
            key={listIndex}
            className="flex w-72 shrink-0 flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3"
          >
            <Skeleton className="h-4 w-32" />
            {Array.from({ length: 3 }, (_, cardIndex) => (
              <Skeleton key={cardIndex} className="h-16 w-full" />
            ))}
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export { BoardSkeleton };
