"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileCheck2,
  History,
  ListChecks,
  Loader2,
  MapPin,
  Pencil,
  Printer,
  QrCode,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Warehouse,
  XCircle,
} from "lucide-react";
import { AuditItemFinding, AuditSessionStatus } from "@/lib/types";
import {
  cn,
  downloadCsv,
  formatCurrency,
  formatDateTime,
  formatNumber,
  localize,
} from "@/lib/utils";
import { CrudMode, useMandab } from "../MandabContext";
import {
  CommandBarAction,
  CrudDeleteConfirmPage,
  CrudDetailRow,
  CrudField,
  CrudPageLayout,
  CrudSection,
  FluentCommandBar,
  FluentMessageBar,
  FluentPivot,
  FluentPivotItem,
  ViewLayoutToggle,
  crudInputClass,
  fluentBtnPrimary,
  fluentBtnSecondary,
} from "../ui/CrudPageLayout";
import { EmptyState, StatusTone } from "../ui/primitives";

interface AuditCrudPageProps {
  mode: CrudMode;
  id?: string;
}

type AuditViewTab = "execute" | "counted" | "discrepancies" | "details";

function getSessionStatusTone(status: AuditSessionStatus): StatusTone {
  switch (status) {
    case "approved":
      return "ok";
    case "pending_approval":
      return "info";
    case "rejected":
      return "err";
    default:
      return "warn";
  }
}

const findingTextColor: Record<AuditItemFinding, string> = {
  matched: "text-[var(--status-ok)]",
  misplaced: "text-[var(--status-warn)]",
  damaged: "text-[var(--status-err)]",
  missing: "text-[var(--status-err)]",
  unregistered: "text-[var(--muted)]",
};

const SESSION_TEMPLATES = [
  {
    id: "qtr-dept",
    scopeType: "department" as const,
    en: "Quarterly Department Equipment Verification",
    ar: "الجرد الربعي لأجهزة ومعدات القسم",
  },
  {
    id: "wh-cycle",
    scopeType: "warehouse" as const,
    en: "Monthly Warehouse Cycle Stocktaking",
    ar: "الجرد الدوري الشهري لمخزون المستودع",
  },
  {
    id: "spot-check",
    scopeType: "department" as const,
    en: "Random Spot Compliance Audit",
    ar: "جرد ميداني مفاجئ للتحقق من العهد",
  },
];

