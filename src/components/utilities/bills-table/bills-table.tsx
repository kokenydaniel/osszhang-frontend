'use client';

import React from 'react';

import { formatDate, formatHUF, today, hasSettlementDate } from '@/utils';
import { HELP } from '@/config/help';
import { utilitiesCalculations } from '@/calculations/utilities';
import { utilitiesClient } from '@/lib/api-client';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { StatusCodes } from '@/types/api';
import { ClickableSelect } from '@/components/ui/clickable-select';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { BillRowActions } from './bill-row-actions';
import {
  DataTable,
  SectionPanel,
  StatusPill,
  StatusToggleButton,
  EmptyState,
  EntityCell,
  DueDateCell,
  type DataTableColumn,
} from '@/components/design';
import {
  CheckCircle,
  Clock,
  Receipt,
  Users,
  User,
  XCircle,
} from 'lucide-react';
import type { UtilityBill, UtilitySplitRule } from '@/types';
import type { UtilitySplitLabels } from '@/calculations/utilities';
import { utilityVisual } from '../utility-visual';

interface BillsTableProps {
  sortedBills: UtilityBill[];
  filteredBills: UtilityBill[];
  selectedMonth: number;
  selectedYear: number;
  utilitySplitEnabled: boolean;
  utilityLabels: UtilitySplitLabels;
  isReader: boolean;
  onEditBill: (bill: UtilityBill) => void;
  onRefresh: () => void;
}

function getRuleBadge(rule: UtilitySplitRule, utilityLabels: UtilitySplitLabels) {
  if (rule === 'shared') {
    return (
      <StatusPill status="info" size="xs">
        <Users size={9} strokeWidth={2.4} /> Közös 50/50
      </StatusPill>
    );
  }
  return (
    <StatusPill status="neutral" size="xs">
      <User size={9} strokeWidth={2.4} /> {utilitiesCalculations.privateRuleOwnerLabel(rule, utilityLabels)}
    </StatusPill>
  );
}

function billStatusPill(
  bill: UtilityBill,
  utilitySplitEnabled: boolean,
  isOverdue: boolean,
) {
  if (!utilitiesCalculations.isBillUnsettled(bill, utilitySplitEnabled)) {
    return (
      <StatusPill status="success" size="xs" dot>
        Kifizetve{bill.paidDate ? ` · ${formatDate(bill.paidDate)}` : ''}
      </StatusPill>
    );
  }
  if (isOverdue) {
    return (
      <StatusPill status="danger" size="xs" dot>
        Lejárt
      </StatusPill>
    );
  }
  return (
    <StatusPill status="warning" size="xs" dot>
      Függőben
    </StatusPill>
  );
}

