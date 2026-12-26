"use client";

import React, { useMemo } from "react";
import { ArrowRight, ArrowLeft, Plus, QrCode, ArrowLeftRight } from "lucide-react";
import { useMandab } from "./MandabContext";
import { formatDateTime, formatNumber, getDaysUntil, localize } from "@/lib/utils";
import { AssetCategory } from "@/lib/types";
import { getRoleDefinition } from "@/lib/rbac";

export default function DashboardView() {
  const {
    state,
    t,
    lang,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    setScannerOpen,
    can,
  } = useMandab();

  const ArrowIcon = lang === "ar" ? ArrowLeft : ArrowRight;

  const metrics = useMemo(() => {
    const activeAssets = state.assets.filter((a) => a.status !== "deactivated");
    const openCustody = state.custodyRecords.filter((c) => c.status !== "returned");
    const overdueOrPending = state.custodyRecords.filter(
      (c) => c.status === "overdue" || c.status === "pending_ack"
    );
    const lowStock = state.supplies.filter((item) => {
      const total = Object.values(item.stockByWarehouse).reduce((acc, v) => acc + v, 0);
      return total <= item.minStock;
    });
    const expiringSoon = state.supplies.filter((item) => {
      const d = getDaysUntil(item.expiryDate);
      return d !== null && d <= 90;
    });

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
      byCategory,
      byDepartment,
      maxDeptCount: Math.max(1, ...byDepartment.map((d) => d.count)),
    };
  }, [state.assets, state.custodyRecords, state.departments, state.supplies]);

  const kpis = [
    {
      label: t.dashboard.totalAssets,
      value: metrics.activeAssetsCount,
      sub: t.dashboard.assetsSub,
      tone: "text-slate-900",
      onClick: () => setActiveNav("assets"),
    },
    {
      label: t.dashboard.activeCustody,
      value: metrics.openCustodyCount,
      sub: t.dashboard.custodySub,
      tone: "text-slate-900",
      onClick: () => setActiveNav("custody"),
    },
    {
      label: t.dashboard.overdueHandovers,
      value: metrics.overdueOrPending.length,
      sub: t.dashboard.overdueSub,
      tone: metrics.overdueOrPending.length > 0 ? "text-amber-700" : "text-slate-900",
      onClick: () => setActiveNav("custody"),
    },
    {
      label: t.dashboard.lowStockItems,
      value: metrics.lowStock.length,
      sub: t.dashboard.lowStockSub,
      tone: metrics.lowStock.length > 0 ? "text-red-700" : "text-slate-900",
      onClick: () => setActiveNav("inventory"),
    },
  ];

  const categories: AssetCategory[] = ["medical", "it_equipment", "furniture", "non_medical"];

  return (
    <div className="space-y-6">
      {/* Page Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t.dashboard.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-teal-700" />
            {t.common.scanLabel}
          </button>
          {can("inventory:move") && (
            <button
              type="button"
              onClick={() => setActiveNav("inventory")}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-slate-500" />
              {t.dashboard.quickMovement}
            </button>
          )}
          {can("asset:create") && (
            <button
              type="button"
              onClick={() => setActiveNav("assets")}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.dashboard.quickRegister}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip — single elevation, hairline borders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-200 overflow-hidden">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="text-start p-5 hover:bg-slate-50/80 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums font-mono ${kpi.tone}`}>
              {formatNumber(kpi.value, lang)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
          </button>
        ))}
      </div>

      {/* Distributions Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              {t.dashboard.assetsByDepartment}
            </h2>
            <button
              type="button"
              onClick={() => setActiveNav("assets")}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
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
                    <span className="font-medium text-slate-800 truncate">
                      {localize(dept.name, lang)}{" "}
                      <span className="text-slate-400 font-mono">· {dept.code}</span>
                    </span>
                    <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                      {formatNumber(count, lang)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(count > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            {t.dashboard.assetsByCategory}
          </h2>
          <div className="divide-y divide-slate-100">
            {categories.map((cat) => {
              const count = metrics.byCategory[cat];
              const share =
                metrics.activeAssetsCount > 0
                  ? Math.round((count / metrics.activeAssetsCount) * 100)
                  : 0;
              return (
                <div key={cat} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{t.categories[cat]}</p>
                    <div className="mt-1.5 h-1.5 w-40 max-w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-700 rounded-full"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-sm font-semibold font-mono text-slate-900 tabular-nums">
                      {formatNumber(count, lang)}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">{share}%</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Attention Queue & Recent Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t.dashboard.attentionQueue}</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {metrics.overdueOrPending.length + metrics.lowStock.length + metrics.expiringSoon.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {metrics.overdueOrPending.length === 0 &&
            metrics.lowStock.length === 0 &&
            metrics.expiringSoon.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">{t.dashboard.noAlerts}</p>
            ) : (
              <>
                {metrics.overdueOrPending.slice(0, 3).map((rec) => {
                  const asset = state.assets.find((a) => a.id === rec.assetId);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        setActiveNav("custody");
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
                          {" · "}
                          {localize(rec.assigneeName, lang)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          rec.status === "overdue" ? "text-red-700" : "text-amber-700"
                        }`}
                      >
                        {t.custodyStatuses[rec.status]}
                      </span>
                    </button>
                  );
                })}

                {metrics.lowStock.slice(0, 3).map((item) => {
                  const total = Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0);
                  return (
                    <button
                      key={`low-${item.id}`}
                      type="button"
                      onClick={() => {
                        setActiveNav("inventory");
                        setFocusedSupplyId(item.id);
                      }}
                      className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {localize(item.name, lang)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {item.sku} · {formatNumber(total, lang)} / {formatNumber(item.minStock, lang)}{" "}
                          <span className="font-sans">{localize(item.unit, lang)}</span>
                        </p>
                      </div>
                      <span className="text-xs font-medium text-red-700 shrink-0">
                        {t.inventory.lowStockFlag}
                      </span>
                    </button>
                  );
                })}

                {metrics.expiringSoon.slice(0, 2).map((item) => {
                  const days = getDaysUntil(item.expiryDate) ?? 0;
                  return (
                    <button
                      key={`exp-${item.id}`}
                      type="button"
                      onClick={() => {
                        setActiveNav("inventory");
                        setFocusedSupplyId(item.id);
                      }}
                      className="w-full px-5 py-3.5 text-start flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {localize(item.name, lang)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">
                          {item.batchNumber} · {item.expiryDate}
                        </p>
                      </div>
                      <span className={`text-xs font-medium shrink-0 tabular-nums ${days <= 0 ? "text-red-700" : "text-amber-700"}`}>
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

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t.dashboard.recentAudit}</h2>
            <button
              type="button"
              onClick={() => setActiveNav("admin")}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
            >
              {t.dashboard.viewAll}
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {state.auditLogs.slice(0, 6).map((entry) => (
              <div key={entry.id} className="px-5 py-3">
                <p className="text-xs font-medium text-slate-800 leading-relaxed">
                  {localize(entry.summary, lang)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {localize(entry.actorName, lang)} · {localize(getRoleDefinition(entry.actorRole).label, lang)} ·{" "}
                  <span className="font-mono tabular-nums">{formatDateTime(entry.timestamp, lang)}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
