import { ReactNode } from 'react';

import { isNotFoundStatus, isStoreLoading, LoadableStatus } from '@/utils/loadable-status';
import { ModulePageSkeleton } from '@/components/design';

type LoadableGuardResponseData<
  T,
  Nullable extends boolean = false
> = Nullable extends true ? T | null : T;

interface LoadableGuardProps<T, Nullable extends boolean = false> {
  data: T | null;
  status: LoadableStatus;
  children: (
    data: LoadableGuardResponseData<T, Nullable>,
    isReloading: boolean
  ) => ReactNode;
  showLoaderOnReload?: boolean;
  loaderComponent?: ReactNode;
  /** Rendered for a not-found status; defaults to nothing (previous behaviour). */
  notFoundComponent?: ReactNode;
  /** Announced while loading. */
  loadingLabel?: string;
  nullable?: Nullable;
}

export function LoadableGuard<T, Nullable extends boolean = false>({
  data,
  status,
  children,
  showLoaderOnReload = false,
  nullable,
  loaderComponent,
  notFoundComponent = null,
  loadingLabel = 'Betöltés',
}: LoadableGuardProps<T, Nullable>) {
  const isNullable = nullable ?? false;
  const isLoading = isStoreLoading(status);

  if (isLoading && (showLoaderOnReload || !data)) {
    return (
      <div role="status" aria-busy="true" aria-label={loadingLabel}>
        <span className="sr-only">{loadingLabel}…</span>
        {loaderComponent ?? <ModulePageSkeleton label={loadingLabel} />}
      </div>
    );
  }

  if (isNotFoundStatus(status)) {
    return notFoundComponent;
  }

  if (!isNullable && !data) {
    throw new Error('Error occurred while retrieving data');
  }

  return children(data as LoadableGuardResponseData<T, Nullable>, isLoading);
}
