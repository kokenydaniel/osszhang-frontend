'use client';

import { SkeletonBlock, SkeletonCard } from '@/components/design/skeleton-primitives';

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 border-t border-[#DCE6F2] py-2.5 first:border-t-0">
      <SkeletonBlock className="h-9 w-9 shrink-0 rounded-[11px]" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkeletonBlock className="h-4 w-40 max-w-full" />
        <SkeletonBlock className="h-3 w-56 max-w-full" />
      </div>
      <SkeletonBlock className="h-5 w-24 shrink-0" />
      <SkeletonBlock className="h-9 w-9 shrink-0 rounded-[10px]" />
    </div>
  );
}

function SectionSkeleton({ rows }: { rows: number }) {
  return (
    <SkeletonCard className="!rounded-[14px]">
      <div className="p-4 max-sm:p-3.5">
        <div className="mb-2 flex items-center justify-between gap-3">
          <SkeletonBlock className="h-5 w-44" />
          <SkeletonBlock className="h-5 w-28" />
        </div>
        {Array.from({ length: rows }, (_, index) => (
          <RowSkeleton key={index} />
        ))}
      </div>
    </SkeletonCard>
  );
}

export function SavingsPageSkeleton() {
  return (
    <div
      className="flex w-full animate-in flex-col gap-4 fade-in duration-200 max-sm:gap-3"
      role="status"
      aria-busy="true"
      aria-label="Megtakarítások betöltése"
    >
      <SkeletonCard className="!rounded-[14px]">
        <div className="grid gap-5 p-4 max-sm:p-3.5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <SkeletonBlock className="h-3 w-40" />
            <SkeletonBlock className="h-10 w-64 max-w-full" />
            <SkeletonBlock className="h-4 w-full" />
          </div>
          <div className="space-y-3">
            <SkeletonBlock className="h-3 w-28" />
            <SkeletonBlock className="h-3.5 w-full rounded-full" />
            <SkeletonBlock className="h-4 w-3/4" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <SkeletonBlock key={index} className="h-24 rounded-[12px] max-lg:last:col-span-2" />
            ))}
          </div>
        </div>
      </SkeletonCard>
      <SectionSkeleton rows={3} />
      <SectionSkeleton rows={2} />
      <SectionSkeleton rows={2} />
    </div>
  );
}
