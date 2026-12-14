'use client';

import classNames from 'classnames';
import { formatTransactionAmount } from '@/utils/money';
import { isDueOverdue } from '@/utils';
import { Button } from '@/components/ui/button';
import {
  DataTable,
  EmptyState,
  IconPod,
  SectionPanel,
  StatusPill,
  type DataTableColumn,
} from '@/components/design';
import { Calendar, CalendarClock, Check, ReceiptText, Wallet } from 'lucide-react';
import type { DashboardUnpaidItem } from '@/helpers/dashboard-types';

type Props = {
  unpaidItemsList: DashboardUnpaidItem[];
  todayStr: string;
  exchangeRates: Record<string, number>;
  handlePayItem: (item: DashboardUnpaidItem) => void | Promise<void>;
  isReader: boolean;
};

export function DashboardUnpaidSection({ unpaidItemsList, todayStr, exchangeRates, handlePayItem, isReader }: Props) {
  return (
    <div className="min-w-0">
      <SectionPanel
        title="Közelgő kifizetések"
        description={`${unpaidItemsList.length} tétel lejárt vagy esedékes a következő 3 napban`}
        icon={CalendarClock}
        tone="warning"
        action={
          unpaidItemsList.length > 0 ? (
            <StatusPill status="primary" dot>
              {unpaidItemsList.length} tétel
            </StatusPill>
          ) : null
        }
      >
        {unpaidItemsList.length === 0 ? (
          <EmptyState
            icon={Check}
            title="Minden rendezve"
            description="A következő napokban és múltban sincs rendezetlen fizetendő tétel."
          />
        ) : (
          <>
          {/* Mobile: stacked cards. Desktop table below; display:none keeps hidden controls unusable. */}
          <ul className="flex flex-col gap-1.5 md:hidden">
            {unpaidItemsList.map((item) => {
              const overdue = isDueOverdue(item, todayStr);
              const Icon = item.type === 'bill' ? ReceiptText : Wallet;
              const tone = overdue ? 'danger' : 'warning';
              return (
                <li
                  key={`${item.type}-${item.id}`}
                  className="rounded-[10px] border border-[#E6E3F2] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <IconPod icon={Icon} tone={tone} />
                      <div className="min-w-0">
                        <div className="break-words text-sm font-bold text-[#211D33]">{item.description}</div>
                        <div className="mt-0.5 text-xs text-[#6E6A82]">{item.category}</div>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-right text-sm font-bold tabular-nums text-[#211D33]">
                      {formatTransactionAmount(item.amount, item.currency, exchangeRates)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-col gap-2">
                    <span
                      className={classNames(
                        'inline-flex flex-wrap items-center gap-1.5 text-xs tabular-nums',
                        overdue ? 'font-bold text-[#DE3B4B]' : 'text-[#6E6A82]',
                      )}
                    >
                      <Calendar size={11} strokeWidth={2.2} />
                      {item.dueDate.replace(/-/g, '.')}
                      <StatusPill status={overdue ? 'danger' : 'warning'} dot>
                        {overdue ? 'Lejárt' : 'Függőben'}
                      </StatusPill>
                    </span>
                    {isReader ? null : (
                      <Button
                        variant="outline"
                        className="min-h-11 w-full gap-1.5 px-2.5 text-[#177A4C] hover:bg-[#E7F6EE] hover:text-[#177A4C]"
                        onClick={() => handlePayItem(item)}
                        aria-label={`Kifizetve jelölés: ${item.description}`}
                        title="Kifizetve"
                      >
                        <Check size={15} /> Kifizetve
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block">
          <DataTable
            columns={[
              {
                key: 'desc',
                header: 'Tétel',
                width: '40%',
                cell: (item) => {
                  const overdue = isDueOverdue(item, todayStr);
                  const Icon = item.type === 'bill' ? ReceiptText : Wallet;
                  const tone = overdue ? 'danger' : 'warning';
                  return (
                    <div className="flex items-center gap-3 min-w-0">
                      <IconPod icon={Icon} tone={tone} />
                      <div className="min-w-0">
                        <div className="break-words text-sm font-bold text-[#211D33]">{item.description}</div>
                        <div className="mt-0.5 text-xs text-[#6E6A82]">{item.category}</div>
                      </div>
                    </div>
                  );
                },
              },
              {
                key: 'due',
                header: 'Határidő',
                width: '22%',
                cell: (item) => {
                  const overdue = isDueOverdue(item, todayStr);
                  return (
                    <span
                      className={classNames(
                        'inline-flex flex-wrap items-center gap-1.5 text-xs tabular-nums',
                        overdue ? 'font-bold text-[#DE3B4B]' : 'text-[#6E6A82]',
                      )}
                    >
                      <Calendar size={11} strokeWidth={2.2} />
                      {item.dueDate.replace(/-/g, '.')}
                      <StatusPill status={overdue ? 'danger' : 'warning'} dot>
                        {overdue ? 'Lejárt' : 'Függőben'}
                      </StatusPill>
                    </span>
                  );
                },
              },
              {
                key: 'amount',
                header: 'Összeg',
                align: 'right',
                width: '24%',
                cell: (item) => (
                  <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#211D33]">
                    {formatTransactionAmount(item.amount, item.currency, exchangeRates)}
                  </span>
                ),
              },
              {
                key: 'action',
                header: '',
                align: 'right',
                width: '14%',
                cell: (item) =>
                  isReader ? null : (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handlePayItem(item)}
                    className="text-[#6E6A82] hover:bg-[#E7F6EE] hover:text-[#177A4C]"
                    aria-label={`Kifizetve jelölés: ${item.description}`}
                    title="Kifizetve"
                  >
                    <Check size={14} />
                  </Button>
                ),
              },
            ] as DataTableColumn<DashboardUnpaidItem>[]}
            data={unpaidItemsList}
            rowKey={(item) => `${item.type}-${item.id}`}
            minWidth="540px"
          />
          </div>
          </>
        )}
      </SectionPanel>
    </div>
  );
}
