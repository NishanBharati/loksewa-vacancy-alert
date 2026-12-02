"use client";

interface LoadingSkeletonProps {
  count?: number;
  variant?: "cards" | "table";
}

export function LoadingSkeleton({
  count = 4,
  variant = "cards",
}: LoadingSkeletonProps) {
  if (variant === "table") {
    return (
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" aria-busy="true">
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 py-2">
            <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-1/4 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex justify-between">
            <div className="h-5 w-24 animate-pulse rounded-full bg-slate-200" />
            <div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" />
          </div>
          <div className="mt-4 h-5 w-4/5 animate-pulse rounded bg-slate-200" />
          <div className="mt-2 h-4 w-3/5 animate-pulse rounded bg-slate-100" />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="h-4 animate-pulse rounded bg-slate-100" />
            <div className="h-4 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
