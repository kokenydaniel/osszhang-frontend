'use client';

import { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { formatHUF, formatDate } from '@/utils';
import { BusinessOrder } from '@/types';
import { Button } from '@/components/ui/button';
import { EmptyState, IconPod, RowActions, StatusPill } from '@/components/design';
import { OptionsSelect } from '@/components/ui/OptionsSelect';
import { resolveOrderStatusTone } from '@/settings/business';
import {
  businessCalculations,
  type OrderPaymentFilter,
} from '@/calculations/business';
import {
  ShoppingBag,
  Plus,
  FileText,
  CheckCircle,
  ClipboardList,
  Clock,
  CreditCard,
  MapPin,
  Pause,
  ChevronDown,
} from 'lucide-react';
import { channelVisual } from './business-channel-visual';
import type { useConfirmDelete } from '@/hooks/useConfirmDelete';
import type { BusinessSettings } from '@/settings/business';

export type BusinessOrdersTableProps = {
  filteredOrders: BusinessOrder[];
  openForm: (order?: BusinessOrder) => void;
  deleteOrder: (id: number) => void | Promise<void>;
  updateOrderStatus: (id: number, orderStatus: string) => void | Promise<void>;
  requestDelete: ReturnType<typeof useConfirmDelete>['requestDelete'];
  isReader: boolean;
  bizOptions: BusinessSettings;
};

const PAYMENT_FILTERS: Array<{ value: OrderPaymentFilter; label: string }> = [
  { value: 'all', label: 'Összes' },
  { value: 'paid', label: 'Fizetve' },
  { value: 'pending', label: 'Fizetésre vár' },
];

/** Session key for the orders the user explicitly expanded. */
const OPEN_ORDERS_KEY = 'osszhang:business-orders-open-v1';

/**
 * Payment pill, separate from the workflow status: paidDate/state say
 * whether the money arrived, orderStatus says where fulfilment stands.
 * `compact` is the summary-row label; the full form (with the paid
 * date) shows in the expanded details.
 */
function PaymentPill({
  order,
  compact = false,
  className,
}: {
  order: BusinessOrder;
  compact?: boolean;
  className?: string;
}) {
  const kind = businessCalculations.orderPaymentKind(order);
  if (kind === 'paid') {
    return (
      <StatusPill status="success" className={className}>
        <CheckCircle aria-hidden />
        {compact
          ? 'Fizetve'
          : `Fizetve${order.paidDate ? ` · ${formatDate(order.paidDate)}` : ' · dátum nélkül'}`}
      </StatusPill>
    );
  }
  if (kind === 'parked') {
    return (
      <StatusPill status="neutral" className={className}>
        <Pause aria-hidden />
        {compact ? 'Parkolva' : 'Parkolva · fizetésre vár'}
      </StatusPill>
    );
  }
  return (
    <StatusPill status="warning" className={className}>
      <Clock aria-hidden />
      Fizetésre vár
    </StatusPill>
  );
}

function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={classNames(
        'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 sm:min-h-0',
        count === 0 && !active && 'max-sm:hidden',
        active
          ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
          : 'border-[#E6E3F2] bg-white text-[#211D33] hover:bg-[#F4F2FE]',
      )}
    >
      <span className="min-w-0 break-words text-left">{label}</span>
      <span
        className={classNames(
          'shrink-0 rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums',
          active ? 'bg-white/25 text-white' : 'bg-[#EFEDFD] text-[#5748D6]',
        )}
      >
        {count}
      </span>
    </button>
  );
}

/** One labelled field in the expanded order details. */
function DetailField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-bold uppercase tracking-wide text-[#6E6A82]">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-[13px] font-medium text-[#211D33]">
        {children}
      </dd>
    </div>
  );
}

