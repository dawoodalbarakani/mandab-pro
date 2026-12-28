'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CornerDownLeft,
  Download,
  Eye,
  FileSignature,
  Plus,
  Search,
} from 'lucide-react';
import { useMandab } from './MandabContext';
import { CustodyStatus } from '@mandab/domain/legacy';
import { downloadCsv, formatDate, formatNumber, localize } from '@mandab/domain/legacy';
import { DataTableToolbar, EmptyState, getDensityClasses } from './ui/primitives';
import {
  FluentMessageBar,
  FluentPageHeader,
  ViewLayoutToggle,
  fluentBtnPrimary,
  fluentBtnSecondary,
} from './ui/CrudPageLayout';

const statusStyle: Record<CustodyStatus, string> = {
  pending_ack: 'text-[var(--status-warn)]',
  acknowledged: 'text-[var(--status-ok)]',
  returned: 'text-[var(--muted)]',
  overdue: 'text-[var(--status-err)]',
};

export default function CustodyView() {
  const {
    state,
    t,
    lang,
    can,
    acknowledgeCustody,
    openCrudPage,
    tableDensity,
    setTableDensity,
    savedViews,
    saveTableView,
    deleteTableView,
    openDrawer,
    viewLayout,
    setViewLayout,
    notify,
  } = useMandab();
  const isRtl = lang === 'ar';
  const dc = getDensityClasses(tableDensity);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_only' | CustodyStatus>('all');
  const [assigneeTypeFilter, setAssigneeTypeFilter] = useState<'all' | 'employee' | 'department'>(
    'all',
  );

  const counts = useMemo(
    () => ({
      active: state.custodyRecords.filter((r) => r.status !== 'returned').length,
      overdue: state.custodyRecords.filter(
        (r) => r.status === 'overdue' || r.status === 'pending_ack',
      ).length,
      overdueOnly: state.custodyRecords.filter((r) => r.status === 'overdue').length,
      signed: state.custodyRecords.filter((r) =>
        Boolean(r.recipientSignature || r.signoffSignature),
      ).length,
      total: state.custodyRecords.length,
    }),
    [state.custodyRecords],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.custodyRecords.filter((rec) => {
      if (statusFilter === 'pending_only') {
        if (rec.status !== 'overdue' && rec.status !== 'pending_ack') return false;
      } else if (statusFilter !== 'all' && rec.status !== statusFilter) {
        return false;
      }
      if (assigneeTypeFilter !== 'all' && rec.assigneeType !== assigneeTypeFilter) {
        return false;
      }
      if (!q) return true;
      const asset = state.assets.find((a) => a.id === rec.assetId);
      const dept = state.departments.find((d) => d.id === rec.departmentId);
      const hay = [
        rec.id,
        rec.assetId,
        asset?.name.en ?? '',
        asset?.name.ar ?? '',
        asset?.serialNumber ?? '',
        rec.assigneeName.en,
        rec.assigneeName.ar,
        dept?.name.en ?? '',
        dept?.name.ar ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [
    state.custodyRecords,
    state.assets,
    state.departments,
    query,
    statusFilter,
    assigneeTypeFilter,
  ]);

  const handleExportCsv = () => {
    const headers = [
      'Custody ID',
      'Asset ID',
      'Asset Name',
      'Custodian / Department',
      'Assignee Type',
      'Department',
      'Status',
      'Handed Over By',
      'Handover Date',
      'Ack Due Date',
      'Acknowledged Date',
      'Return Date',
      'Handover Condition',
      'Digitally Signed',
    ];
    const rows = filtered.map((rec) => {
      const asset = state.assets.find((a) => a.id === rec.assetId);
      const dept = state.departments.find((d) => d.id === rec.departmentId);
      return [
        rec.id,
        rec.assetId,
        asset ? localize(asset.name, lang) : '',
        localize(rec.assigneeName, lang),
        rec.assigneeType === 'employee' ? t.custody.employee : t.custody.departmentOption,
        dept ? localize(dept.name, lang) : rec.departmentId,
        t.custodyStatuses[rec.status],
        localize(rec.handedOverBy, lang),
        rec.handoverDate,
        rec.dueAckDate,
        rec.acknowledgedDate ?? '',
        rec.returnDate ?? '',
        t.conditions[rec.conditionAtHandover],
        rec.recipientSignature || rec.signoffSignature ? 'Yes' : 'No',
      ];
    });
    downloadCsv(`mandab-custody-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    notify(isRtl ? 'تم تصدير سجل العهد بصيغة CSV.' : 'Custody register exported as CSV.');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <FluentPageHeader
        title={t.custody.title}
        subtitle={t.custody.subtitle}
        actions={
          <>
            {can('export:csv') && (
              <button type="button" onClick={handleExportCsv} className={fluentBtnSecondary}>
                <Download className="w-4 h-4" />
                <span>{t.common.exportCsv}</span>
              </button>
            )}
            {can('custody:assign') && (
              <button
                type="button"
                onClick={() => openCrudPage('custody', 'create')}
                className={fluentBtnPrimary}
              >
                <Plus className="w-4 h-4" />
                <span>{t.custody.assignNew}</span>
              </button>
            )}
          </>
        }
      />

      {/* Overdue auto-flag banner */}
      {counts.overdueOnly > 0 && (
        <FluentMessageBar
          intent="error"
          icon={AlertTriangle}
          action={
            <button
              type="button"
              onClick={() => setStatusFilter('pending_only')}
              className="font-semibold text-[var(--status-err)] underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRtl ? 'تصفية المتأخرة' : 'View Pending'}
            </button>
          }
        >
          {isRtl
            ? `تم تمييز ${counts.overdueOnly} سجل عهدة تلقائياً كـ «متأخر» لتجاوز تاريخ الاستحقاق دون تأكيد استلام.`
            : `${counts.overdueOnly} custody handover(s) were automatically flagged overdue past their acknowledgment due date.`}
        </FluentMessageBar>
      )}

      {/* Summary strip */}
      <div className="fluent-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-[var(--border)] overflow-hidden">
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">{t.custody.activeCustodies}</p>
          <p className="mt-1 text-2xl font-semibold font-mono text-[var(--foreground)] tabular-nums">
            {formatNumber(counts.active, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">{t.custody.overdueCount}</p>
          <p
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
              counts.overdue > 0 ? 'text-[var(--status-warn)]' : 'text-[var(--foreground)]'
            }`}
          >
            {formatNumber(counts.overdue, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">
            {isRtl ? 'المحاضر الموقّعة رقمياً' : 'Digitally Signed Receipts'}
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-[var(--primary)] tabular-nums">
            {formatNumber(counts.signed, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">{t.custody.totalRecords}</p>
          <p className="mt-1 text-2xl font-semibold font-mono text-[var(--foreground)] tabular-nums">
            {formatNumber(counts.total, lang)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="fluent-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="fluent-input w-full min-h-[40px] sm:min-h-[36px] ps-9 pe-3 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={assigneeTypeFilter}
            onChange={(e) =>
              setAssigneeTypeFilter(e.target.value as 'all' | 'employee' | 'department')
            }
            aria-label={t.custody.assigneeType}
            className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs font-medium"
          >
            <option value="all">
              {t.custody.assigneeType}: {t.common.all}
            </option>
            <option value="employee">{t.custody.employee}</option>
            <option value="department">{t.custody.departmentOption}</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded overflow-x-auto">
            {(
              [
                ['all', t.common.all],
                ['pending_only', t.custody.pendingOnly],
                ['acknowledged', t.custodyStatuses.acknowledged],
                ['returned', t.custodyStatuses.returned],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`min-h-[36px] sm:min-h-[30px] px-3 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === key
                    ? 'bg-[var(--surface)] text-[var(--primary)] font-semibold shadow-[var(--shadow-2)]'
                    : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Custody Register Grid / List */}
      <div className="fluent-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)]">
          <DataTableToolbar
            lang={lang}
            tableKey="custody_records"
            density={tableDensity}
            onDensityChange={setTableDensity}
            savedViews={savedViews}
            currentFilters={{ query, status: statusFilter, assigneeType: assigneeTypeFilter }}
            onApplyView={(v) => {
              setTableDensity(v.density);
              if (typeof v.filters.query === 'string') setQuery(v.filters.query);
              if (typeof v.filters.status === 'string') {
                setStatusFilter(v.filters.status as 'all' | 'pending_only' | CustodyStatus);
              }
              if (typeof v.filters.assigneeType === 'string') {
                setAssigneeTypeFilter(v.filters.assigneeType as 'all' | 'employee' | 'department');
              }
            }}
            onSaveView={saveTableView}
            onDeleteView={deleteTableView}
            resultCount={filtered.length}
            rightSlot={<ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />}
          />
        </div>

        {viewLayout === 'grid' ? (
          <div className="p-3.5 sm:p-4 bg-[var(--background)]/40">
            {filtered.length === 0 ? (
              <EmptyState
                title={t.common.noResults}
                actionLabel={t.common.resetFilters}
                onAction={() => {
                  setQuery('');
                  setStatusFilter('all');
                  setAssigneeTypeFilter('all');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filtered.map((rec) => {
                  const asset = state.assets.find((a) => a.id === rec.assetId);
                  const dept = state.departments.find((d) => d.id === rec.departmentId);
                  const isSigned = Boolean(rec.recipientSignature || rec.signoffSignature);
                  return (
                    <article
                      key={rec.id}
                      onClick={() => openDrawer('custody', rec.id)}
                      className="fluent-card p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[var(--primary)]/50 transition-all"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCrudPage('asset', 'view', rec.assetId);
                              }}
                              className="font-mono text-xs font-semibold text-[var(--primary)] hover:underline truncate cursor-pointer"
                            >
                              {rec.assetId}
                            </button>
                            <span className="text-[var(--border)]">·</span>
                            <span className="font-mono text-[11px] text-[var(--muted)] truncate">
                              {rec.id}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusStyle[rec.status]}`}
                          >
                            {t.custodyStatuses[rec.status]}
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--foreground)] leading-snug line-clamp-1">
                            {asset ? localize(asset.name, lang) : '—'}
                          </h3>
                          <p className="text-xs text-[var(--muted)] mt-0.5 truncate">
                            {localize(rec.assigneeName, lang)}
                            {dept ? ` · ${localize(dept.name, lang)}` : ''}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border)] text-[11px]">
                          <div>
                            <div className="text-[var(--muted)]">{t.custody.handoverDate}</div>
                            <div className="font-mono text-[var(--foreground)] tabular-nums">
                              {formatDate(rec.handoverDate, lang)}
                            </div>
                          </div>
                          <div className="text-end">
                            <div className="text-[var(--muted)]">
                              {rec.returnDate
                                ? t.custody.returnedDate
                                : rec.acknowledgedDate
                                  ? t.custody.ackDate
                                  : t.custody.dueAckDate}
                            </div>
                            <div className="font-mono text-[var(--foreground)] tabular-nums">
                              {rec.returnDate
                                ? formatDate(rec.returnDate, lang)
                                : rec.acknowledgedDate
                                  ? formatDate(rec.acknowledgedDate, lang)
                                  : formatDate(rec.dueAckDate, lang)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--border)]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openCrudPage('custody', 'view', rec.id)}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>{isRtl ? 'التفاصيل' : 'Details'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openCrudPage('custody', 'print', rec.id)}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileSignature className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>
                            {isSigned
                              ? isRtl
                                ? 'موقّع · طباعة'
                                : 'Signed · Print'
                              : isRtl
                                ? 'السند'
                                : 'Receipt'}
                          </span>
                        </button>
                        {(rec.status === 'pending_ack' || rec.status === 'overdue') &&
                          can('custody:acknowledge') && (
                            <button
                              type="button"
                              onClick={() => acknowledgeCustody(rec.id)}
                              className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/20 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.custody.acknowledge}</span>
                            </button>
                          )}
                        {rec.status !== 'returned' && can('custody:return') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('custody', 'edit', rec.id)}
                            className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <CornerDownLeft className="w-3.5 h-3.5" />
                            <span>{t.custody.returnAsset}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--muted)]">
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.assetId}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.custodian}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">
                    {t.custody.handoverDate}
                  </th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                  <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        title={t.common.noResults}
                        actionLabel={t.common.resetFilters}
                        onAction={() => {
                          setQuery('');
                          setStatusFilter('all');
                          setAssigneeTypeFilter('all');
                        }}
                      />
                    </td>
                  </tr>
                ) : (
                  filtered.map((rec) => {
                    const asset = state.assets.find((a) => a.id === rec.assetId);
                    const dept = state.departments.find((d) => d.id === rec.departmentId);
                    const isSigned = Boolean(rec.recipientSignature || rec.signoffSignature);
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => openDrawer('custody', rec.id)}
                        className={`hover:bg-[var(--surface-subtle)]/70 transition-colors cursor-pointer ${dc.row}`}
                      >
                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <div className="flex items-center gap-1.5 max-w-[270px] truncate">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCrudPage('asset', 'view', rec.assetId);
                              }}
                              className="font-mono text-xs font-semibold text-[var(--primary)] hover:underline shrink-0 cursor-pointer"
                            >
                              {rec.assetId}
                            </button>
                            <span className="text-[var(--muted)] shrink-0">·</span>
                            <span className="font-medium text-[var(--foreground)] truncate">
                              {asset ? localize(asset.name, lang) : '—'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <span className="font-medium text-[var(--foreground)]">
                            {localize(rec.assigneeName, lang)}
                          </span>
                          <span className="text-xs text-[var(--muted)] ms-1.5">
                            ·{' '}
                            {rec.assigneeType === 'employee'
                              ? t.custody.employee
                              : t.custody.departmentOption}
                            {dept ? ` · ${localize(dept.name, lang)}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 align-middle whitespace-nowrap text-xs">
                          <span className="font-mono text-[var(--foreground)] tabular-nums">
                            {formatDate(rec.handoverDate, lang)}
                          </span>
                          <span className="text-[var(--muted)] ms-1.5">
                            · {localize(rec.handedOverBy, lang)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                          <span className={`text-xs font-semibold ${statusStyle[rec.status]}`}>
                            {t.custodyStatuses[rec.status]}
                          </span>
                          <span className="text-[11px] text-[var(--muted)] ms-1.5 font-mono tabular-nums">
                            ·{' '}
                            {rec.returnDate
                              ? `${t.custody.returnedDate}: ${formatDate(rec.returnDate, lang)}`
                              : rec.acknowledgedDate
                                ? `${t.custody.ackDate}: ${formatDate(rec.acknowledgedDate, lang)}`
                                : formatDate(rec.dueAckDate, lang)}
                          </span>
                        </td>
                        <td
                          className="px-4 py-2.5 align-middle text-end whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openCrudPage('custody', 'view', rec.id)}
                              title={isRtl ? 'عرض التفاصيل والتوقيع' : 'Details & Sign-Off'}
                              className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] border border-[var(--border)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[var(--primary)]" />
                              <span className="hidden md:inline">
                                {isRtl ? 'التفاصيل' : 'Details'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openCrudPage('custody', 'print', rec.id)}
                              title={
                                isRtl
                                  ? 'معاينة وطباعة محضر الاستلام'
                                  : 'Signature & Receipt Preview'
                              }
                              className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] border border-[var(--border)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <FileSignature className="w-3.5 h-3.5 text-[var(--primary)]" />
                              <span className="hidden sm:inline">
                                {isSigned
                                  ? isRtl
                                    ? 'موقّع · طباعة'
                                    : 'Signed · Print'
                                  : isRtl
                                    ? 'السند'
                                    : 'Receipt'}
                              </span>
                            </button>
                            {(rec.status === 'pending_ack' || rec.status === 'overdue') &&
                              can('custody:acknowledge') && (
                                <button
                                  type="button"
                                  onClick={() => acknowledgeCustody(rec.id)}
                                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 text-xs font-semibold text-[var(--primary)] bg-[var(--primary-soft)] hover:brightness-95 border border-[var(--primary)]/20 rounded whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{t.custody.acknowledge}</span>
                                </button>
                              )}
                            {rec.status !== 'returned' && can('custody:return') && (
                              <button
                                type="button"
                                onClick={() => openCrudPage('custody', 'edit', rec.id)}
                                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] border border-[var(--border)] rounded whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <CornerDownLeft className="w-3.5 h-3.5" />
                                <span>{t.custody.returnAsset}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
