'use client';

import { SkeletonBlock, SkeletonCard, SkeletonMetricStrip, SkeletonTableSection } from '@/components/design/skeleton-primitives';

/** Item tables in the main column (the sidebar keeps its real panels). */
export function BudgetPageGridSkeleton() {
  return (
    <div
      className="flex flex-col gap-5 animate-in fade-in duration-200"
      role="status"
      aria-busy="true"
      aria-label="Betöltés"
    >
      <SkeletonTableSection rows={3} />
      <SkeletonTableSection rows={5} />
    </div>
  );
}

export function BudgetPageSkeleton() {
  return (
    <div className="flex flex-col gap-5 w-full animate-in fade-in duration-200" role="status" aria-busy="true" aria-label="Betöltés">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] gap-5">
        <div className="flex min-w-0 flex-col gap-5">
          <SkeletonCard className="!rounded-2xl">
            <div className="p-4 sm:p-5 flex min-w-0 flex-col gap-3">
              <SkeletonBlock className="h-3 w-32" />
              <SkeletonBlock className="h-10 w-56 max-w-full" />
              <SkeletonBlock className="h-3 w-72 max-w-full" />
            </div>
          </SkeletonCard>
          <SkeletonMetricStrip count={8} />
          <BudgetPageGridSkeleton />
        </div>
        <SkeletonCard className="!rounded-2xl h-fit">
          <div className="p-4 sm:p-5 flex min-w-0 flex-col gap-4">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-9 w-full rounded-lg" />
            <SkeletonBlock className="h-3 w-32" />
          </div>
        </SkeletonCard>
      </div>
    </div>
  );
}
