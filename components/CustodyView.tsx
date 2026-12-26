"use client";

import React, { useMemo, useState } from "react";
import { Check, CornerDownLeft, Plus, Search, X } from "lucide-react";
import { useMandab } from "./MandabContext";
import { AssetCondition, CustodyRecord, CustodyStatus } from "@/lib/types";
import { formatDate, formatNumber, localize } from "@/lib/utils";

const statusStyle: Record<CustodyStatus, string> = {
  pending_ack: "text-amber-700",
  acknowledged: "text-emerald-700",
  returned: "text-slate-500",
  overdue: "text-red-700",
};

export default function CustodyView() {
  const {
    state,
    t,
    lang,
    can,
    assignCustody,
    acknowledgeCustody,
    returnCustody,
    setActiveNav,
    setFocusedAssetId,
  } = useMandab();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending_only" | CustodyStatus>("all");

  const [assignOpen, setAssignOpen] = useState(false);
  const [assetId, setAssetId] = useState(state.assets[0]?.id ?? "");
  const [assigneeType, setAssigneeType] = useState<"employee" | "department">("employee");
  const [assigneeId, setAssigneeId] = useState(state.staff[0]?.id ?? "");
  const [dueAckDate, setDueAckDate] = useState(() =>
    new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [conditionAtHandover, setConditionAtHandover] = useState<AssetCondition>("good");
  const [notes, setNotes] = useState("");

  const [returningRecord, setReturningRecord] = useState<CustodyRecord | null>(null);
  const [returnCondition, setReturnCondition] = useState<AssetCondition>("good");
  const [returnNotes, setReturnNotes] = useState("");

  const counts = useMemo(
    () => ({
      active: state.custodyRecords.filter((r) => r.status !== "returned").length,
      overdue: state.custodyRecords.filter(
        (r) => r.status === "overdue" || r.status === "pending_ack"
      ).length,
      total: state.custodyRecords.length,
    }),
    [state.custodyRecords]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.custodyRecords.filter((rec) => {
      if (statusFilter === "pending_only") {
        if (rec.status !== "overdue" && rec.status !== "pending_ack") return false;
      } else if (statusFilter !== "all" && rec.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const asset = state.assets.find((a) => a.id === rec.assetId);
      const hay = [
        rec.id,
        rec.assetId,
        asset?.name.en ?? "",
        asset?.name.ar ?? "",
        rec.assigneeName.en,
        rec.assigneeName.ar,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [state.custodyRecords, state.assets, query, statusFilter]);

  const activeAssets = useMemo(
    () => state.assets.filter((a) => a.status !== "deactivated"),
    [state.assets]
  );

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await assignCustody({
      assetId,
      assigneeType,
      assigneeId,
      dueAckDate,
      conditionAtHandover,
      notes: notes.trim() || undefined,
    });
    if (res.ok) {
      setAssignOpen(false);
      setNotes("");
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returningRecord) return;
    const res = await returnCustody(returningRecord.id, returnCondition, returnNotes.trim() || undefined);
    if (res.ok) {
      setReturningRecord(null);
      setReturnNotes("");
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {t.custody.title}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t.custody.subtitle}</p>
        </div>
        {can("custody:assign") && (
          <button
            type="button"
            onClick={() => {
              setAssetId(activeAssets[0]?.id ?? "");
              setAssigneeType("employee");
              setAssigneeId(state.staff[0]?.id ?? "");
              setAssignOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.custody.assignNew}
          </button>
        )}
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-200 overflow-hidden">
        <div className="p-4">
          <p className="text-xs text-slate-500">{t.custody.activeCustodies}</p>
          <p className="mt-1 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {formatNumber(counts.active, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">{t.custody.overdueCount}</p>
          <p className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${counts.overdue > 0 ? "text-amber-700" : "text-slate-900"}`}>
            {formatNumber(counts.overdue, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">{t.custody.totalRecords}</p>
          <p className="mt-1 text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {formatNumber(counts.total, lang)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="w-full ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              ["all", t.common.all],
              ["pending_only", t.custody.pendingOnly],
              ["acknowledged", t.custodyStatuses.acknowledged],
              ["returned", t.custodyStatuses.returned],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === key
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.assetId}</th>
                <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.custodian}</th>
                <th className="px-4 py-3 text-start whitespace-nowrap">{t.custody.handoverDate}</th>
                <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    {t.common.noResults}
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const asset = state.assets.find((a) => a.id === rec.assetId);
                  const dept = state.departments.find((d) => d.id === rec.departmentId);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 align-top">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveNav("assets");
                            setFocusedAssetId(rec.assetId);
                          }}
                          className="font-mono text-xs font-medium text-teal-800 hover:underline cursor-pointer"
                        >
                          {rec.assetId}
                        </button>
                        <p className="font-medium text-slate-900 mt-0.5">
                          {asset ? localize(asset.name, lang) : "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="font-medium text-slate-800">
                          {localize(rec.assigneeName, lang)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {rec.assigneeType === "employee"
                            ? t.custody.employee
                            : t.custody.departmentOption}
                          {dept ? ` · ${localize(dept.name, lang)}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap text-xs">
                        <p className="font-mono text-slate-800 tabular-nums">
                          {formatDate(rec.handoverDate, lang)}
                        </p>
                        <p className="text-slate-500 mt-0.5">
                          {t.custody.handedOverBy}: {localize(rec.handedOverBy, lang)}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span className={`text-xs font-medium ${statusStyle[rec.status]}`}>
                          {t.custodyStatuses[rec.status]}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {rec.returnDate
                            ? `${t.custody.returnedDate}: ${formatDate(rec.returnDate, lang)}`
                            : rec.acknowledgedDate
                            ? `${t.custody.ackDate}: ${formatDate(rec.acknowledgedDate, lang)}`
                            : formatDate(rec.dueAckDate, lang)}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(rec.status === "pending_ack" || rec.status === "overdue") &&
                            can("custody:acknowledge") && (
                              <button
                                type="button"
                                onClick={() => acknowledgeCustody(rec.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                {t.custody.acknowledge}
                              </button>
                            )}
                          {rec.status !== "returned" && can("custody:return") && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturningRecord(rec);
                                setReturnCondition(rec.conditionAtHandover);
                                setReturnNotes("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
                            >
                              <CornerDownLeft className="w-3.5 h-3.5" />
                              {t.custody.returnAsset}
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
      </div>

      {/* Assign Custody Modal */}
      {assignOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAssignSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.custody.assignNew}</h2>
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.custody.selectAsset}
                </label>
                <select
                  required
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {activeAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id} — {localize(a.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.custody.assigneeType}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["employee", "department"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setAssigneeType(mode);
                        setAssigneeId(
                          mode === "employee"
                            ? state.staff[0]?.id ?? ""
                            : state.departments[0]?.id ?? ""
                        );
                      }}
                      className={`py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        assigneeType === mode
                          ? "bg-teal-50 border-teal-700 text-teal-900"
                          : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      {mode === "employee" ? t.custody.employee : t.custody.departmentOption}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.custody.selectAssignee}
                </label>
                <select
                  required
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {assigneeType === "employee"
                    ? state.staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {localize(s.name, lang)} · {s.employeeCode}
                        </option>
                      ))
                    : state.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {localize(d.name, lang)} · {d.code}
                        </option>
                      ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.custody.dueAckDate}
                  </label>
                  <input
                    type="date"
                    required
                    value={dueAckDate}
                    onChange={(e) => setDueAckDate(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.custody.handoverCondition}
                  </label>
                  <select
                    value={conditionAtHandover}
                    onChange={(e) => setConditionAtHandover(e.target.value as AssetCondition)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="excellent">{t.conditions.excellent}</option>
                    <option value="good">{t.conditions.good}</option>
                    <option value="fair">{t.conditions.fair}</option>
                    <option value="poor">{t.conditions.poor}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.notes}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Return Modal */}
      {returningRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReturnSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {t.custody.returnModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setReturningRecord(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <p className="text-xs text-slate-600">
                <span className="font-mono font-medium text-teal-800">
                  {returningRecord.assetId}
                </span>{" "}
                · {localize(returningRecord.assigneeName, lang)}
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.custody.returnCondition}
                </label>
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value as AssetCondition)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="excellent">{t.conditions.excellent}</option>
                  <option value="good">{t.conditions.good}</option>
                  <option value="fair">{t.conditions.fair}</option>
                  <option value="poor">{t.conditions.poor}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.notes}
                </label>
                <textarea
                  rows={2}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturningRecord(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.custody.returnAsset}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
