/** One menu entry and page for bills, meters and the utility agent. */
export const UTILITIES_HOME_PATH = '/rezsi-es-kozmuvek';

export type UtilitiesView = 'overview' | 'bills' | 'meters';

export function utilitiesPath(view: UtilitiesView = 'bills', extra?: Record<string, string>): string {
  const params = new URLSearchParams();
  // Always explicit: omitting the view used to mean overview, but the
  // simple first screen is bills now, so an omitted overview fell
  // back to bills and the Részletek tab never opened.
  params.set('view', view);
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${UTILITIES_HOME_PATH}?${query}` : UTILITIES_HOME_PATH;
}

/**
 * Legacy /utilities and /meters links (bookmarks, push notifications,
 * dashboard cards) land on the matching view of the unified page,
 * keeping any service/type selection the link carried.
 */
export function legacyUtilitiesRedirect(
  legacyPath: '/utilities' | '/meters',
  searchParams: Record<string, string | string[] | undefined>,
): string {
  const params = new URLSearchParams();
  params.set('view', legacyPath === '/meters' ? 'meters' : 'bills');
  for (const key of ['service', 'type', 'meter', 'bill', 'month', 'year']) {
    const value = searchParams[key];
    const single = Array.isArray(value) ? value[0] : value;
    if (single) params.set(key, single);
  }
  return `${UTILITIES_HOME_PATH}?${params.toString()}`;
}