export function BusinessOrdersTable({
  filteredOrders,
  openForm,
  deleteOrder,
  updateOrderStatus,
  requestDelete,
  isReader,
  bizOptions,
}: BusinessOrdersTableProps) {
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<OrderPaymentFilter>('all');
  const [workflowFilter, setWorkflowFilter] = useState<string | null>(null);
  // Orders start collapsed to a compact summary row; explicit opens are
  // remembered for the browser session.
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(OPEN_ORDERS_KEY);
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOpenIds(new Set(JSON.parse(raw) as number[]));
      }
    } catch {
      // Session storage unavailable (private mode): stay collapsed.
    }
  }, []);

  const toggleOrder = (id: number) => {
    const next = new Set(openIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenIds(next);
    try {
      window.sessionStorage.setItem(OPEN_ORDERS_KEY, JSON.stringify([...next]));
    } catch {
      // Non-fatal: the row still toggles for this render.
    }
  };

  const fallbackStatus = bizOptions.order_statuses[0] || 'Függőben';
  const filter = useMemo(
    () => ({ payment: paymentFilter, workflow: workflowFilter, fallbackStatus }),
    [paymentFilter, workflowFilter, fallbackStatus],
  );
  const counts = useMemo(
    () =>
      businessCalculations.orderStatusFilterCounts(
        filteredOrders,
        bizOptions.order_statuses,
        filter,
      ),
    [filteredOrders, bizOptions.order_statuses, filter],
  );
  const visibleOrders = useMemo(
    () => businessCalculations.filterOrdersByStatus(filteredOrders, filter),
    [filteredOrders, filter],
  );

  const handleStatusChange = async (order: BusinessOrder, orderStatus: string) => {
    const current = businessCalculations.orderWorkflowStatus(order, fallbackStatus);
    if (current === orderStatus) return;
    setUpdatingId(order.id);
    try {
      await updateOrderStatus(order.id, orderStatus);
    } finally {
      setUpdatingId(null);
    }
  };

  if (filteredOrders.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Nincsenek rendelések"
        description="Még nincs rögzített rendelés ebben a hónapban."
        action={
          isReader ? undefined : (
          <Button size="sm" onClick={() => openForm()}>
            <Plus size={13} /> Új rendelés
          </Button>
        )
        }
      />
    );
  }

  return (
    <div className="min-w-0">
      {/* Státuszszűrők darabszámmal: fizetés és folyamat külön sorban,
          a chipek tördelnek, vízszintes görgetés nincs. */}
      <div className="mb-3 space-y-2 max-sm:flex max-sm:items-center max-sm:gap-1.5 max-sm:-mx-3.5 max-sm:mb-2 max-sm:space-y-0 max-sm:overflow-x-auto max-sm:px-3.5 max-sm:pb-1">
        <div className="flex flex-wrap items-center gap-1.5 max-sm:flex-nowrap" role="group" aria-label="Szűrés fizetés szerint">
          <span className="w-16 shrink-0 text-xs font-extrabold uppercase tracking-wide text-[#6E6A82] max-sm:hidden">
            Fizetés
          </span>
          {PAYMENT_FILTERS.map((option) => (
            <FilterChip
              key={option.value}
              label={option.label}
              count={counts.payment[option.value]}
              active={paymentFilter === option.value}
              onClick={() => setPaymentFilter(option.value)}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 max-sm:flex-nowrap" role="group" aria-label="Szűrés folyamat szerint">
          <span className="w-16 shrink-0 text-xs font-extrabold uppercase tracking-wide text-[#6E6A82] max-sm:hidden">
            Folyamat
          </span>
          <FilterChip
            label="Összes"
            count={counts.workflow.reduce((sum, entry) => sum + entry.count, 0)}
            active={workflowFilter === null}
            onClick={() => setWorkflowFilter(null)}
          />
          {counts.workflow.map((entry) => (
            <FilterChip
              key={entry.status}
              label={entry.status}
              count={entry.count}
              active={workflowFilter === entry.status}
              onClick={() => setWorkflowFilter(entry.status)}
            />
          ))}
        </div>
        {visibleOrders.length !== filteredOrders.length ? (
          <p className="text-xs text-[#6E6A82] max-sm:shrink-0 max-sm:whitespace-nowrap" aria-live="polite">
            {visibleOrders.length} / {filteredOrders.length} rendelés · legújabb elöl
          </p>
        ) : null}
      </div>

      {visibleOrders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Nincs ilyen státuszú rendelés"
          description="A kiválasztott fizetési és folyamat-státusszal ebben a hónapban nincs rendelés."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setPaymentFilter('all');
                setWorkflowFilter(null);
              }}
            >
              Szűrők törlése
            </Button>
          }
        />
      ) : (
        <ul className="flex min-w-0 flex-col gap-2 max-sm:gap-0" aria-label="Rendelések, legújabb elöl">
          {visibleOrders.map((order) => {
            const visual = channelVisual(order.channel);
            const ChannelIcon = visual.icon;
            const workflowLabel = businessCalculations.orderWorkflowStatus(order, fallbackStatus);
            const workflowTone = resolveOrderStatusTone(bizOptions, workflowLabel);
            const open = openIds.has(order.id);
            const detailsId = `business-order-details-${order.id}`;
            return (
              <li
                key={order.id}
                className="@container min-w-0 overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0 max-sm:last:border-b-0"
              >
                {/* Compact row (64px mobile): name + amount, thin meta
                    line (date · workflow · channel); payment pill only
                    for unpaid/parked on mobile. Tap expands details. */}
                <button
                  type="button"
                  onClick={() => toggleOrder(order.id)}
                  aria-expanded={open}
                  aria-controls={detailsId}
                  className="flex min-h-[64px] w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F4F2FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/35 max-sm:px-0 sm:min-h-11 sm:px-4 sm:py-2.5"
                >
                  <IconPod icon={visual.icon} tone={visual.tone} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold leading-tight text-[#211D33]">
                      {order.customerName}
                    </span>
                    <span className="mt-0.5 block truncate text-xs leading-tight text-[#6E6A82]">
                      {formatDate(order.date)} · {workflowLabel}
                      {order.channel ? ` · ${order.channel}` : ''}
                    </span>
                  </span>
                  <span
                    className={
                      businessCalculations.orderPaymentKind(order) === 'paid'
                        ? 'shrink-0 max-sm:hidden'
                        : 'shrink-0'
                    }
                  >
                    <PaymentPill order={order} compact />
                  </span>
                  <span className="shrink-0 max-sm:hidden">
                    <StatusPill status={workflowTone} className="max-w-[14rem]">
                      <ClipboardList aria-hidden />
                      {workflowLabel}
                    </StatusPill>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[15px] font-extrabold tabular-nums text-[#211D33]">
                    {formatHUF(order.amount)}
                  </span>
                  <ChevronDown
                    size={18}
                    aria-hidden
                    className={classNames('shrink-0 text-[#6E6A82] transition-transform', open && 'rotate-180')}
                  />
                </button>

                {open ? (
                  <div
                    id={detailsId}
                    className="min-w-0 border-t border-[#E6E3F2] px-3 py-3 max-sm:px-0 sm:px-4"
                  >
                    <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-2.5 min-[420px]:grid-cols-2">
                      <DetailField label="Vevő">{order.customerName || '—'}</DetailField>
                      <DetailField label="Dátum">
                        <span className="tabular-nums">{formatDate(order.date)}</span>
                      </DetailField>
                      <DetailField label="Csatorna">
                        <StatusPill status="primary" className="max-w-full">
                          <ChannelIcon aria-hidden />
                          {order.channel}
                        </StatusPill>
                      </DetailField>
                      <DetailField label="Fizetési mód">
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <CreditCard size={12} strokeWidth={2.2} aria-hidden className="shrink-0" />
                          <span className="min-w-0 break-words">
                            {order.paymentMethod}
                            {order.provider ? <> · {order.provider}</> : null}
                          </span>
                        </span>
                      </DetailField>
                      <DetailField label="Fizetés">
                        <PaymentPill order={order} className="max-w-full" />
                      </DetailField>
                      <DetailField label="Számla">
                        {order.invoiceId ? (
                          <StatusPill status="success" className="max-w-full">
                            <FileText aria-hidden />
                            {order.invoiceId}
                          </StatusPill>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <FileText size={12} strokeWidth={2.2} aria-hidden className="shrink-0" />
                            {order.hasInvoice ? 'Van számla' : 'Nincs számla'}
                          </span>
                        )}
                      </DetailField>
                      {order.destination ? (
                        <DetailField label="Helyszín">
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <MapPin size={12} strokeWidth={2.2} aria-hidden className="shrink-0" />
                            <span className="min-w-0 break-words">{order.destination}</span>
                          </span>
                        </DetailField>
                      ) : null}
                      {order.shopifyOrderNumber ? (
                        <DetailField label="Shopify rendelés">
                          <span className="break-all font-mono">{order.shopifyOrderNumber}</span>
                        </DetailField>
                      ) : null}
                    </dl>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E6E3F2] pt-3">
                      {isReader ? (
                        <StatusPill status={workflowTone} className="min-w-0 max-w-full">
                          <ClipboardList aria-hidden />
                          {`Folyamat: ${workflowLabel}`}
                        </StatusPill>
                      ) : (
                        <label className="flex min-w-[min(100%,11rem)] max-w-full flex-1 items-center gap-2 sm:flex-none">
                          <span className="shrink-0 text-xs font-bold text-[#6E6A82]">Folyamat</span>
                          <OptionsSelect
                            value={workflowLabel}
                            onChange={(status) => void handleStatusChange(order, status)}
                            options={bizOptions.order_statuses}
                            tone={workflowTone}
                            wrapperClassName="min-w-0 flex-1 sm:w-44 sm:flex-none"
                            className="h-11 text-xs sm:h-8"
                            disabled={updatingId === order.id}
                          />
                        </label>
                      )}
                      {!isReader ? (
                        <div className="ml-auto shrink-0">
                          <RowActions
                            onEdit={() => openForm(order)}
                            onDelete={() =>
                              requestDelete({
                                title: 'Rendelés törlése',
                                message: `Biztosan törlöd a „${order.customerName || 'névtelen'}" rendelést? Ez a művelet nem vonható vissza.`,
                                onConfirm: () => deleteOrder(order.id),
                              })
                            }
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
