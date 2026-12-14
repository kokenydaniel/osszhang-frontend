'use client';

import { useMemo, useState } from 'react';
import { MessageSquareWarning } from 'lucide-react';
import {
  PageHeader,
  DataTable,
  EmptyState,
  InsightBanner,
  StatusPill,
  type DataTableColumn,
} from '@/components/design';
import { FeedbackReportDetailModal } from '@/components/feedback/feedback-report-detail-modal';
import { useAdminFeedbackReportsPageData } from '@/hooks/useAdminFeedbackReportsPageData';
import { useNotificationStore } from '@/stores/useNotificationStore';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_LABELS,
  feedbackCategoryLabel,
  type FeedbackCategory,
  type FeedbackStatus,
} from '@/config/feedback';
import type { FeedbackReport } from '@/types/feedback';
import { formatBytes } from '@/utils/format-bytes';
import { formatDisplayName } from '@/utils/person-name';
import { NativeSelect } from '@/components/ui/native-select';

export function FeedbackReportsPage() {
  const { addNotification } = useNotificationStore();
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | 'all'>('new');
  const [categoryFilter, setCategoryFilter] = useState<FeedbackCategory | 'all'>('all');
  const [modalReport, setModalReport] = useState<FeedbackReport | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const { rows, attentionCount, loading, refreshing, refresh, updateStatus, loadDetail, sendReply } =
    useAdminFeedbackReportsPageData(statusFilter, categoryFilter);

  const attentionInList = useMemo(
    () => rows.filter((r) => r.needsAdminAttention).length,
    [rows],
  );

  const openReport = async (row: FeedbackReport) => {
    setModalReport(row);
    setModalLoading(true);
    try {
      const detail = await loadDetail(row.id);
      if (detail) setModalReport(detail);
    } finally {
      setModalLoading(false);
    }
  };

  const columns: DataTableColumn<FeedbackReport>[] = [
    {
      key: 'when',
      header: 'Beküldve',
      cell: (row) => (
        <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
          {row.createdAt ? new Date(row.createdAt).toLocaleString('hu-HU') : '—'}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Típus',
      cell: (row) => (
        <span className="text-xs font-medium leading-snug max-w-[180px] block">
          {feedbackCategoryLabel(row.category)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Státusz',
      cell: (row) => (
        <StatusPill
          status={
            row.needsAdminAttention
              ? 'warning'
              : row.status === 'resolved'
                ? 'success'
                : row.status === 'replied'
                  ? 'info'
                  : 'neutral'
          }
          size="xs"
        >
          {row.needsAdminAttention ? 'Várakozik' : FEEDBACK_STATUS_LABELS[row.status]}
        </StatusPill>
      ),
    },
    {
      key: 'user',
      header: 'Felhasználó',
      cell: (row) => (
        <span className="text-sm">
          {row.user
            ? formatDisplayName(row.user.firstName, row.user.lastName) || row.user.username
            : '—'}
        </span>
      ),
    },
    {
      key: 'household',
      header: 'Háztartás',
      cell: (row) => <span className="block max-w-full break-words text-sm sm:max-w-[140px] sm:truncate">{row.household?.name ?? '—'}</span>,
    },
    {
      key: 'subject',
      header: 'Tárgy',
      cell: (row) => (
        <button
          type="button"
          className="block min-h-11 w-full max-w-full break-words py-2 text-left text-sm font-medium text-[#211D33] hover:text-[#5748D6] sm:max-w-[200px]"
          onClick={() => void openReport(row)}
        >
          {row.subject?.trim() || '(nincs tárgy)'}
        </button>
      ),
    },
    {
      key: 'file',
      header: 'Csatolmány',
      cell: (row) =>
        row.attachments.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            {row.attachments.length} fájl (
            {formatBytes(row.attachments.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0))})
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Platform admin', href: '/admin/households' },
          { label: 'Bejelentések' },
        ]}
        title="Felhasználói bejelentések"
        description="Hibák, funkciókérések, ötletek. A csatolmányok tartalma nem megtekinthető."
        actions={
          <button
            type="button"
            className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-[#5748D6] hover:underline"
            onClick={() => void refresh()}
            disabled={refreshing}
          >
            Frissítés
          </button>
        }
      />

      <InsightBanner tone="info" icon={MessageSquareWarning} title="Felhasználói visszajelzések">
        A felhasználók a bal oldali menü alján, a „Visszajelzés” menüpontból küldenek bejelentést.
        {attentionCount > 0
          ? ` ${attentionCount} bejelentés vár kezelésre (új vagy felhasználói válasz).`
          : null}
        {statusFilter === 'new' && attentionInList > 0 ? ` Ebből ${attentionInList} látszik a szűrt listában.` : null}
      </InsightBanner>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-bold text-[#211D33] sm:flex-row sm:items-center sm:gap-2 [&_select]:min-h-11">
          <span className="text-muted-foreground">Státusz:</span>
          <NativeSelect
            wrapperClassName="w-full sm:w-auto"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as FeedbackStatus | 'all')}
          >
            <option value="all">Összes</option>
            {FEEDBACK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {FEEDBACK_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-bold text-[#211D33] sm:flex-row sm:items-center sm:gap-2 [&_select]:min-h-11">
          <span className="text-muted-foreground">Típus:</span>
          <NativeSelect
            wrapperClassName="w-full sm:w-auto"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as FeedbackCategory | 'all')}
          >
            <option value="all">Összes</option>
            {FEEDBACK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {feedbackCategoryLabel(c)}
              </option>
            ))}
          </NativeSelect>
        </label>
      </div>

      {loading ? (
        <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-4 sm:p-12 flex justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-[#6D5DF6] border-t-transparent animate-spin" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(row) => row.id}
          minWidth="960px"
          empty={
            <EmptyState
              icon={MessageSquareWarning}
              title="Nincs bejelentés"
              description="Még nem érkezett ilyen szűrésű visszajelzés."
            />
          }
        />
      )}

      <FeedbackReportDetailModal
        isOpen={modalReport !== null}
        onClose={() => setModalReport(null)}
        report={modalReport}
        mode="admin"
        loading={modalLoading}
        attachmentDownloadPath={() => ''}
        onStatusChange={async (status) => {
          if (!modalReport) return false;
          const updated = await updateStatus(modalReport.id, status);
          if (updated) {
            setModalReport(updated);
            return true;
          }
          addNotification('A státusz mentése nem sikerült.', 'error');
          return false;
        }}
        onSendReply={async (body) => {
          if (!modalReport) return false;
          const updated = await sendReply(modalReport.id, body);
          if (updated) {
            setModalReport(updated);
            addNotification('Válasz elküldve.', 'success');
            return true;
          }
          addNotification('A válasz küldése nem sikerült.', 'error');
          return false;
        }}
      />
    </div>
  );
}
