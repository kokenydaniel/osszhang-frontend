import classNames from 'classnames';

export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden className={classNames('animate-pulse rounded-md bg-muted', className)} />;
}

export function SkeletonCard({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div aria-hidden className={classNames('animate-pulse rounded-[10px] border border-[#E6E3F2] bg-white', className)}>
      {children ?? (
        <div className="flex flex-col gap-3 p-4 sm:p-[22px]">
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
            <SkeletonBlock className="h-3 w-28" />
          </div>
          <SkeletonBlock className="h-7 w-36" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
      )}
    </div>
  );
}

export function SkeletonMetricStrip({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-hidden
      className={classNames(
        'grid gap-2 sm:gap-3',
        count === 3 ? 'grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3' : 'grid-cols-1 min-[400px]:grid-cols-2 lg:grid-cols-4',
      )}
    >
      {[...Array(count)].map((_, i) => (
        <SkeletonCard key={i}>
          <div className="flex flex-col gap-2 p-4 lg:p-[22px]">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-6 w-28" />
          </div>
        </SkeletonCard>
      ))}
    </div>
  );
}

export function SkeletonTableSection({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden className="animate-pulse overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white">
      <div className="flex items-center justify-between border-b border-[#E6E3F2] px-4 py-4 sm:px-[22px]">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="h-4 w-16" />
      </div>
      <div className="divide-y divide-[#E6E3F2]">
        {[...Array(rows)].map((_, i) => (
          <div key={i} className="flex min-h-11 items-center gap-3 px-4 py-3 sm:px-[22px]">
            <SkeletonBlock className="h-8 w-8 rounded-full shrink-0" />
            <SkeletonBlock className="h-4 flex-1 max-w-[180px]" />
            <SkeletonBlock className="h-4 w-20 hidden sm:block" />
            <SkeletonBlock className="h-4 w-24" />
            <SkeletonBlock className="h-7 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
