'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import type { AnnualTaxRevenueResult } from '@/utils/business-tax-revenue';

type Props = {
  revenue: AnnualTaxRevenueResult;
  selectedYear: number;
};

export function BusinessTaxRevenueBreakdown({ revenue, selectedYear }: Props) {
  const [open, setOpen] = useState(false);
  const included = revenue.lines
    .filter((l) => l.included)
    .sort((a, b) => a.date.localeCompare(b.date) || a.orderId - b.orderId);

  return (
    <div className="border-t border-[#D9E2EF] pt-3 space-y-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 text-left text-sm font-bold text-[#13233B] transition-colors hover:text-[#125E9F] [&>span]:min-w-0 [&>span]:break-words"
      >
        <span>
          Számítás részletei ({included.length} tétel, {selectedYear})
        </span>
        <ChevronDown size={16} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
      </button>

      {open ? (
        <>
          {/* Mobile: one card per line — date/amount never squeeze the name. */}
          <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto overscroll-contain sm:hidden">
            {included.map((line) => (
              <li key={line.orderId} className="rounded-[10px] border border-[#D9E2EF] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <span className="min-w-0 break-words text-sm font-bold text-[#13233B]">{line.customerName}</span>
                  <span className="shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-[#13233B]">
                    {formatHUF(line.netAmount)}
                  </span>
                </div>
                <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#5A6B84]">
                  <span className="whitespace-nowrap tabular-nums">{formatDate(line.date)}</span>
                  <span className="min-w-0 break-all font-mono text-[0.65rem]">
                    {line.hasInvoice ? 'számla' : ''}{line.invoiceId ? ` ${line.invoiceId}` : line.hasInvoice ? '' : '—'}
                  </span>
                </p>
              </li>
            ))}
            <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-4 text-sm font-bold text-[#13233B]">
              <span>Összesen</span>
              <span className="whitespace-nowrap tabular-nums">{formatHUF(revenue.total)}</span>
            </li>
          </ul>
          <div className="hidden max-h-72 overflow-y-auto overscroll-contain rounded-[10px] border border-[#D9E2EF] bg-white sm:block">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[#E3EEF9]">
                <tr className="text-left text-[#5A6B84]">
                  <th className="px-2 py-2 font-medium">Dátum</th>
                  <th className="px-2 py-2 font-medium">Ügyfél</th>
                  <th className="px-2 py-2 font-medium">Bizonylat</th>
                  <th className="px-2 py-2 font-medium text-right">Összeg</th>
                </tr>
              </thead>
              <tbody>
                {included.map((line) => (
                  <tr key={line.orderId} className="border-t border-[#D9E2EF]">
                    <td className="px-2 py-1.5 tabular-nums whitespace-nowrap">{formatDate(line.date)}</td>
                    <td className="px-2 py-1.5 max-w-[8rem]" title={line.customerName}>
                      <span className="block truncate">{line.customerName}</span>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[0.65rem] max-w-[7rem] truncate" title={line.invoiceId ?? ''}>
                      {line.hasInvoice ? <span className="inline-flex items-center gap-0.5"><Check size={11} aria-hidden /> számla</span> : ''}
                      {line.invoiceId ? ` ${line.invoiceId}` : line.hasInvoice ? '' : '—'}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums font-medium">{formatHUF(line.netAmount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-[#D9E2EF] bg-[#E3EEF9]/60 font-semibold">
                <tr>
                  <td colSpan={3} className="px-2 py-2 text-right">Összesen</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{formatHUF(revenue.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      ) : null}

      {revenue.skippedCount > 0 && open ? (
        <p className="text-xs text-muted-foreground">
          Kihagyva: {revenue.skippedCount} rendelés (nincs „számla készült” és nincs érvényes számlasorszám).
        </p>
      ) : null}
    </div>
  );
}
