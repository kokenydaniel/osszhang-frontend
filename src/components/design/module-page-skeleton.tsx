import { SkeletonMetricStrip, SkeletonTableSection } from '@/components/design/skeleton-primitives';

interface ModulePageSkeletonProps {
  metrics?: number;
  tableRows?: number;
  /** What is loading, announced to assistive tech (e.g. "Költségvetés betöltése"). */
  label?: string;
}

export function ModulePageSkeleton({
  metrics = 4,
  tableRows = 5,
  label = 'Betöltés',
}: ModulePageSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="flex animate-in flex-col gap-4 duration-200 fade-in sm:gap-6"
    >
      <span className="sr-only">{label}…</span>
      {/* Page-title placeholder so the layout does not jump when data lands */}
      <div aria-hidden className="flex flex-col gap-2 border-b border-border pb-4 sm:pb-5">
        <div className="h-7 w-48 max-w-full animate-pulse rounded-md bg-muted sm:h-8" />
        <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <SkeletonMetricStrip count={metrics} />
      <SkeletonTableSection rows={tableRows} />
    </div>
  );
}
