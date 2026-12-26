"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Plus, Send, X, XCircle } from "lucide-react";
import { useMandab } from "./MandabContext";
import { AuditItemFinding, AuditSessionStatus } from "@/lib/types";
import { formatDateTime, formatNumber, localize } from "@/lib/utils";

const sessionStatusColor: Record<AuditSessionStatus, string> = {
  in_progress: "text-amber-700",
  pending_approval: "text-teal-700",
  approved: "text-emerald-700",
  rejected: "text-red-700",
};

const findingColor: Record<AuditItemFinding, string> = {
  matched: "text-emerald-700",
  misplaced: "text-amber-700",
  damaged: "text-red-700",
  missing: "text-red-700",
  unregistered: "text-slate-700",
};

export default function AuditView() {
  const {
    state,
    t,
    lang,
    can,
    createAuditSession,
    recordAuditItem,
    submitAuditSession,
    reviewAuditSession,
  } = useMandab();

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    state.auditSessions[0]?.id ?? ""
  );
  const [newOpen, setNewOpen] = useState(false);
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [scopeType, setScopeType] = useState<"department" | "warehouse">("department");
  const [scopeId, setScopeId] = useState(state.departments[0]?.id ?? "");

  // Count form
  const [scanCode, setScanCode] = useState("");
  const [finding, setFinding] = useState<AuditItemFinding>("matched");
  const [actualLoc, setActualLoc] = useState("");
  const [itemNotes, setItemNotes] = useState("");

  // Approval note
  const [reviewNote, setReviewNote] = useState("");

  const activeSession = useMemo(
    () =>
      state.auditSessions.find((s) => s.id === selectedSessionId) ??
      state.auditSessions[0] ??
      null,
    [state.auditSessions, selectedSessionId]
  );

  const summary = useMemo(() => {
    const counts: Record<AuditItemFinding, number> = {
      matched: 0,
      misplaced: 0,
      damaged: 0,
      missing: 0,
      unregistered: 0,
    };
    activeSession?.items.forEach((i) => {
      counts[i.finding] += 1;
    });
    return counts;
  }, [activeSession]);

  const unscannedExpected = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "department") return [];
    const scannedCodes = new Set(activeSession.items.map((i) => i.code.toUpperCase()));
    return state.assets.filter(
      (a) =>
        a.departmentId === activeSession.scopeId &&
        a.status !== "deactivated" &&
        !scannedCodes.has(a.id.toUpperCase())
    );
  }, [activeSession, state.assets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim()) return;
    const res = await createAuditSession({
      title: { en: titleEn.trim(), ar: titleAr.trim() || titleEn.trim() },
      scopeType,
      scopeId,
    });
    if (res.ok) {
      setNewOpen(false);
      setTitleEn("");
      setTitleAr("");
    }
  };

  const handleRecordCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !scanCode.trim()) return;
    const res = await recordAuditItem({
      sessionId: activeSession.id,
      code: scanCode,
      finding,
      actualLocation: actualLoc,
      notes: itemNotes.trim() || undefined,
    });
    if (res.ok) {
      setScanCode("");
      setActualLoc("");
      setItemNotes("");
      setFinding("matched");
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t.audit.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.audit.subtitle}</p>
        </div>
        {can("audit:create") && (
          <button
            type="button"
            onClick={() => {
              setScopeType("department");
              setScopeId(state.departments[0]?.id ?? "");
              setNewOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.audit.newSession}
          </button>
        )}
      </div>

      {state.auditSessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm text-slate-600">{t.audit.noSessions}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Session List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
            {state.auditSessions.map((session) => {
              const selected = activeSession?.id === session.id;
              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => setSelectedSessionId(session.id)}
                  className={`w-full text-start p-4 transition-colors cursor-pointer ${
                    selected ? "bg-teal-50/60" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-teal-800">
                      {session.id}
                    </span>
                    <span className={`text-xs font-medium ${sessionStatusColor[session.status]}`}>
                      {t.auditStatuses[session.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-1">
                    {localize(session.title, lang)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {localize(session.scopeName, lang)} ·{" "}
                    <span className="font-mono tabular-nums">{session.items.length}</span>{" "}
                    {lang === "ar" ? "عنصر" : "items"}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Session Workspace */}
          {activeSession && (
            <div className="lg:col-span-8 space-y-5">
              {/* Session Header + Reconciliation Strip */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-teal-800">
                        {activeSession.id}
                      </span>
                      <span>·</span>
                      <span className={`font-medium ${sessionStatusColor[activeSession.status]}`}>
                        {t.auditStatuses[activeSession.status]}
                      </span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 mt-1">
                      {localize(activeSession.title, lang)}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {localize(activeSession.scopeName, lang)} · {t.audit.startedBy}:{" "}
                      {localize(activeSession.startedBy, lang)} ·{" "}
                      <span className="font-mono">{formatDateTime(activeSession.startedAt, lang)}</span>
                    </p>
                  </div>

                  {activeSession.status === "in_progress" && can("audit:count") && (
                    <button
                      type="button"
                      onClick={() => submitAuditSession(activeSession.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {t.audit.submitApproval}
                    </button>
                  )}
                </div>

                {/* Reconciliation Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-100">
                  {(
                    [
                      ["matched", t.audit.summaryMatched, "text-emerald-700"],
                      ["misplaced", t.audit.summaryMisplaced, "text-amber-700"],
                      ["damaged", t.audit.summaryDamaged, "text-red-700"],
                      ["missing", t.audit.summaryMissing, "text-red-700"],
                      ["unregistered", t.audit.summaryUnregistered, "text-slate-700"],
                    ] as const
                  ).map(([key, label, color]) => (
                    <div key={key} className="p-3.5 text-center">
                      <p className="text-[11px] text-slate-500">{label}</p>
                      <p className={`mt-1 text-xl font-semibold font-mono tabular-nums ${color}`}>
                        {formatNumber(summary[key], lang)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Approval Panel */}
                {activeSession.status === "pending_approval" && can("audit:approve") && (
                  <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      type="text"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder={t.audit.approvalNote}
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          reviewAuditSession(activeSession.id, "rejected", reviewNote);
                          setReviewNote("");
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {t.audit.rejectReport}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          reviewAuditSession(activeSession.id, "approved", reviewNote);
                          setReviewNote("");
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.audit.approveReport}
                      </button>
                    </div>
                  </div>
                )}

                {activeSession.approvedBy && activeSession.status === "approved" && (
                  <div className="px-5 py-3 bg-emerald-50/70 border-t border-emerald-200/70 text-xs text-emerald-900">
                    {t.audit.approvedBy}: <strong>{localize(activeSession.approvedBy, lang)}</strong> ·{" "}
                    <span className="font-mono">{formatDateTime(activeSession.approvedAt, lang)}</span>
                    {activeSession.approvalNote && ` — ${activeSession.approvalNote}`}
                  </div>
                )}
              </div>

              {/* Scan / Count Form */}
              {activeSession.status === "in_progress" && can("audit:count") && (
                <form
                  onSubmit={handleRecordCount}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {t.audit.scanToAudit}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{t.audit.lookupHint}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div>
                      <input
                        required
                        value={scanCode}
                        onChange={(e) => setScanCode(e.target.value)}
                        placeholder="MND-AST-1001"
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <select
                        value={finding}
                        onChange={(e) => setFinding(e.target.value as AuditItemFinding)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="matched">{t.auditFindings.matched}</option>
                        <option value="misplaced">{t.auditFindings.misplaced}</option>
                        <option value="damaged">{t.auditFindings.damaged}</option>
                        <option value="missing">{t.auditFindings.missing}</option>
                        <option value="unregistered">{t.auditFindings.unregistered}</option>
                      </select>
                    </div>
                    <div>
                      <input
                        value={actualLoc}
                        onChange={(e) => setActualLoc(e.target.value)}
                        placeholder={t.audit.actualLocationEn}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                      placeholder={t.common.notes}
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {t.audit.recordFinding}
                    </button>
                  </div>

                  {unscannedExpected.length > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <p className="text-xs text-slate-500 mb-2">
                        {lang === "ar"
                          ? "أصول متوقعة في هذا القسم لم تُمسح بعد:"
                          : "Expected assets in this department not yet scanned:"}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {unscannedExpected.map((asset) => (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => setScanCode(asset.id)}
                            className="px-2.5 py-1 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 rounded-md cursor-pointer"
                          >
                            {asset.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              )}

              {/* Counted Items Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-start border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="px-4 py-3 text-start whitespace-nowrap">Code</th>
                        <th className="px-4 py-3 text-start">{t.audit.expectedLoc}</th>
                        <th className="px-4 py-3 text-start">{t.audit.observedLoc}</th>
                        <th className="px-4 py-3 text-start whitespace-nowrap">{t.audit.findingLabel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeSession.items.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                            {t.audit.noItemsCounted}
                          </td>
                        </tr>
                      ) : (
                        activeSession.items.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 align-top">
                              <span className="font-mono text-xs font-medium text-teal-800">
                                {item.code}
                              </span>
                              <p className="text-xs font-medium text-slate-900 mt-0.5">
                                {localize(item.name, lang)}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 align-top">
                              {localize(item.expectedLocation, lang)}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-800 align-top">
                              {localize(item.actualLocation, lang)}
                              {item.notes && (
                                <p className="text-[11px] text-slate-500 mt-0.5">{item.notes}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <span className={`text-xs font-medium ${findingColor[item.finding]}`}>
                                {t.auditFindings[item.finding]}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Session Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreate}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.audit.newSession}</h2>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.audit.sessionTitleEn} *
                </label>
                <input
                  required
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="OR Equipment Quarterly Check"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.audit.sessionTitleAr}
                </label>
                <input
                  dir="rtl"
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.audit.scopeType}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["department", "warehouse"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setScopeType(s);
                        setScopeId(
                          s === "department"
                            ? state.departments[0]?.id ?? ""
                            : state.warehouses[0]?.id ?? ""
                        );
                      }}
                      className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                        scopeType === s
                          ? "bg-teal-50 border-teal-700 text-teal-900"
                          : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      {s === "department" ? t.common.department : t.common.warehouse}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.audit.selectScope}
                </label>
                <select
                  required
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {scopeType === "department"
                    ? state.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {localize(d.name, lang)}
                        </option>
                      ))
                    : state.warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {localize(w.name, lang)}
                        </option>
                      ))}
                </select>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
