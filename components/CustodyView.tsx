"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CornerDownLeft,
  Eye,
  FileSignature,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Stethoscope,
  Wrench,
  X,
} from "lucide-react";
import { useMandab } from "./MandabContext";
import {
  Asset,
  AssetCondition,
  CustodyReceiptChecklist,
  CustodyRecord,
  CustodyStatus,
  Department,
  ReceiptSignoffRole,
} from "@/lib/types";
import { formatDate, formatDateTime, formatNumber, localize } from "@/lib/utils";
import { QrCodeGraphic } from "./BarcodeQr";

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
  const [receiptRecord, setReceiptRecord] = useState<CustodyRecord | null>(null);

  const counts = useMemo(
    () => ({
      active: state.custodyRecords.filter((r) => r.status !== "returned").length,
      overdue: state.custodyRecords.filter(
        (r) => r.status === "overdue" || r.status === "pending_ack"
      ).length,
      overdueOnly: state.custodyRecords.filter((r) => r.status === "overdue").length,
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

      {/* Overdue auto-flag banner */}
      {counts.overdueOnly > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              {lang === "ar"
                ? `تم تمييز ${counts.overdueOnly} سجل عهدة تلقائياً كـ «متأخر» لتجاوز تاريخ الاستحقاق دون تأكيد استلام.`
                : `${counts.overdueOnly} custody handover(s) were automatically flagged overdue past their acknowledgment due date.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter("pending_only")}
            className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === "ar" ? "تصفية المتأخرة" : "View Pending"}
          </button>
        </div>
      )}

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
                      <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                        <div className="flex items-center gap-1.5 max-w-[260px] truncate">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNav("assets");
                              setFocusedAssetId(rec.assetId);
                            }}
                            className="font-mono text-xs font-medium text-teal-800 hover:underline shrink-0 cursor-pointer"
                          >
                            {rec.assetId}
                          </button>
                          <span className="text-slate-300 shrink-0">·</span>
                          <span className="font-medium text-slate-900 truncate">
                            {asset ? localize(asset.name, lang) : "—"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                        <span className="font-medium text-slate-800">
                          {localize(rec.assigneeName, lang)}
                        </span>
                        <span className="text-xs text-slate-500 ms-1.5">
                          ·{" "}
                          {rec.assigneeType === "employee"
                            ? t.custody.employee
                            : t.custody.departmentOption}
                          {dept ? ` · ${localize(dept.name, lang)}` : ""}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle whitespace-nowrap text-xs">
                        <span className="font-mono text-slate-800 tabular-nums">
                          {formatDate(rec.handoverDate, lang)}
                        </span>
                        <span className="text-slate-500 ms-1.5">
                          · {localize(rec.handedOverBy, lang)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                        <span className={`text-xs font-medium ${statusStyle[rec.status]}`}>
                          {t.custodyStatuses[rec.status]}
                        </span>
                        <span className="text-[11px] text-slate-500 ms-1.5 font-mono tabular-nums">
                          ·{" "}
                          {rec.returnDate
                            ? `${t.custody.returnedDate}: ${formatDate(rec.returnDate, lang)}`
                            : rec.acknowledgedDate
                            ? `${t.custody.ackDate}: ${formatDate(rec.acknowledgedDate, lang)}`
                            : formatDate(rec.dueAckDate, lang)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReceiptRecord(rec)}
                            title={
                              lang === "ar"
                                ? "معاينة وتوقيع محضر الاستلام"
                                : "Signature & Receipt Preview"
                            }
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-teal-800 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 transition-colors cursor-pointer"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {rec.recipientSignature || rec.signoffSignature
                                ? lang === "ar"
                                  ? "موقّع · طباعة"
                                  : "Signed · Print"
                                : lang === "ar"
                                ? "السند"
                                : "Receipt"}
                            </span>
                          </button>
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
      {/* Printable Custody Handover Receipt with Digital Signature Preview */}
      {receiptRecord && (
        <CustodyReceiptModal
          record={state.custodyRecords.find((r) => r.id === receiptRecord.id) ?? receiptRecord}
          asset={state.assets.find((a) => a.id === receiptRecord.assetId)}
          department={state.departments.find((d) => d.id === receiptRecord.departmentId)}
          onClose={() => setReceiptRecord(null)}
        />
      )}
    </div>
  );
}

function SignaturePad({
  label,
  hint,
  initialValue,
  onChange,
  clearLabel,
}: {
  label: string;
  hint?: string;
  initialValue?: string;
  onChange: (dataUrl: string | undefined) => void;
  clearLabel: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!initialValue) return;
    const img = new window.Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = initialValue;
  }, [initialValue]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const commitCanvas = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onChange(undefined);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-800">{label}</p>
          {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
        </div>
        <button
          type="button"
          onClick={clear}
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          {clearLabel}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={480}
        height={128}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={commitCanvas}
        onPointerLeave={commitCanvas}
        className="w-full h-28 bg-slate-50 border border-dashed border-slate-400 rounded-lg touch-none cursor-crosshair"
      />
    </div>
  );
}

const SIGNOFF_ROLE_OPTIONS: {
  id: ReceiptSignoffRole;
  en: string;
  ar: string;
}[] = [
  { id: "doctor", en: "Doctor / Attending Physician", ar: "طبيب / استشاري" },
  { id: "technician", en: "Biomedical Technician", ar: "فني أجهزة طبية" },
  { id: "officer", en: "Asset / Custody Officer", ar: "مسؤول الأصول / العهدة" },
];

function CustodyReceiptModal({
  record,
  asset,
  department,
  onClose,
}: {
  record: CustodyRecord;
  asset?: Asset;
  department?: Department;
  onClose: () => void;
}) {
  const { state, lang, t, can, signCustodyReceipt } = useMandab();

  const canSign =
    can("custody:acknowledge") || can("custody:assign") || can("maintenance:manage");

  const defaultTab: "sign" | "preview" =
    record.recipientSignature || record.signoffSignature || !canSign ? "preview" : "sign";
  const [modalTab, setModalTab] = useState<"sign" | "preview">(defaultTab);

  const [recipientSig, setRecipientSig] = useState<string | undefined>(record.recipientSignature);
  const [signoffRole, setSignoffRole] = useState<ReceiptSignoffRole>(
    record.signoffRole ?? "doctor"
  );
  const [signoffName, setSignoffName] = useState<string>(record.signoffName ?? "");
  const [signoffBadge, setSignoffBadge] = useState<string>(record.signoffBadge ?? "");
  const [signoffSig, setSignoffSig] = useState<string | undefined>(record.signoffSignature);
  const [checklist, setChecklist] = useState<CustodyReceiptChecklist>(
    record.inspectionChecklist ?? {
      visualOk: true,
      functionalOk: true,
      accessoriesOk: true,
    }
  );
  const [markAcknowledged, setMarkAcknowledged] = useState<boolean>(
    record.status === "pending_ack" || record.status === "overdue"
  );
  const [saving, setSaving] = useState(false);

  const selectedRoleLabel =
    SIGNOFF_ROLE_OPTIONS.find((r) => r.id === signoffRole) ?? SIGNOFF_ROLE_OPTIONS[0];

  const handleSaveSignatures = async () => {
    setSaving(true);
    const res = await signCustodyReceipt({
      custodyId: record.id,
      signoffRole,
      signoffName: signoffName.trim() || localize(record.handedOverBy, lang),
      signoffBadge: signoffBadge.trim() || undefined,
      recipientSignature: recipientSig,
      signoffSignature: signoffSig,
      inspectionChecklist: checklist,
      markAcknowledged:
        markAcknowledged &&
        can("custody:acknowledge") &&
        (record.status === "pending_ack" || record.status === "overdue"),
    });
    setSaving(false);
    if (res.ok) {
      setModalTab("preview");
    }
  };

  const handlePrint = () => {
    if (modalTab !== "preview") {
      setModalTab("preview");
      window.requestAnimationFrame(() => {
        window.setTimeout(() => window.print(), 60);
      });
    } else {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === "ar" ? "سند استلام وتسليم عهدة" : "Custody Handover Receipt"}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              {lang === "ar"
                ? "سند تسليم عهدة والتوقيع الرقمي"
                : "Custody Handover Receipt & Digital Sign-Off"}
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
              {record.id} · {record.assetId}
              {record.signedAt
                ? ` · ${lang === "ar" ? "موقّع" : "Signed"} ${formatDateTime(record.signedAt, lang)}`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {canSign && (
                <button
                  type="button"
                  onClick={() => setModalTab("sign")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    modalTab === "sign"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  {lang === "ar" ? "التوقيع والفحص" : "Sign & Prepare"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setModalTab("preview")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  modalTab === "preview"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {lang === "ar" ? "معاينة الطباعة" : "Printable Preview"}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
          {modalTab === "sign" ? (
            <div className="space-y-4">
              {/* Inspection Checklist */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {lang === "ar"
                    ? "قائمة الفحص الفني والسريري قبل التسليم"
                    : "Pre-Handover Inspection Checklist"}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {(
                    [
                      [
                        "visualOk",
                        lang === "ar"
                          ? "سلامة الهيكل الخارجي"
                          : "Visual & housing intact",
                      ],
                      [
                        "functionalOk",
                        lang === "ar"
                          ? "التشغيل والمعايرة معتمدة"
                          : "Functional & calibration OK",
                      ],
                      [
                        "accessoriesOk",
                        lang === "ar"
                          ? "اكتمال الكوابل والملحقات"
                          : "Cables & accessories complete",
                      ],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checklist[key]}
                        onChange={(e) =>
                          setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-slate-800 font-medium">{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Pad 1: Recipient Signature */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <SignaturePad
                  label={
                    lang === "ar"
                      ? `توقيع المستلم الرقمي (${localize(record.assigneeName, lang)})`
                      : `Recipient Digital Signature (${localize(record.assigneeName, lang)})`
                  }
                  hint={
                    lang === "ar"
                      ? "ارسم توقيع أمين العهدة أو ممثل القسم المستلم."
                      : "Draw the receiving custodian or department representative signature."
                  }
                  initialValue={recipientSig}
                  onChange={setRecipientSig}
                  clearLabel={lang === "ar" ? "مسح التوقيع" : "Clear"}
                />
                {(record.status === "pending_ack" || record.status === "overdue") &&
                  can("custody:acknowledge") && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={markAcknowledged}
                        onChange={(e) => setMarkAcknowledged(e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>
                        {lang === "ar"
                          ? "تأكيد استلام العهدة وتحديث الحالة إلى «مستلمة» عند الحفظ"
                          : "Also mark this custody handover as Acknowledged when saving"}
                      </span>
                    </label>
                  )}
              </div>

              {/* Pad 2: Doctor / Technician Sign-Off */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {signoffRole === "doctor" ? (
                      <Stethoscope className="w-4 h-4 text-teal-700" />
                    ) : (
                      <Wrench className="w-4 h-4 text-teal-700" />
                    )}
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                      {lang === "ar"
                        ? "اعتماد الطبيب أو فني الأجهزة الطبية"
                        : "Doctor / Biomedical Technician Sign-Off"}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-[11px]">
                    {SIGNOFF_ROLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSignoffRole(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                          signoffRole === opt.id
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {lang === "ar" ? opt.ar : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {lang === "ar" ? "اختيار سريع من الكادر" : "Quick Select Staff"}
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        const stf = state.staff.find((s) => s.id === e.target.value);
                        if (!stf) return;
                        setSignoffName(localize(stf.name, lang));
                        setSignoffBadge(stf.employeeCode);
                        if (stf.role === "biomedical_staff") setSignoffRole("technician");
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">
                        {lang === "ar" ? "— اختر أو اكتب بالأسفل —" : "— Pick or type manually —"}
                      </option>
                      {state.staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {localize(s.name, lang)} ({s.employeeCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {lang === "ar" ? "اسم الطبيب / الفني" : "Sign-Off Full Name"}
                    </label>
                    <input
                      value={signoffName}
                      onChange={(e) => setSignoffName(e.target.value)}
                      placeholder={
                        signoffRole === "doctor"
                          ? lang === "ar"
                            ? "د. أحمد القحطاني"
                            : "Dr. Ahmed Al-Qahtani"
                          : lang === "ar"
                          ? "م. فيصل العتيبي"
                          : "Eng. Faisal Al-Otaibi"
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {lang === "ar" ? "رقم الترخيص / البطاقة" : "License / Badge ID"}
                    </label>
                    <input
                      value={signoffBadge}
                      onChange={(e) => setSignoffBadge(e.target.value)}
                      placeholder={signoffRole === "doctor" ? "SCFHS-4410" : "BME-204"}
                      className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <SignaturePad
                  label={
                    lang === "ar"
                      ? `توقيع ${selectedRoleLabel.ar}`
                      : `${selectedRoleLabel.en} Digital Signature`
                  }
                  hint={
                    lang === "ar"
                      ? "يمكن التوقيع رقمياً هنا أو تركه فارغاً للتوقيع اليدوي بعد الطباعة."
                      : "Sign digitally here or leave blank to sign in ink on the printed sign-off line."
                  }
                  initialValue={signoffSig}
                  onChange={setSignoffSig}
                  clearLabel={lang === "ar" ? "مسح التوقيع" : "Clear"}
                />
              </div>
            </div>
          ) : (
            /* Printable Preview Sheet */
            <div
              id="printable-custody-receipt"
              className="bg-white border border-slate-300 rounded-lg p-6 sm:p-7 space-y-5 text-slate-900 shadow-xs"
            >
              {/* Masthead */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-teal-800">
                    MANDAB PRO · Hospital Asset & Biomedical Custody
                  </p>
                  <h3 className="text-lg font-semibold mt-1">
                    {lang === "ar"
                      ? "محضر استلام وتسليم عهدة رسمي"
                      : "Official Asset Custody Handover Receipt"}
                  </h3>
                  <p className="font-mono text-xs text-slate-500 mt-1 tabular-nums">
                    {record.id} · {t.custodyStatuses[record.status]}
                    {record.signedAt
                      ? ` · ${lang === "ar" ? "تاريخ التوقيع" : "Signed"} ${formatDate(
                          record.signedAt,
                          lang
                        )}`
                      : ""}
                  </p>
                </div>
                <QrCodeGraphic value={record.assetId} size={74} />
              </div>

              {/* Asset & Custody Metadata */}
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-slate-500">{t.assets.assetId}</dt>
                  <dd className="font-mono font-semibold mt-0.5">{record.assetId}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">{t.assets.specs}</dt>
                  <dd className="font-medium mt-0.5">
                    {asset ? localize(asset.name, lang) : "—"}
                    {asset ? ` (${asset.manufacturer} · ${asset.model})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.serialNumber}</dt>
                  <dd className="font-mono mt-0.5">{asset?.serialNumber ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.common.location}</dt>
                  <dd className="mt-0.5">
                    {department ? localize(department.name, lang) : record.departmentId}
                    {asset ? ` · ${asset.room}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.custody.handoverCondition}</dt>
                  <dd className="mt-0.5">{t.conditions[record.conditionAtHandover]}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.custodian}</dt>
                  <dd className="font-medium mt-0.5">{localize(record.assigneeName, lang)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.custody.handedOverBy}</dt>
                  <dd className="mt-0.5">{localize(record.handedOverBy, lang)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.custody.handoverDate}</dt>
                  <dd className="font-mono mt-0.5 tabular-nums">
                    {formatDate(record.handoverDate, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.custody.dueAckDate}</dt>
                  <dd className="font-mono mt-0.5 tabular-nums">
                    {formatDate(record.dueAckDate, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">
                    {record.returnDate ? t.custody.returnedDate : t.custody.ackDate}
                  </dt>
                  <dd className="font-mono mt-0.5 tabular-nums">
                    {record.returnDate
                      ? formatDate(record.returnDate, lang)
                      : record.acknowledgedDate
                      ? formatDate(record.acknowledgedDate, lang)
                      : "—"}
                  </dd>
                </div>
                {record.notes && (
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-slate-500">{t.common.notes}</dt>
                    <dd className="mt-0.5 text-slate-700">{record.notes}</dd>
                  </div>
                )}
              </dl>

              {/* Inspection Checklist Summary */}
              <div className="border-t border-slate-200 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  {lang === "ar"
                    ? "نتائج الفحص قبل التسليم"
                    : "Handover Inspection Verification"}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <span className="font-mono font-bold text-teal-800">
                      [{checklist.visualOk ? "✓" : " "}]
                    </span>
                    <span>
                      {lang === "ar" ? "سلامة الهيكل الخارجي" : "Visual & housing intact"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <span className="font-mono font-bold text-teal-800">
                      [{checklist.functionalOk ? "✓" : " "}]
                    </span>
                    <span>
                      {lang === "ar" ? "التشغيل والمعايرة" : "Functional & calibrated"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <span className="font-mono font-bold text-teal-800">
                      [{checklist.accessoriesOk ? "✓" : " "}]
                    </span>
                    <span>
                      {lang === "ar" ? "اكتمال الملحقات" : "Accessories complete"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Three Formal Sign-Off Blocks with Rendered Signatures & Sign-Off Lines */}
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {lang === "ar"
                    ? "التواقيع والاعتمادات الرسمية"
                    : "Official Handover & Clinical / Technical Sign-Offs"}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
                  {/* Block 1: Issuing Officer */}
                  <div className="border border-slate-200 rounded-md p-3 flex flex-col justify-between min-h-[146px]">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">
                        {lang === "ar" ? "١. المُسلّم (مسؤول الأصول)" : "1. Handed Over By"}
                      </p>
                      <p className="text-slate-900 font-medium mt-1">
                        {localize(record.handedOverBy, lang)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono mt-0.5 tabular-nums">
                        {formatDate(record.handoverDate, lang)}
                      </p>
                    </div>
                    <div className="pt-4">
                      <div className="border-b border-slate-400 h-10 flex items-end pb-1 text-[10px] font-mono text-slate-400">
                        {lang === "ar" ? "التوقيع" : "Signature"}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1.5">
                        {lang === "ar" ? "التاريخ: ____ / ____ / 20__" : "Date: ____ / ____ / 20__"}
                      </p>
                    </div>
                  </div>

                  {/* Block 2: Receiving Custodian */}
                  <div className="border border-slate-200 rounded-md p-3 flex flex-col justify-between min-h-[146px]">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">
                        {lang === "ar" ? "٢. المُستلم (أمين العهدة)" : "2. Receiving Custodian"}
                      </p>
                      <p className="text-slate-900 font-medium mt-1">
                        {localize(record.assigneeName, lang)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {department ? localize(department.name, lang) : record.departmentId}
                      </p>
                    </div>
                    <div className="pt-2">
                      <div className="border-b border-slate-400 h-14 flex items-center justify-center">
                        {recipientSig ? (
                          <img
                            src={recipientSig}
                            alt="Recipient digital signature"
                            className="max-h-12 w-auto object-contain"
                          />
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400">
                            {lang === "ar" ? "توقيع المستلم" : "Custodian Signature"}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1.5 font-mono tabular-nums">
                        {recipientSig && record.signedAt
                          ? `${lang === "ar" ? "تم التوقيع رقمياً:" : "Signed:"} ${formatDate(
                              record.signedAt,
                              lang
                            )}`
                          : lang === "ar"
                          ? "التاريخ: ____ / ____ / 20__"
                          : "Date: ____ / ____ / 20__"}
                      </p>
                    </div>
                  </div>

                  {/* Block 3: Doctor / Biomedical Technician Sign-Off */}
                  <div className="border border-slate-300 rounded-md p-3 flex flex-col justify-between min-h-[146px] bg-slate-50/40">
                    <div>
                      <p className="text-[11px] font-semibold text-teal-900">
                        {lang === "ar"
                          ? `٣. اعتماد ${selectedRoleLabel.ar}`
                          : `3. ${selectedRoleLabel.en}`}
                      </p>
                      <p className="text-slate-900 font-medium mt-1">
                        {signoffName.trim() ||
                          (lang === "ar"
                            ? "الاسم: ______________________"
                            : "Name: ______________________")}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                        {signoffBadge.trim()
                          ? `ID: ${signoffBadge.trim()}`
                          : lang === "ar"
                          ? "الترخيص / الرقم: ____________"
                          : "ID / License: ____________"}
                      </p>
                    </div>
                    <div className="pt-2">
                      <div className="border-b border-slate-500 h-14 flex items-center justify-center">
                        {signoffSig ? (
                          <img
                            src={signoffSig}
                            alt="Doctor or technician digital signature"
                            className="max-h-12 w-auto object-contain"
                          />
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400">
                            {lang === "ar"
                              ? "توقيع الطبيب / الفني والختم"
                              : "Doctor / Technician Signature & Stamp"}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1.5 font-mono">
                        {lang === "ar"
                          ? "التاريخ / الختم: ____ / ____ / 20__"
                          : "Date / Stamp: ____ / ____ / 20__"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-500">
            {recipientSig || signoffSig
              ? lang === "ar"
                ? "تم التقاط التوقيع الرقمي — جاهز للحفظ والطباعة."
                : "Digital signature captured — ready to save and print."
              : lang === "ar"
              ? "يمكن الطباعة مباشرة بخطوط التوقيع أو التوقيع رقمياً أولاً."
              : "Print blank sign-off lines directly or capture digital signatures first."}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              {t.common.close}
            </button>
            {canSign && modalTab === "sign" && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSignatures}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving
                  ? lang === "ar"
                    ? "جارٍ الحفظ..."
                    : "Saving..."
                  : lang === "ar"
                  ? "حفظ التواقيع والمعاينة"
                  : "Save & Preview"}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {lang === "ar" ? "طباعة / حفظ PDF" : "Print / Save PDF"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
