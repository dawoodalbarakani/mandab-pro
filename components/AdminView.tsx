"use client";

import React, { useMemo, useState } from "react";
import { Check, Download, Plus, RotateCcw, Search, X } from "lucide-react";
import { useMandab } from "./MandabContext";
import { ALL_PERMISSIONS, getRoleDefinition, ROLES } from "@/lib/rbac";
import { Warehouse } from "@/lib/types";
import { downloadCsv, formatDateTime, formatNumber, localize } from "@/lib/utils";

type AdminTab = "audit_log" | "departments" | "warehouses" | "roles";

export default function AdminView() {
  const { state, t, lang, can, addDepartment, addWarehouse, resetDemoData } = useMandab();
  const [tab, setTab] = useState<AdminTab>("audit_log");
  const [logQuery, setLogQuery] = useState("");

  // Department modal
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptCode, setDeptCode] = useState("");
  const [deptNameEn, setDeptNameEn] = useState("");
  const [deptNameAr, setDeptNameAr] = useState("");
  const [deptBuildingEn, setDeptBuildingEn] = useState("Tower A");
  const [deptBuildingAr, setDeptBuildingAr] = useState("البرج أ");
  const [deptFloor, setDeptFloor] = useState("1");
  const [deptRooms, setDeptRooms] = useState("10");
  const [deptHeadEn, setDeptHeadEn] = useState("");

  // Warehouse modal
  const [whOpen, setWhOpen] = useState(false);
  const [whCode, setWhCode] = useState("");
  const [whNameEn, setWhNameEn] = useState("");
  const [whNameAr, setWhNameAr] = useState("");
  const [whBuildingEn, setWhBuildingEn] = useState("Logistics Center");
  const [whType, setWhType] = useState<Warehouse["type"]>("consumables");
  const [whManagerEn, setWhManagerEn] = useState("");

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    if (!q) return state.auditLogs;
    return state.auditLogs.filter((entry) =>
      [
        entry.id,
        entry.action,
        entry.entityId,
        entry.actorName.en,
        entry.actorName.ar,
        entry.summary.en,
        entry.summary.ar,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [state.auditLogs, logQuery]);

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptCode.trim() || !deptNameEn.trim()) return;
    const res = await addDepartment({
      code: deptCode.trim().toUpperCase(),
      name: { en: deptNameEn.trim(), ar: deptNameAr.trim() || deptNameEn.trim() },
      building: { en: deptBuildingEn.trim(), ar: deptBuildingAr.trim() || deptBuildingEn.trim() },
      floor: deptFloor.trim() || "1",
      roomCount: Math.max(1, Number(deptRooms) || 1),
      headName: { en: deptHeadEn.trim() || "—", ar: deptHeadEn.trim() || "—" },
    });
    if (res.ok) {
      setDeptOpen(false);
      setDeptCode("");
      setDeptNameEn("");
      setDeptNameAr("");
      setDeptHeadEn("");
    }
  };

  const handleAddWh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whCode.trim() || !whNameEn.trim()) return;
    const res = await addWarehouse({
      code: whCode.trim().toUpperCase(),
      name: { en: whNameEn.trim(), ar: whNameAr.trim() || whNameEn.trim() },
      building: { en: whBuildingEn.trim(), ar: whBuildingEn.trim() },
      type: whType,
      managerName: { en: whManagerEn.trim() || "—", ar: whManagerEn.trim() || "—" },
    });
    if (res.ok) {
      setWhOpen(false);
      setWhCode("");
      setWhNameEn("");
      setWhNameAr("");
      setWhManagerEn("");
    }
  };

  const handleExportLogs = () => {
    downloadCsv(
      `mandab-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Log ID", "Timestamp", "Actor", "Role", "Action", "Entity Type", "Entity ID", "Summary"],
      filteredLogs.map((entry) => [
        entry.id,
        entry.timestamp,
        localize(entry.actorName, lang),
        localize(getRoleDefinition(entry.actorRole).label, lang),
        entry.action,
        entry.entityType,
        entry.entityId,
        localize(entry.summary, lang),
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t.admin.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.admin.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {can("admin:manage") && (
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.admin.resetData}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit overflow-x-auto max-w-full">
        {(
          [
            ["audit_log", t.admin.tabAuditLog],
            ["departments", t.admin.tabDepartments],
            ["warehouses", t.admin.tabWarehouses],
            ["roles", t.admin.tabRoles],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Audit Log */}
      {tab === "audit_log" && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder={t.common.searchPlaceholder}
                className="w-full ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            {can("export:csv") && (
              <button
                type="button"
                onClick={handleExportLogs}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-500" />
                {t.common.exportCsv}
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.date}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.actor}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.action}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.entity}</th>
                    <th className="px-4 py-3 text-start">{t.admin.details}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateTime(entry.timestamp, lang)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <p className="font-medium text-slate-900">{localize(entry.actorName, lang)}</p>
                        <p className="text-slate-500 mt-0.5">
                          {localize(getRoleDefinition(entry.actorRole).label, lang)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-teal-800 whitespace-nowrap">
                        {entry.action}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {entry.entityId}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 min-w-[240px]">
                        {localize(entry.summary, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Departments */}
      {tab === "departments" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.tabDepartments}</h2>
            {can("admin:manage") && (
              <button
                type="button"
                onClick={() => setDeptOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.admin.addDepartment}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3 text-start">{t.admin.deptCode}</th>
                  <th className="px-4 py-3 text-start">{t.common.department}</th>
                  <th className="px-4 py-3 text-start">{t.common.location}</th>
                  <th className="px-4 py-3 text-end">{t.admin.roomCount}</th>
                  <th className="px-4 py-3 text-end">{t.nav.assets}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.departments.map((d) => {
                  const assetCount = state.assets.filter(
                    (a) => a.departmentId === d.id && a.status !== "deactivated"
                  ).length;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-teal-800">
                        {d.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{localize(d.name, lang)}</p>
                        <p className="text-xs text-slate-500">{localize(d.headName, lang)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {localize(d.building, lang)} · {t.common.floor} {d.floor}
                      </td>
                      <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-700">
                        {formatNumber(d.roomCount, lang)}
                      </td>
                      <td className="px-4 py-3 text-end font-mono font-semibold tabular-nums text-slate-900">
                        {formatNumber(assetCount, lang)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Warehouses */}
      {tab === "warehouses" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.tabWarehouses}</h2>
            {can("admin:manage") && (
              <button
                type="button"
                onClick={() => setWhOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.admin.addWarehouse}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3 text-start">{t.admin.deptCode}</th>
                  <th className="px-4 py-3 text-start">{t.common.warehouse}</th>
                  <th className="px-4 py-3 text-start">{t.common.building}</th>
                  <th className="px-4 py-3 text-end">SKUs</th>
                  <th className="px-4 py-3 text-end">{t.inventory.totalOnHand}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.warehouses.map((w) => {
                  const skuCount = state.supplies.filter((s) => (s.stockByWarehouse[w.id] ?? 0) > 0).length;
                  const totalUnits = state.supplies.reduce(
                    (sum, s) => sum + (s.stockByWarehouse[w.id] ?? 0),
                    0
                  );
                  return (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-teal-800">
                        {w.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{localize(w.name, lang)}</p>
                        <p className="text-xs text-slate-500">{localize(w.managerName, lang)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {localize(w.building, lang)}
                      </td>
                      <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-700">
                        {formatNumber(skuCount, lang)}
                      </td>
                      <td className="px-4 py-3 text-end font-mono font-semibold tabular-nums text-slate-900">
                        {formatNumber(totalUnits, lang)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Roles & Permissions Matrix */}
      {tab === "roles" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.permissionMatrix}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                  <th className="px-4 py-3 text-start min-w-[200px] sticky start-0 bg-slate-50 z-10">
                    {t.admin.permission}
                  </th>
                  {ROLES.map((r) => (
                    <th key={r.id} className="px-3 py-3 text-center whitespace-nowrap font-medium">
                      {localize(r.label, lang)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ALL_PERMISSIONS.map((perm) => (
                  <tr key={perm.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-800 sticky start-0 bg-white">
                      {localize(perm.label, lang)}
                    </td>
                    {ROLES.map((r) => {
                      const allowed = r.permissions.includes(perm.id);
                      return (
                        <td key={`${perm.id}-${r.id}`} className="px-3 py-2.5 text-center">
                          {allowed ? (
                            <Check className="w-4 h-4 text-teal-700 mx-auto" />
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Department Modal */}
      {deptOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddDept} className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.admin.addDepartment}</h2>
              <button type="button" onClick={() => setDeptOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.deptCode} *</label>
                <input required value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="CARD" className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.roomCount}</label>
                <input type="number" min={1} value={deptRooms} onChange={(e) => setDeptRooms(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.deptNameEn} *</label>
                <input required value={deptNameEn} onChange={(e) => setDeptNameEn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.deptNameAr}</label>
                <input dir="rtl" value={deptNameAr} onChange={(e) => setDeptNameAr(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.buildingEn}</label>
                <input value={deptBuildingEn} onChange={(e) => setDeptBuildingEn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.buildingAr}</label>
                <input dir="rtl" value={deptBuildingAr} onChange={(e) => setDeptBuildingAr(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.floor}</label>
                <input value={deptFloor} onChange={(e) => setDeptFloor(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.headEn}</label>
                <input value={deptHeadEn} onChange={(e) => setDeptHeadEn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setDeptOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer">{t.common.cancel}</button>
              <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Warehouse Modal */}
      {whOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddWh} className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.admin.addWarehouse}</h2>
              <button type="button" onClick={() => setWhOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.deptCode} *</label>
                <input required value={whCode} onChange={(e) => setWhCode(e.target.value)} placeholder="WH-ORTH" className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.warehouseType}</label>
                <select value={whType} onChange={(e) => setWhType(e.target.value as Warehouse["type"])} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="medical">Medical</option>
                  <option value="consumables">Consumables</option>
                  <option value="surgical">Surgical</option>
                  <option value="pharmacy">Pharmacy</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.warehouse} (EN) *</label>
                <input required value={whNameEn} onChange={(e) => setWhNameEn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.warehouse} (AR)</label>
                <input dir="rtl" value={whNameAr} onChange={(e) => setWhNameAr(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.buildingEn}</label>
                <input value={whBuildingEn} onChange={(e) => setWhBuildingEn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.admin.managerEn}</label>
                <input value={whManagerEn} onChange={(e) => setWhManagerEn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setWhOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer">{t.common.cancel}</button>
              <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
