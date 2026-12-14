'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Landmark, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SectionPanel } from '@/components/design/SectionPanel';
import { bankClient } from '@/lib/api-client';
import { clearAppLockSuppression } from '@/helpers/app-lock';
import { formatCurrency } from '@/utils';
import type { BankSyncStatus } from '@/types/bank';

type CallbackState =
  | { phase: 'working' }
  | { phase: 'success'; status: BankSyncStatus }
  | { phase: 'error'; message: string };

/**
 * Landing page for the Enable Banking redirect
 * (https://osszhang.vercel.app/bank/callback?code=...&state=...).
 * Exchanges the code once, then links back to the budget/settings.
 */
export function BankCallbackPage() {
  const searchParams = useSearchParams();
  const code = searchParams.get('code');
  const callbackState = searchParams.get('state');
  const bankError = searchParams.get('error');
  const bankErrorDescription = searchParams.get('error_description');

  const [state, setState] = useState<CallbackState>(() => {
    if (bankError) {
      return {
        phase: 'error',
        message:
          bankErrorDescription ||
          'A bank nem hagyta jóvá a hozzájárulást, vagy megszakítottad a folyamatot.',
      };
    }
    if (!code || !callbackState) {
      return {
        phase: 'error',
        message:
          'Hiányzik a banki visszairányítás kódja. Indítsd újra az összekapcsolást a beállításokban.',
      };
    }
    return { phase: 'working' };
  });
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    // The code is single-use; keep it out of the address bar/history.
    window.history.replaceState(null, '', '/bank/callback');
    if (!code || !callbackState || bankError) return;

    void (async () => {
      const [, result] = await bankClient.completeCallback(code, callbackState);
      // Consent round-trip over: normal app-lock behaviour resumes.
      clearAppLockSuppression();
      if (result.success) {
        setState({ phase: 'success', status: result.data });
      } else {
        setState({ phase: 'error', message: result.message });
      }
    })();
  }, [bankError, callbackState, code]);

  const connection = state.phase === 'success' ? state.status.connection : null;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[720px] flex-col gap-4 pb-28 max-lg:px-0.5 lg:pb-0">
      <SectionPanel
        title="Bank összekapcsolása"
        description="A banki hozzájárulás feldolgozása."
        icon={Landmark}
      >
        {state.phase === 'working' ? (
          <p className="inline-flex items-center gap-2 text-sm text-[#6E6A82]" role="status">
            <RefreshCw size={15} className="animate-spin" aria-hidden />
            A banki hozzájárulás feldolgozása és az első egyenleg lekérdezése…
          </p>
        ) : state.phase === 'success' ? (
          <div className="flex flex-col gap-3">
            <p className="inline-flex items-start gap-2 text-sm font-bold leading-snug text-[#177A4C]">
              <CheckCircle2 size={17} className="mt-px shrink-0" aria-hidden />
              {connection ? `${connection.aspspName} összekötve` : 'Bank összekötve'}.
              {connection?.bankBalance !== null && connection
                ? ` Banki egyenleg: ${formatCurrency(connection.bankBalance, connection.currency)}.`
                : ''}
            </p>
            <p className="text-[13px] leading-snug text-[#6E6A82]">
              A költségvetés mostantól a banki egyenleget használja. A kézi egyenleg
              bármikor felülírhatja a banki szinkron panelen.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button asChild size="sm" className="min-h-11 w-full sm:w-auto">
                <Link href="/budget">Tovább a költségvetéshez</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="min-h-11 w-full sm:w-auto">
                <Link href="/settings?tab=bank">Banki szinkron beállításai</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p
              role="alert"
              className="inline-flex items-start gap-2 text-sm font-bold leading-snug text-[#B42332]"
            >
              <AlertTriangle size={17} className="mt-px shrink-0" aria-hidden />
              Az összekapcsolás nem sikerült. {state.message}
            </p>
            <p className="text-[13px] leading-snug text-[#6E6A82]">
              Semmi nem változott: az egyenleg továbbra is kézzel megadott. Próbáld újra a
              beállításokból.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button asChild size="sm" className="min-h-11 w-full sm:w-auto">
                <Link href="/settings?tab=bank">Újrapróbálás a beállításokban</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="min-h-11 w-full sm:w-auto">
                <Link href="/budget">Vissza a költségvetéshez</Link>
              </Button>
            </div>
          </div>
        )}
      </SectionPanel>
    </div>
  );
}
