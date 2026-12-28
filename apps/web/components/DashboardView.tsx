'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  ClipboardCheck,
  Columns2,
  EyeOff,
  GripVertical,
  HandCoins,
  Maximize2,
  Package,
  Plus,
  QrCode,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { SSR_SEED_ANCHOR_ISO, useMandab } from './MandabContext';
import { formatDateTime, formatNumber, getDaysUntil, localize } from '@mandab/domain/legacy';
import { AssetCategory } from '@mandab/domain/legacy';
import { getRoleDefinition } from '@mandab/domain/legacy';
import {
  DASHBOARD_LAYOUT_STORAGE_KEY,
  DEFAULT_WIDGET_CONFIGS,
  sanitizeWidgetConfigs,
  WIDGET_METAS,
  WidgetId,
  WidgetItemConfig,
  WidgetWidth,
} from './dashboard/dashboard-widgets';
import DashboardCustomizerModal from './DashboardCustomizerModal';
import { SkeletonKpiStrip } from './ui/primitives';
import { FluentPageHeader, fluentBtnPrimary, fluentBtnSecondary } from './ui/CrudPageLayout';

function getWidgetSpanClass(id: WidgetId, width: WidgetWidth): string {
  if (width === 'full') return 'col-span-1 lg:col-span-12';
  switch (id) {
    case 'kpi_strip':
      return 'col-span-1 lg:col-span-12';
    case 'attention_queue':
      return 'col-span-1 lg:col-span-7';
    case 'dept_distribution':
      return 'col-span-1 lg:col-span-7';
    case 'category_distribution':
      return 'col-span-1 lg:col-span-5';
    case 'recent_activity':
      return 'col-span-1 lg:col-span-5';
    case 'quick_actions':
      return 'col-span-1 lg:col-span-12';
    default:
      return 'col-span-1 lg:col-span-6';
  }
}

