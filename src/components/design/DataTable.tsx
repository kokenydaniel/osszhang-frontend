'use client';

import classNames from 'classnames';
import { motion } from 'motion/react';
import React from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: string;
  className?: string;
  headerClassName?: string;
  sticky?: 'left' | 'right';
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string | number;
  onRowClick?: (row: T, index: number) => void;
  groupBy?: (row: T) => string;
  groupHeader?: (group: string, rows: T[]) => React.ReactNode;
  empty?: React.ReactNode;
  className?: string;
  minWidth?: string;
  rowClassName?: (row: T, index: number) => string;
  /** Optional full-width detail row under a row (e.g. sub-envelope accordion); return null for none. */
  renderExpandedRow?: (row: T, index: number) => React.ReactNode;
  dense?: boolean;
  /** Accessible name for the table. */
  ariaLabel?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  groupBy,
  groupHeader,
  empty,
  className,
  minWidth = '700px',
  rowClassName,
  renderExpandedRow,
  dense,
  ariaLabel,
}: DataTableProps<T>) {
  const alignClass = (a?: 'left' | 'right' | 'center') =>
    a === 'right' ? 'text-right tabular-nums' : a === 'center' ? 'text-center' : 'text-left';

  const stickyClass = (s?: 'left' | 'right') =>
    s === 'left' ? 'sticky left-0 bg-card z-[1]' : s === 'right' ? 'sticky right-0 bg-card z-[1]' : '';

  if (data.length === 0 && empty) {
    return <div className={classNames('rounded-[10px] border border-[#E6E3F2] bg-white overflow-hidden', className)}>{empty}</div>;
  }

  const groups: { name: string | null; rows: { row: T; idx: number }[] }[] = (() => {
    if (!groupBy) return [{ name: null, rows: data.map((row, idx) => ({ row, idx })) }];
    const map: Record<string, { row: T; idx: number }[]> = {};
    const order: string[] = [];
    data.forEach((row, idx) => {
      const g = groupBy(row);
      if (!map[g]) {
        map[g] = [];
        order.push(g);
      }
      map[g].push({ row, idx });
    });
    return order.map((name) => ({ name, rows: map[name] }));
  })();

  return (
    <div
      className={classNames(
        'rounded-[10px] border border-[#E6E3F2] bg-white overflow-hidden',
        className,
      )}
    >
      <div className="custom-scrollbar overflow-x-auto max-lg:overflow-x-visible">
        {/* On phones the table restacks into per-row cards (see globals.css
            .data-table--responsive) instead of scrolling sideways; the same
            DOM is reused, so interactive cells/ids are never duplicated. */}
        <table className="data-table data-table--responsive" style={{ minWidth }} aria-label={ariaLabel}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={classNames(alignClass(c.align), stickyClass(c.sticky), c.headerClassName)}
                  style={{ width: c.width }}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((grp, gi) => (
              <React.Fragment key={grp.name ?? `__nogrp-${gi}`}>
                {grp.name !== null && (
                  <tr className="bg-muted/60">
                    <td colSpan={columns.length} className="!py-2.5 !px-[22px] max-lg:!px-4 border-y border-[#E6E3F2]">
                      {groupHeader ? groupHeader(grp.name, grp.rows.map((r) => r.row)) : (
                        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] leading-snug text-[#5748D6]">
                          <span className="h-1 w-1 rounded-full bg-primary" />
                          {grp.name}
                        </span>
                      )}
                    </td>
                  </tr>
                )}
                {grp.rows.map(({ row, idx }) => {
                  const expandedRow = renderExpandedRow?.(row, idx);
                  return (
                  <React.Fragment key={rowKey(row, idx)}>
                  <motion.tr
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: Math.min(idx * 0.015, 0.2), ease: [0.22, 1, 0.36, 1] }}
                    onClick={onRowClick ? () => onRowClick(row, idx) : undefined}
                    className={classNames(
                      onRowClick && 'cursor-pointer',
                      dense && '[&>td]:!py-2',
                      rowClassName?.(row, idx),
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        data-label={
                          typeof c.header === 'string' && c.header.trim() ? c.header : undefined
                        }
                        className={classNames(alignClass(c.align), stickyClass(c.sticky), c.className)}
                        style={{ width: c.width }}
                      >
                        {c.cell(row, idx)}
                      </td>
                    ))}
                  </motion.tr>
                  {expandedRow ? (
                    <tr className="data-table-expanded-row">
                      <td colSpan={columns.length} className="!px-[22px] !py-3 max-lg:!px-4">
                        {expandedRow}
                      </td>
                    </tr>
                  ) : null}
                  </React.Fragment>
                  );
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
