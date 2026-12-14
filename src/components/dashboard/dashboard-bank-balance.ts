'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { isImpersonating } from '@/helpers/impersonation-session';
import type { DashboardBankState } from '@/helpers/dashboard-calculations';

/**
 * Live bank-sync status for the dashboard, via the same
 * `apiClient.bank.getStatus()` the budget balance panel uses. The
 * dashboard previously hard-coded "bank nincs összekötve / kézi", so a
 * connected bank still showed as manual here.
 *
 * Loading and load-failure stay neutral (`status: null`): callers must
 * not claim the bank is disconnected until the status actually says so.
 * While impersonating the status is not fetched at all, matching the
 * budget page hiding the balance panel in that mode.
 */
export function useDashboardBankStatus(
  enabled = true,
  refreshKey?: string | number | null,
): DashboardBankState {
  const [state, setState] = useState<DashboardBankState>({
    status: null,
    loading: enabled,
  });

  useEffect(() => {
    if (!enabled || isImpersonating()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: null, loading: false });
      return;
    }
    let cancelled = false;
    setState((current) => ({ status: current.status, loading: true }));
    void apiClient.bank.getStatus().then(([, result]) => {
      if (cancelled) return;
      setState({
        status: result.success ? result.data : null,
        loading: false,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, refreshKey]);

  return state;
}
