'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Landmark,
  Link2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { NativeSelect } from '@/components/ui/native-select';
import { MiniSwitch } from '@/components/design/MiniSwitch';
import { SectionPanel } from '@/components/design/SectionPanel';
import { StatusPill } from '@/components/design/StatusPill';
import { bankClient } from '@/lib/api-client';
import { suppressAppLockFor } from '@/helpers/app-lock';
import { bankBalanceDifference, resolveEffectiveBalance } from '@/calculations/bank-sync';
import { formatCurrency, formatDate } from '@/utils';
import type { BankAspsp, BankSyncStatus } from '@/types/bank';
import classNames from 'classnames';

const FALLBACK_REDIRECT_URL = 'https://osszhang.vercel.app/bank/callback';

/** Shown (disabled) until the server returns the real Enable Banking names. */
const FALLBACK_ASPSPS: BankAspsp[] = [];

type BankAction = 'connect' | 'sync' | 'override' | 'disconnect';

export interface BankSyncPanelProps {
  /** Reader role: everything visible, nothing actionable. */
  readOnly?: boolean;
  /** `full` = settings card with setup steps; `compact` = embedded in the budget balance panel. */
  variant?: 'full' | 'compact';
  /**
   * Live manual balance (e.g. the budget input being edited). When given, the
   * difference/effective figures recompute against it instead of the stored one.
   */
  manualBalance?: number;
  /** Lifted status so the budget page can feed calculations with the effective balance. */
  onStatusChange?: (status: BankSyncStatus | null) => void;
}

