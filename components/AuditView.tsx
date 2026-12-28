"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileCheck2,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Warehouse,
  XCircle,
} from "lucide-react";
import { useMandab } from "./MandabContext";
import { AuditItemFinding, AuditSessionStatus } from "@/lib/types";
import { playScanTone } from "@/lib/soundEffects";
import {
  cn,
  downloadCsv,
  formatCurrency,
  formatDateTime,
  formatNumber,
  localize,
} from "@/lib/utils";
import {
  FluentMessageBar,
  FluentPageHeader,
  FluentPivot,
  FluentPivotItem,
  ViewLayoutToggle,
  fluentBtnPrimary,
  fluentBtnSecondary,
  fluentBtnSubtleAccent,
} from "./ui/CrudPageLayout";
import { EmptyState } from "./ui/primitives";

type ActivePaneTab = "verify" | "counted" | "discrepancies";

const sessionStatusColor: Record<AuditSessionStatus, string> = {
  in_progress: "text-[var(--status-warn)]",
  pending_approval: "text-[var(--primary)]",
  approved: "text-[var(--status-ok)]",
  rejected: "text-[var(--status-err)]",
};

const findingColor: Record<AuditItemFinding, string> = {
  matched: "text-[var(--status-ok)]",
  misplaced: "text-[var(--status-warn)]",
  damaged: "text-[var(--status-err)]",
  missing: "text-[var(--status-err)]",
  unregistered: "text-[var(--muted)]",
};

