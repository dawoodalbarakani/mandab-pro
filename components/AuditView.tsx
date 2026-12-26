"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Plus,
  Printer,
  QrCode,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useMandab } from "./MandabContext";
import { AuditItemFinding, AuditSessionStatus } from "@/lib/types";
import { downloadCsv, formatDateTime, formatNumber, localize } from "@/lib/utils";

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
    setScannerOpen,
    createAuditSession,
    recordAuditItem,
    removeAuditItem,
    submitAuditSession,
    reviewAuditSession,
  } = useMandab();

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    state.auditSessions[0]?.id ?? ""
  );
  const [sessionSearch, setSessionSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AuditSessionStatus>("all");

  const [newOpen, setNewOpen] = useState(false);
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [scopeType, setScopeType] = useState<"department" | "warehouse">("department");
  const [scopeId, setScopeId] = useState(state.departments[0]?.id ?? "");

  // Count form
  const [scanCode, setScanCode] = useState("");
  const [finding, setFinding] = useState<AuditItemFinding>("matched");
  const [actualLoc, setActualLoc] = useState("");
  const [countedQtyInput, setCountedQtyInput] = useState("");
  const [itemNotes, setItemNotes] = useState("");

  // Warehouse cycle count inline state keyed by `${sessionId}:${itemId}`
  const [whCountDrafts, setWhCountDrafts] = useState<Record<string, string>>({});
  const [whFindingDrafts, setWhFindingDrafts] = useState<Record<string, AuditItemFinding>>({});

  // Counted table filters
  const [itemSearch, setItemSearch] = useState("");
  const [findingFilter, setFindingFilter] = useState<"all" | AuditItemFinding>("all");

  // Approval note & report modal
  const [reviewNote, setReviewNote] = useState("");
  const [reportOpen, setReportOpen] = useState(false);

  const prevCountRef = useRef(state.auditSessions.length);

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    return state.auditSessions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.title.en.toLowerCase().includes(q) ||
        s.title.ar.toLowerCase().includes(q) ||
        s.scopeName.en.toLowerCase().includes(q) ||
        s.scopeName.ar.toLowerCase().includes(q)
      );
    });
  }, [state.auditSessions, sessionSearch, statusFilter]);

  const activeSession = useMemo(
    () =>
      state.auditSessions.find((s) => s.id === selectedSessionId) ??
      filteredSessions[0] ??
      state.auditSessions[0] ??
      null,
    [state.auditSessions, filteredSessions, selectedSessionId]
  );

  // If a new session was just added via createAuditSession, select the newest one
  if (state.auditSessions.length > prevCountRef.current) {
    prevCountRef.current = state.auditSessions.length;
    const latest = state.auditSessions[0];
    if (latest && latest.id !== selectedSessionId) {
      setSelectedSessionId(latest.id);
    }
  } else if (state.auditSessions.length !== prevCountRef.current) {
    prevCountRef.current = state.auditSessions.length;
  }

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

  const deptLocations = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "department") return [];
    return state.locations.filter((l) => l.departmentId === activeSession.scopeId);
  }, [activeSession, state.locations]);

  const expectedAssets = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "department") return [];
    return state.assets.filter(
      (a) => a.departmentId === activeSession.scopeId && a.status !== "deactivated"
    );
  }, [activeSession, state.assets]);

  const unscannedExpected = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "department") return [];
    const scannedCodes = new Set(activeSession.items.map((i) => i.code.toUpperCase()));
    return expectedAssets.filter((a) => !scannedCodes.has(a.id.toUpperCase()));
  }, [activeSession, expectedAssets]);

  const expectedWarehouseStock = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "warehouse") return [];
    const scannedByCode = new Map(
      activeSession.items.map((i) => [i.code.toUpperCase(), i])
    );
    return state.supplies
      .filter((s) => (s.stockByWarehouse[activeSession.scopeId] ?? 0) > 0 || scannedByCode.has(s.sku.toUpperCase()))
      .map((s) => ({
        supply: s,
        systemQty: s.stockByWarehouse[activeSession.scopeId] ?? 0,
        recorded: scannedByCode.get(s.sku.toUpperCase()) ?? null,
      }));
  }, [activeSession, state.supplies]);

  const progress = useMemo(() => {
    if (!activeSession) return { verified: 0, expected: 0, pct: 0 };
    const scannedSet = new Set(activeSession.items.map((i) => i.code.toUpperCase()));
    if (activeSession.scopeType === "department") {
      const expected = expectedAssets.length;
      const verified = expectedAssets.filter((a) => scannedSet.has(a.id.toUpperCase())).length;
      const pct = expected > 0 ? Math.min(100, Math.round((verified / expected) * 100)) : 0;
      return { verified, expected, pct };
    }
    const expected = expectedWarehouseStock.length;
    const verified = expectedWarehouseStock.filter((row) => row.recorded !== null).length;
    const pct = expected > 0 ? Math.min(100, Math.round((verified / expected) * 100)) : 0;
    return { verified, expected, pct };
  }, [activeSession, expectedAssets, expectedWarehouseStock]);

  const matchedInputEntity = useMemo(() => {
    const c = scanCode.trim().toUpperCase();
    if (!c) return null;
    const supply = state.supplies.find(
      (s) => s.sku.toUpperCase() === c || s.id.toUpperCase() === c
    );
    if (supply) return { type: "supply" as const, supply };
    return null;
  }, [scanCode, state.supplies]);

  const showQtyField =
    activeSession?.scopeType === "warehouse" || matchedInputEntity?.type === "supply";

  const hasQtyColumns = useMemo(() => {
    if (!activeSession) return false;
    return (
      activeSession.scopeType === "warehouse" ||
      activeSession.items.some(
        (i) => i.expectedQty !== undefined || i.countedQty !== undefined
      )
    );
  }, [activeSession]);

  const filteredItems = useMemo(() => {
    if (!activeSession) return [];
    const q = itemSearch.trim().toLowerCase();
    return activeSession.items.filter((item) => {
      if (findingFilter !== "all" && item.finding !== findingFilter) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.en.toLowerCase().includes(q) ||
        item.name.ar.toLowerCase().includes(q) ||
        item.actualLocation.en.toLowerCase().includes(q) ||
        item.actualLocation.ar.toLowerCase().includes(q)
      );
    });
  }, [activeSession, findingFilter, itemSearch]);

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
      setStatusFilter("all");
      setSessionSearch("");
    }
  };

  const handleRecordCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !scanCode.trim()) return;
    const parsedQty =
      countedQtyInput.trim() !== "" ? Math.max(0, Math.floor(Number(countedQtyInput))) : undefined;
    const res = await recordAuditItem({
      sessionId: activeSession.id,
      code: scanCode.trim(),
      finding,
      actualLocation: actualLoc.trim(),
      countedQty: parsedQty,
      notes: itemNotes.trim() || undefined,
    });
    if (res.ok) {
      setScanCode("");
      setActualLoc("");
      setCountedQtyInput("");
      setItemNotes("");
      setFinding("matched");
    }
  };

  const handleQuickAssetCount = async (
    assetId: string,
    quickFinding: "matched" | "missing",
    expectedRoomText: string
  ) => {
    if (!activeSession) return;
    await recordAuditItem({
      sessionId: activeSession.id,
      code: assetId,
      finding: quickFinding,
      actualLocation:
        quickFinding === "matched"
          ? expectedRoomText
          : lang === "ar"
          ? "غير موجود أثناء الجرد"
          : "Not found during physical audit",
      notes:
        quickFinding === "missing"
          ? lang === "ar"
            ? "لم يُعثر عليه في القسم أثناء الجرد الميداني"
            : "Unscanned expected asset logged as missing"
          : undefined,
    });
  };

  const handleQuickWarehouseCount = async (
    supplyId: string,
    sku: string,
    systemQty: number,
    overrideQty?: number,
    overrideFinding?: AuditItemFinding
  ) => {
    if (!activeSession) return;
    const key = `${activeSession.id}:${supplyId}`;
    const rawDraft = whCountDrafts[key];
    const counted =
      overrideQty !== undefined
        ? overrideQty
        : rawDraft !== undefined && rawDraft !== ""
        ? Math.max(0, Math.floor(Number(rawDraft)))
        : systemQty;
    const chosenFinding: AuditItemFinding =
      overrideFinding ??
      whFindingDrafts[key] ??
      (counted === systemQty ? "matched" : counted === 0 && systemQty > 0 ? "missing" : "damaged");

    await recordAuditItem({
      sessionId: activeSession.id,
      code: sku,
      finding: chosenFinding,
      actualLocation: localize(activeSession.scopeName, lang),
      countedQty: Number.isFinite(counted) ? counted : systemQty,
    });
  };

  const handleExportSessionCsv = () => {
    if (!activeSession) return;
    downloadCsv(
      `mandab-audit-${activeSession.id}.csv`,
      [
        "Code",
        "Type",
        "Name (EN)",
        "Name (AR)",
        "Expected Location",
        "Observed Location",
        "System Qty",
        "Counted Qty",
        "Variance",
        "Finding",
        "Counted By",
        "Timestamp",
        "Notes",
      ],
      activeSession.items.map((item) => {
        const variance =
          item.expectedQty !== undefined && item.countedQty !== undefined
            ? item.countedQty - item.expectedQty
            : "";
        return [
          item.code,
          item.entityType,
          item.name.en,
          item.name.ar,
          localize(item.expectedLocation, lang),
          localize(item.actualLocation, lang),
          item.expectedQty ?? "",
          item.countedQty ?? "",
          variance,
          t.auditFindings[item.finding],
          localize(item.countedBy, lang),
          item.timestamp,
          item.notes ?? "",
        ];
      })
    );
  };

  const formatVariance = (expected?: number, counted?: number) => {
    if (expected === undefined || counted === undefined) return "—";
    const diff = counted - expected;
    if (diff === 0) return "0";
    return `${diff > 0 ? "+" : ""}${formatNumber(diff, lang)}`;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t.audit.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.audit.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-teal-700" />
            {t.common.scanLabel}
          </button>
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
      </div>

      {state.auditSessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm text-slate-600">{t.audit.noSessions}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Session List Sidebar */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-3 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={(e) => setSessionSearch(e.target.value)}
                  placeholder={t.audit.filterSessionsPlaceholder}
                  className="w-full ps-8 pe-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-4 gap-1 text-[11px]">
                {(
                  [
                    ["all", t.common.all],
                    ["in_progress", t.auditStatuses.in_progress],
                    ["pending_approval", t.auditStatuses.pending_approval],
                    ["approved", t.auditStatuses.approved],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-1.5 py-1 rounded-md font-medium truncate border transition-colors cursor-pointer ${
                      statusFilter === key
                        ? "bg-teal-700 text-white border-teal-700"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {filteredSessions.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">{t.common.noResults}</p>
              ) : (
                filteredSessions.map((session) => {
                  const selected = activeSession?.id === session.id;
                  return (
                    <button
                      key={session.id}
                      type="button"
                      onClick={() => {
                        setSelectedSessionId(session.id);
                        setFindingFilter("all");
                        setItemSearch("");
                      }}
                      className={`w-full text-start p-4 transition-colors cursor-pointer ${
                        selected ? "bg-teal-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-medium text-teal-800">
                            {session.id}
                          </span>
                          <span className="px-1.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-600 rounded">
                            {session.scopeType === "department"
                              ? t.common.department
                              : t.common.warehouse}
                          </span>
                        </div>
                        <span className={`text-xs font-medium ${sessionStatusColor[session.status]}`}>
                          {t.auditStatuses[session.status]}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 mt-1.5">
                        {localize(session.title, lang)}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {localize(session.scopeName, lang)} ·{" "}
                        <span className="font-mono tabular-nums">
                          {formatNumber(session.items.length, lang)}
                        </span>{" "}
                        {lang === "ar" ? "عنصر" : "items"}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Session Workspace */}
          {activeSession && (
            <div className="lg:col-span-8 space-y-5">
              {/* Session Header + Progress + Reconciliation Strip */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-teal-800">
                        {activeSession.id}
                      </span>
                      <span>·</span>
                      <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 font-medium rounded">
                        {activeSession.scopeType === "department"
                          ? t.common.department
                          : t.common.warehouse}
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
                      <span className="font-mono">
                        {formatDateTime(activeSession.startedAt, lang)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {can("export:csv") && activeSession.items.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportSessionCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {lang === "ar" ? "تقرير الطباعة" : "Print Report"}
                    </button>
                    {activeSession.status === "in_progress" && can("audit:count") && (
                      <button
                        type="button"
                        disabled={activeSession.items.length === 0}
                        onClick={() => submitAuditSession(activeSession.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {t.audit.submitApproval}
                      </button>
                    )}
                  </div>
                </div>

                {/* Completion Progress Strip */}
                {progress.expected > 0 && (
                  <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-700">{t.audit.progressLabel}</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatNumber(progress.verified, lang)} / {formatNumber(progress.expected, lang)} (
                        {formatNumber(progress.pct, lang)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-200 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-teal-700 transition-all duration-300"
                        style={{ width: `${progress.pct}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Reconciliation Summary (clickable filters) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-100">
                  {(
                    [
                      ["matched", t.audit.summaryMatched, "text-emerald-700"],
                      ["misplaced", t.audit.summaryMisplaced, "text-amber-700"],
                      ["damaged", t.audit.summaryDamaged, "text-red-700"],
                      ["missing", t.audit.summaryMissing, "text-red-700"],
                      ["unregistered", t.audit.summaryUnregistered, "text-slate-700"],
                    ] as const
                  ).map(([key, label, color]) => {
                    const isSelected = findingFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFindingFilter((prev) => (prev === key ? "all" : key))}
                        className={`p-3.5 text-center transition-colors cursor-pointer ${
                          isSelected ? "bg-teal-50/80" : "hover:bg-slate-50"
                        }`}
                      >
                        <p className="text-[11px] text-slate-500">{label}</p>
                        <p className={`mt-1 text-xl font-semibold font-mono tabular-nums ${color}`}>
                          {formatNumber(summary[key], lang)}
                        </p>
                      </button>
                    );
                  })}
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
                    <span className="font-mono">
                      {formatDateTime(activeSession.approvedAt, lang)}
                    </span>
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
                    <h3 className="text-sm font-semibold text-slate-900">{t.audit.scanToAudit}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeSession.scopeType === "warehouse"
                        ? t.audit.warehouseCountHint
                        : t.audit.lookupHint}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-sm">
                    <div className={showQtyField ? "sm:col-span-4" : "sm:col-span-4"}>
                      <input
                        required
                        value={scanCode}
                        onChange={(e) => setScanCode(e.target.value)}
                        placeholder={
                          activeSession.scopeType === "warehouse" ? "MND-SKU-2001" : "MND-AST-1001"
                        }
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div className={showQtyField ? "sm:col-span-3" : "sm:col-span-3"}>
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
                    {showQtyField && (
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          value={countedQtyInput}
                          onChange={(e) => setCountedQtyInput(e.target.value)}
                          placeholder={t.audit.countedQty}
                          className="w-full px-3 py-2 font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                        />
                      </div>
                    )}
                    <div className={showQtyField ? "sm:col-span-3" : "sm:col-span-5"}>
                      <input
                        value={actualLoc}
                        onChange={(e) => setActualLoc(e.target.value)}
                        placeholder={t.audit.actualLocationEn}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  {deptLocations.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                      <span className="text-slate-500 shrink-0">
                        {t.audit.selectRoomPlaceholder}
                      </span>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setActualLoc(e.target.value);
                        }}
                        className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-700 max-w-xs"
                      >
                        <option value="">{t.audit.selectRoomPlaceholder}</option>
                        {deptLocations.map((loc) => {
                          const label = `${loc.code} · ${localize(loc.name, lang)}`;
                          return (
                            <option key={loc.id} value={label}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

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

                  {/* Department Unscanned Expected Assets Checklist */}
                  {activeSession.scopeType === "department" && unscannedExpected.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <p className="text-xs font-medium text-slate-700">
                        {t.audit.expectedDeptAssets} ({formatNumber(unscannedExpected.length, lang)})
                      </p>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                        {unscannedExpected.map((asset) => {
                          const expectedRoom = `${localize(asset.building, lang)} · ${asset.room}`;
                          return (
                            <div
                              key={asset.id}
                              className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-slate-50/80"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setScanCode(asset.id);
                                  setActualLoc(expectedRoom);
                                }}
                                className="text-start min-w-0 cursor-pointer"
                              >
                                <p className="text-xs font-medium text-slate-900 truncate">
                                  <span className="font-mono text-teal-800 me-2">{asset.id}</span>
                                  {localize(asset.name, lang)}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {expectedRoom} · <span className="font-mono">{asset.serialNumber}</span>
                                </p>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickAssetCount(asset.id, "matched", expectedRoom)
                                  }
                                  className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                                >
                                  {t.audit.markMatchedQuick}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickAssetCount(asset.id, "missing", expectedRoom)
                                  }
                                  className="px-2.5 py-1 text-[11px] font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer"
                                >
                                  {t.audit.markMissingQuick}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Warehouse Stocktaking Cycle-Count Checklist */}
                  {activeSession.scopeType === "warehouse" && expectedWarehouseStock.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <p className="text-xs font-medium text-slate-700">
                        {t.audit.expectedWarehouseItems} (
                        {formatNumber(expectedWarehouseStock.length, lang)})
                      </p>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-xs text-start border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                              <th className="px-3 py-2 text-start whitespace-nowrap">SKU</th>
                              <th className="px-3 py-2 text-end whitespace-nowrap">
                                {t.audit.systemQty}
                              </th>
                              <th className="px-3 py-2 text-end whitespace-nowrap">
                                {t.audit.countedQty}
                              </th>
                              <th className="px-3 py-2 text-end whitespace-nowrap">
                                {t.audit.varianceLabel}
                              </th>
                              <th className="px-3 py-2 text-start whitespace-nowrap">
                                {t.audit.findingLabel}
                              </th>
                              <th className="px-3 py-2 text-end whitespace-nowrap">
                                {t.common.actions}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {expectedWarehouseStock.map(({ supply, systemQty, recorded }) => {
                              const key = `${activeSession.id}:${supply.id}`;
                              const draftStr =
                                whCountDrafts[key] ??
                                (recorded?.countedQty !== undefined
                                  ? String(recorded.countedQty)
                                  : String(systemQty));
                              const parsedCount =
                                draftStr.trim() === ""
                                  ? systemQty
                                  : Math.max(0, Math.floor(Number(draftStr)));
                              const safeCount = Number.isFinite(parsedCount)
                                ? parsedCount
                                : systemQty;
                              const diff = safeCount - systemQty;
                              const selectedFinding =
                                whFindingDrafts[key] ??
                                recorded?.finding ??
                                (diff === 0
                                  ? "matched"
                                  : safeCount === 0 && systemQty > 0
                                  ? "missing"
                                  : "damaged");

                              return (
                                <tr
                                  key={supply.id}
                                  className={recorded ? "bg-teal-50/30" : "bg-white"}
                                >
                                  <td className="px-3 py-2 align-middle whitespace-nowrap">
                                    <div className="flex items-center gap-1.5 max-w-[240px] truncate">
                                      <span className="font-mono font-medium text-teal-800 shrink-0">
                                        {supply.sku}
                                      </span>
                                      <span className="text-slate-300 shrink-0">·</span>
                                      <span className="text-slate-800 font-medium truncate">
                                        {localize(supply.name, lang)}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-end font-mono tabular-nums text-slate-700 align-middle whitespace-nowrap">
                                    {formatNumber(systemQty, lang)}{" "}
                                    <span className="text-[10px] text-slate-400 font-sans">
                                      {localize(supply.unit, lang)}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-end align-middle">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      value={draftStr}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setWhCountDrafts((prev) => ({ ...prev, [key]: val }));
                                        const n = Math.max(0, Math.floor(Number(val)));
                                        if (Number.isFinite(n)) {
                                          setWhFindingDrafts((prev) => ({
                                            ...prev,
                                            [key]:
                                              n === systemQty
                                                ? "matched"
                                                : n === 0 && systemQty > 0
                                                ? "missing"
                                                : "damaged",
                                          }));
                                        }
                                      }}
                                      className="w-20 px-2 py-1 text-end font-mono tabular-nums border border-slate-300 rounded-md bg-white"
                                    />
                                  </td>
                                  <td
                                    className={`px-3 py-2 text-end font-mono tabular-nums font-medium align-middle ${
                                      diff === 0
                                        ? "text-emerald-700"
                                        : diff > 0
                                        ? "text-amber-700"
                                        : "text-red-700"
                                    }`}
                                  >
                                    {diff === 0
                                      ? "0"
                                      : `${diff > 0 ? "+" : ""}${formatNumber(diff, lang)}`}
                                  </td>
                                  <td className="px-3 py-2 align-middle">
                                    <select
                                      value={selectedFinding}
                                      onChange={(e) =>
                                        setWhFindingDrafts((prev) => ({
                                          ...prev,
                                          [key]: e.target.value as AuditItemFinding,
                                        }))
                                      }
                                      className="px-2 py-1 border border-slate-300 rounded-md bg-white text-[11px]"
                                    >
                                      <option value="matched">{t.auditFindings.matched}</option>
                                      <option value="damaged">{t.auditFindings.damaged}</option>
                                      <option value="missing">{t.auditFindings.missing}</option>
                                      <option value="misplaced">{t.auditFindings.misplaced}</option>
                                    </select>
                                  </td>
                                  <td className="px-3 py-2 text-end align-middle whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setWhCountDrafts((prev) => ({
                                            ...prev,
                                            [key]: String(systemQty),
                                          }));
                                          setWhFindingDrafts((prev) => ({
                                            ...prev,
                                            [key]: "matched",
                                          }));
                                          handleQuickWarehouseCount(
                                            supply.id,
                                            supply.sku,
                                            systemQty,
                                            systemQty,
                                            "matched"
                                          );
                                        }}
                                        className="px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                                      >
                                        {t.audit.markMatchedQuick}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleQuickWarehouseCount(
                                            supply.id,
                                            supply.sku,
                                            systemQty,
                                            safeCount,
                                            selectedFinding
                                          )
                                        }
                                        className="px-2 py-1 text-[11px] font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                                      >
                                        {t.audit.recordCount}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </form>
              )}

              {/* Counted Items Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder={t.audit.filterItemsPlaceholder}
                      className="w-full ps-8 pe-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={findingFilter}
                      onChange={(e) =>
                        setFindingFilter(e.target.value as "all" | AuditItemFinding)
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">{t.common.all}</option>
                      <option value="matched">{t.auditFindings.matched}</option>
                      <option value="misplaced">{t.auditFindings.misplaced}</option>
                      <option value="damaged">{t.auditFindings.damaged}</option>
                      <option value="missing">{t.auditFindings.missing}</option>
                      <option value="unregistered">{t.auditFindings.unregistered}</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-start border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="px-4 py-3 text-start whitespace-nowrap">Code</th>
                        <th className="px-4 py-3 text-start whitespace-nowrap">{t.audit.expectedLoc}</th>
                        <th className="px-4 py-3 text-start whitespace-nowrap">{t.audit.observedLoc}</th>
                        {hasQtyColumns && (
                          <>
                            <th className="px-4 py-3 text-end whitespace-nowrap">
                              {t.audit.systemQty}
                            </th>
                            <th className="px-4 py-3 text-end whitespace-nowrap">
                              {t.audit.countedQty}
                            </th>
                            <th className="px-4 py-3 text-end whitespace-nowrap">
                              {t.audit.varianceLabel}
                            </th>
                          </>
                        )}
                        <th className="px-4 py-3 text-start whitespace-nowrap">
                          {t.audit.findingLabel}
                        </th>
                        {activeSession.status === "in_progress" && can("audit:count") && (
                          <th className="px-4 py-3 text-end whitespace-nowrap">
                            {t.common.actions}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={
                              (hasQtyColumns ? 7 : 4) +
                              (activeSession.status === "in_progress" && can("audit:count") ? 1 : 0)
                            }
                            className="px-5 py-8 text-center text-xs text-slate-500"
                          >
                            {activeSession.items.length === 0
                              ? t.audit.noItemsCounted
                              : t.common.noResults}
                          </td>
                        </tr>
                      ) : (
                        filteredItems.map((item) => {
                          const hasVar =
                            item.expectedQty !== undefined && item.countedQty !== undefined;
                          const diff = hasVar
                            ? (item.countedQty as number) - (item.expectedQty as number)
                            : 0;
                          return (
                            <tr key={item.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                                <div className="flex items-center gap-1.5 max-w-[260px] truncate">
                                  <span className="font-mono text-xs font-medium text-teal-800 shrink-0">
                                    {item.code}
                                  </span>
                                  <span className="text-slate-300 shrink-0">·</span>
                                  <span className="text-xs font-medium text-slate-900 truncate">
                                    {localize(item.name, lang)}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-xs text-slate-600 align-middle whitespace-nowrap">
                                {localize(item.expectedLocation, lang)}
                              </td>
                              <td
                                className="px-4 py-2.5 text-xs text-slate-800 align-middle whitespace-nowrap max-w-[240px] truncate"
                                title={
                                  item.notes
                                    ? `${localize(item.actualLocation, lang)} · ${item.notes}`
                                    : undefined
                                }
                              >
                                {localize(item.actualLocation, lang)}
                                {item.notes && (
                                  <span className="text-[11px] text-slate-500 ms-1.5">
                                    · {item.notes}
                                  </span>
                                )}
                              </td>
                              {hasQtyColumns && (
                                <>
                                  <td className="px-4 py-2.5 text-end font-mono tabular-nums text-xs text-slate-600 align-middle whitespace-nowrap">
                                    {item.expectedQty !== undefined
                                      ? formatNumber(item.expectedQty, lang)
                                      : "—"}
                                  </td>
                                  <td className="px-4 py-2.5 text-end font-mono tabular-nums text-xs font-medium text-slate-900 align-middle whitespace-nowrap">
                                    {item.countedQty !== undefined
                                      ? formatNumber(item.countedQty, lang)
                                      : "—"}
                                  </td>
                                  <td
                                    className={`px-4 py-2.5 text-end font-mono tabular-nums text-xs font-semibold align-middle whitespace-nowrap ${
                                      !hasVar
                                        ? "text-slate-400"
                                        : diff === 0
                                        ? "text-emerald-700"
                                        : diff > 0
                                        ? "text-amber-700"
                                        : "text-red-700"
                                    }`}
                                  >
                                    {formatVariance(item.expectedQty, item.countedQty)}
                                  </td>
                                </>
                              )}
                              <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                                <span
                                  className={`text-xs font-medium ${findingColor[item.finding]}`}
                                >
                                  {t.auditFindings[item.finding]}
                                </span>
                              </td>
                              {activeSession.status === "in_progress" && can("audit:count") && (
                                <td className="px-4 py-2.5 text-end align-middle whitespace-nowrap">
                                  <button
                                    type="button"
                                    title={t.audit.removeEntry}
                                    aria-label={t.audit.removeEntry}
                                    onClick={() => removeAuditItem(activeSession.id, item.id)}
                                    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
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
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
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

      {/* Printable Reconciliation Report Modal */}
      {reportOpen && activeSession && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lang === "ar" ? "تقرير مطابقة الجرد" : "Audit Reconciliation Report"}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === "ar" ? "تقرير مطابقة الجرد الرسمي" : "Official Audit Reconciliation Report"}
              </h2>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
              <div
                id="printable-audit-report"
                className="bg-white border border-slate-300 rounded-lg p-6 space-y-5 text-slate-900"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-800">
                      MANDAB PRO · Physical Inventory Audit
                    </p>
                    <h3 className="text-lg font-semibold mt-1">
                      {localize(activeSession.title, lang)}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 font-mono">
                      {activeSession.id} ·{" "}
                      {activeSession.scopeType === "warehouse"
                        ? t.common.warehouse
                        : t.common.department}
                      : {localize(activeSession.scopeName, lang)} ·{" "}
                      {t.auditStatuses[activeSession.status]}
                    </p>
                  </div>
                  <div className="text-end text-xs text-slate-500">
                    <p>{lang === "ar" ? "تاريخ إصدار التقرير" : "Report Generated"}</p>
                    <p className="font-mono text-slate-800 mt-0.5">
                      {formatDateTime(new Date().toISOString(), lang)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2 text-center border border-slate-200 rounded-lg p-3">
                  {(
                    [
                      ["matched", t.audit.summaryMatched],
                      ["misplaced", t.audit.summaryMisplaced],
                      ["damaged", t.audit.summaryDamaged],
                      ["missing", t.audit.summaryMissing],
                      ["unregistered", t.audit.summaryUnregistered],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <p className="text-[10px] text-slate-500">{label}</p>
                      <p className="text-base font-bold font-mono tabular-nums mt-0.5">
                        {formatNumber(summary[key], lang)}
                      </p>
                    </div>
                  ))}
                </div>

                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2 pe-2 text-start whitespace-nowrap">Code</th>
                      <th className="py-2 pe-2 text-start whitespace-nowrap">{t.audit.expectedLoc}</th>
                      <th className="py-2 pe-2 text-start whitespace-nowrap">{t.audit.observedLoc}</th>
                      {hasQtyColumns && (
                        <>
                          <th className="py-2 pe-2 text-end whitespace-nowrap">{t.audit.systemQty}</th>
                          <th className="py-2 pe-2 text-end whitespace-nowrap">{t.audit.countedQty}</th>
                          <th className="py-2 pe-2 text-end whitespace-nowrap">{t.audit.varianceLabel}</th>
                        </>
                      )}
                      <th className="py-2 text-start whitespace-nowrap">{t.audit.findingLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeSession.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pe-2 font-mono whitespace-nowrap">{item.code}</td>
                        <td className="py-2 pe-2 whitespace-nowrap">{localize(item.expectedLocation, lang)}</td>
                        <td className="py-2 pe-2 whitespace-nowrap">{localize(item.actualLocation, lang)}</td>
                        {hasQtyColumns && (
                          <>
                            <td className="py-2 pe-2 text-end font-mono tabular-nums whitespace-nowrap">
                              {item.expectedQty !== undefined
                                ? formatNumber(item.expectedQty, lang)
                                : "—"}
                            </td>
                            <td className="py-2 pe-2 text-end font-mono tabular-nums whitespace-nowrap">
                              {item.countedQty !== undefined
                                ? formatNumber(item.countedQty, lang)
                                : "—"}
                            </td>
                            <td className="py-2 pe-2 text-end font-mono tabular-nums whitespace-nowrap">
                              {formatVariance(item.expectedQty, item.countedQty)}
                            </td>
                          </>
                        )}
                        <td className="py-2 font-medium whitespace-nowrap">{t.auditFindings[item.finding]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="grid grid-cols-3 gap-6 pt-6 text-[11px] text-slate-600">
                  <div className="border-t border-slate-300 pt-2">
                    <p className="font-semibold text-slate-800">{t.audit.startedBy}</p>
                    <p className="mt-0.5">{localize(activeSession.startedBy, lang)}</p>
                    <p className="text-[10px] text-slate-400 mt-3">
                      {lang === "ar" ? "التوقيع والتاريخ" : "Auditor Signature & Date"}
                    </p>
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    <p className="font-semibold text-slate-800">
                      {activeSession.scopeType === "warehouse"
                        ? lang === "ar"
                          ? "أمين المستودع المسؤول"
                          : "Warehouse Custodian"
                        : lang === "ar"
                        ? "رئيس القسم / العهدة"
                        : "Department Custodian"}
                    </p>
                    <p className="mt-0.5">{localize(activeSession.scopeName, lang)}</p>
                    <p className="text-[10px] text-slate-400 mt-3">
                      {lang === "ar" ? "التوقيع والتاريخ" : "Custodian Signature & Date"}
                    </p>
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    <p className="font-semibold text-slate-800">{t.audit.approvedBy}</p>
                    <p className="mt-0.5">
                      {activeSession.approvedBy ? localize(activeSession.approvedBy, lang) : "—"}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-3">
                      {lang === "ar" ? "اعتماد المراجعة النهائية" : "Final Approval & Stamp"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                {t.common.close}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {lang === "ar" ? "طباعة" : "Print"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