export function AuditCrudPage({ mode, id }: AuditCrudPageProps) {
  const {
    state,
    t,
    lang,
    can,
    openCrudPage,
    closeCrudPage,
    setActiveNav,
    setScannerOpen,
    setScanTargetSessionId,
    createAuditSession,
    updateAuditSession,
    deleteAuditSession,
    recordAuditItem,
    removeAuditItem,
    submitAuditSession,
    reviewAuditSession,
    viewLayout,
    setViewLayout,
    notify,
  } = useMandab();
  const isRtl = lang === "ar";

  const session = useMemo(
    () => (id ? state.auditSessions.find((s) => s.id === id) : undefined),
    [state.auditSessions, id]
  );

  // Create / Edit state
  const [titleEn, setTitleEn] = useState(session?.title.en ?? "");
  const [titleAr, setTitleAr] = useState(session?.title.ar ?? "");
  const [scopeType, setScopeType] = useState<"department" | "warehouse">(
    session?.scopeType ?? "department"
  );
  const [scopeId, setScopeId] = useState(
    session?.scopeId ?? state.departments[0]?.id ?? state.warehouses[0]?.id ?? ""
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // View workspace state
  const [activeTab, setActiveTab] = useState<AuditViewTab>("execute");
  const [scanCode, setScanCode] = useState("");
  const [finding, setFinding] = useState<AuditItemFinding>("matched");
  const [actualLoc, setActualLoc] = useState("");
  const [countedQtyInput, setCountedQtyInput] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [editingCode, setEditingCode] = useState<string | null>(null);

  const [roomFilter, setRoomFilter] = useState<string>("all");
  const [checklistSearch, setChecklistSearch] = useState("");
  const [whFilter, setWhFilter] = useState<"all" | "uncounted" | "variances">("all");
  const [whCountDrafts, setWhCountDrafts] = useState<Record<string, string>>({});
  const [whFindingDrafts, setWhFindingDrafts] = useState<Record<string, AuditItemFinding>>({});

  const [itemSearch, setItemSearch] = useState("");
  const [findingFilter, setFindingFilter] = useState<"all" | AuditItemFinding>("all");
  const [reviewNote, setReviewNote] = useState("");

  const goBackToAudit = () => {
    closeCrudPage();
    setActiveNav("audit");
  };

  // Scope preview metrics for Create/Edit
  const scopePreview = useMemo(() => {
    if (scopeType === "department") {
      const dept = state.departments.find((d) => d.id === scopeId);
      const assets = state.assets.filter(
        (a) => a.departmentId === scopeId && a.status !== "deactivated"
      );
      const rooms = state.locations.filter((l) => l.departmentId === scopeId);
      const totalValue = assets.reduce((sum, a) => sum + (a.acquisitionCost ?? 0), 0);
      return {
        name: dept ? localize(dept.name, lang) : scopeId,
        count: assets.length,
        subCount: rooms.length,
        totalValue,
      };
    }
    const wh = state.warehouses.find((w) => w.id === scopeId);
    const items = state.supplies.filter((s) => (s.stockByWarehouse[scopeId] ?? 0) > 0);
    const totalUnits = items.reduce((sum, s) => sum + (s.stockByWarehouse[scopeId] ?? 0), 0);
    const totalValue = items.reduce(
      (sum, s) => sum + (s.stockByWarehouse[scopeId] ?? 0) * s.unitCost,
      0
    );
    return {
      name: wh ? localize(wh.name, lang) : scopeId,
      count: items.length,
      subCount: totalUnits,
      totalValue,
    };
  }, [lang, scopeId, scopeType, state.assets, state.departments, state.locations, state.supplies, state.warehouses]);

  const deptLocations = useMemo(() => {
    if (!session || session.scopeType !== "department") return [];
    return state.locations.filter((l) => l.departmentId === session.scopeId);
  }, [session, state.locations]);

  const expectedAssets = useMemo(() => {
    if (!session || session.scopeType !== "department") return [];
    return state.assets.filter(
      (a) => a.departmentId === session.scopeId && a.status !== "deactivated"
    );
  }, [session, state.assets]);

  const unscannedExpected = useMemo(() => {
    if (!session || session.scopeType !== "department") return [];
    const scannedCodes = new Set(session.items.map((i) => i.code.toUpperCase()));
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
  }, [checklistSearch, expectedAssets, roomFilter, session]);

  const expectedWarehouseStock = useMemo(() => {
    if (!session || session.scopeType !== "warehouse") return [];
    const scannedByCode = new Map(session.items.map((i) => [i.code.toUpperCase(), i]));
    const q = checklistSearch.trim().toLowerCase();
    return state.supplies
      .filter(
        (s) =>
          (s.stockByWarehouse[session.scopeId] ?? 0) > 0 ||
          scannedByCode.has(s.sku.toUpperCase())
      )
      .map((s) => ({
        supply: s,
        systemQty: s.stockByWarehouse[session.scopeId] ?? 0,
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
  }, [checklistSearch, session, state.supplies, whFilter]);

  const summary = useMemo(() => {
    const counts: Record<AuditItemFinding, number> = {
      matched: 0,
      misplaced: 0,
      damaged: 0,
      missing: 0,
      unregistered: 0,
    };
    session?.items.forEach((i) => {
      counts[i.finding] += 1;
    });
    return counts;
  }, [session]);

  const progress = useMemo(() => {
    if (!session) return { verified: 0, expected: 0, pct: 0 };
    const scannedSet = new Set(session.items.map((i) => i.code.toUpperCase()));
    if (session.scopeType === "department") {
      const expected = expectedAssets.length;
      const verified = expectedAssets.filter((a) => scannedSet.has(a.id.toUpperCase())).length;
      const pct = expected > 0 ? Math.min(100, Math.round((verified / expected) * 100)) : 0;
      return { verified, expected, pct };
    }
    const allWh = state.supplies.filter(
      (s) =>
        (s.stockByWarehouse[session.scopeId] ?? 0) > 0 ||
        scannedSet.has(s.sku.toUpperCase())
    );
    const expected = allWh.length;
    const verified = allWh.filter((s) => scannedSet.has(s.sku.toUpperCase())).length;
    const pct = expected > 0 ? Math.min(100, Math.round((verified / expected) * 100)) : 0;
    return { verified, expected, pct };
  }, [expectedAssets, session, state.supplies]);

  const financialVariance = useMemo(() => {
    if (!session || session.scopeType !== "warehouse") {
      return { surplusVal: 0, shortageVal: 0, netVal: 0 };
    }
    let surplusVal = 0;
    let shortageVal = 0;
    for (const item of session.items) {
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
  }, [session, state.supplies]);

  const hasQtyColumns = useMemo(() => {
    if (!session) return false;
    return (
      session.scopeType === "warehouse" ||
      session.items.some((i) => i.expectedQty !== undefined || i.countedQty !== undefined)
    );
  }, [session]);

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
    session?.scopeType === "warehouse" || matchedInputEntity?.type === "supply";

  const filteredItems = useMemo(() => {
    if (!session) return [];
    const q = itemSearch.trim().toLowerCase();
    return session.items.filter((item) => {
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
  }, [findingFilter, itemSearch, session]);

  const discrepancyItems = useMemo(() => {
    if (!session) return [];
    return session.items.filter(
      (item) =>
        item.finding !== "matched" ||
        (item.expectedQty !== undefined &&
          item.countedQty !== undefined &&
          item.countedQty !== item.expectedQty)
    );
  }, [session]);

  const sessionLogs = useMemo(() => {
    if (!session) return [];
    return state.auditLogs.filter((l) => l.entityId === session.id).slice(0, 30);
  }, [session, state.auditLogs]);

  const formatVariance = (expected?: number, counted?: number) => {
    if (expected === undefined || counted === undefined) return "—";
    const diff = counted - expected;
    if (diff === 0) return "0";
    return `${diff > 0 ? "+" : ""}${formatNumber(diff, lang)}`;
  };

  // Not found guard for view/edit/delete/print
  if (mode !== "create" && !session) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: t.nav.audit, onClick: goBackToAudit },
          { label: id ?? "—" },
        ]}
        onBack={goBackToAudit}
        title={isRtl ? "جلسة الجرد غير موجودة" : "Audit Session Not Found"}
      >
        <div className="fluent-card p-10">
          <EmptyState
            icon={ClipboardCheck}
            title={isRtl ? "لم يتم العثور على جلسة الجرد" : "Audit session not found"}
            description={
              isRtl
                ? "قد تكون الجلسة قد حُذفت أو أن المعرّف غير صحيح."
                : "This audit session may have been deleted or the ID is invalid."
            }
            actionLabel={isRtl ? "العودة للجرد الميداني" : "Back to Field Audit"}
            onAction={goBackToAudit}
          />
        </div>
      </CrudPageLayout>
    );
  }

  // ===================== CREATE / EDIT PAGE =====================
  if (mode === "create" || mode === "edit") {
    const isCreate = mode === "create";
    const scopeLocked = !isCreate && (session?.items.length ?? 0) > 0;

    const handleFormSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError(null);
      if (!titleEn.trim()) {
        setFormError(
          isRtl ? "يرجى إدخال عنوان جلسة الجرد" : "Please enter an audit session title."
        );
        return;
      }
      if (!scopeId) {
        setFormError(isRtl ? "يرجى اختيار نطاق الجرد" : "Please select an audit scope.");
        return;
      }

      setSaving(true);
      if (isCreate) {
        const res = await createAuditSession({
          title: { en: titleEn.trim(), ar: titleAr.trim() || titleEn.trim() },
          scopeType,
          scopeId,
        });
        setSaving(false);
        if (!res.ok) {
          setFormError(res.error ?? (isRtl ? "تعذر إنشاء الجلسة" : "Failed to create session."));
          return;
        }
        goBackToAudit();
      } else if (session) {
        const res = await updateAuditSession({
          sessionId: session.id,
          title: { en: titleEn.trim(), ar: titleAr.trim() || titleEn.trim() },
          ...(scopeLocked ? {} : { scopeType, scopeId }),
        });
        setSaving(false);
        if (!res.ok) {
          setFormError(res.error ?? (isRtl ? "تعذر تحديث الجلسة" : "Failed to update session."));
          return;
        }
        openCrudPage("audit_session", "view", session.id);
      }
    };

    return (
      <form onSubmit={handleFormSubmit}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: t.nav.audit, onClick: goBackToAudit },
            ...(session
              ? [
                  {
                    label: localize(session.title, lang),
                    onClick: () => openCrudPage("audit_session", "view", session.id),
                  },
                ]
              : []),
            {
              label: isCreate
                ? t.audit.newSession
                : isRtl
                ? "تعديل الجلسة"
                : "Edit Session",
            },
          ]}
          onBack={
            session
              ? () => openCrudPage("audit_session", "view", session.id)
              : goBackToAudit
          }
          title={
            isCreate
              ? t.audit.newSession
              : `${isRtl ? "تعديل:" : "Edit:"} ${localize(session!.title, lang)}`
          }
          subtitle={session?.id}
          sidebar={
            <CrudSection
              title={isRtl ? "معاينة النطاق المستهدف" : "Target Scope Preview"}
              icon={scopeType === "department" ? Building2 : Warehouse}
            >
              <dl>
                <CrudDetailRow
                  label={t.audit.scopeType}
                  value={
                    scopeType === "department" ? t.common.department : t.common.warehouse
                  }
                />
                <CrudDetailRow label={t.audit.selectScope} value={scopePreview.name} />
                <CrudDetailRow
                  label={
                    scopeType === "department"
                      ? isRtl
                        ? "الأصول النشطة المتوقعة"
                        : "Expected Active Assets"
                      : isRtl
                      ? "أصناف المخزون"
                      : "Stock SKUs"
                  }
                  value={formatNumber(scopePreview.count, lang)}
                  mono
                />
                <CrudDetailRow
                  label={
                    scopeType === "department"
                      ? isRtl
                        ? "الغرف والمواقع"
                        : "Registered Rooms"
                      : isRtl
                      ? "إجمالي الوحدات"
                      : "Total Stock Units"
                  }
                  value={formatNumber(scopePreview.subCount, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? "القيمة التقديرية" : "Estimated Valuation"}
                  value={formatCurrency(scopePreview.totalValue, lang)}
                  mono
                />
              </dl>
            </CrudSection>
          }
          footer={
            <>
              <span className="text-xs text-[var(--muted)]">
                {isCreate
                  ? isRtl
                    ? "تبدأ الجلسة بحالة «قيد التنفيذ» وتُفتح للمسح الفوري."
                    : "Session starts In Progress and opens for immediate barcode scanning."
                  : isRtl
                  ? "تُحفظ التعديلات في سجل التدقيق الرسمي."
                  : "Updates are permanently recorded in the audit log."}
              </span>
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={
                    session
                      ? () => openCrudPage("audit_session", "view", session.id)
                      : goBackToAudit
                  }
                  className={fluentBtnSecondary}
                >
                  {t.common.cancel}
                </button>
                <button type="submit" disabled={saving} className={fluentBtnPrimary}>
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {isCreate
                      ? isRtl
                        ? "إنشاء وبدء الجرد"
                        : "Create Audit Session"
                      : t.common.save}
                  </span>
                </button>
              </div>
            </>
          }
        >
          {formError && (
            <FluentMessageBar intent="error" icon={AlertTriangle}>
              {formError}
            </FluentMessageBar>
          )}

          {isCreate && (
            <CrudSection
              title={isRtl ? "قوالب الجرد السريعة" : "Quick Session Templates"}
              description={
                isRtl
                  ? "اختر قالباً جاهزاً لتعبئة العنوان ونوع النطاق تلقائياً"
                  : "Select a preset to populate bilingual session title and scope type"
              }
              icon={ListChecks}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {SESSION_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setTitleEn(tpl.en);
                      setTitleAr(tpl.ar);
                      setScopeType(tpl.scopeType);
                      setScopeId(
                        tpl.scopeType === "department"
                          ? state.departments[0]?.id ?? ""
                          : state.warehouses[0]?.id ?? ""
                      );
                    }}
                    className="fluent-card-interactive p-3 text-start cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-[var(--primary)]">
                      {tpl.scopeType === "department"
                        ? t.common.department
                        : t.common.warehouse}
                    </p>
                    <p className="text-xs font-semibold text-[var(--foreground)] mt-1">
                      {isRtl ? tpl.ar : tpl.en}
                    </p>
                  </button>
                ))}
              </div>
            </CrudSection>
          )}

          <CrudSection
            title={isRtl ? "بيانات جلسة الجرد" : "Audit Session Details"}
            icon={ClipboardCheck}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CrudField label={t.audit.sessionTitleEn} required>
                <input
                  required
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="OR Equipment Quarterly Check"
                  className={cn(crudInputClass, "fluent-input")}
                />
              </CrudField>
              <CrudField label={t.audit.sessionTitleAr}>
                <input
                  dir="rtl"
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  placeholder="الجرد الربعي لأجهزة العمليات"
                  className={cn(crudInputClass, "fluent-input")}
                />
              </CrudField>
            </div>

            <div className="mt-4 space-y-4">
              <CrudField
                label={t.audit.scopeType}
                hint={
                  scopeLocked
                    ? isRtl
                      ? "لا يمكن تغيير نطاق الجلسة بعد بدء تسجيل العناصر المجرودة."
                      : "Audit scope is locked once verification items have been recorded."
                    : undefined
                }
              >
                <div className="grid grid-cols-2 gap-2.5">
                  {(["department", "warehouse"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={scopeLocked}
                      onClick={() => {
                        setScopeType(s);
                        setScopeId(
                          s === "department"
                            ? state.departments[0]?.id ?? ""
                            : state.warehouses[0]?.id ?? ""
                        );
                      }}
                      className={cn(
                        "min-h-[44px] sm:min-h-[38px] px-3 text-xs font-semibold rounded border flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55",
                        scopeType === s
                          ? "bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]"
                          : "bg-[var(--surface)] border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--foreground)]"
                      )}
                    >
                      {s === "department" ? (
                        <Building2 className="w-4 h-4" />
                      ) : (
                        <Warehouse className="w-4 h-4" />
                      )}
                      <span>
                        {s === "department" ? t.common.department : t.common.warehouse}
                      </span>
                    </button>
                  ))}
                </div>
              </CrudField>

              <CrudField label={t.audit.selectScope} required>
                <select
                  required
                  disabled={scopeLocked}
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className={cn(crudInputClass, "fluent-input")}
                >
                  {scopeType === "department"
                    ? state.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {localize(d.name, lang)} ({d.code})
                        </option>
                      ))
                    : state.warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {localize(w.name, lang)} ({w.code})
                        </option>
                      ))}
                </select>
              </CrudField>
            </div>
          </CrudSection>
        </CrudPageLayout>
      </form>
    );
  }

  if (!session) return null;

  // ===================== DELETE CONFIRM PAGE =====================
  if (mode === "delete") {
    return (
      <CrudDeleteConfirmPage
        lang={lang}
        crumbs={[
          { label: t.nav.audit, onClick: goBackToAudit },
          {
            label: localize(session.title, lang),
            onClick: () => openCrudPage("audit_session", "view", session.id),
          },
          { label: isRtl ? "حذف" : "Delete" },
        ]}
        onBack={() => openCrudPage("audit_session", "view", session.id)}
        loading={saving}
        disabled={session.status === "approved"}
        title={isRtl ? "حذف جلسة الجرد" : "Delete Audit Session"}
        recordTitle={localize(session.title, lang)}
        recordCode={session.id}
        description={
          session.status === "approved"
            ? isRtl
              ? "جلسات الجرد المعتمدة مغلقة لأغراض الامتثال ولا يمكن حذفها."
              : "Approved audit sessions are compliance-locked and cannot be deleted."
            : isRtl
            ? "سيؤدي حذف هذه الجلسة إلى إزالة جميع بنود التحقق المسجلة ضمنها مع الاحتفاظ بحدث الحذف في سجل التدقيق العام."
            : "Deleting this audit session removes all counted verification items recorded inside it while preserving the deletion event in the system audit log."
        }
        impacts={[
          {
            label: t.audit.selectScope,
            value: localize(session.scopeName, lang),
          },
          {
            label: isRtl ? "البنود المجرودة" : "Counted Items",
            value: formatNumber(session.items.length, lang),
          },
          {
            label: isRtl ? "حالة الجلسة" : "Session Status",
            value: t.auditStatuses[session.status],
          },
        ]}
        onConfirm={async () => {
          setSaving(true);
          const res = await deleteAuditSession(session.id);
          setSaving(false);
          if (res.ok) goBackToAudit();
        }}
      />
    );
  }

  // ===================== PRINT PREVIEW PAGE =====================
  if (mode === "print") {
    const orgTitle = state.organization
      ? localize(state.organization.legalName, lang)
      : "MANDAB Pro";
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: t.nav.audit, onClick: goBackToAudit },
          {
            label: localize(session.title, lang),
            onClick: () => openCrudPage("audit_session", "view", session.id),
          },
          { label: isRtl ? "معاينة الطباعة" : "Print Preview" },
        ]}
        onBack={() => openCrudPage("audit_session", "view", session.id)}
        title={
          isRtl
            ? `تقرير مطابقة الجرد: ${localize(session.title, lang)}`
            : `Audit Reconciliation Sheet: ${localize(session.title, lang)}`
        }
        subtitle={session.id}
        commandBar={
          <FluentCommandBar
            actions={[
              {
                id: "print",
                label: isRtl ? "طباعة الآن" : "Print Official Sheet",
                icon: Printer,
                tone: "primary",
                onClick: () => window.print(),
              },
              {
                id: "csv",
                label: "CSV",
                icon: Download,
                onClick: () => {
                  downloadCsv(
                    `mandab-audit-${session.id}.csv`,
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
                    session.items.map((item) => {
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
                },
              },
            ]}
          />
        }
        maxWidthClass="max-w-5xl"
      >
        <div
          id="printable-audit-report"
          className="rounded-lg border border-[#d1d1d1] bg-white text-[#141414] shadow-[var(--shadow-4)] p-6 sm:p-10 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-[#141414] pb-5">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#525252]">
                {orgTitle} · {isRtl ? "محضر الجرد الميداني الرسمي" : "Physical Inventory Audit"}
              </p>
              <h2 className="text-xl font-bold text-[#141414] mt-1">
                {localize(session.title, lang)}
              </h2>
              <p className="text-xs text-[#525252] mt-1 font-mono">
                {session.id} ·{" "}
                {session.scopeType === "warehouse"
                  ? t.common.warehouse
                  : t.common.department}
                : {localize(session.scopeName, lang)} · {t.auditStatuses[session.status]}
              </p>
            </div>
            <div className="text-start sm:text-end text-xs text-[#525252]">
              <p>{isRtl ? "تاريخ إصدار التقرير" : "Report Generated"}</p>
              <p className="font-mono font-semibold text-[#141414] mt-0.5">
                {formatDateTime(new Date().toISOString(), lang)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 text-center border border-[#d1d1d1] rounded-lg p-3">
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
                <p className="text-[11px] text-[#525252]">{label}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#141414] mt-0.5">
                  {formatNumber(summary[key], lang)}
                </p>
              </div>
            ))}
          </div>

          {session.scopeType === "warehouse" && (
            <div className="grid grid-cols-3 gap-4 border border-[#d1d1d1] rounded-lg p-3 text-xs">
              <div>
                <span className="text-[#525252] block">
                  {isRtl ? "قيمة الفائض" : "Surplus Value"}
                </span>
                <span className="font-mono font-semibold text-[#141414]">
                  +{formatCurrency(financialVariance.surplusVal, lang)}
                </span>
              </div>
              <div>
                <span className="text-[#525252] block">
                  {isRtl ? "قيمة العجز" : "Shortage Value"}
                </span>
                <span className="font-mono font-semibold text-[#141414]">
                  -{formatCurrency(financialVariance.shortageVal, lang)}
                </span>
              </div>
              <div className="text-end">
                <span className="text-[#525252] block">
                  {isRtl ? "صافي فرق الجرد" : "Net Variance Value"}
                </span>
                <span className="font-mono font-bold text-[#141414]">
                  {formatCurrency(financialVariance.netVal, lang)}
                </span>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-[#141414] text-[#525252]">
                  <th className="py-2 pe-2 text-start whitespace-nowrap">Code</th>
                  <th className="py-2 pe-2 text-start whitespace-nowrap">
                    {isRtl ? "الصنف / الأصل" : "Item Name"}
                  </th>
                  <th className="py-2 pe-2 text-start whitespace-nowrap">
                    {t.audit.expectedLoc}
                  </th>
                  <th className="py-2 pe-2 text-start whitespace-nowrap">
                    {t.audit.observedLoc}
                  </th>
                  {hasQtyColumns && (
                    <>
                      <th className="py-2 pe-2 text-end whitespace-nowrap">
                        {t.audit.systemQty}
                      </th>
                      <th className="py-2 pe-2 text-end whitespace-nowrap">
                        {t.audit.countedQty}
                      </th>
                      <th className="py-2 pe-2 text-end whitespace-nowrap">
                        {t.audit.varianceLabel}
                      </th>
                    </>
                  )}
                  <th className="py-2 text-start whitespace-nowrap">
                    {t.audit.findingLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e5]">
                {session.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pe-2 font-mono whitespace-nowrap">{item.code}</td>
                    <td className="py-2 pe-2 whitespace-nowrap">
                      {localize(item.name, lang)}
                    </td>
                    <td className="py-2 pe-2 whitespace-nowrap">
                      {localize(item.expectedLocation, lang)}
                    </td>
                    <td className="py-2 pe-2 whitespace-nowrap">
                      {localize(item.actualLocation, lang)}
                    </td>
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
                    <td className="py-2 font-semibold whitespace-nowrap">
                      {t.auditFindings[item.finding]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 text-xs text-[#525252]">
            <div className="border-t border-[#737373] pt-2">
              <p className="font-semibold text-[#141414]">{t.audit.startedBy}</p>
              <p className="mt-0.5">{localize(session.startedBy, lang)}</p>
              <p className="text-[11px] text-[#737373] mt-4">
                {isRtl ? "التوقيع والتاريخ" : "Auditor Signature & Date"}
              </p>
            </div>
            <div className="border-t border-[#737373] pt-2">
              <p className="font-semibold text-[#141414]">
                {session.scopeType === "warehouse"
                  ? isRtl
                    ? "أمين المستودع المسؤول"
                    : "Warehouse Custodian"
                  : isRtl
                  ? "رئيس القسم / العهدة"
                  : "Department Custodian"}
              </p>
              <p className="mt-0.5">{localize(session.scopeName, lang)}</p>
              <p className="text-[11px] text-[#737373] mt-4">
                {isRtl ? "التوقيع والتاريخ" : "Custodian Signature & Date"}
              </p>
            </div>
            <div className="border-t border-[#737373] pt-2">
              <p className="font-semibold text-[#141414]">{t.audit.approvedBy}</p>
              <p className="mt-0.5">
                {session.approvedBy ? localize(session.approvedBy, lang) : "—"}
              </p>
              <p className="text-[11px] text-[#737373] mt-4">
                {isRtl ? "اعتماد المراجعة النهائية" : "Final Approval & Stamp"}
              </p>
            </div>
          </div>
        </div>
      </CrudPageLayout>
    );
  }

  // ===================== VIEW / EXECUTION WORKSPACE PAGE =====================
  const handleRecordCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;
    const parsedQty =
      countedQtyInput.trim() !== ""
        ? Math.max(0, Math.floor(Number(countedQtyInput)))
        : undefined;
    const res = await recordAuditItem({
      sessionId: session.id,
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
      setEditingCode(null);
    }
  };

  const handleQuickAssetCount = async (
    assetId: string,
    quickFinding: "matched" | "misplaced" | "missing",
    expectedRoomText: string
  ) => {
    await recordAuditItem({
      sessionId: session.id,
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
            ? "لم يُعثر عليه أثناء الجرد الميداني"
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
    const key = `${session.id}:${supplyId}`;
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
      sessionId: session.id,
      code: sku,
      finding: chosenFinding,
      actualLocation: localize(session.scopeName, lang),
      countedQty: Number.isFinite(counted) ? counted : systemQty,
    });
  };

  const handleEditCountedItem = (item: (typeof session.items)[number]) => {
    setScanCode(item.code);
    setFinding(item.finding);
    setActualLoc(localize(item.actualLocation, lang));
    setCountedQtyInput(item.countedQty !== undefined ? String(item.countedQty) : "");
    setItemNotes(item.notes ?? "");
    setEditingCode(item.code);
    setActiveTab("execute");
    notify(
      isRtl
        ? `تم تحميل ${item.code} للتعديل وإعادة التحقق`
        : `Loaded ${item.code} for re-verification`,
      "info"
    );
  };

  const commandActions: CommandBarAction[] = [];
  if (session.status === "in_progress" && can("audit:count")) {
    commandActions.push({
      id: "scan-into-session",
      label: isRtl ? "مسح باركود للجلسة" : "Field Barcode Scan",
      icon: QrCode,
      tone: "primary",
      onClick: () => {
        setScanTargetSessionId(session.id);
        setScannerOpen(true);
      },
    });
    commandActions.push({
      id: "submit-session",
      label: t.audit.submitApproval,
      icon: Send,
      disabled: session.items.length === 0,
      onClick: () => submitAuditSession(session.id),
    });
  }
  if (session.status === "in_progress" && can("audit:create")) {
    commandActions.push({
      id: "edit-session",
      label: isRtl ? "تعديل الجلسة" : "Edit Session",
      icon: Pencil,
      onClick: () => openCrudPage("audit_session", "edit", session.id),
    });
  }
  if (can("export:csv") && session.items.length > 0) {
    commandActions.push({
      id: "export-csv",
      label: "CSV",
      icon: Download,
      onClick: () => {
        downloadCsv(
          `mandab-audit-${session.id}.csv`,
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
          session.items.map((item) => {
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
      },
    });
  }
  commandActions.push({
    id: "print-sheet",
    label: isRtl ? "طباعة التقرير" : "Print Report",
    icon: Printer,
    onClick: () => openCrudPage("audit_session", "print", session.id),
  });
  if (session.status !== "approved" && can("audit:create")) {
    commandActions.push({
      id: "delete-session",
      label: isRtl ? "حذف" : "Delete",
      icon: Trash2,
      tone: "danger",
      onClick: () => openCrudPage("audit_session", "delete", session.id),
    });
  }

  const pivotItems: FluentPivotItem<AuditViewTab>[] = [
    {
      id: "execute",
      label: isRtl ? "التحقق والمسح الميداني" : "Field Verification",
      icon: QrCode,
    },
    {
      id: "counted",
      label: isRtl ? "العناصر المجرودة" : "Counted Registry",
      icon: ListChecks,
      count: session.items.length,
      countTone: "info",
    },
    {
      id: "discrepancies",
      label: isRtl ? "الفروقات والمخالفات" : "Discrepancies & Variances",
      icon: ShieldAlert,
      count: discrepancyItems.length,
      countTone: discrepancyItems.length > 0 ? "warn" : "default",
    },
    {
      id: "details",
      label: isRtl ? "بيانات الجلسة والسجل" : "Session & Timeline",
      icon: History,
    },
  ];

  return (
    <CrudPageLayout
      lang={lang}
      crumbs={[
        { label: t.nav.audit, onClick: goBackToAudit },
        { label: localize(session.title, lang) },
      ]}
      onBack={goBackToAudit}
      title={localize(session.title, lang)}
      subtitle={`${session.id} · ${
        session.scopeType === "department" ? t.common.department : t.common.warehouse
      }: ${localize(session.scopeName, lang)}`}
      statusLabel={t.auditStatuses[session.status]}
      statusTone={getSessionStatusTone(session.status)}
      commandBar={<FluentCommandBar actions={commandActions} />}
    >
      {/* Completion & 5-Finding Strip */}
      <div className="fluent-card overflow-hidden">
        {progress.expected > 0 && (
          <div className="px-5 py-3.5 bg-[var(--surface-muted)] border-b border-[var(--border)]">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-[var(--foreground)]">
                {t.audit.progressLabel}
              </span>
              <span className="font-mono tabular-nums text-[var(--muted)]">
                {formatNumber(progress.verified, lang)} / {formatNumber(progress.expected, lang)}{" "}
                ({formatNumber(progress.pct, lang)}%)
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
                  isSelected ? "bg-[var(--primary-soft)]" : "hover:bg-[var(--surface-muted)]"
                )}
              >
                <p className="text-[11px] text-[var(--muted)]">{label}</p>
                <p className={cn("mt-1 text-xl font-semibold font-mono tabular-nums", color)}>
                  {formatNumber(summary[key], lang)}
                </p>
              </button>
            );
          })}
        </div>

        {session.scopeType === "warehouse" && (
          <div className="px-5 py-2.5 bg-[var(--surface-muted)] border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[var(--muted)]">
              {isRtl ? "الأثر المالي لفروقات المخزون:" : "Stock Variance Financial Impact:"}
            </span>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span className="text-[var(--status-ok)]">
                {isRtl ? "فائض:" : "Surplus:"} +
                {formatCurrency(financialVariance.surplusVal, lang)}
              </span>
              <span className="text-[var(--status-err)]">
                {isRtl ? "عجز:" : "Shortage:"} -
                {formatCurrency(financialVariance.shortageVal, lang)}
              </span>
              <span className="font-semibold text-[var(--foreground)]">
                {isRtl ? "الصافي:" : "Net:"}{" "}
                {formatCurrency(financialVariance.netVal, lang)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Approval Bar */}
      {session.status === "pending_approval" && can("audit:approve") && (
        <div className="fluent-card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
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
                reviewAuditSession(session.id, "rejected", reviewNote);
                setReviewNote("");
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 text-xs font-semibold text-[var(--status-err)] bg-[var(--surface)] border border-[var(--status-err)]/30 hover:bg-[var(--status-err-bg)] rounded cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              {t.audit.rejectReport}
            </button>
            <button
              type="button"
              onClick={() => {
                reviewAuditSession(session.id, "approved", reviewNote);
                setReviewNote("");
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 text-xs font-semibold text-white bg-[var(--status-ok)] hover:opacity-90 rounded cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t.audit.approveReport}
            </button>
          </div>
        </div>
      )}

      {session.approvedBy && session.status === "approved" && (
        <FluentMessageBar intent="success" icon={FileCheck2}>
          {t.audit.approvedBy}: <strong>{localize(session.approvedBy, lang)}</strong> ·{" "}
          <span className="font-mono">{formatDateTime(session.approvedAt, lang)}</span>
          {session.approvalNote && ` — ${session.approvalNote}`}
        </FluentMessageBar>
      )}

      {/* Pivot Tabs */}
      <FluentPivot
        items={pivotItems}
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel={isRtl ? "أقسام جلسة الجرد" : "Audit session sections"}
      />

      {/* TAB 1: FIELD VERIFICATION & CHECKLIST */}
      {activeTab === "execute" && (
        <div className="space-y-5">
          {session.status === "in_progress" && can("audit:count") ? (
            <form onSubmit={handleRecordCount} className="fluent-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">
                    {editingCode
                      ? isRtl
                        ? `تحديث نتيجة التحقق: ${editingCode}`
                        : `Update Verification Entry: ${editingCode}`
                      : t.audit.scanToAudit}
                  </h3>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    {session.scopeType === "warehouse"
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
                      session.scopeType === "warehouse" ? "MND-SKU-2001" : "MND-AST-1001"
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
          ) : (
            <FluentMessageBar intent="info" icon={ClipboardCheck}>
              {isRtl
                ? "هذه الجلسة غير مفتوحة حالياً للتعديل أو المسح الميداني."
                : "This session is currently read-only and locked for further counting."}
            </FluentMessageBar>
          )}

          {/* Department Unscanned Checklist */}
          {session.scopeType === "department" && (
            <div className="fluent-card overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--primary)]" />
                  <h4 className="text-xs font-semibold text-[var(--foreground)]">
                    {t.audit.expectedDeptAssets} ({formatNumber(unscannedExpected.length, lang)})
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={checklistSearch}
                      onChange={(e) => setChecklistSearch(e.target.value)}
                      placeholder={isRtl ? "بحث في القسم..." : "Filter assets..."}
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
                        {isRtl ? "كل الغرف والمواقع" : "All Rooms"}
                      </option>
                      {deptLocations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.code} · {localize(l.name, lang)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {unscannedExpected.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--muted)]">
                  {expectedAssets.length > 0 && checklistSearch === "" && roomFilter === "all"
                    ? isRtl
                      ? "تم التحقق من جميع أصول هذا القسم بنجاح."
                      : "All expected assets in this department have been audited."
                    : t.common.noResults}
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)] max-h-[420px] overflow-y-auto">
                  {unscannedExpected.map((asset) => {
                    const expectedRoom = `${localize(asset.building, lang)} · ${asset.room}`;
                    return (
                      <div
                        key={asset.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[var(--surface-muted)]"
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
                        {session.status === "in_progress" && can("audit:count") && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickAssetCount(asset.id, "matched", expectedRoom)
                              }
                              className="min-h-[36px] sm:min-h-[30px] px-2.5 text-[11px] font-semibold text-[var(--status-ok)] bg-[var(--status-ok-bg)] border border-[var(--status-ok)]/25 rounded cursor-pointer"
                            >
                              {t.audit.markMatchedQuick}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickAssetCount(asset.id, "misplaced", expectedRoom)
                              }
                              className="min-h-[36px] sm:min-h-[30px] px-2.5 text-[11px] font-semibold text-[var(--status-warn)] bg-[var(--status-warn-bg)] border border-[var(--status-warn)]/25 rounded cursor-pointer"
                            >
                              {t.auditFindings.misplaced}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickAssetCount(asset.id, "missing", expectedRoom)
                              }
                              className="min-h-[36px] sm:min-h-[30px] px-2.5 text-[11px] font-semibold text-[var(--status-err)] bg-[var(--status-err-bg)] border border-[var(--status-err)]/25 rounded cursor-pointer"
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

          {/* Warehouse Stocktaking Checklist */}
          {session.scopeType === "warehouse" && (
            <div className="fluent-card overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <Warehouse className="w-4 h-4 text-[var(--primary)]" />
                  <h4 className="text-xs font-semibold text-[var(--foreground)]">
                    {t.audit.expectedWarehouseItems} (
                    {formatNumber(expectedWarehouseStock.length, lang)})
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={checklistSearch}
                      onChange={(e) => setChecklistSearch(e.target.value)}
                      placeholder={isRtl ? "بحث بالصنف أو SKU..." : "Filter SKU or item..."}
                      className="fluent-input min-h-[36px] sm:min-h-[32px] ps-8 pe-2.5 text-xs"
                    />
                  </div>
                  <select
                    value={whFilter}
                    onChange={(e) =>
                      setWhFilter(e.target.value as "all" | "uncounted" | "variances")
                    }
                    className="fluent-input min-h-[36px] sm:min-h-[32px] px-2.5 text-xs"
                  >
                    <option value="all">{t.common.all}</option>
                    <option value="uncounted">
                      {isRtl ? "غير المجرودة بعد" : "Uncounted Only"}
                    </option>
                    <option value="variances">
                      {isRtl ? "الفروقات فقط" : "Variances Only"}
                    </option>
                  </select>
                  <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
                </div>
              </div>

              {expectedWarehouseStock.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--muted)]">
                  {t.common.noResults}
                </div>
              ) : viewLayout === "grid" ? (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {expectedWarehouseStock.map(({ supply, systemQty, recorded }) => {
                    const key = `${session.id}:${supply.id}`;
                    const draftStr =
                      whCountDrafts[key] ??
                      (recorded?.countedQty !== undefined
                        ? String(recorded.countedQty)
                        : String(systemQty));
                    const parsedCount =
                      draftStr.trim() === ""
                        ? systemQty
                        : Math.max(0, Math.floor(Number(draftStr)));
                    const safeCount = Number.isFinite(parsedCount) ? parsedCount : systemQty;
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
                          recorded && "bg-[var(--primary-soft)]/50 border-[var(--primary)]/30"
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
                            disabled={session.status !== "in_progress"}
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
                            disabled={session.status !== "in_progress"}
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
                            <option value="misplaced">{t.auditFindings.misplaced}</option>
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
                        {session.status === "in_progress" && can("audit:count") && (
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
                        <th className="px-3 py-2.5 text-start whitespace-nowrap">SKU</th>
                        <th className="px-3 py-2.5 text-end whitespace-nowrap">
                          {t.audit.systemQty}
                        </th>
                        <th className="px-3 py-2.5 text-end whitespace-nowrap">
                          {t.audit.countedQty}
                        </th>
                        <th className="px-3 py-2.5 text-end whitespace-nowrap">
                          {t.audit.varianceLabel}
                        </th>
                        <th className="px-3 py-2.5 text-start whitespace-nowrap">
                          {t.audit.findingLabel}
                        </th>
                        {session.status === "in_progress" && can("audit:count") && (
                          <th className="px-3 py-2.5 text-end whitespace-nowrap">
                            {t.common.actions}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {expectedWarehouseStock.map(({ supply, systemQty, recorded }) => {
                        const key = `${session.id}:${supply.id}`;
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
                            className={recorded ? "bg-[var(--primary-soft)]/35" : ""}
                          >
                            <td className="px-3 py-2 align-middle whitespace-nowrap">
                              <div className="flex items-center gap-1.5 max-w-[260px] truncate">
                                <span className="font-mono font-semibold text-[var(--primary)] shrink-0">
                                  {supply.sku}
                                </span>
                                <span className="text-[var(--border-strong)] shrink-0">·</span>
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
                                disabled={session.status !== "in_progress"}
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
                                disabled={session.status !== "in_progress"}
                                value={selectedFinding}
                                onChange={(e) =>
                                  setWhFindingDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value as AuditItemFinding,
                                  }))
                                }
                                className="fluent-input px-2 py-1 text-[11px]"
                              >
                                <option value="matched">{t.auditFindings.matched}</option>
                                <option value="damaged">{t.auditFindings.damaged}</option>
                                <option value="missing">{t.auditFindings.missing}</option>
                                <option value="misplaced">{t.auditFindings.misplaced}</option>
                              </select>
                            </td>
                            {session.status === "in_progress" && can("audit:count") && (
                              <td className="px-3 py-2 text-end align-middle whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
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
                                    className="px-2.5 py-1 text-[11px] font-semibold text-[var(--status-ok)] bg-[var(--status-ok-bg)] border border-[var(--status-ok)]/25 rounded cursor-pointer"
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
                                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded cursor-pointer"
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

      {/* TAB 2: COUNTED REGISTRY */}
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
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
            </div>
          </div>

          {viewLayout === "grid" ? (
            filteredItems.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-[var(--muted)]">
                {session.items.length === 0 ? t.audit.noItemsCounted : t.common.noResults}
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
                              findingTextColor[item.finding]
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
                      </div>
                      {session.status === "in_progress" && can("audit:count") && (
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
                            onClick={() => removeAuditItem(session.id, item.id)}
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
                    {session.status === "in_progress" && can("audit:count") && (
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
                          (session.status === "in_progress" && can("audit:count") ? 1 : 0)
                        }
                        className="px-5 py-8 text-center text-xs text-[var(--muted)]"
                      >
                        {session.items.length === 0 ? t.audit.noItemsCounted : t.common.noResults}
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
                        <tr key={item.id} className="hover:bg-[var(--surface-muted)]">
                          <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1.5 max-w-[260px] truncate">
                              <span className="font-mono text-xs font-semibold text-[var(--primary)] shrink-0">
                                {item.code}
                              </span>
                              <span className="text-[var(--border-strong)] shrink-0">·</span>
                              <span className="text-xs font-medium text-[var(--foreground)] truncate">
                                {localize(item.name, lang)}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[var(--muted)] align-middle whitespace-nowrap">
                            {localize(item.expectedLocation, lang)}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[var(--foreground)] align-middle whitespace-nowrap max-w-[240px] truncate">
                            {localize(item.actualLocation, lang)}
                          </td>
                          {hasQtyColumns && (
                            <>
                              <td className="px-4 py-2.5 text-end font-mono tabular-nums text-xs text-[var(--muted)]">
                                {item.expectedQty !== undefined
                                  ? formatNumber(item.expectedQty, lang)
                                  : "—"}
                              </td>
                              <td className="px-4 py-2.5 text-end font-mono tabular-nums text-xs font-semibold text-[var(--foreground)]">
                                {item.countedQty !== undefined
                                  ? formatNumber(item.countedQty, lang)
                                  : "—"}
                              </td>
                              <td
                                className={cn(
                                  "px-4 py-2.5 text-end font-mono tabular-nums text-xs font-semibold",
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
                            <span className={cn("text-xs font-semibold", findingTextColor[item.finding])}>
                              {t.auditFindings[item.finding]}
                            </span>
                          </td>
                          {session.status === "in_progress" && can("audit:count") && (
                            <td className="px-4 py-2.5 text-end align-middle whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleEditCountedItem(item)}
                                  title={isRtl ? "تعديل" : "Edit"}
                                  className="p-1.5 text-[var(--muted)] hover:text-[var(--primary)] rounded cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeAuditItem(session.id, item.id)}
                                  title={t.audit.removeEntry}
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

      {/* TAB 3: DISCREPANCIES & VARIANCES */}
      {activeTab === "discrepancies" && (
        <CrudSection
          title={isRtl ? "الفروقات والملاحظات الميدانية" : "Discrepancies & Variance Review"}
          icon={ShieldAlert}
        >
          {discrepancyItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--muted)]">
              {isRtl
                ? "لا توجد فروقات أو مخالفات مسجلة في هذه الجلسة."
                : "No discrepancies or quantity variances recorded in this session."}
            </div>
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
                      <span className={cn("font-semibold", findingTextColor[item.finding])}>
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
                      <p className="text-xs text-[var(--muted)] italic">{item.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {item.expectedQty !== undefined && item.countedQty !== undefined && (
                      <div className="text-end font-mono tabular-nums text-xs">
                        <div className="text-[var(--muted)]">
                          {formatNumber(item.countedQty, lang)} /{" "}
                          {formatNumber(item.expectedQty, lang)}
                        </div>
                        <div className="font-semibold text-[var(--status-err)]">
                          {formatVariance(item.expectedQty, item.countedQty)}
                        </div>
                      </div>
                    )}
                    {session.status === "in_progress" && can("audit:count") && (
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
                </div>
              ))}
            </div>
          )}
        </CrudSection>
      )}

      {/* TAB 4: SESSION DETAILS & TIMELINE */}
      {activeTab === "details" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CrudSection title={isRtl ? "معلومات الجلسة" : "Session Metadata"} icon={ClipboardCheck}>
            <dl>
              <CrudDetailRow label={isRtl ? "المعرّف" : "Session ID"} value={session.id} mono />
              <CrudDetailRow
                label={t.audit.scopeType}
                value={
                  session.scopeType === "department" ? t.common.department : t.common.warehouse
                }
              />
              <CrudDetailRow
                label={t.audit.selectScope}
                value={localize(session.scopeName, lang)}
              />
              <CrudDetailRow
                label={t.audit.startedBy}
                value={localize(session.startedBy, lang)}
              />
              <CrudDetailRow
                label={isRtl ? "تاريخ البدء" : "Started At"}
                value={formatDateTime(session.startedAt, lang)}
                mono
              />
              {session.submittedAt && (
                <CrudDetailRow
                  label={isRtl ? "تاريخ الرفع للاعتماد" : "Submitted At"}
                  value={formatDateTime(session.submittedAt, lang)}
                  mono
                />
              )}
              {session.approvedBy && (
                <CrudDetailRow
                  label={t.audit.approvedBy}
                  value={localize(session.approvedBy, lang)}
                />
              )}
              {session.approvedAt && (
                <CrudDetailRow
                  label={isRtl ? "تاريخ القرار" : "Reviewed At"}
                  value={formatDateTime(session.approvedAt, lang)}
                  mono
                />
              )}
              {session.approvalNote && (
                <CrudDetailRow label={t.audit.approvalNote} value={session.approvalNote} />
              )}
            </dl>
          </CrudSection>

          <CrudSection title={isRtl ? "سجل حركات الجلسة" : "Session Activity Log"} icon={History}>
            {sessionLogs.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-4 text-center">
                {isRtl ? "لا توجد أحداث مسجلة بعد." : "No audit trail events logged yet."}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)] max-h-80 overflow-y-auto">
                {sessionLogs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--foreground)]">
                        {localize(log.actorName, lang)}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--muted)]">
                        {formatDateTime(log.timestamp, lang)}
                      </span>
                    </div>
                    <p className="text-[var(--muted)]">{localize(log.summary, lang)}</p>
                  </div>
                ))}
              </div>
            )}
          </CrudSection>
        </div>
      )}
    </CrudPageLayout>
  );
}