export default function DashboardView() {
  const {
    state,
    hydrated,
    t,
    lang,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    setFocusedInventoryTab,
    setScannerOpen,
    autoGenerateLowStockRequisition,
    can,
  } = useMandab();

  const [autoReqBusyId, setAutoReqBusyId] = useState<string | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [widgetConfigs, setWidgetConfigs] = useState<WidgetItemConfig[]>(DEFAULT_WIDGET_CONFIGS);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Safe client-side layout hydration from localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      const saved = window.localStorage.getItem(DASHBOARD_LAYOUT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setWidgetConfigs(sanitizeWidgetConfigs(parsed));
      }
    } catch {
      // Ignore storage parse errors
    }
  }, [hydrated]);

  const saveConfigs = (next: WidgetItemConfig[]) => {
    setWidgetConfigs(next);
    try {
      window.localStorage.setItem(DASHBOARD_LAYOUT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const resetToDefaultLayout = () => {
    saveConfigs(DEFAULT_WIDGET_CONFIGS);
  };

  const moveWidget = (from: number, to: number) => {
    if (to < 0 || to >= widgetConfigs.length || from === to) return;
    const next = [...widgetConfigs];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    saveConfigs(next);
  };

  const toggleWidgetWidth = (id: WidgetId) => {
    const next = widgetConfigs.map((c) => {
      if (c.id !== id) return c;
      const meta = WIDGET_METAS[id];
      if (meta.allowedWidths.length <= 1) return c;
      const nextWidth: WidgetWidth = c.width === 'full' ? 'split' : 'full';
      return { ...c, width: nextWidth };
    });
    saveConfigs(next);
  };

  const hideWidget = (id: WidgetId) => {
    const next = widgetConfigs.map((c) => (c.id === id ? { ...c, visible: false } : c));
    saveConfigs(next);
  };

  // Drag and drop handlers for on-dashboard direct reordering
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault();
    const sourceStr = e.dataTransfer.getData('text/plain');
    const sourceIndex = sourceStr ? Number(sourceStr) : draggedIndex;
    if (sourceIndex !== null && !Number.isNaN(sourceIndex) && sourceIndex !== targetIndex) {
      moveWidget(sourceIndex, targetIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;
  const dateRef = hydrated ? undefined : SSR_SEED_ANCHOR_ISO;

  const metrics = useMemo(() => {
    const activeAssets = state.assets.filter((a) => a.status !== 'deactivated');
    const openCustody = state.custodyRecords.filter((c) => c.status !== 'returned');
    const overdueOrPending = state.custodyRecords.filter(
      (c) => c.status === 'overdue' || c.status === 'pending_ack',
    );
    const lowStock = state.supplies.filter((item) => {
      const total = Object.values(item.stockByWarehouse).reduce((acc, v) => acc + v, 0);
      return total <= item.minStock;
    });
    const expiringSoon = state.supplies.filter((item) => {
      const d = getDaysUntil(item.expiryDate, dateRef);
      return d !== null && d <= 90;
    });
    const expiringLots = state.supplyLots.filter((lot) => {
      if (lot.quantity <= 0) return false;
      const d = getDaysUntil(lot.expiryDate, dateRef);
      return d !== null && d <= 90;
    });
    const overdueMaintenance = state.maintenanceOrders.filter((m) => m.status === 'overdue');
    const expiringWarranties = activeAssets.filter((a) => {
      const d = getDaysUntil(a.warrantyUntil, dateRef);
      return d !== null && d <= 60;
    });
    const pendingRequisitions = state.requisitions.filter((r) => r.status === 'pending');
    const openPurchaseOrders = state.purchaseOrders.filter(
      (po) => po.status === 'draft' || po.status === 'ordered',
    );
    const openAudits = state.auditSessions.filter(
      (s) => s.status === 'pending_approval' || s.status === 'in_progress',
    );

    const byCategory: Record<AssetCategory, number> = {
      medical: 0,
      non_medical: 0,
      it_equipment: 0,
      furniture: 0,
    };
    activeAssets.forEach((a) => {
      byCategory[a.category] += 1;
    });

    const byDepartment = state.departments
      .map((dept) => ({
        dept,
        count: activeAssets.filter((a) => a.departmentId === dept.id).length,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      activeAssetsCount: activeAssets.length,
      openCustodyCount: openCustody.length,
      overdueOrPending,
      lowStock,
      expiringSoon,
      expiringLots,
      overdueMaintenance,
      expiringWarranties,
      pendingRequisitions,
      openPurchaseOrders,
      openAudits,
      byCategory,
      byDepartment,
      maxDeptCount: Math.max(1, ...byDepartment.map((d) => d.count)),
    };
  }, [
    dateRef,
    state.assets,
    state.auditSessions,
    state.custodyRecords,
    state.departments,
    state.maintenanceOrders,
    state.purchaseOrders,
    state.requisitions,
    state.supplies,
    state.supplyLots,
  ]);

  const kpis = [
    {
      label: t.dashboard.totalAssets,
      value: metrics.activeAssetsCount,
      sub: t.dashboard.assetsSub,
      tone: 'text-[var(--foreground)]',
      onClick: () => setActiveNav('assets'),
    },
    {
      label: t.dashboard.activeCustody,
      value: metrics.openCustodyCount,
      sub: t.dashboard.custodySub,
      tone: 'text-[var(--foreground)]',
      onClick: () => setActiveNav('custody'),
    },
    {
      label: t.dashboard.overdueHandovers,
      value: metrics.overdueOrPending.length,
      sub: t.dashboard.overdueSub,
      tone:
        metrics.overdueOrPending.length > 0
          ? 'text-[var(--status-warn)]'
          : 'text-[var(--foreground)]',
      onClick: () => setActiveNav('custody'),
    },
    {
      label: t.dashboard.lowStockItems,
      value: metrics.lowStock.length,
      sub: t.dashboard.lowStockSub,
      tone: metrics.lowStock.length > 0 ? 'text-[var(--status-err)]' : 'text-[var(--foreground)]',
      onClick: () => setActiveNav('inventory'),
    },
  ];

  const categories: AssetCategory[] = ['medical', 'it_equipment', 'furniture', 'non_medical'];

  // ================= Widget Content Renderers =================

  const renderKpiStrip = () =>
    !hydrated ? (
      <SkeletonKpiStrip count={4} />
    ) : (
      <div className="fluent-card divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border)] overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="text-start p-5 hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-[var(--muted)]">{kpi.label}</p>
            <p
              className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums font-mono ${kpi.tone}`}
            >
              {formatNumber(kpi.value, lang)}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">{kpi.sub}</p>
          </button>
        ))}
      </div>
    );

  const renderAttentionQueue = () => (
    <div className="fluent-card overflow-hidden h-full flex flex-col">
      <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface-muted)]/60 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          {t.dashboard.attentionQueue}
        </h2>
        <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
          {metrics.overdueOrPending.length +
            metrics.overdueMaintenance.length +
            metrics.expiringWarranties.length +
            metrics.pendingRequisitions.length +
            metrics.openPurchaseOrders.length +
            metrics.openAudits.length +
            metrics.lowStock.length +
            metrics.expiringLots.length}
        </span>
      </div>

      <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[460px]">
        {metrics.overdueOrPending.length === 0 &&
        metrics.overdueMaintenance.length === 0 &&
        metrics.expiringWarranties.length === 0 &&
        metrics.pendingRequisitions.length === 0 &&
        metrics.openPurchaseOrders.length === 0 &&
        metrics.openAudits.length === 0 &&
        metrics.lowStock.length === 0 &&
        metrics.expiringLots.length === 0 &&
        metrics.expiringSoon.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">{t.dashboard.noAlerts}</p>
        ) : (
          <>
            {metrics.openAudits.slice(0, 3).map((session) => (
              <button
                key={`aud-${session.id}`}
                type="button"
                onClick={() => setActiveNav('audit')}
                className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {localize(session.title, lang)}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-0.5 font-mono">
                    {session.id} · {localize(session.scopeName, lang)} ·{' '}
                    {formatNumber(session.items.length, lang)} {lang === 'ar' ? 'عنصر' : 'items'}
                  </p>
                </div>
                <span
                  className={`text-xs font-medium shrink-0 ${
                    session.status === 'pending_approval' ? 'text-teal-700' : 'text-amber-700'
                  }`}
                >
                  {t.auditStatuses[session.status]}
                </span>
              </button>
            ))}

            {metrics.overdueOrPending.slice(0, 3).map((rec) => {
              const asset = state.assets.find((a) => a.id === rec.assetId);
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    setActiveNav('custody');
                    if (asset) setFocusedAssetId(asset.id);
                  }}
                  className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {asset ? localize(asset.name, lang) : rec.assetId}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      <span className="font-mono">{rec.assetId}</span>
                      {' · '}
                      {localize(rec.assigneeName, lang)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      rec.status === 'overdue' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {t.custodyStatuses[rec.status]}
                  </span>
                </button>
              );
            })}

            {metrics.lowStock.slice(0, 3).map((item) => {
              const total = Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0);
              const pendingReq = state.requisitions.find(
                (r) => r.itemId === item.id && r.status === 'pending',
              );
              return (
                <div
                  key={`low-${item.id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('inventory');
                      setFocusedSupplyId(item.id);
                    }}
                    className="min-w-0 flex-1 text-start cursor-pointer"
                  >
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {localize(item.name, lang)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      {item.sku} · {formatNumber(total, lang)} / {formatNumber(item.minStock, lang)}{' '}
                      <span className="font-sans">{localize(item.unit, lang)}</span>
                    </p>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium text-red-700">
                      {t.inventory.lowStockFlag}
                    </span>
                    {can('requisition:create') &&
                      (pendingReq ? (
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedInventoryTab('requisitions');
                            setActiveNav('inventory');
                          }}
                          className="px-2 py-1 text-[11px] font-mono font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer"
                        >
                          {pendingReq.id}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={autoReqBusyId !== null}
                          onClick={async () => {
                            setAutoReqBusyId(item.id);
                            try {
                              await autoGenerateLowStockRequisition({ itemId: item.id });
                            } finally {
                              setAutoReqBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 disabled:opacity-50 rounded-md cursor-pointer"
                        >
                          <Zap className="w-3 h-3 text-amber-700" />
                          {lang === 'ar' ? 'طلب تلقائي' : 'Auto-Request'}
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}

            {metrics.overdueMaintenance.slice(0, 2).map((order) => {
              const asset = state.assets.find((a) => a.id === order.assetId);
              return (
                <button
                  key={`maint-${order.id}`}
                  type="button"
                  onClick={() => {
                    setActiveNav('assets');
                    setFocusedAssetId(order.assetId);
                  }}
                  className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {localize(order.title, lang)}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5 font-mono">
                      {order.id} · {asset ? localize(asset.name, lang) : order.assetId}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-red-700 shrink-0">
                    {lang === 'ar' ? 'صيانة متأخرة' : 'Maint. Overdue'}
                  </span>
                </button>
              );
            })}

            {metrics.expiringWarranties.slice(0, 2).map((asset) => {
              const wDays = getDaysUntil(asset.warrantyUntil, dateRef) ?? 0;
              return (
                <button
                  key={`war-${asset.id}`}
                  type="button"
                  onClick={() => {
                    setActiveNav('assets');
                    setFocusedAssetId(asset.id);
                  }}
                  className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {localize(asset.name, lang)}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5 font-mono">
                      {asset.id} · {asset.warrantyUntil}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 tabular-nums ${
                      wDays <= 0 ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {wDays <= 0
                      ? lang === 'ar'
                        ? 'ضمان منتهي'
                        : 'Warranty Expired'
                      : lang === 'ar'
                        ? `الضمان ${wDays} يوم`
                        : `Warranty ${wDays}d`}
                  </span>
                </button>
              );
            })}

            {metrics.pendingRequisitions.slice(0, 3).map((req) => {
              const item = state.supplies.find((s) => s.id === req.itemId);
              const dept = state.departments.find((d) => d.id === req.departmentId);
              return (
                <button
                  key={`req-${req.id}`}
                  type="button"
                  onClick={() => {
                    setFocusedInventoryTab('requisitions');
                    setActiveNav('inventory');
                  }}
                  className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {item ? localize(item.name, lang) : req.itemId}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5 font-mono">
                      {req.id} · {dept ? localize(dept.name, lang) : req.departmentId} · ×
                      {req.quantity}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-amber-700 shrink-0">
                    {lang === 'ar' ? 'طلب صرف معلق' : 'Pending Req'}
                  </span>
                </button>
              );
            })}

            {metrics.openPurchaseOrders.slice(0, 2).map((po) => {
              const item = state.supplies.find((s) => s.id === po.itemId);
              return (
                <button
                  key={`po-${po.id}`}
                  type="button"
                  onClick={() => {
                    setFocusedInventoryTab('purchase_orders');
                    setActiveNav('inventory');
                  }}
                  className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {item ? localize(item.name, lang) : po.itemId}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5 font-mono">
                      {po.id} · {localize(po.supplierName, lang)} · ×{po.quantity}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-teal-800 shrink-0">
                    {po.status === 'ordered'
                      ? lang === 'ar'
                        ? 'شحنة قيد التوريد'
                        : 'PO In Transit'
                      : lang === 'ar'
                        ? 'أمر شراء مسودة'
                        : 'PO Draft'}
                  </span>
                </button>
              );
            })}

            {(metrics.expiringLots.length > 0 ? metrics.expiringLots : metrics.expiringSoon)
              .slice(0, 2)
              .map((entry) => {
                const isLot = 'itemId' in entry;
                const itemId = isLot ? entry.itemId : entry.id;
                const supply = state.supplies.find((s) => s.id === itemId);
                const days = getDaysUntil(entry.expiryDate, dateRef) ?? 0;
                return (
                  <button
                    key={`exp-${entry.id}`}
                    type="button"
                    onClick={() => {
                      setActiveNav('inventory');
                      setFocusedSupplyId(itemId);
                    }}
                    className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {supply ? localize(supply.name, lang) : itemId}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono">
                        {entry.batchNumber} · {entry.expiryDate}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 tabular-nums ${days <= 0 ? 'text-red-700' : 'text-amber-700'}`}
                    >
                      {days <= 0
                        ? t.dashboard.expired
                        : `${t.dashboard.expiresIn} ${days} ${t.dashboard.days}`}
                    </span>
                  </button>
                );
              })}
          </>
        )}
      </div>
    </div>
  );

  const renderDeptDistribution = () => (
    <div className="fluent-card p-5 h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            {t.dashboard.assetsByDepartment}
          </h2>
          <button
            type="button"
            onClick={() => setActiveNav('assets')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] cursor-pointer"
          >
            {t.dashboard.viewAll}
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="space-y-3.5">
          {metrics.byDepartment.map(({ dept, count }) => {
            const pct = Math.round((count / metrics.maxDeptCount) * 100);
            return (
              <div key={dept.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-[var(--foreground)] truncate">
                    {localize(dept.name, lang)}{' '}
                    <span className="text-[var(--muted)] font-mono">· {dept.code}</span>
                  </span>
                  <span className="font-mono font-medium text-[var(--foreground)] tabular-nums shrink-0">
                    {formatNumber(count, lang)}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[var(--surface-subtle)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--primary)] rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(count > 0 ? 4 : 0, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderCategoryDistribution = () => (
    <div className="fluent-card p-5 h-full flex flex-col justify-between">
      <div>
        <h2 className="text-sm font-semibold text-[var(--foreground)] mb-4">
          {t.dashboard.assetsByCategory}
        </h2>
        <div className="divide-y divide-[var(--border)]">
          {categories.map((cat) => {
            const count = metrics.byCategory[cat];
            const share =
              metrics.activeAssetsCount > 0
                ? Math.round((count / metrics.activeAssetsCount) * 100)
                : 0;
            return (
              <div
                key={cat}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--foreground)]">
                    {t.categories[cat]}
                  </p>
                  <div className="mt-1.5 h-1.5 w-40 max-w-full bg-[var(--surface-subtle)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--primary)]/80 rounded-full"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </div>
                <div className="text-end shrink-0">
                  <p className="text-sm font-semibold font-mono text-[var(--foreground)] tabular-nums">
                    {formatNumber(count, lang)}
                  </p>
                  <p className="text-[11px] font-mono text-[var(--muted)] tabular-nums">{share}%</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderRecentActivity = () => (
    <div className="fluent-card overflow-hidden h-full flex flex-col">
      <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface-muted)]/60 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          {t.dashboard.recentAudit}
        </h2>
        <button
          type="button"
          onClick={() => setActiveNav('admin')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] cursor-pointer"
        >
          {t.dashboard.viewAll}
          <ArrowIcon className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="divide-y divide-[var(--border)] flex-1 overflow-y-auto max-h-[460px]">
        {state.auditLogs.slice(0, 6).map((entry) => (
          <div
            key={entry.id}
            className="px-5 py-3 hover:bg-[var(--surface-muted)] transition-colors"
          >
            <p className="text-xs font-medium text-[var(--foreground)] leading-relaxed">
              {localize(entry.summary, lang)}
            </p>
            <p className="text-[11px] text-[var(--muted)] mt-1">
              {localize(entry.actorName, lang)} ·{' '}
              {localize(getRoleDefinition(entry.actorRole).label, lang)} ·{' '}
              <span className="font-mono tabular-nums">
                {formatDateTime(entry.timestamp, lang)}
              </span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );

  const renderQuickActions = () => (
    <div className="fluent-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          {lang === 'ar' ? 'لوحة العمليات والمسارات السريعة' : 'Operational Fast-Path Shortcuts'}
        </h2>
        <span className="text-xs text-[var(--muted)]">
          {lang === 'ar'
            ? 'وصول مباشر للوظائف الأساسية'
            : 'Direct access to daily hospital workflows'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
        >
          <QrCode className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
          <span className="text-xs font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)]">
            {t.common.scanLabel}
          </span>
        </button>

        {can('asset:create') && (
          <button
            type="button"
            onClick={() => setActiveNav('assets')}
            className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
          >
            <Plus className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
            <span className="text-xs font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)]">
              {t.dashboard.quickRegister}
            </span>
          </button>
        )}

        {can('inventory:move') && (
          <button
            type="button"
            onClick={() => setActiveNav('inventory')}
            className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
          >
            <ArrowLeftRight className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
            <span className="text-xs font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)]">
              {t.dashboard.quickMovement}
            </span>
          </button>
        )}

        {can('custody:assign') && (
          <button
            type="button"
            onClick={() => setActiveNav('custody')}
            className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
          >
            <HandCoins className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
            <span className="text-xs font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)]">
              {lang === 'ar' ? 'تسليم عهدة' : 'Assign Custody'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveNav('annual_audit')}
          className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--primary-soft)] hover:brightness-95 border-[var(--primary)]/30 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
        >
          <ScanLine className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
          <span className="text-xs font-semibold text-[var(--primary)]">{t.nav.annualAudit}</span>
        </button>

        {can('audit:create') && (
          <button
            type="button"
            onClick={() => setActiveNav('audit')}
            className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
          >
            <ClipboardCheck className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
            <span className="text-xs font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)]">
              {lang === 'ar' ? 'جلسة جرد' : 'Audit Session'}
            </span>
          </button>
        )}

        {can('requisition:create') && (
          <button
            type="button"
            onClick={() => {
              setFocusedInventoryTab('requisitions');
              setActiveNav('inventory');
            }}
            className="fluent-card-interactive min-h-[76px] p-3 bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 flex flex-col items-center justify-center text-center gap-2 cursor-pointer group"
          >
            <Package className="w-5 h-5 text-[var(--primary)] transition-transform group-hover:scale-105" />
            <span className="text-xs font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)]">
              {lang === 'ar' ? 'طلبات الصرف' : 'Requisitions'}
            </span>
          </button>
        )}
      </div>
    </div>
  );

  const renderWidgetContent = (id: WidgetId) => {
    switch (id) {
      case 'kpi_strip':
        return renderKpiStrip();
      case 'attention_queue':
        return renderAttentionQueue();
      case 'dept_distribution':
        return renderDeptDistribution();
      case 'category_distribution':
        return renderCategoryDistribution();
      case 'recent_activity':
        return renderRecentActivity();
      case 'quick_actions':
        return renderQuickActions();
      default:
        return null;
    }
  };

  const visibleConfigs = widgetConfigs.filter((c) => c.visible);

  return (
    <div className="space-y-6">
      {/* Page Header & Primary Actions */}
      <FluentPageHeader
        title={t.dashboard.title}
        subtitle={t.dashboard.subtitle}
        actions={
          <>
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={editMode ? fluentBtnPrimary : fluentBtnSecondary}
              title={
                lang === 'ar'
                  ? 'تبديل وضع السحب وإعادة الترتيب التفاعلي'
                  : 'Toggle interactive drag & reorder arrangement mode'
              }
            >
              <GripVertical
                className={`w-4 h-4 ${editMode ? 'text-white' : 'text-[var(--primary)]'}`}
              />
              <span>
                {editMode
                  ? lang === 'ar'
                    ? 'إنهاء الترتيب'
                    : 'Done Arranging'
                  : lang === 'ar'
                    ? 'ترتيب البطاقات'
                    : 'Arrange Cards'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className={fluentBtnSecondary}
              title={
                lang === 'ar'
                  ? 'فتح نافذة تخصيص البطاقات وإخفائها'
                  : 'Open customizer modal to reorder or toggle widgets'
              }
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--muted)]" />
              <span className="hidden sm:inline">
                {lang === 'ar' ? 'تخصيص الواجهة' : 'Customize'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className={fluentBtnSecondary}
            >
              <QrCode className="w-4 h-4 text-[var(--primary)]" />
              {t.common.scanLabel}
            </button>

            {can('inventory:move') && (
              <button
                type="button"
                onClick={() => setActiveNav('inventory')}
                className={fluentBtnSecondary}
              >
                <ArrowLeftRight className="w-4 h-4 text-[var(--muted)]" />
                {t.dashboard.quickMovement}
              </button>
            )}

            {can('asset:create') && (
              <button
                type="button"
                onClick={() => setActiveNav('assets')}
                className={fluentBtnPrimary}
              >
                <Plus className="w-4 h-4" />
                {t.dashboard.quickRegister}
              </button>
            )}
          </>
        }
      />

      {/* Interactive Drag Arrangement Banner */}
      {editMode && (
        <div className="rounded-lg bg-[var(--surface)] border border-[var(--primary)]/40 shadow-[var(--shadow-8)] p-3.5 px-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded bg-[var(--primary-soft)] text-[var(--primary)]">
              <GripVertical className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--foreground)]">
                {lang === 'ar'
                  ? 'وضع الترتيب التفاعلي مفعّل'
                  : 'Interactive Arrangement Mode Active'}
              </p>
              <p className="text-[11px] text-[var(--muted)]">
                {lang === 'ar'
                  ? 'اسحب أي بطاقة وأفلتها في الموقع المطلوب، أو استخدم أزرار الأسهم لتغيير الترتيب والمحاذاة.'
                  : 'Drag and drop any card to reposition it, or use the arrow buttons to move up/down and toggle widths.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={resetToDefaultLayout} className={fluentBtnSecondary}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'استعادة الافتراضي' : 'Reset Default'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className={fluentBtnSecondary}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'قائمة التخصيص' : 'Customizer List'}</span>
            </button>
            <button type="button" onClick={() => setEditMode(false)} className={fluentBtnPrimary}>
              <Check className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'حفظ وإنهاء' : 'Done'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Customizable Dynamic Widgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {visibleConfigs.map((config, index) => {
          const meta = WIDGET_METAS[config.id];
          const spanClass = getWidgetSpanClass(config.id, config.width);
          const isDragging = draggedIndex === index;
          const isOver = dragOverIndex === index;

          return (
            <div
              key={config.id}
              draggable={editMode}
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              onDragEnd={handleDragEnd}
              className={`${spanClass} relative transition-all duration-200 ${
                isDragging
                  ? 'opacity-35 scale-[0.99] ring-2 ring-dashed ring-teal-500 rounded-xl'
                  : isOver
                    ? 'ring-2 ring-teal-600 ring-offset-2 rounded-xl'
                    : ''
              }`}
            >
              {/* Inline Drag and Management Bar when Edit Mode is active */}
              {editMode && (
                <div className="mb-2 px-3 py-1.5 bg-slate-900 text-white rounded-lg flex items-center justify-between text-xs shadow-md border border-slate-800 select-none">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-slate-800 text-teal-400"
                      title={lang === 'ar' ? 'اسحب لإعادة الترتيب' : 'Drag to reposition'}
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <span className="font-semibold text-slate-200 truncate text-[11px]">
                      {localize(meta.title, lang)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {/* Width toggle button */}
                    {meta.allowedWidths.length > 1 && (
                      <button
                        type="button"
                        onClick={() => toggleWidgetWidth(config.id)}
                        className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                        title={
                          config.width === 'full'
                            ? lang === 'ar'
                              ? 'عرض مجزأ'
                              : 'Split column'
                            : lang === 'ar'
                              ? 'عرض كامل'
                              : 'Full width'
                        }
                      >
                        {config.width === 'full' ? (
                          <Columns2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {/* Move Up */}
                    <button
                      type="button"
                      onClick={() => moveWidget(index, index - 1)}
                      disabled={index === 0}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      title={lang === 'ar' ? 'تحريك لأعلى / لليسار' : 'Move earlier'}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>

                    {/* Move Down */}
                    <button
                      type="button"
                      onClick={() => moveWidget(index, index + 1)}
                      disabled={index === visibleConfigs.length - 1}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      title={lang === 'ar' ? 'تحريك لأسفل / لليمين' : 'Move later'}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    {/* Hide Button */}
                    <button
                      type="button"
                      onClick={() => hideWidget(config.id)}
                      className="p-1 rounded text-slate-300 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                      title={lang === 'ar' ? 'إخفاء من الواجهة' : 'Hide card'}
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Render Card Content */}
              {renderWidgetContent(config.id)}
            </div>
          );
        })}
      </div>

      {/* Modal Customizer Drawer */}
      <DashboardCustomizerModal
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
        configs={widgetConfigs}
        onChange={saveConfigs}
        onReset={resetToDefaultLayout}
        lang={lang}
      />
    </div>
  );
}
