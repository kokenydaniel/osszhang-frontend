import { SkeletonBlock, SkeletonCard, SkeletonTableSection } from '@/components/design/skeleton-primitives';

export function TravelPageSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-in fade-in duration-200" role="status" aria-busy="true" aria-label="Utazástervező betöltése">
      <SkeletonTableSection rows={2} />

      <SkeletonCard className="!rounded-[10px]">
        <div className="flex flex-col gap-4 p-[22px] max-sm:p-4">
          <div className="flex items-start gap-3">
            <SkeletonBlock className="h-[34px] w-[34px] rounded-[11px] shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-full max-w-40" />
              <SkeletonBlock className="h-3 w-full max-w-md" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {[...Array(8)].map((_, index) => (
              <div key={index} className={index < 2 ? 'col-span-1 sm:col-span-2 space-y-2' : 'space-y-2'}>
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-10 w-full rounded-md" />
              </div>
            ))}
          </div>

          <SkeletonBlock className="h-11 w-full rounded-md sm:max-w-56" />
        </div>
      </SkeletonCard>
    </div>
  );
}
