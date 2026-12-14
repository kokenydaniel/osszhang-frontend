'use client';

import { AlertCircle, CalendarCheck, CheckCircle, Clock, History } from 'lucide-react';
import { StatusPill } from './StatusPill';

/**
 * Shared payment-status badge for the whole app (budget first consumer;
 * debts, insurance, utilities, savings adopt the same kinds/labels).
 * `label` overrides the default Hungarian text, e.g. a compact
 * "Kifizetve: dec. 3. · 3 nap késéssel" row label.
 */
export type StatusBadgeKind = 'paid' | 'late' | 'early' | 'on-time' | 'overdue' | 'pending';

const KIND_CONFIG: Record<
  StatusBadgeKind,
  { status: 'success' | 'danger' | 'warning' | 'info' | 'neutral'; label: string; Icon: typeof CheckCircle }
> = {
  paid: { status: 'success', label: 'Kifizetve', Icon: CheckCircle },
  late: { status: 'warning', label: 'Késéssel fizetve', Icon: History },
  early: { status: 'info', label: 'Korábban fizetve', Icon: CalendarCheck },
  'on-time': { status: 'success', label: 'Határidőre fizetve', Icon: CheckCircle },
  overdue: { status: 'danger', label: 'Lejárt', Icon: AlertCircle },
  pending: { status: 'warning', label: 'Függőben', Icon: Clock },
};

export function StatusBadge({
  kind,
  label,
  size = 'xs',
  className,
}: {
  kind: StatusBadgeKind;
  label?: string;
  size?: 'xs' | 'sm';
  className?: string;
}) {
  const config = KIND_CONFIG[kind];
  const Icon = config.Icon;
  return (
    <StatusPill status={config.status} size={size} className={className}>
      <Icon size={12} aria-hidden className="shrink-0" />
      <span className="min-w-0 truncate">{label ?? config.label}</span>
    </StatusPill>
  );
}