export function BankStatusPill({ status }: { status: BankSyncStatus | null }) {
  if (!status) return <StatusPill status="neutral">Szinkron ellenőrzése…</StatusPill>;
  switch (status.status) {
    case 'connected':
      return status.connection?.manualOverride ? (
        <StatusPill status="warning" dot>
          {`Kézi egyenleg · ${status.connection.aspspName} összekötve`}
        </StatusPill>
      ) : (
        <StatusPill status="success" dot>
          {status.connection ? `${status.connection.aspspName} összekötve` : 'Bank összekötve'}
        </StatusPill>
      );
    case 'expired':
      return (
        <StatusPill status="danger" dot>
          Lejárt banki hozzájárulás
        </StatusPill>
      );
    case 'error':
      return (
        <StatusPill status="danger" dot>
          Banki szinkron hiba
        </StatusPill>
      );
    case 'disconnected':
      return <StatusPill status="warning">Bank nincs összekötve</StatusPill>;
    case 'not_configured':
      return <StatusPill status="warning">Nincs szinkron</StatusPill>;
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return formatDate(iso);
  return new Intl.DateTimeFormat('hu-HU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

function signedMoney(amount: number, currency: string): string {
  const formatted = formatCurrency(Math.abs(amount), currency);
  if (amount > 0) return `+${formatted}`;
  if (amount < 0) return `−${formatted}`;
  return formatted;
}

function defaultSetupSteps(redirectUrl: string): string[] {
  return [
    'Hozz létre Enable Banking fiókot az enablebanking.com oldalon, és igényeld a „restricted production” hozzáférést — ez a saját számláidra ingyenes.',
    'Hozz létre egy alkalmazást (appot) az Enable Banking felületén.',
    `Az alkalmazásnál add meg pontosan ezt a redirect URL-t: ${redirectUrl}`,
    'Engedélyezd (whitelisteld) a bankodat és a saját számládat az alkalmazáshoz — restricted production módban csak az engedélyezett saját számlák érhetők el.',
    'Az alkalmazás azonosítóját (app ID) és a privát kulcsot Fly.io secretként add meg a backendhez. A privát kulcsot soha ne illeszd be ebbe az appba vagy chatbe.',
    'Ezután itt válaszd ki a bankodat a listából, és kapcsold össze a számládat.',
  ];
}

export function BankSyncPanel({
  readOnly = false,
  variant = 'full',
  manualBalance,
  onStatusChange,
}: BankSyncPanelProps) {
  const compact = variant === 'compact';
  const [status, setStatus] = useState<BankSyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aspsps, setAspsps] = useState<BankAspsp[] | null>(null);
  const [selectedAspsp, setSelectedAspsp] = useState('');
  const [busy, setBusy] = useState<BankAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  // Compact (budget) variant starts collapsed on mobile; urgent
  // states (expired/error/load failure) always show. sm+ unchanged.
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const onStatusChangeRef = useRef(onStatusChange);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  const applyStatus = useCallback((next: BankSyncStatus | null) => {
    setStatus(next);
    onStatusChangeRef.current?.(next);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [, result] = await bankClient.getStatus();
    if (!result.success) {
      setLoadError(result.message);
      applyStatus(null);
      setLoading(false);
      return;
    }
    applyStatus(result.data);
    setLoading(false);
    if (result.data.status !== 'connected') {
      const [, aspspResult] = await bankClient.getAspsps();
      if (aspspResult.success && aspspResult.data.length > 0) {
        setAspsps(aspspResult.data);
        setSelectedAspsp((current) => current || aspspResult.data[0].name);
      } else {
        setAspsps(null);
      }
    }
  }, [applyStatus]);

  useEffect(() => {
    // Initial status load for this panel.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const connection = status?.connection ?? null;
  const configured = status?.configured ?? false;
  const redirectUrl = status?.redirectUrl || FALLBACK_REDIRECT_URL;
  const aspspOptions = aspsps ?? FALLBACK_ASPSPS;
  const aspspSelectDisabled = readOnly || !configured || aspsps === null || busy !== null;
  const effectiveManualBalance = manualBalance ?? connection?.manualBalance ?? 0;
  const difference = connection
    ? bankBalanceDifference(connection.bankBalance, effectiveManualBalance)
    : null;
  const effective = resolveEffectiveBalance({
    status: status?.status ?? null,
    bankBalance: connection?.bankBalance ?? null,
    manualBalance: effectiveManualBalance,
    manualOverride: connection?.manualOverride ?? false,
  });

  const runStatusAction = async (
    action: BankAction,
    run: () => ReturnType<typeof bankClient.syncNow>,
    successNotice: string,
  ) => {
    if (readOnly || busy) return;
    setBusy(action);
    setActionError(null);
    setNotice(null);
    const [, result] = await run();
    setBusy(null);
    if (result.success) {
      applyStatus(result.data);
      setNotice(successNotice);
      if (result.data.status !== 'connected') void load();
    } else {
      setActionError(result.message);
    }
  };

  const handleConnect = async () => {
    if (readOnly || busy || !selectedAspsp) return;
    setBusy('connect');
    setActionError(null);
    setNotice(null);
    const [, result] = await bankClient.startAuth(selectedAspsp);
    if (result.success) {
      // Full-page redirect to the bank consent screen; it returns to
      // /bank/callback with ?code&state. Suppress the app lock for the
      // round-trip so returning does not lock mid-flow (the callback
      // path itself is also lock-exempt).
      suppressAppLockFor(15 * 60_000);
      window.location.assign(result.data.url);
      return;
    }
    setBusy(null);
    setActionError(result.message);
  };

  const copyRedirectUrl = async () => {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError('A másolás nem sikerült — jelöld ki és másold kézzel a redirect URL-t.');
    }
  };

  const connectBlock = (reconnect: boolean) => (
    <div className="flex flex-col gap-2.5">
      <label
        htmlFor={compact ? 'bank-aspsp-compact' : 'bank-aspsp'}
        className="text-[13px] font-bold text-[#211D33]"
      >
        Melyik banknál van a számlád?
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <NativeSelect
          id={compact ? 'bank-aspsp-compact' : 'bank-aspsp'}
          wrapperClassName="min-w-0 w-full flex-1"
          value={selectedAspsp || aspspOptions[0]?.name || ''}
          disabled={aspspSelectDisabled}
          onChange={(event) => setSelectedAspsp(event.target.value)}
          aria-label="Bank kiválasztása"
        >
          {aspspOptions.length === 0 ? (
            <option value="">Bankok betöltése…</option>
          ) : null}
          {aspspOptions.map((aspsp) => (
            <option key={aspsp.name} value={aspsp.name}>
              {aspsp.name}
            </option>
          ))}
        </NativeSelect>
        <Button
          type="button"
          size="sm"
          className="min-h-11 w-full gap-[7px] sm:w-auto"
          disabled={readOnly || !configured || aspsps === null || !selectedAspsp || busy !== null}
          onClick={() => void handleConnect()}
        >
          <Link2 size={14} aria-hidden />
          {busy === 'connect'
            ? 'Átirányítás a bankhoz…'
            : reconnect
              ? 'Újra összekapcsolás'
              : 'Összekapcsolás a bankkal'}
        </Button>
      </div>
      <p className="text-[13px] leading-snug text-[#6E6A82]">
        A bank saját oldalára irányítunk át, ott adod meg a hozzájárulást az egyenleg
        lekérdezéséhez. A banki bejelentkezési adataidat ez az app soha nem látja.
      </p>
    </div>
  );

  const setupBlock = (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] leading-snug text-[#6E6A82]">
        A banki szinkron még nincs beállítva a szerveren, ezért az egyenleg kézzel megadott.
        A beállítás egyszeri, utána itt tudod összekapcsolni a számlát.
      </p>
      <div className="rounded-[10px] border border-[#E6E3F2] bg-[#F4F2FE] p-4">
        <div className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
          Redirect URL az Enable Banking appban
        </div>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <code className="min-w-0 break-all text-[13px] font-bold text-[#211D33]">
            {redirectUrl}
          </code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 w-full gap-[7px] sm:w-auto"
            onClick={() => void copyRedirectUrl()}
            aria-label="Redirect URL másolása"
          >
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
            {copied ? 'Másolva' : 'Másolás'}
          </Button>
        </div>
      </div>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13px] leading-snug text-[#211D33]">
        {(status && status.setupSteps.length > 0
          ? status.setupSteps
          : defaultSetupSteps(redirectUrl)
        ).map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="inline-flex items-start gap-1.5 text-[13px] font-bold leading-snug text-[#9A5F04]">
        <ShieldCheck size={15} className="mt-px shrink-0" aria-hidden />
        A privát kulcsot csak Fly.io secretként add meg — soha ne illeszd be ebbe az appba
        vagy chatbe.
      </p>
      {connectBlock(false)}
    </div>
  );

  const connectedBlock = connection ? (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="font-bold text-[#6E6A82]">Bank</dt>
          <dd className="break-words font-bold text-[#211D33]">{connection.aspspName}</dd>
        </div>
        <div>
          <dt className="font-bold text-[#6E6A82]">Banki egyenleg</dt>
          <dd className="whitespace-nowrap font-bold tabular-nums text-[#211D33]">
            {connection.bankBalance !== null
              ? formatCurrency(connection.bankBalance, connection.currency)
              : 'Még nincs lekérdezve'}
          </dd>
        </div>
        <div>
          <dt className="font-bold text-[#6E6A82]">Kézi egyenleg</dt>
          <dd className="whitespace-nowrap font-bold tabular-nums text-[#211D33]">
            {formatCurrency(effectiveManualBalance, connection.currency)}
          </dd>
        </div>
        <div>
          <dt className="font-bold text-[#6E6A82]">Különbség (banki − kézi)</dt>
          <dd
            className={classNames(
              'whitespace-nowrap font-bold tabular-nums',
              difference === null || difference === 0
                ? 'text-[#211D33]'
                : difference > 0
                  ? 'text-[#177A4C]'
                  : 'text-[#B42332]',
            )}
          >
            {difference === null
              ? '—'
              : difference === 0
                ? '0 Ft · egyezik'
                : signedMoney(difference, connection.currency)}
          </dd>
        </div>
        <div>
          <dt className="font-bold text-[#6E6A82]">Utolsó szinkron</dt>
          <dd className="whitespace-nowrap text-[#211D33]">{formatDateTime(connection.lastSyncedAt)}</dd>
        </div>
        <div>
          <dt className="font-bold text-[#6E6A82]">Hozzájárulás érvényes</dt>
          <dd className="whitespace-nowrap text-[#211D33]">
            {connection.consentValidUntil
              ? `${formatDate(connection.consentValidUntil)}-ig`
              : '—'}
          </dd>
        </div>
      </dl>

      {difference !== null && difference !== 0 ? (
        <p className="text-[13px] leading-snug text-[#6E6A82]">
          {difference > 0
            ? 'A bank többet mutat, mint a kézi egyenleg — például még rögzítetlen bevétel vagy visszautalás miatt.'
            : 'A kézi egyenleg magasabb, mint amit a bank mutat — például még rögzítetlen kiadás vagy zárolt összeg miatt.'}
        </p>
      ) : null}

      <p className="text-[13px] leading-snug text-[#211D33]">
        A költségvetés most a{' '}
        <b>{effective.source === 'bank' ? 'banki egyenleget' : 'kézi egyenleget'}</b>{' '}
        használja
        {connection.manualOverride
          ? ', mert a kézi egyenleg kapcsolója be van kapcsolva. A banki egyenleg csak tájékoztató.'
          : '.'}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
        <Button
          type="button"
          size="sm"
          className="min-h-11 w-full gap-[7px] sm:w-auto"
          disabled={readOnly || busy !== null}
          onClick={() =>
            void runStatusAction('sync', () => bankClient.syncNow(), 'Szinkron kész, az egyenleg frissült.')
          }
        >
          <RefreshCw
            size={14}
            aria-hidden
            className={busy === 'sync' ? 'animate-spin' : undefined}
          />
          {busy === 'sync' ? 'Szinkronizálás…' : 'Szinkronizálás most'}
        </Button>
        <MiniSwitch
          checked={connection.manualOverride}
          disabled={readOnly || busy !== null}
          label="Kézi egyenleg használata"
          title="Bekapcsolva a kézzel megadott egyenleg számít a költségvetésben, a banki csak tájékoztató."
          onChange={(enabled) =>
            void runStatusAction(
              'override',
              () => bankClient.setManualOverride(enabled),
              enabled
                ? 'Mostantól a kézi egyenleg számít.'
                : 'Mostantól a banki egyenleg számít.',
            )
          }
        />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-11 w-full gap-[7px] text-[#B42332] hover:bg-[#FDEBEC] sm:w-auto"
          disabled={readOnly || busy !== null}
          onClick={() => setDisconnectOpen(true)}
        >
          <Unlink size={14} aria-hidden />
          Kapcsolat bontása
        </Button>
      </div>
    </div>
  ) : null;

  const body = (
    <div className="flex flex-col gap-3">
      {readOnly ? (
        <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#6E6A82]">
          <Lock size={13} aria-hidden />
          Csak megtekintés — olvasó jogosultsággal a banki kapcsolat nem módosítható.
        </p>
      ) : null}

      {loading ? (
        <p className="text-[13px] text-[#6E6A82]" role="status">
          Banki szinkron állapotának betöltése…
        </p>
      ) : loadError ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <p className="inline-flex min-w-0 items-start gap-1.5 text-[13px] font-bold leading-snug text-[#B42332]">
            <AlertTriangle size={15} className="mt-px shrink-0" aria-hidden />
            {loadError} Az egyenleg addig kézzel megadott marad.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 w-full gap-[7px] sm:w-auto"
            onClick={() => void load()}
          >
            <RefreshCw size={14} aria-hidden /> Újrapróbálás
          </Button>
        </div>
      ) : status?.status === 'not_configured' ? (
        compact ? (
          <p className="text-[13px] leading-snug text-[#6E6A82]">
            A banki szinkron még nincs beállítva, az egyenleg kézzel megadott.{' '}
            <Link
              href="/settings?tab=bank"
              className="font-bold text-[#5748D6] underline-offset-2 hover:underline"
            >
              Beállítás lépései
            </Link>
          </p>
        ) : (
          setupBlock
        )
      ) : status?.status === 'disconnected' ? (
        <>
          <p className="text-[13px] leading-snug text-[#6E6A82]">
            Bank nincs összekötve, az egyenleg kézzel megadott. Összekapcsolás után
            a banki egyenleg automatikusan frissül, a kézi egyenleg bármikor felülírhatja.
          </p>
          {connectBlock(false)}
        </>
      ) : status?.status === 'expired' ? (
        <>
          <p className="inline-flex items-start gap-1.5 text-[13px] font-bold leading-snug text-[#B42332]">
            <AlertTriangle size={15} className="mt-px shrink-0" aria-hidden />
            A banki hozzájárulás lejárt
            {connection?.consentValidUntil
              ? ` (${formatDate(connection.consentValidUntil)})`
              : ''}
            , ezért az egyenleg újra kézzel megadott. Kapcsold össze újra a bankkal — ez
            félévente esedékes.
          </p>
          {connectBlock(true)}
        </>
      ) : status?.status === 'error' ? (
        <>
          <p className="inline-flex items-start gap-1.5 text-[13px] font-bold leading-snug text-[#B42332]">
            <AlertTriangle size={15} className="mt-px shrink-0" aria-hidden />
            A banki szinkron hibába ütközött. Az egyenleg addig kézzel megadott marad.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 w-full gap-[7px] sm:w-auto"
              disabled={readOnly || busy !== null}
              onClick={() =>
                void runStatusAction('sync', () => bankClient.syncNow(), 'Szinkron kész, az egyenleg frissült.')
              }
            >
              <RefreshCw size={14} aria-hidden /> Szinkron újrapróbálása
            </Button>
          </div>
          {connectBlock(true)}
        </>
      ) : status?.status === 'connected' ? (
        connectedBlock
      ) : null}

      {actionError ? (
        <p role="alert" className="text-[13px] font-bold leading-snug text-[#B42332]">
          {actionError}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#177A4C]">
          <Check size={14} aria-hidden /> {notice}
        </p>
      ) : null}

      <ConfirmModal
        isOpen={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        title="Banki kapcsolat bontása"
        message={connection ? `Biztosan bontod a(z) ${connection.aspspName} kapcsolatot? A hozzájárulás megszűnik, az egyenleg újra kézzel megadott lesz. A rögzített tételeid nem változnak, és bármikor újra összekapcsolhatod.` : 'Biztosan bontod a banki kapcsolatot? A hozzájárulás megszűnik, az egyenleg újra kézzel megadott lesz. A rögzített tételeid nem változnak, és bármikor újra összekapcsolhatod.'}
        confirmText="Kapcsolat bontása"
        type="danger"
        confirmLoading={busy === 'disconnect'}
        onConfirm={async () => {
          await runStatusAction(
            'disconnect',
            () => bankClient.disconnect(),
            'A banki kapcsolat bontva, az egyenleg újra kézzel megadott.',
          );
          setDisconnectOpen(false);
        }}
      />
    </div>
  );

  if (compact) {
    const urgent =
      loadError !== null || status?.status === 'expired' || status?.status === 'error';
    return (
      <div className="min-w-0">
        <button
          type="button"
          aria-expanded={mobileOpen || urgent}
          onClick={() => setMobileOpen((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-[13px] font-bold text-[#5748D6] sm:hidden"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Landmark size={15} aria-hidden className="shrink-0" />
            <span className="truncate">Banki szinkron részletei</span>
          </span>
          <ChevronDown
            size={16}
            aria-hidden
            className={classNames('shrink-0 transition-transform', (mobileOpen || urgent) && 'rotate-180')}
          />
        </button>
        <div className={classNames(!mobileOpen && !urgent && 'max-sm:hidden')}>{body}</div>
      </div>
    );
  }

  return (
    <SectionPanel
      title="Banki szinkron"
      description="A költségvetés aktuális egyenlege a csatlakoztatott bankszámláról frissülhet; a kézi egyenleg bármikor felülírhatja."
      icon={Landmark}
      badge={<BankStatusPill status={status} />}
    >
      {body}
    </SectionPanel>
  );
}
