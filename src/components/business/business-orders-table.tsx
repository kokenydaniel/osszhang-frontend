'use client';

import { useMemo, useState } from 'react';
import classNames from 'classnames';
import { formatHUF, formatDate } from '@/utils';
import { BusinessOrder } from '@/types';
import { Button } from '@/components/ui/button';
import { EmptyState, EntityCell, RowActions } from '@/components/design';
import { OptionsSelect } from '@/components/ui/OptionsSelect';
import { resolveOrderStatusTone, type OrderStatusTone } from '@/settings/business';
import {
  businessCalculations,
  type OrderPaymentFilter,
} from '@/calculations/business';
import {
  ShoppingBag,
  Plus,
  FileText,
  Calendar,
  CheckCircle,
  Clock,
  CreditCard,
  MapPin,
  Pause,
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


const PILL_TONES: Record<OrderStatusTone, { pill: string; dot: string }> = {
  success: { pill: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  danger: { pill: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  warning: { pill: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  info: { pill: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  primary: { pill: 'bg-primary/10 text-primary', dot: 'bg-primary' },
  neutral: { pill: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
};

/** StatusPill look, but wraps instead of forcing horizontal scroll. */
function WrappingPill({
  tone,
  children,
}: {
  tone: OrderStatusTone;
  children: React.ReactNode;
}) {
  const styles = PILL_TONES[tone];
  return (
    <span
      className={classNames(
        'inline-flex max-w-full items-center gap-1 break-words rounded-full px-[9px] py-[2px] text-xs font-bold',
        styles.pill,
      )}
    >
      <span className={classNames('h-1.5 w-1.5 shrink-0 rounded-full', styles.dot)} aria-hidden />
      {children}
    </span>
  );
}

/**
 * Payment pill, separate from the workflow status: paidDate/state say
 * whether the money arrived, orderStatus says where fulfilment stands.
 */
function PaymentPill({ order }: { order: BusinessOrder }) {
  const kind = businessCalculations.orderPaymentKind(order);
  if (kind === 'paid') {
    return (
      <WrappingPill tone="success">
        <CheckCircle size={10} strokeWidth={2.4} aria-hidden className="shrink-0" />
        Fizetve{order.paidDate ? ` · ${formatDate(order.paidDate)}` : ' · dátum nélkül'}
      </WrappingPill>
    );
  }
  if (kind === 'parked') {
    return (
      <WrappingPill tone="neutral">
        <Pause size={10} strokeWidth={2.4} aria-hidden className="shrink-0" /> Parkolva · fizetésre vár
      </WrappingPill>
    );
  }
  return (
    <WrappingPill tone="warning">
      <Clock size={10} strokeWidth={2.4} aria-hidden className="shrink-0" /> Fizetésre vár
    </WrappingPill>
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
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Szűrés fizetés szerint">
          <span className="w-16 shrink-0 text-xs font-extrabold uppercase tracking-wide text-[#6E6A82]">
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
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Szűrés folyamat szerint">
          <span className="w-16 shrink-0 text-xs font-extrabold uppercase tracking-wide text-[#6E6A82]">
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
        <p className="text-xs text-[#6E6A82]" aria-live="polite">
          {visibleOrders.length} / {filteredOrders.length} rendelés · legújabb elöl
        </p>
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
        <ul className="grid min-w-0 gap-2 2xl:grid-cols-2" aria-label="Rendelések, legújabb elöl">
          {visibleOrders.map((order) => {
            const visual = channelVisual(order.channel);
            const workflowLabel = businessCalculations.orderWorkflowStatus(order, fallbackStatus);
            const workflowTone = resolveOrderStatusTone(bizOptions, workflowLabel);
            return (
              <li
                key={order.id}
                className="min-w-0 rounded-[10px] border border-[#E6E3F2] bg-white p-4"
              >
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <EntityCell
                    icon={visual.icon}
                    tone={visual.tone}
                    title={order.customerName}
                    wrap
                    className="min-w-[min(100%,12rem)] flex-1"
                  />
                  <span className="ml-auto shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums text-[#211D33]">
                    {formatHUF(order.amount)}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[#6E6A82]">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
                    <Calendar size={12} strokeWidth={2.2} aria-hidden /> {formatDate(order.date)}
                  </span>
                  {order.shopifyOrderNumber ? (
                    <span className="min-w-0 break-all font-mono">{order.shopifyOrderNumber}</span>
                  ) : null}
                  <span className="inline-flex max-w-full items-center break-words rounded-full bg-[#EFEDFD] px-[9px] py-[2px] text-xs font-bold text-[#5748D6]">
                    {order.channel}
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <CreditCard size={12} strokeWidth={2.2} aria-hidden className="shrink-0" />
                    <span className="min-w-0 break-words">
                      <span className="font-medium text-[#211D33]">{order.paymentMethod}</span>
                      {order.provider ? <> · {order.provider}</> : null}
                    </span>
                  </span>
                  {order.invoiceId ? (
                    <span className="inline-flex max-w-full items-center gap-1 break-all rounded-full bg-[#E7F6EE] px-[9px] py-[2px] text-xs font-bold text-[#177A4C]">
                      <FileText size={10} strokeWidth={2.2} aria-hidden className="shrink-0" />
                      {order.invoiceId}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <FileText size={12} strokeWidth={2.2} aria-hidden />
                      {order.hasInvoice ? 'Van számla' : 'Nincs számla'}
                    </span>
                  )}
                  {order.destination ? (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <MapPin size={12} strokeWidth={2.2} aria-hidden className="shrink-0" />
                      <span className="min-w-0 break-words">{order.destination}</span>
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E6E3F2] pt-3">
                  <PaymentPill order={order} />
                  {isReader ? (
                    <WrappingPill tone={workflowTone}>Folyamat: {workflowLabel}</WrappingPill>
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
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