export default function AuditView() {
  const {
    state,
    t,
    lang,
    can,
    setScannerOpen,
    setScanTargetSessionId,
    setActiveNav,
    openCrudPage,
    recordAuditItem,
    removeAuditItem,
    submitAuditSession,
    reviewAuditSession,
    viewLayout,
    setViewLayout,
    notify,
  } = useMandab();
  const isRtl = lang === "ar";

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    state.auditSessions[0]?.id ?? ""
  );
  const [mobilePane, setMobilePane] = useState<"sessions" | "workspace">("workspace");
  const [activeTab, setActiveTab] = useState<ActivePaneTab>("verify");
  const [sessionSearch, setSessionSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AuditSessionStatus>("all");

  // Count form
  const [scanCode, setScanCode] = useState("");
  const [finding, setFinding] = useState<AuditItemFinding>("matched");
  const [actualLoc, setActualLoc] = useState("");
  const [countedQtyInput, setCountedQtyInput] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [editingCode, setEditingCode] = useState<string | null>(null);

  // Checklist filters
  const [roomFilter, setRoomFilter] = useState<string>("all");
  const [checklistSearch, setChecklistSearch] = useState("");
  const [whFilter, setWhFilter] = useState<"all" | "uncounted" | "variances">("all");
  const [whCountDrafts, setWhCountDrafts] = useState<Record<string, string>>({});
  const [whFindingDrafts, setWhFindingDrafts] = useState<Record<string, AuditItemFinding>>({});

  // Counted table filters
  const [itemSearch, setItemSearch] = useState("");
  const [findingFilter, setFindingFilter] = useState<"all" | AuditItemFinding>("all");

  // Approval note
  const [reviewNote, setReviewNote] = useState("");

  const prevCountRef = useRef(state.auditSessions.length);

  // Global KPI stats
  const kpiStats = useMemo(() => {
    let inProgress = 0;
    let pendingApproval = 0;
    let totalItems = 0;
    let totalMatched = 0;
    let totalDiscrepancies = 0;

    for (const s of state.auditSessions) {
      if (s.status === "in_progress") inProgress += 1;
      if (s.status === "pending_approval") pendingApproval += 1;
      for (const item of s.items) {
        totalItems += 1;
        if (item.finding === "matched") {
          totalMatched += 1;
        } else {
          totalDiscrepancies += 1;
        }
      }
    }
    const matchRate = totalItems > 0 ? Math.round((totalMatched / totalItems) * 100) : 100;
    return { inProgress, pendingApproval, matchRate, totalDiscrepancies };
  }, [state.auditSessions]);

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

  // Auto-select newest session if created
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
    const q = checklistSearch.trim().toLowerCase();
    return expectedAssets.filter((a) => {
      if (scannedCodes.has(a.id.toUpperCase())) return false;
      if (roomFilter !== "all" && a.locationId !== roomFilter) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q) ||
        a.name.en.toLowerCase().includes(q) ||
        a.name.ar.toLowerCase().includes(q) ||
        a.room.toLowerCase().includes(q)
      );
    });
  }, [activeSession, checklistSearch, expectedAssets, roomFilter]);

  const expectedWarehouseStock = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "warehouse") return [];
    const scannedByCode = new Map(
      activeSession.items.map((i) => [i.code.toUpperCase(), i])
    );
    const q = checklistSearch.trim().toLowerCase();
    return state.supplies
      .filter(
        (s) =>
          (s.stockByWarehouse[activeSession.scopeId] ?? 0) > 0 ||
          scannedByCode.has(s.sku.toUpperCase())
      )
      .map((s) => ({
        supply: s,
        systemQty: s.stockByWarehouse[activeSession.scopeId] ?? 0,
        recorded: scannedByCode.get(s.sku.toUpperCase()) ?? null,
      }))
      .filter(({ supply, systemQty, recorded }) => {
        if (whFilter === "uncounted" && recorded !== null) return false;
        if (whFilter === "variances") {
          if (!recorded) return false;
          const diff = (recorded.countedQty ?? systemQty) - systemQty;
          if (diff === 0 && recorded.finding === "matched") return false;
        }
        if (!q) return true;
        return (
          supply.sku.toLowerCase().includes(q) ||
          supply.name.en.toLowerCase().includes(q) ||
          supply.name.ar.toLowerCase().includes(q)
        );
      });
  }, [activeSession, checklistSearch, state.supplies, whFilter]);

  const progress = useMemo(() => {
    if (!activeSession) return { verified: 0, expected: 0, pct: 0 };
    const scannedSet = new Set(activeSession.items.map((i) => i.code.toUpperCase()));
    if (activeSession.scopeType === "department") {
      const expected = expectedAssets.length;
      const verified = expectedAssets.filter((a) => scannedSet.has(a.id.toUpperCase())).length;
      const pct = expected > 0 ? Math.min(100, Math.round((verified / expected) * 100)) : 0;
      return { verified, expected, pct };
    }
    const allWh = state.supplies.filter(
      (s) =>
        (s.stockByWarehouse[activeSession.scopeId] ?? 0) > 0 ||
        scannedSet.has(s.sku.toUpperCase())
    );
    const expected = allWh.length;
    const verified = allWh.filter((s) => scannedSet.has(s.sku.toUpperCase())).length;
    const pct = expected > 0 ? Math.min(100, Math.round((verified / expected) * 100)) : 0;
    return { verified, expected, pct };
  }, [activeSession, expectedAssets, state.supplies]);

  const financialVariance = useMemo(() => {
    if (!activeSession || activeSession.scopeType !== "warehouse") {
      return { surplusVal: 0, shortageVal: 0, netVal: 0 };
    }
    let surplusVal = 0;
    let shortageVal = 0;
    for (const item of activeSession.items) {
      if (item.expectedQty === undefined || item.countedQty === undefined) continue;
      const diff = item.countedQty - item.expectedQty;
      if (diff === 0) continue;
      const supply = state.supplies.find(
        (s) => s.sku.toUpperCase() === item.code.toUpperCase()
      );
      const val = diff * (supply?.unitCost ?? 0);
      if (val > 0) surplusVal += val;
      if (val < 0) shortageVal += Math.abs(val);
    }
    return { surplusVal, shortageVal, netVal: surplusVal - shortageVal };
  }, [activeSession, state.supplies]);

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

  const discrepancyItems = useMemo(() => {
    if (!activeSession) return [];
    return activeSession.items.filter(
      (item) =>
        item.finding !== "matched" ||
        (item.expectedQty !== undefined &&
          item.countedQty !== undefined &&
          item.countedQty !== item.expectedQty)
    );
  }, [activeSession]);

  const handleRecordCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !scanCode.trim()) return;
    const parsedQty =
      countedQtyInput.trim() !== ""
        ? Math.max(0, Math.floor(Number(countedQtyInput)))
        : undefined;
    const res = await recordAuditItem({
      sessionId: activeSession.id,
      code: scanCode.trim(),
      finding,
      actualLocation: actualLoc.trim(),
      countedQty: parsedQty,
      notes: itemNotes.trim() || undefined,
    });
    if (res.ok) {
      playScanTone(finding === "matched" ? "success" : "warning");
      setScanCode("");
      setActualLoc("");
      setCountedQtyInput("");
      setItemNotes("");
      setFinding("matched");
      setEditingCode(null);
    } else {
      playScanTone("error");
    }
  };

  const handleQuickAssetCount = async (
    assetId: string,
    quickFinding: "matched" | "misplaced" | "missing",
    expectedRoomText: string
  ) => {
    if (!activeSession) return;
    const res = await recordAuditItem({
      sessionId: activeSession.id,
      code: assetId,
      finding: quickFinding,
      actualLocation:
        quickFinding === "matched"
          ? expectedRoomText
          : quickFinding === "misplaced"
          ? isRtl
            ? "مرصود في موقع مختلف عن السجل"
            : "Observed in different location"
          : isRtl
          ? "غير موجود أثناء الجرد"
          : "Not found during physical audit",
      notes:
        quickFinding === "missing"
          ? isRtl
            ? "لم يُعثر عليه في القسم أثناء الجرد الميداني"
            : "Unscanned expected asset logged as missing"
          : undefined,
    });
    if (res.ok) {
      playScanTone(quickFinding === "matched" ? "success" : "warning");
    }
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

    const res = await recordAuditItem({
      sessionId: activeSession.id,
      code: sku,
      finding: chosenFinding,
      actualLocation: localize(activeSession.scopeName, lang),
      countedQty: Number.isFinite(counted) ? counted : systemQty,
    });
    if (res.ok) {
      playScanTone(chosenFinding === "matched" ? "success" : "warning");
    }
  };

  const handleEditCountedItem = (item: NonNullable<typeof activeSession>["items"][number]) => {
    setScanCode(item.code);
    setFinding(item.finding);
    setActualLoc(localize(item.actualLocation, lang));
    setCountedQtyInput(item.countedQty !== undefined ? String(item.countedQty) : "");
    setItemNotes(item.notes ?? "");
    setEditingCode(item.code);
    setActiveTab("verify");
    notify(
      isRtl
        ? `تم تحميل ${item.code} للتعديل وإعادة التحقق`
        : `Loaded ${item.code} for re-verification`,
      "info"
    );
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

  const activePivotItems: FluentPivotItem<ActivePaneTab>[] = [
    {
      id: "verify",
      label: isRtl ? "المسح والتحقق الميداني" : "Field Verification",
      icon: QrCode,
    },
    {
      id: "counted",
      label: isRtl ? "العناصر المجرودة" : "Counted Items",
      icon: ListChecks,
      count: activeSession?.items.length ?? 0,
      countTone: "info",
    },
    {
      id: "discrepancies",
      label: isRtl ? "الفروقات" : "Discrepancies",
      icon: ShieldAlert,
      count: discrepancyItems.length,
      countTone: discrepancyItems.length > 0 ? "warn" : "default",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <FluentPageHeader
        title={t.audit.title}
        subtitle={t.audit.subtitle}
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveNav("annual_audit")}
              className={fluentBtnSubtleAccent}
            >
              <ScanLine className="w-4 h-4" />
              {t.nav.annualAudit}
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeSession && activeSession.status === "in_progress") {
                  setScanTargetSessionId(activeSession.id);
                } else {
                  setScanTargetSessionId(null);
                }
                setScannerOpen(true);
              }}
              className={fluentBtnSecondary}
            >
              <QrCode className="w-4 h-4 text-[var(--primary)]" />
              {activeSession?.status === "in_progress"
                ? isRtl
                  ? "مسح باركود للجلسة"
                  : "Scan Into Session"
                : t.common.scanLabel}
            </button>
            {can("audit:create") && (
              <button
                type="button"
                onClick={() => openCrudPage("audit_session", "create")}
                className={fluentBtnPrimary}
              >
                <Plus className="w-4 h-4" />
                {t.audit.newSession}
              </button>
            )}
          </>
        }
      />

      {/* Top KPI Summary Strip */}
      <div className="fluent-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[var(--border)] overflow-hidden">
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">
            {isRtl ? "جلسات قيد التنفيذ" : "Active Field Sessions"}
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[var(--foreground)]">
            {formatNumber(kpiStats.inProgress, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">
            {isRtl ? "بانتظار الاعتماد" : "Pending Approval"}
          </p>
          <p
            className={cn(
              "mt-1 text-2xl font-semibold font-mono tabular-nums",
              kpiStats.pendingApproval > 0 ? "text-[var(--primary)]" : "text-[var(--foreground)]"
            )}
          >
            {formatNumber(kpiStats.pendingApproval, lang)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">
            {isRtl ? "نسبة المطابقة العامة" : "Overall Match Rate"}
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[var(--status-ok)]">
            {formatNumber(kpiStats.matchRate, lang)}%
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">
            {isRtl ? "إجمالي الفروقات المرصودة" : "Recorded Discrepancies"}
          </p>
          <p
            className={cn(
              "mt-1 text-2xl font-semibold font-mono tabular-nums",
              kpiStats.totalDiscrepancies > 0
                ? "text-[var(--status-warn)]"
                : "text-[var(--foreground)]"
            )}
          >
            {formatNumber(kpiStats.totalDiscrepancies, lang)}
          </p>
        </div>
      </div>

      {state.auditSessions.length === 0 ? (
        <div className="fluent-card p-10">
          <EmptyState
            icon={ClipboardCheck}
            title={t.audit.noSessions}
            actionLabel={can("audit:create") ? t.audit.newSession : undefined}
            onAction={
              can("audit:create")
                ? () => openCrudPage("audit_session", "create")
                : undefined
            }
          />
        </div>
      ) : (
        <>
          {/* Mobile Pane Switcher (visible < lg) */}
          <div className="lg:hidden flex items-center gap-1 p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg">
            <button
              type="button"
              onClick={() => setMobilePane("sessions")}
              className={cn(
                "flex-1 min-h-[42px] px-3 text-xs font-semibold rounded transition-colors cursor-pointer",
                mobilePane === "sessions"
                  ? "bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-2)]"
                  : "text-[var(--muted)]"
              )}
            >
              {isRtl
                ? `الجلسات (${formatNumber(filteredSessions.length, lang)})`
                : `Sessions (${formatNumber(filteredSessions.length, lang)})`}
            </button>
            <button
              type="button"
              onClick={() => setMobilePane("workspace")}
              className={cn(
                "flex-1 min-h-[42px] px-3 text-xs font-semibold rounded transition-colors cursor-pointer truncate",
                mobilePane === "workspace"
                  ? "bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-2)]"
                  : "text-[var(--muted)]"
              )}
            >
              {activeSession
                ? activeSession.id
                : isRtl
                ? "مساحة الجرد"
                : "Field Workspace"}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Session List Sidebar */}
            <div
              className={cn(
                "lg:col-span-4 fluent-card overflow-hidden",
                mobilePane !== "sessions" && "hidden lg:block"
              )}
            >
              <div className="p-3 border-b border-[var(--border)] space-y-2.5 bg-[var(--surface-muted)]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={sessionSearch}
                    onChange={(e) => setSessionSearch(e.target.value)}
                    placeholder={t.audit.filterSessionsPlaceholder}
                    className="fluent-input w-full min-h-[38px] sm:min-h-[34px] ps-8 pe-3 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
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
                      className={cn(
                        "min-h-[38px] sm:min-h-[30px] px-2 rounded font-medium truncate border transition-colors cursor-pointer",
                        statusFilter === key
                          ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                          : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[var(--border)] max-h-[660px] overflow-y-auto">
                {filteredSessions.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[var(--muted)]">
                    {t.common.noResults}
                  </p>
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
                          setEditingCode(null);
                          setMobilePane("workspace");
                        }}
                        className={cn(
                          "relative w-full text-start p-4 transition-colors cursor-pointer",
                          selected
                            ? "bg-[var(--primary-soft)] before:content-[''] before:absolute before:start-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-[var(--primary)]"
                            : "hover:bg-[var(--surface-muted)]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-mono font-semibold text-[var(--primary)]">
                              {session.id}
                            </span>
                            <span className="text-[var(--border-strong)]">·</span>
                            <span className="text-[11px] font-medium text-[var(--muted)]">
                              {session.scopeType === "department"
                                ? t.common.department
                                : t.common.warehouse}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "text-xs font-semibold",
                              sessionStatusColor[session.status]
                            )}
                          >
                            {t.auditStatuses[session.status]}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[var(--foreground)] mt-1.5">
                          {localize(session.title, lang)}
                        </p>
                        <p className="text-xs text-[var(--muted)] mt-1">
                          {localize(session.scopeName, lang)} ·{" "}
                          <span className="font-mono tabular-nums">
                            {formatNumber(session.items.length, lang)}
                          </span>{" "}
                          {isRtl ? "عنصر" : "items"}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Active Session Workspace */}
            {activeSession && (
              <div
                className={cn(
                  "lg:col-span-8 space-y-5",
                  mobilePane !== "workspace" && "hidden lg:block"
                )}
              >
                {/* Session Header + Progress + Reconciliation Strip */}
                <div className="fluent-card overflow-hidden">
                  <div className="p-5 flex flex-col gap-4 border-b border-[var(--border)]">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                          <span className="font-mono font-semibold text-[var(--primary)]">
                            {activeSession.id}
                          </span>
                          <span>·</span>
                          <span className="font-medium text-[var(--foreground)]">
                            {activeSession.scopeType === "department"
                              ? t.common.department
                              : t.common.warehouse}
                          </span>
                          <span>·</span>
                          <span
                            className={cn(
                              "font-semibold",
                              sessionStatusColor[activeSession.status]
                            )}
                          >
                            {t.auditStatuses[activeSession.status]}
                          </span>
                        </div>
                        <h2 className="text-lg font-semibold text-[var(--foreground)] mt-1">
                          {localize(activeSession.title, lang)}
                        </h2>
                        <p className="text-xs text-[var(--muted)] mt-1">
                          {localize(activeSession.scopeName, lang)} · {t.audit.startedBy}:{" "}
                          {localize(activeSession.startedBy, lang)} ·{" "}
                          <span className="font-mono">
                            {formatDateTime(activeSession.startedAt, lang)}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openCrudPage("audit_session", "view", activeSession.id)
                          }
                          className={fluentBtnSubtleAccent}
                        >
                          <span>{isRtl ? "صفحة كاملة" : "Full Page"}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
                        </button>
                        {activeSession.status === "in_progress" && can("audit:create") && (
                          <button
                            type="button"
                            onClick={() =>
                              openCrudPage("audit_session", "edit", activeSession.id)
                            }
                            className={fluentBtnSecondary}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {t.common.edit}
                          </button>
                        )}
                        {can("export:csv") && activeSession.items.length > 0 && (
                          <button
                            type="button"
                            onClick={handleExportSessionCsv}
                            className={fluentBtnSecondary}
                          >
                            <Download className="w-3.5 h-3.5" />
                            CSV
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            openCrudPage("audit_session", "print", activeSession.id)
                          }
                          className={fluentBtnSecondary}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {isRtl ? "تقرير الطباعة" : "Print Report"}
                        </button>
                        {activeSession.status !== "approved" && can("audit:create") && (
                          <button
                            type="button"
                            onClick={() =>
                              openCrudPage("audit_session", "delete", activeSession.id)
                            }
                            className="inline-flex items-center justify-center min-h-[40px] sm:min-h-[34px] px-2.5 rounded text-xs font-medium text-[var(--status-err)] bg-[var(--surface)] border border-[var(--border-strong)] hover:bg-[var(--status-err-bg)] transition-colors cursor-pointer"
                            aria-label={isRtl ? "حذف" : "Delete"}
                            title={isRtl ? "حذف" : "Delete"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {activeSession.status === "in_progress" && can("audit:count") && (
                          <button
                            type="button"
                            disabled={activeSession.items.length === 0}
                            onClick={() => submitAuditSession(activeSession.id)}
                            className={fluentBtnPrimary}
                          >
                            <Send className="w-3.5 h-3.5" />
                            {t.audit.submitApproval}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Completion Progress Strip */}
                  {progress.expected > 0 && (
                    <div className="px-5 py-3 bg-[var(--surface-muted)] border-b border-[var(--border)]">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-[var(--foreground)]">
                          {t.audit.progressLabel}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--muted)]">
                          {formatNumber(progress.verified, lang)} /{" "}
                          {formatNumber(progress.expected, lang)} (
                          {formatNumber(progress.pct, lang)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[var(--surface-subtle)] rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-[var(--primary)] transition-all duration-300"
                          style={{ width: `${progress.pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Reconciliation Summary (clickable filters) */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border)]">
                    {(
                      [
                        ["matched", t.audit.summaryMatched, "text-[var(--status-ok)]"],
                        ["misplaced", t.audit.summaryMisplaced, "text-[var(--status-warn)]"],
                        ["damaged", t.audit.summaryDamaged, "text-[var(--status-err)]"],
                        ["missing", t.audit.summaryMissing, "text-[var(--status-err)]"],
                        ["unregistered", t.audit.summaryUnregistered, "text-[var(--muted)]"],
                      ] as const
                    ).map(([key, label, color]) => {
                      const isSelected = findingFilter === key && activeTab === "counted";
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setFindingFilter((prev) =>
                              prev === key && activeTab === "counted" ? "all" : key
                            );
                            setActiveTab("counted");
                          }}
                          className={cn(
                            "p-3.5 text-center transition-colors cursor-pointer",
                            isSelected
                              ? "bg-[var(--primary-soft)]"
                              : "hover:bg-[var(--surface-muted)]"
                          )}
                        >
                          <p className="text-[11px] text-[var(--muted)]">{label}</p>
                          <p
                            className={cn(
                              "mt-1 text-xl font-semibold font-mono tabular-nums",
                              color
                            )}
                          >
                            {formatNumber(summary[key], lang)}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Warehouse financial variance strip */}
                  {activeSession.scopeType === "warehouse" && (
                    <div className="px-5 py-2.5 bg-[var(--surface-muted)] border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--muted)]">
                        {isRtl ? "الأثر المالي للفروقات:" : "Financial Variance Impact:"}
                      </span>
                      <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                        <span className="text-[var(--status-ok)]">
                          +{formatCurrency(financialVariance.surplusVal, lang)}
                        </span>
                        <span className="text-[var(--status-err)]">
                          -{formatCurrency(financialVariance.shortageVal, lang)}
                        </span>
                        <span className="font-semibold text-[var(--foreground)]">
                          {isRtl ? "الصافي:" : "Net:"}{" "}
                          {formatCurrency(financialVariance.netVal, lang)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Approval Panel */}
                  {activeSession.status === "pending_approval" && can("audit:approve") && (
                    <div className="p-4 bg-[var(--surface-muted)] border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        type="text"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder={t.audit.approvalNote}
                        className="fluent-input flex-1 min-h-[40px] sm:min-h-[36px] px-3 text-xs"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            reviewAuditSession(activeSession.id, "rejected", reviewNote);
                            setReviewNote("");
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 text-xs font-semibold text-[var(--status-err)] bg-[var(--surface)] border border-[var(--status-err)]/30 hover:bg-[var(--status-err-bg)] rounded cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 text-xs font-semibold text-white bg-[var(--status-ok)] hover:opacity-90 rounded cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t.audit.approveReport}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeSession.approvedBy && activeSession.status === "approved" && (
                    <div className="p-3 border-t border-[var(--border)]">
                      <FluentMessageBar intent="success" icon={FileCheck2}>
                        {t.audit.approvedBy}:{" "}
                        <strong>{localize(activeSession.approvedBy, lang)}</strong> ·{" "}
                        <span className="font-mono">
                          {formatDateTime(activeSession.approvedAt, lang)}
                        </span>
                        {activeSession.approvalNote && ` — ${activeSession.approvalNote}`}
                      </FluentMessageBar>
                    </div>
                  )}
                </div>

                {/* Workspace Pivot Tabs */}
                <FluentPivot
                  items={activePivotItems}
                  value={activeTab}
                  onChange={setActiveTab}
                  ariaLabel={isRtl ? "تبويبات الجلسة" : "Session views"}
                />

                {/* TAB 1: VERIFICATION & EXPECTED CHECKLIST */}
                {activeTab === "verify" && (
                  <div className="space-y-5">
                    {activeSession.status === "in_progress" && can("audit:count") && (
                      <form onSubmit={handleRecordCount} className="fluent-card p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-[var(--foreground)]">
                              {editingCode
                                ? isRtl
                                  ? `تعديل نتيجة الجرد: ${editingCode}`
                                  : `Re-verify Item: ${editingCode}`
                                : t.audit.scanToAudit}
                            </h3>
                            <p className="text-xs text-[var(--muted)] mt-0.5">
                              {activeSession.scopeType === "warehouse"
                                ? t.audit.warehouseCountHint
                                : t.audit.lookupHint}
                            </p>
                          </div>
                          {editingCode && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCode(null);
                                setScanCode("");
                                setActualLoc("");
                                setCountedQtyInput("");
                                setItemNotes("");
                                setFinding("matched");
                              }}
                              className={fluentBtnSecondary}
                            >
                              {isRtl ? "إلغاء التعديل" : "Cancel Edit"}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-sm">
                          <div className="sm:col-span-4">
                            <input
                              required
                              value={scanCode}
                              onChange={(e) => setScanCode(e.target.value)}
                              placeholder={
                                activeSession.scopeType === "warehouse"
                                  ? "MND-SKU-2001"
                                  : "MND-AST-1001"
                              }
                              className="fluent-input w-full min-h-[42px] sm:min-h-[38px] px-3 font-mono text-sm"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <select
                              value={finding}
                              onChange={(e) => setFinding(e.target.value as AuditItemFinding)}
                              className="fluent-input w-full min-h-[42px] sm:min-h-[38px] px-3 text-sm"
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
                                className="fluent-input w-full min-h-[42px] sm:min-h-[38px] px-3 font-mono tabular-nums text-sm"
                              />
                            </div>
                          )}
                          <div className={showQtyField ? "sm:col-span-3" : "sm:col-span-5"}>
                            <input
                              value={actualLoc}
                              onChange={(e) => setActualLoc(e.target.value)}
                              placeholder={t.audit.actualLocationEn}
                              className="fluent-input w-full min-h-[42px] sm:min-h-[38px] px-3 text-sm"
                            />
                          </div>
                        </div>

                        {deptLocations.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                            <span className="text-[var(--muted)] shrink-0">
                              {t.audit.selectRoomPlaceholder}
                            </span>
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) setActualLoc(e.target.value);
                              }}
                              className="fluent-input min-h-[38px] sm:min-h-[32px] px-2.5 text-xs max-w-xs"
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
                            className="fluent-input flex-1 min-h-[42px] sm:min-h-[38px] px-3 text-sm"
                          />
                          <button type="submit" className={fluentBtnPrimary}>
                            {editingCode
                              ? isRtl
                                ? "تحديث النتيجة"
                                : "Update Entry"
                              : t.audit.recordFinding}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Department Unscanned Expected Assets */}
                    {activeSession.scopeType === "department" && (
                      <div className="fluent-card overflow-hidden">
                        <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-[var(--primary)]" />
                            <p className="text-xs font-semibold text-[var(--foreground)]">
                              {t.audit.expectedDeptAssets} (
                              {formatNumber(unscannedExpected.length, lang)})
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={checklistSearch}
                                onChange={(e) => setChecklistSearch(e.target.value)}
                                placeholder={isRtl ? "بحث في الأصول..." : "Filter assets..."}
                                className="fluent-input min-h-[36px] sm:min-h-[32px] ps-8 pe-2.5 text-xs"
                              />
                            </div>
                            {deptLocations.length > 0 && (
                              <select
                                value={roomFilter}
                                onChange={(e) => setRoomFilter(e.target.value)}
                                className="fluent-input min-h-[36px] sm:min-h-[32px] px-2.5 text-xs"
                              >
                                <option value="all">
                                  {isRtl ? "كل الغرف" : "All Rooms"}
                                </option>
                                {deptLocations.map((loc) => (
                                  <option key={loc.id} value={loc.id}>
                                    {loc.code} · {localize(loc.name, lang)}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>

                        {unscannedExpected.length === 0 ? (
                          <p className="p-6 text-center text-xs text-[var(--muted)]">
                            {expectedAssets.length > 0 &&
                            checklistSearch === "" &&
                            roomFilter === "all"
                              ? isRtl
                                ? "تم التحقق من جميع أصول القسم المتوقعة."
                                : "All expected department assets have been verified."
                              : t.common.noResults}
                          </p>
                        ) : (
                          <div className="divide-y divide-[var(--border)] max-h-72 overflow-y-auto">
                            {unscannedExpected.map((asset) => {
                              const expectedRoom = `${localize(asset.building, lang)} · ${asset.room}`;
                              return (
                                <div
                                  key={asset.id}
                                  className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--surface-muted)]"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setScanCode(asset.id);
                                      setActualLoc(expectedRoom);
                                    }}
                                    className="text-start min-w-0 cursor-pointer"
                                  >
                                    <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                                      <span className="font-mono text-[var(--primary)] me-2">
                                        {asset.id}
                                      </span>
                                      {localize(asset.name, lang)}
                                    </p>
                                    <p className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                                      {expectedRoom} ·{" "}
                                      <span className="font-mono">{asset.serialNumber}</span>
                                    </p>
                                  </button>
                                  {activeSession.status === "in_progress" && can("audit:count") && (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleQuickAssetCount(asset.id, "matched", expectedRoom)
                                        }
                                        className="min-h-[34px] sm:min-h-[28px] px-2.5 text-[11px] font-semibold text-[var(--status-ok)] bg-[var(--status-ok-bg)] border border-[var(--status-ok)]/25 rounded cursor-pointer"
                                      >
                                        {t.audit.markMatchedQuick}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleQuickAssetCount(asset.id, "misplaced", expectedRoom)
                                        }
                                        className="min-h-[34px] sm:min-h-[28px] px-2.5 text-[11px] font-semibold text-[var(--status-warn)] bg-[var(--status-warn-bg)] border border-[var(--status-warn)]/25 rounded cursor-pointer"
                                      >
                                        {t.auditFindings.misplaced}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleQuickAssetCount(asset.id, "missing", expectedRoom)
                                        }
                                        className="min-h-[34px] sm:min-h-[28px] px-2.5 text-[11px] font-semibold text-[var(--status-err)] bg-[var(--status-err-bg)] border border-[var(--status-err)]/25 rounded cursor-pointer"
                                      >
                                        {t.audit.markMissingQuick}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Warehouse Cycle-Count Checklist */}
                    {activeSession.scopeType === "warehouse" && (
                      <div className="fluent-card overflow-hidden">
                        <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2">
                            <Warehouse className="w-4 h-4 text-[var(--primary)]" />
                            <p className="text-xs font-semibold text-[var(--foreground)]">
                              {t.audit.expectedWarehouseItems} (
                              {formatNumber(expectedWarehouseStock.length, lang)})
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={checklistSearch}
                                onChange={(e) => setChecklistSearch(e.target.value)}
                                placeholder={isRtl ? "بحث SKU..." : "Filter SKU..."}
                                className="fluent-input min-h-[36px] sm:min-h-[32px] ps-8 pe-2.5 text-xs"
                              />
                            </div>
                            <select
                              value={whFilter}
                              onChange={(e) =>
                                setWhFilter(
                                  e.target.value as "all" | "uncounted" | "variances"
                                )
                              }
                              className="fluent-input min-h-[36px] sm:min-h-[32px] px-2.5 text-xs"
                            >
                              <option value="all">{t.common.all}</option>
                              <option value="uncounted">
                                {isRtl ? "غير مجرودة" : "Uncounted"}
                              </option>
                              <option value="variances">
                                {isRtl ? "فروقات فقط" : "Variances"}
                              </option>
                            </select>
                            <ViewLayoutToggle
                              value={viewLayout}
                              onChange={setViewLayout}
                              lang={lang}
                            />
                          </div>
                        </div>

                        {expectedWarehouseStock.length === 0 ? (
                          <p className="p-6 text-center text-xs text-[var(--muted)]">
                            {t.common.noResults}
                          </p>
                        ) : viewLayout === "grid" ? (
                          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                                <article
                                  key={supply.id}
                                  className={cn(
                                    "fluent-card p-3.5 space-y-2.5",
                                    recorded &&
                                      "bg-[var(--primary-soft)]/50 border-[var(--primary)]/30"
                                  )}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <span className="font-mono text-[11px] font-semibold text-[var(--primary)] block">
                                        {supply.sku}
                                      </span>
                                      <h4 className="text-sm font-semibold text-[var(--foreground)] truncate mt-0.5">
                                        {localize(supply.name, lang)}
                                      </h4>
                                    </div>
                                    <span className="font-mono tabular-nums text-xs text-[var(--muted)] shrink-0">
                                      {t.audit.systemQty}:{" "}
                                      <strong className="text-[var(--foreground)]">
                                        {formatNumber(systemQty, lang)}
                                      </strong>
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 items-center pt-2 border-t border-[var(--border)]">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      disabled={activeSession.status !== "in_progress"}
                                      aria-label={t.audit.countedQty}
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
                                      className="fluent-input w-full h-9 px-2 text-end font-mono tabular-nums text-xs"
                                    />
                                    <select
                                      aria-label={t.audit.findingLabel}
                                      disabled={activeSession.status !== "in_progress"}
                                      value={selectedFinding}
                                      onChange={(e) =>
                                        setWhFindingDrafts((prev) => ({
                                          ...prev,
                                          [key]: e.target.value as AuditItemFinding,
                                        }))
                                      }
                                      className="fluent-input w-full h-9 px-2 text-[11px]"
                                    >
                                      <option value="matched">{t.auditFindings.matched}</option>
                                      <option value="damaged">{t.auditFindings.damaged}</option>
                                      <option value="missing">{t.auditFindings.missing}</option>
                                      <option value="misplaced">
                                        {t.auditFindings.misplaced}
                                      </option>
                                    </select>
                                    <div
                                      className={cn(
                                        "text-end font-mono tabular-nums text-xs font-semibold",
                                        diff === 0
                                          ? "text-[var(--status-ok)]"
                                          : diff > 0
                                          ? "text-[var(--status-warn)]"
                                          : "text-[var(--status-err)]"
                                      )}
                                    >
                                      {diff === 0
                                        ? "0"
                                        : `${diff > 0 ? "+" : ""}${formatNumber(diff, lang)}`}
                                    </div>
                                  </div>
                                  {activeSession.status === "in_progress" &&
                                    can("audit:count") && (
                                      <div className="flex items-center justify-end gap-2 pt-1">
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
                                          className="min-h-[36px] px-3 text-xs font-semibold text-[var(--status-ok)] bg-[var(--status-ok-bg)] border border-[var(--status-ok)]/25 rounded cursor-pointer"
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
                                          className={fluentBtnPrimary}
                                        >
                                          {t.audit.recordCount}
                                        </button>
                                      </div>
                                    )}
                                </article>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-start border-collapse">
                              <thead>
                                <tr className="bg-[var(--surface-muted)] border-b border-[var(--border)] text-[var(--muted)]">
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
                                  {activeSession.status === "in_progress" &&
                                    can("audit:count") && (
                                      <th className="px-3 py-2 text-end whitespace-nowrap">
                                        {t.common.actions}
                                      </th>
                                    )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--border)]">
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
                                      className={
                                        recorded ? "bg-[var(--primary-soft)]/35" : ""
                                      }
                                    >
                                      <td className="px-3 py-2 align-middle whitespace-nowrap">
                                        <div className="flex items-center gap-1.5 max-w-[240px] truncate">
                                          <span className="font-mono font-semibold text-[var(--primary)] shrink-0">
                                            {supply.sku}
                                          </span>
                                          <span className="text-[var(--border-strong)] shrink-0">
                                            ·
                                          </span>
                                          <span className="text-[var(--foreground)] font-medium truncate">
                                            {localize(supply.name, lang)}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="px-3 py-2 text-end font-mono tabular-nums text-[var(--foreground)] align-middle whitespace-nowrap">
                                        {formatNumber(systemQty, lang)}{" "}
                                        <span className="text-[10px] text-[var(--muted)] font-sans">
                                          {localize(supply.unit, lang)}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2 text-end align-middle">
                                        <input
                                          type="number"
                                          min={0}
                                          max={1000000}
                                          disabled={activeSession.status !== "in_progress"}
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
                                          className="fluent-input w-20 px-2 py-1 text-end font-mono tabular-nums"
                                        />
                                      </td>
                                      <td
                                        className={cn(
                                          "px-3 py-2 text-end font-mono tabular-nums font-semibold align-middle",
                                          diff === 0
                                            ? "text-[var(--status-ok)]"
                                            : diff > 0
                                            ? "text-[var(--status-warn)]"
                                            : "text-[var(--status-err)]"
                                        )}
                                      >
                                        {diff === 0
                                          ? "0"
                                          : `${diff > 0 ? "+" : ""}${formatNumber(diff, lang)}`}
                                      </td>
                                      <td className="px-3 py-2 align-middle">
                                        <select
                                          disabled={activeSession.status !== "in_progress"}
                                          value={selectedFinding}
                                          onChange={(e) =>
                                            setWhFindingDrafts((prev) => ({
                                              ...prev,
                                              [key]: e.target.value as AuditItemFinding,
                                            }))
                                          }
                                          className="fluent-input px-2 py-1 text-[11px]"
                                        >
                                          <option value="matched">
                                            {t.auditFindings.matched}
                                          </option>
                                          <option value="damaged">
                                            {t.auditFindings.damaged}
                                          </option>
                                          <option value="missing">
                                            {t.auditFindings.missing}
                                          </option>
                                          <option value="misplaced">
                                            {t.auditFindings.misplaced}
                                          </option>
                                        </select>
                                      </td>
                                      {activeSession.status === "in_progress" &&
                                        can("audit:count") && (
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
                                                className="px-2 py-1 text-[11px] font-semibold text-[var(--status-ok)] bg-[var(--status-ok-bg)] border border-[var(--status-ok)]/25 rounded cursor-pointer"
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
                                                className="px-2 py-1 text-[11px] font-semibold text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded cursor-pointer"
                                              >
                                                {t.audit.recordCount}
                                              </button>
                                            </div>
                                          </td>
                                        )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: COUNTED ITEMS TABLE/GRID */}
                {activeTab === "counted" && (
                  <div className="fluent-card overflow-hidden">
                    <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="relative flex-1 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={itemSearch}
                          onChange={(e) => setItemSearch(e.target.value)}
                          placeholder={t.audit.filterItemsPlaceholder}
                          className="fluent-input w-full min-h-[38px] sm:min-h-[34px] ps-8 pe-3 text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={findingFilter}
                          onChange={(e) =>
                            setFindingFilter(e.target.value as "all" | AuditItemFinding)
                          }
                          className="fluent-input min-h-[38px] sm:min-h-[34px] px-2.5 text-xs"
                        >
                          <option value="all">{t.common.all}</option>
                          <option value="matched">{t.auditFindings.matched}</option>
                          <option value="misplaced">{t.auditFindings.misplaced}</option>
                          <option value="damaged">{t.auditFindings.damaged}</option>
                          <option value="missing">{t.auditFindings.missing}</option>
                          <option value="unregistered">{t.auditFindings.unregistered}</option>
                        </select>
                        <ViewLayoutToggle
                          value={viewLayout}
                          onChange={setViewLayout}
                          lang={lang}
                        />
                      </div>
                    </div>

                    {viewLayout === "grid" ? (
                      filteredItems.length === 0 ? (
                        <div className="px-5 py-10 text-center text-xs text-[var(--muted)]">
                          {activeSession.items.length === 0
                            ? t.audit.noItemsCounted
                            : t.common.noResults}
                        </div>
                      ) : (
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                          {filteredItems.map((item) => {
                            const hasVar =
                              item.expectedQty !== undefined && item.countedQty !== undefined;
                            const diff = hasVar
                              ? (item.countedQty as number) - (item.expectedQty as number)
                              : 0;
                            return (
                              <article
                                key={item.id}
                                className="fluent-card p-3.5 flex flex-col justify-between gap-3"
                              >
                                <div className="space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <span className="font-mono text-[11px] font-semibold text-[var(--primary)] block">
                                        {item.code}
                                      </span>
                                      <h4 className="text-sm font-semibold text-[var(--foreground)] truncate mt-0.5">
                                        {localize(item.name, lang)}
                                      </h4>
                                    </div>
                                    <span
                                      className={cn(
                                        "text-xs font-semibold shrink-0",
                                        findingColor[item.finding]
                                      )}
                                    >
                                      {t.auditFindings[item.finding]}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[var(--border)]">
                                    <div className="min-w-0">
                                      <span className="block text-[11px] text-[var(--muted)]">
                                        {t.audit.expectedLoc}
                                      </span>
                                      <span className="text-[var(--foreground)] truncate block">
                                        {localize(item.expectedLocation, lang)}
                                      </span>
                                    </div>
                                    <div className="min-w-0">
                                      <span className="block text-[11px] text-[var(--muted)]">
                                        {t.audit.observedLoc}
                                      </span>
                                      <span className="text-[var(--foreground)] truncate block">
                                        {localize(item.actualLocation, lang)}
                                      </span>
                                    </div>
                                  </div>
                                  {hasQtyColumns && (
                                    <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-[var(--border)] font-mono tabular-nums">
                                      <div>
                                        <span className="block font-sans text-[11px] text-[var(--muted)]">
                                          {t.audit.systemQty}
                                        </span>
                                        <span className="text-[var(--foreground)]">
                                          {item.expectedQty !== undefined
                                            ? formatNumber(item.expectedQty, lang)
                                            : "—"}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="block font-sans text-[11px] text-[var(--muted)]">
                                          {t.audit.countedQty}
                                        </span>
                                        <span className="font-semibold text-[var(--foreground)]">
                                          {item.countedQty !== undefined
                                            ? formatNumber(item.countedQty, lang)
                                            : "—"}
                                        </span>
                                      </div>
                                      <div className="text-end">
                                        <span className="block font-sans text-[11px] text-[var(--muted)]">
                                          {t.audit.varianceLabel}
                                        </span>
                                        <span
                                          className={cn(
                                            "font-semibold",
                                            !hasVar
                                              ? "text-[var(--muted)]"
                                              : diff === 0
                                              ? "text-[var(--status-ok)]"
                                              : diff > 0
                                              ? "text-[var(--status-warn)]"
                                              : "text-[var(--status-err)]"
                                          )}
                                        >
                                          {formatVariance(item.expectedQty, item.countedQty)}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                  {item.notes && (
                                    <p className="text-[11px] text-[var(--muted)] line-clamp-2">
                                      {item.notes}
                                    </p>
                                  )}
                                </div>
                                {activeSession.status === "in_progress" && can("audit:count") && (
                                  <div className="pt-2 border-t border-[var(--border)] flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleEditCountedItem(item)}
                                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 text-xs font-semibold text-[var(--primary)] bg-[var(--primary-soft)] rounded cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>{isRtl ? "تعديل" : "Edit"}</span>
                                    </button>
                                    <button
                                      type="button"
                                      title={t.audit.removeEntry}
                                      aria-label={t.audit.removeEntry}
                                      onClick={() => removeAuditItem(activeSession.id, item.id)}
                                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 text-xs font-semibold text-[var(--status-err)] bg-[var(--status-err-bg)] rounded cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>{t.audit.removeEntry}</span>
                                    </button>
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-start border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--muted)]">
                              <th className="px-4 py-3 text-start whitespace-nowrap">Code</th>
                              <th className="px-4 py-3 text-start whitespace-nowrap">
                                {t.audit.expectedLoc}
                              </th>
                              <th className="px-4 py-3 text-start whitespace-nowrap">
                                {t.audit.observedLoc}
                              </th>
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
                          <tbody className="divide-y divide-[var(--border)]">
                            {filteredItems.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={
                                    (hasQtyColumns ? 7 : 4) +
                                    (activeSession.status === "in_progress" &&
                                    can("audit:count")
                                      ? 1
                                      : 0)
                                  }
                                  className="px-5 py-8 text-center text-xs text-[var(--muted)]"
                                >
                                  {activeSession.items.length === 0
                                    ? t.audit.noItemsCounted
                                    : t.common.noResults}
                                </td>
                              </tr>
                            ) : (
                              filteredItems.map((item) => {
                                const hasVar =
                                  item.expectedQty !== undefined &&
                                  item.countedQty !== undefined;
                                const diff = hasVar
                                  ? (item.countedQty as number) - (item.expectedQty as number)
                                  : 0;
                                return (
                                  <tr key={item.id} className="hover:bg-[var(--surface-muted)]">
                                    <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                                      <div className="flex items-center gap-1.5 max-w-[260px] truncate">
                                        <span className="font-mono text-xs font-semibold text-[var(--primary)] shrink-0">
                                          {item.code}
                                        </span>
                                        <span className="text-[var(--border-strong)] shrink-0">
                                          ·
                                        </span>
                                        <span className="text-xs font-medium text-[var(--foreground)] truncate">
                                          {localize(item.name, lang)}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-xs text-[var(--muted)] align-middle whitespace-nowrap">
                                      {localize(item.expectedLocation, lang)}
                                    </td>
                                    <td
                                      className="px-4 py-2.5 text-xs text-[var(--foreground)] align-middle whitespace-nowrap max-w-[240px] truncate"
                                      title={
                                        item.notes
                                          ? `${localize(item.actualLocation, lang)} · ${item.notes}`
                                          : undefined
                                      }
                                    >
                                      {localize(item.actualLocation, lang)}
                                      {item.notes && (
                                        <span className="text-[11px] text-[var(--muted)] ms-1.5">
                                          · {item.notes}
                                        </span>
                                      )}
                                    </td>
                                    {hasQtyColumns && (
                                      <>
                                        <td className="px-4 py-2.5 text-end font-mono tabular-nums text-xs text-[var(--muted)] align-middle whitespace-nowrap">
                                          {item.expectedQty !== undefined
                                            ? formatNumber(item.expectedQty, lang)
                                            : "—"}
                                        </td>
                                        <td className="px-4 py-2.5 text-end font-mono tabular-nums text-xs font-semibold text-[var(--foreground)] align-middle whitespace-nowrap">
                                          {item.countedQty !== undefined
                                            ? formatNumber(item.countedQty, lang)
                                            : "—"}
                                        </td>
                                        <td
                                          className={cn(
                                            "px-4 py-2.5 text-end font-mono tabular-nums text-xs font-semibold align-middle whitespace-nowrap",
                                            !hasVar
                                              ? "text-[var(--muted)]"
                                              : diff === 0
                                              ? "text-[var(--status-ok)]"
                                              : diff > 0
                                              ? "text-[var(--status-warn)]"
                                              : "text-[var(--status-err)]"
                                          )}
                                        >
                                          {formatVariance(item.expectedQty, item.countedQty)}
                                        </td>
                                      </>
                                    )}
                                    <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                                      <span
                                        className={cn(
                                          "text-xs font-semibold",
                                          findingColor[item.finding]
                                        )}
                                      >
                                        {t.auditFindings[item.finding]}
                                      </span>
                                    </td>
                                    {activeSession.status === "in_progress" &&
                                      can("audit:count") && (
                                        <td className="px-4 py-2.5 text-end align-middle whitespace-nowrap">
                                          <div className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              title={isRtl ? "تعديل" : "Edit"}
                                              onClick={() => handleEditCountedItem(item)}
                                              className="p-1.5 text-[var(--muted)] hover:text-[var(--primary)] rounded cursor-pointer"
                                            >
                                              <Edit3 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              title={t.audit.removeEntry}
                                              aria-label={t.audit.removeEntry}
                                              onClick={() =>
                                                removeAuditItem(activeSession.id, item.id)
                                              }
                                              className="p-1.5 text-[var(--muted)] hover:text-[var(--status-err)] rounded cursor-pointer"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </td>
                                      )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: DISCREPANCIES */}
                {activeTab === "discrepancies" && (
                  <div className="fluent-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">
                        {isRtl
                          ? "سجل الفروقات والعناصر المخالفة"
                          : "Discrepancies & Variances"}
                      </h3>
                      <span className="font-mono text-xs text-[var(--muted)] tabular-nums">
                        {formatNumber(discrepancyItems.length, lang)}
                      </span>
                    </div>
                    {discrepancyItems.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[var(--muted)]">
                        {isRtl
                          ? "جميع البنود المجرودة مطابقة دون أي فروقات."
                          : "All verified items are matched with zero discrepancies."}
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border)]">
                        {discrepancyItems.map((item) => (
                          <div
                            key={item.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-semibold text-[var(--primary)]">
                                  {item.code}
                                </span>
                                <span>·</span>
                                <span className={cn("font-semibold", findingColor[item.finding])}>
                                  {t.auditFindings[item.finding]}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-[var(--foreground)]">
                                {localize(item.name, lang)}
                              </p>
                              <p className="text-xs text-[var(--muted)]">
                                {t.audit.expectedLoc}: {localize(item.expectedLocation, lang)} ·{" "}
                                {t.audit.observedLoc}: {localize(item.actualLocation, lang)}
                              </p>
                              {item.notes && (
                                <p className="text-xs text-[var(--muted)]">{item.notes}</p>
                              )}
                            </div>
                            {activeSession.status === "in_progress" && can("audit:count") && (
                              <button
                                type="button"
                                onClick={() => handleEditCountedItem(item)}
                                className={fluentBtnSecondary}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>{isRtl ? "إعادة تحقق" : "Re-verify"}</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