export function UtilitiesBillsTable({
  sortedBills,
  filteredBills,
  selectedMonth,
  selectedYear,
  utilitySplitEnabled,
  utilityLabels,
  isReader,
  onEditBill,
  onRefresh,
}: BillsTableProps) {
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const todayStr = today();
  const { householdPayerLabel, partnerPayerLabel } = utilityLabels;

  const billOverdue = (row: UtilityBill) =>
    utilitiesCalculations.isBillOverdue(row, { splitEnabled: utilitySplitEnabled, today: todayStr });

  const columns: DataTableColumn<UtilityBill>[] = [
    {
      key: 'type',
      header: 'Tétel',
      width: '40%',
      cell: (row) => {
        const visual = utilityVisual(row.type);
        return (
          <EntityCell
            icon={visual.icon}
            tone={visual.tone}
            title={row.type}
            subtitle={
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {billStatusPill(row, utilitySplitEnabled, billOverdue(row))}
                {utilitySplitEnabled ? getRuleBadge(row.splitRule, utilityLabels) : null}
              </span>
            }
          />
        );
      },
    },
    {
      key: 'dueDate',
      header: 'Határidő',
      width: '14%',
      cell: (row) => <DueDateCell date={row.dueDate} today={todayStr} overdue={billOverdue(row)} />,
    },
    {
      key: 'amount',
      header: 'Összeg',
      align: 'right',
      width: '14%',
      cell: (row) => (
        <span className="font-semibold tabular-nums text-foreground text-[0.95rem]">{formatHUF(row.total)}</span>
      ),
    },
    {
      key: 'status',
      header: (
        <span className="inline-flex items-center justify-center gap-1 w-full">
          <span>{utilitySplitEnabled ? 'Fizette' : 'Státusz'}</span>
          <InfoTooltip
            content={utilitySplitEnabled ? HELP.utilities.payerSelect : HELP.utilities.statusToggle}
            side="top"
            label={utilitySplitEnabled ? 'Fizette – kattintható' : 'Státusz – kattintható'}
          />
        </span>
      ),
      align: 'center',
      width: '18%',
      cell: (row) => (
        <BillStatusCell
          bill={row}
          utilitySplitEnabled={utilitySplitEnabled}
          isReader={isReader}
          todayStr={todayStr}
          householdPayerLabel={householdPayerLabel}
          partnerPayerLabel={partnerPayerLabel}
          utilityLabels={utilityLabels}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '14%',
      cell: (row) =>
        !isReader ? (
          <BillRowActions
            bill={row}
            onEdit={onEditBill}
            onDeleted={onRefresh}
            requestDelete={requestDelete}
          />
        ) : null,
    },
  ];

  const overdueCount = sortedBills.filter((bill) => billOverdue(bill)).length;

  return (
    <SectionPanel
      title={`Számlák · ${selectedYear}. ${String(selectedMonth).padStart(2, '0')}.`}
      description={`${filteredBills.length} rögzített tétel · határidő szerinti sorrendben`}
      icon={Receipt}
      badge={
        overdueCount > 0 ? (
          <StatusPill status="danger" dot>
            {overdueCount} lejárt
          </StatusPill>
        ) : filteredBills.length > 0 ? (
          <StatusPill status="primary">{filteredBills.length} tétel</StatusPill>
        ) : undefined
      }
    >
      {sortedBills.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Nincsenek rögzített tételek"
          description="Másold az előző hónapot, töltsd ki sablonból, vagy rögzíts kézzel."
        />
      ) : (
        <>
          {/* Mobil: egymás alá rendezett kártyák, vízszintes görgetés nélkül.
              A rejtett változat display:none, így nem fókuszálható és nem
              érhető el képernyőolvasóval sem; duplikált id nincs bennük. */}
          <ul className="flex flex-col gap-2 lg:hidden">
            {sortedBills.map((bill) => {
              const visual = utilityVisual(bill.type);
              return (
              <li
                key={bill.id}
                className="rounded-[10px] border border-[#E6E3F2] bg-white px-3.5 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <EntityCell
                    icon={visual.icon}
                    tone={visual.tone}
                    title={bill.type}
                    wrap
                    className="min-w-0 flex-1"
                  />
                  <span className="shrink-0 text-base font-extrabold tabular-nums text-[#211D33]">
                    {formatHUF(bill.total)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    Határidő
                    <DueDateCell date={bill.dueDate} today={todayStr} overdue={billOverdue(bill)} />
                  </span>
                  {billStatusPill(bill, utilitySplitEnabled, billOverdue(bill))}
                  {utilitySplitEnabled ? getRuleBadge(bill.splitRule, utilityLabels) : null}
                </div>
                {/* Egysoros műveletsáv: státusz balra, szerkesztés/törlés jobbra. */}
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <BillStatusCell
                    bill={bill}
                    utilitySplitEnabled={utilitySplitEnabled}
                    isReader={isReader}
                    todayStr={todayStr}
                    householdPayerLabel={householdPayerLabel}
                    partnerPayerLabel={partnerPayerLabel}
                    utilityLabels={utilityLabels}
                    touchTarget
                  />
                  {!isReader ? (
                    <div className="ml-auto">
                      <BillRowActions
                        bill={bill}
                        onEdit={onEditBill}
                        onDeleted={onRefresh}
                        requestDelete={requestDelete}
                        variant="labelled"
                      />
                    </div>
                  ) : null}
                </div>
              </li>
              );
            })}
          </ul>
          <div className="hidden lg:block">
            <DataTable columns={columns} data={sortedBills} rowKey={(row) => row.id} />
          </div>
        </>
      )}
      <ConfirmDeleteModal />
    </SectionPanel>
  );
}

interface BillStatusCellProps {
  bill: UtilityBill;
  utilitySplitEnabled: boolean;
  isReader: boolean;
  todayStr: string;
  householdPayerLabel: string;
  partnerPayerLabel: string;
  utilityLabels: UtilitySplitLabels;
  /** Mobil kártyán legalább 44px magas érintőfelület. */
  touchTarget?: boolean;
}

function BillStatusCell({
  bill,
  utilitySplitEnabled,
  isReader,
  todayStr,
  householdPayerLabel,
  partnerPayerLabel,
  utilityLabels,
  touchTarget = false,
}: BillStatusCellProps) {
  const patchBill = useUtilitiesStore((s) => s.patchBill);
  const [pending, setPending] = React.useState(false);

  const handleUpdate = async (payload: Record<string, unknown>) => {
    const previous = bill;
    const optimistic = { ...bill, ...payload } as UtilityBill;
    patchBill(bill.id, optimistic);
    setPending(true);
    try {
      const res = await utilitiesClient.update(bill.id, payload);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
      patchBill(bill.id, res[1]);
    } catch (error) {
      patchBill(bill.id, previous);
      console.error('[BillStatusCell] update failed', error);
    } finally {
      setPending(false);
    }
  };

  const isOverdue = utilitiesCalculations.isBillOverdue(bill, { splitEnabled: utilitySplitEnabled, today: todayStr });

  if (utilitySplitEnabled) {
    return (
      <ClickableSelect
        value={bill.paidBy || 'Fizetendő'}
        tone={bill.paidBy ? 'success' : 'warning'}
        className={touchTarget ? 'min-h-11 px-3 [&>select]:min-h-11 [&>select]:text-sm' : undefined}
        title={
          bill.paidBy
            ? `${bill.type}: ${utilitiesCalculations.payerSideLabel(bill.paidBy, utilityLabels)} fizette – koppints a módosításhoz`
            : `${bill.type}: ki fizette? Válassz a legördülőből`
        }
        disabled={isReader || pending}
        onChange={(val) => {
          if (val === 'Fizetendő') void handleUpdate({ paidBy: null, paidDate: null });
          else void handleUpdate({ paidBy: val, paidDate: today() });
        }}
        options={[
          { value: 'Fizetendő', label: 'Függőben' },
          { value: 'Mi', label: householdPayerLabel },
          { value: 'Ildi', label: partnerPayerLabel },
        ]}
      />
    );
  }

  const toggle = (
    <StatusToggleButton
      status={hasSettlementDate(bill.paidDate) ? 'success' : isOverdue ? 'danger' : 'warning'}
      title={
        hasSettlementDate(bill.paidDate)
          ? `${bill.type}: kifizetve – koppints a visszaállításhoz`
          : isOverdue
            ? `${bill.type}: lejárt – koppints, ha kifizetted`
            : `${bill.type}: várakozik – koppints, ha kifizetted`
      }
      pending={pending}
      onClick={() =>
        void handleUpdate({
          paidDate: hasSettlementDate(bill.paidDate) ? null : today(),
        })
      }
    >
      {hasSettlementDate(bill.paidDate) ? (
        <>
          <CheckCircle size={9} /> Kifizetve
        </>
      ) : isOverdue ? (
        <>
          <XCircle size={9} /> Lejárt
        </>
      ) : (
        <>
          <Clock size={9} /> Függőben
        </>
      )}
    </StatusToggleButton>
  );

  return touchTarget ? (
    <span className="inline-flex [&>button]:min-h-11 [&>button]:px-2.5">{toggle}</span>
  ) : (
    toggle
  );
}
