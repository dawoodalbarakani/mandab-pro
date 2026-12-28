"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  Building2,
  Check,
  CheckCircle2,
  CornerDownLeft,
  FileSignature,
  HandCoins,
  History,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  Search,
  Stethoscope,
  UserCheck,
  Wrench,
} from "lucide-react";
import {
  AssetCondition,
  CustodyReceiptChecklist,
  CustodyStatus,
  ReceiptSignoffRole,
} from "@/lib/types";
import {
  cn,
  formatCurrency,
  formatDate,
  formatDateTime,
  localize,
} from "@/lib/utils";
import { CrudMode, useMandab } from "../MandabContext";
import { QrCodeGraphic } from "../BarcodeQr";
import {
  CommandBarAction,
  CrudDetailRow,
  CrudField,
  CrudPageLayout,
  CrudSection,
  FluentCommandBar,
  FluentMessageBar,
  FluentPivot,
  FluentPivotItem,
  crudInputClass,
  crudTextareaClass,
  fluentBtnPrimary,
  fluentBtnSecondary,
} from "../ui/CrudPageLayout";
import { EmptyState, StatusTone } from "../ui/primitives";

interface CustodyCrudPageProps {
  mode: CrudMode;
  id?: string;
}

type CustodyViewTab = "overview" | "signoff";

function getCustodyTone(status: CustodyStatus): StatusTone {
  switch (status) {
    case "acknowledged":
      return "ok";
    case "overdue":
      return "err";
    case "pending_ack":
      return "warn";
    default:
      return "neutral";
  }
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
          <p className="text-xs font-semibold text-[var(--foreground)]">{label}</p>
          {hint && <p className="text-[11px] text-[var(--muted)]">{hint}</p>}
        </div>
        <button
          type="button"
          onClick={clear}
          className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded text-xs text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{clearLabel}</span>
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={480}
        height={136}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={commitCanvas}
        onPointerLeave={commitCanvas}
        className="w-full h-32 bg-white border border-dashed border-[var(--border-strong)] rounded-lg touch-none cursor-crosshair"
      />
    </div>
  );
}

export function CustodyCrudPage({ mode, id }: CustodyCrudPageProps) {
  const {
    state,
    t,
    lang,
    can,
    openCrudPage,
    closeCrudPage,
    setActiveNav,
    assignCustody,
    acknowledgeCustody,
    returnCustody,
    signCustodyReceipt,
  } = useMandab();
  const isRtl = lang === "ar";

  const record = useMemo(
    () => (id ? state.custodyRecords.find((r) => r.id === id) : undefined),
    [state.custodyRecords, id]
  );
  const linkedAsset = useMemo(
    () => (record ? state.assets.find((a) => a.id === record.assetId) : undefined),
    [record, state.assets]
  );
  const linkedDept = useMemo(
    () =>
      record ? state.departments.find((d) => d.id === record.departmentId) : undefined,
    [record, state.departments]
  );

  const activeAssets = useMemo(
    () => state.assets.filter((a) => a.status !== "deactivated"),
    [state.assets]
  );

  // Create state
  const [assetFilter, setAssetFilter] = useState("");
  const [assetId, setAssetId] = useState(activeAssets[0]?.id ?? "");
  const [assigneeType, setAssigneeType] = useState<"employee" | "department">("employee");
  const [assigneeId, setAssigneeId] = useState(state.staff[0]?.id ?? "");
  const [dueAckDate, setDueAckDate] = useState(() =>
    new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [conditionAtHandover, setConditionAtHandover] = useState<AssetCondition>("good");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Return ("edit") state
  const [returnCondition, setReturnCondition] = useState<AssetCondition>(
    record?.conditionAtHandover ?? "good"
  );
  const [returnNotes, setReturnNotes] = useState("");

  // View & Digital Sign-Off state
  const [activeTab, setActiveTab] = useState<CustodyViewTab>("overview");
  const [recipientSig, setRecipientSig] = useState<string | undefined>(
    record?.recipientSignature
  );
  const [signoffRole, setSignoffRole] = useState<ReceiptSignoffRole>(
    record?.signoffRole ?? "doctor"
  );
  const [signoffName, setSignoffName] = useState<string>(record?.signoffName ?? "");
  const [signoffBadge, setSignoffBadge] = useState<string>(record?.signoffBadge ?? "");
  const [signoffSig, setSignoffSig] = useState<string | undefined>(
    record?.signoffSignature
  );
  const [checklist, setChecklist] = useState<CustodyReceiptChecklist>(
    record?.inspectionChecklist ?? {
      visualOk: true,
      functionalOk: true,
      accessoriesOk: true,
    }
  );
  const [markAcknowledged, setMarkAcknowledged] = useState<boolean>(
    record ? record.status === "pending_ack" || record.status === "overdue" : false
  );

  const goBackToCustody = () => {
    closeCrudPage();
    setActiveNav("custody");
  };

  const selectedCreateAsset = useMemo(
    () => activeAssets.find((a) => a.id === assetId),
    [activeAssets, assetId]
  );

  const filteredCreateAssets = useMemo(() => {
    const q = assetFilter.trim().toLowerCase();
    if (!q) return activeAssets;
    return activeAssets.filter(
      (a) =>
        a.id.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q) ||
        a.name.en.toLowerCase().includes(q) ||
        a.name.ar.toLowerCase().includes(q)
    );
  }, [activeAssets, assetFilter]);

  const custodyLogs = useMemo(() => {
    if (!record) return [];
    return state.auditLogs.filter((l) => l.entityId === record.id).slice(0, 20);
  }, [record, state.auditLogs]);

  // Not found guard
  if (mode !== "create" && !record) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: t.nav.custody, onClick: goBackToCustody },
          { label: id ?? "—" },
        ]}
        onBack={goBackToCustody}
        title={isRtl ? "سجل العهدة غير موجود" : "Custody Record Not Found"}
      >
        <div className="fluent-card p-10">
          <EmptyState
            icon={HandCoins}
            title={isRtl ? "سجل العهدة غير موجود" : "Custody record not found"}
            actionLabel={isRtl ? "العودة للعهد والتسليم" : "Back to Custody"}
            onAction={goBackToCustody}
          />
        </div>
      </CrudPageLayout>
    );
  }

  // ===================== CREATE (ASSIGN NEW CUSTODY) =====================
  if (mode === "create") {
    const handleAssignSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError(null);
      if (!assetId || !assigneeId) {
        setFormError(
          isRtl
            ? "يرجى تحديد الأصل والمستلم لإتمام التسليم."
            : "Please select both an asset and an assignee."
        );
        return;
      }
      setSaving(true);
      const res = await assignCustody({
        assetId,
        assigneeType,
        assigneeId,
        dueAckDate,
        conditionAtHandover,
        notes: notes.trim() || undefined,
      });
      setSaving(false);
      if (!res.ok) {
        setFormError(res.error ?? (isRtl ? "تعذر تسليم العهدة" : "Failed to assign custody."));
        return;
      }
      goBackToCustody();
    };

    const previewDept = selectedCreateAsset
      ? state.departments.find((d) => d.id === selectedCreateAsset.departmentId)
      : undefined;

    return (
      <form onSubmit={handleAssignSubmit}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: t.nav.custody, onClick: goBackToCustody },
            { label: t.custody.assignNew },
          ]}
          onBack={goBackToCustody}
          title={t.custody.assignNew}
          subtitle={
            isRtl
              ? "تسليم أصل مسجل إلى موظف أو قسم مع تتبع مهلة التأكيد والتوقيع"
              : "Assign a registered asset to a custodian or department with acknowledgment tracking"
          }
          sidebar={
            <CrudSection
              title={isRtl ? "بيانات الأصل المختار" : "Selected Asset Preview"}
              icon={Box}
            >
              {selectedCreateAsset ? (
                <dl>
                  <CrudDetailRow
                    label={t.assets.assetId}
                    value={selectedCreateAsset.id}
                    mono
                  />
                  <CrudDetailRow
                    label={t.assets.specs}
                    value={localize(selectedCreateAsset.name, lang)}
                  />
                  <CrudDetailRow
                    label={t.assets.serialNumber}
                    value={selectedCreateAsset.serialNumber}
                    mono
                  />
                  <CrudDetailRow
                    label={t.common.department}
                    value={
                      previewDept
                        ? localize(previewDept.name, lang)
                        : selectedCreateAsset.departmentId
                    }
                  />
                  <CrudDetailRow
                    label={t.assets.custodian}
                    value={
                      selectedCreateAsset.custodianName
                        ? localize(selectedCreateAsset.custodianName, lang)
                        : isRtl
                        ? "غير معين"
                        : "Unassigned"
                    }
                  />
                  <CrudDetailRow
                    label={t.assets.acquisitionCost}
                    value={formatCurrency(selectedCreateAsset.acquisitionCost, lang)}
                    mono
                  />
                </dl>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  {isRtl ? "اختر أصلاً لمعاينة تفاصيله." : "Select an asset to preview details."}
                </p>
              )}
            </CrudSection>
          }
          footer={
            <>
              <span className="text-xs text-[var(--muted)]">
                {isRtl
                  ? "سيتم تحديث أمين العهدة على بطاقة الأصل تلقائياً."
                  : "Asset custodian assignment updates automatically upon submission."}
              </span>
              <div className="flex items-center gap-2 ms-auto">
                <button type="button" onClick={goBackToCustody} className={fluentBtnSecondary}>
                  {t.common.cancel}
                </button>
                <button type="submit" disabled={saving} className={fluentBtnPrimary}>
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{t.common.confirm}</span>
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

          <CrudSection title={t.custody.selectAsset} icon={Box}>
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={assetFilter}
                  onChange={(e) => {
                    const v = e.target.value;
                    setAssetFilter(v);
                    const q = v.trim().toLowerCase();
                    const first = activeAssets.find(
                      (a) =>
                        a.id.toLowerCase().includes(q) ||
                        a.serialNumber.toLowerCase().includes(q) ||
                        a.name.en.toLowerCase().includes(q) ||
                        a.name.ar.toLowerCase().includes(q)
                    );
                    if (first) setAssetId(first.id);
                  }}
                  placeholder={
                    isRtl
                      ? "تصفية الأصول بالرمز أو الاسم أو الرقم التسلسلي..."
                      : "Filter assets by ID, serial number, or name..."
                  }
                  className={cn(crudInputClass, "fluent-input ps-9")}
                />
              </div>

              <CrudField label={t.custody.selectAsset} required>
                <select
                  required
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className={cn(crudInputClass, "fluent-input")}
                >
                  {filteredCreateAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id} — {localize(a.name, lang)} ({a.serialNumber})
                    </option>
                  ))}
                </select>
              </CrudField>
            </div>
          </CrudSection>

          <CrudSection
            title={isRtl ? "بيانات المستلم وشروط التسليم" : "Assignee & Handover Terms"}
            icon={UserCheck}
          >
            <div className="space-y-4">
              <CrudField label={t.custody.assigneeType} required>
                <div className="grid grid-cols-2 gap-2.5">
                  {(["employee", "department"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setAssigneeType(m);
                        setAssigneeId(
                          m === "employee"
                            ? state.staff[0]?.id ?? ""
                            : state.departments[0]?.id ?? ""
                        );
                      }}
                      className={cn(
                        "min-h-[44px] sm:min-h-[38px] px-3 text-xs font-semibold rounded border flex items-center justify-center gap-2 transition-colors cursor-pointer",
                        assigneeType === m
                          ? "bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]"
                          : "bg-[var(--surface)] border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--foreground)]"
                      )}
                    >
                      {m === "employee" ? (
                        <UserCheck className="w-4 h-4" />
                      ) : (
                        <Building2 className="w-4 h-4" />
                      )}
                      <span>
                        {m === "employee" ? t.custody.employee : t.custody.departmentOption}
                      </span>
                    </button>
                  ))}
                </div>
              </CrudField>

              <CrudField label={t.custody.selectAssignee} required>
                <select
                  required
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className={cn(crudInputClass, "fluent-input")}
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
              </CrudField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CrudField label={t.custody.dueAckDate} required>
                  <input
                    type="date"
                    required
                    value={dueAckDate}
                    onChange={(e) => setDueAckDate(e.target.value)}
                    className={cn(crudInputClass, "fluent-input font-mono")}
                  />
                </CrudField>
                <CrudField label={t.custody.handoverCondition} required>
                  <select
                    value={conditionAtHandover}
                    onChange={(e) =>
                      setConditionAtHandover(e.target.value as AssetCondition)
                    }
                    className={cn(crudInputClass, "fluent-input")}
                  >
                    <option value="excellent">{t.conditions.excellent}</option>
                    <option value="good">{t.conditions.good}</option>
                    <option value="fair">{t.conditions.fair}</option>
                    <option value="poor">{t.conditions.poor}</option>
                  </select>
                </CrudField>
              </div>

              <CrudField label={t.common.notes}>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isRtl
                      ? "تفاصيل الملحقات المسلّمة أو ملاحظات الموقع..."
                      : "Included accessories, cables, or room handover remarks..."
                  }
                  className={cn(crudTextareaClass, "fluent-input")}
                />
              </CrudField>
            </div>
          </CrudSection>
        </CrudPageLayout>
      </form>
    );
  }

  if (!record) return null;

  // ===================== RETURN ASSET PAGE (mode === "edit") =====================
  if (mode === "edit") {
    const handleReturnSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setSaving(true);
      const res = await returnCustody(
        record.id,
        returnCondition,
        returnNotes.trim() || undefined
      );
      setSaving(false);
      if (res.ok) {
        openCrudPage("custody", "view", record.id);
      }
    };

    return (
      <form onSubmit={handleReturnSubmit}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: t.nav.custody, onClick: goBackToCustody },
            {
              label: record.id,
              onClick: () => openCrudPage("custody", "view", record.id),
            },
            { label: t.custody.returnAsset },
          ]}
          onBack={() => openCrudPage("custody", "view", record.id)}
          title={t.custody.returnModalTitle}
          subtitle={`${record.id} · ${record.assetId}`}
          statusLabel={t.custodyStatuses[record.status]}
          statusTone={getCustodyTone(record.status)}
          maxWidthClass="max-w-3xl"
          footer={
            <>
              <span className="text-xs text-[var(--muted)]">
                {isRtl
                  ? "سيتم إخلاء طرف المستلم وإعادة الأصل لحالة غير معين."
                  : "Releases custodian assignment and returns asset to unassigned pool."}
              </span>
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={() => openCrudPage("custody", "view", record.id)}
                  className={fluentBtnSecondary}
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || record.status === "returned"}
                  className={fluentBtnPrimary}
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CornerDownLeft className="w-4 h-4" />
                  )}
                  <span>{t.custody.returnAsset}</span>
                </button>
              </div>
            </>
          }
        >
          <CrudSection title={isRtl ? "ملخص العهدة" : "Custody Summary"} icon={HandCoins}>
            <dl>
              <CrudDetailRow
                label={t.assets.assetId}
                value={`${record.assetId}${
                  linkedAsset ? ` · ${localize(linkedAsset.name, lang)}` : ""
                }`}
              />
              <CrudDetailRow
                label={t.assets.custodian}
                value={localize(record.assigneeName, lang)}
              />
              <CrudDetailRow
                label={t.custody.handoverCondition}
                value={t.conditions[record.conditionAtHandover]}
              />
              <CrudDetailRow
                label={t.custody.handoverDate}
                value={formatDateTime(record.handoverDate, lang)}
                mono
              />
            </dl>
          </CrudSection>

          <CrudSection
            title={isRtl ? "فحص وحالة الاسترداد" : "Return Inspection & Notes"}
            icon={CornerDownLeft}
          >
            <div className="space-y-4">
              <CrudField label={t.custody.returnCondition} required>
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value as AssetCondition)}
                  className={cn(crudInputClass, "fluent-input")}
                >
                  <option value="excellent">{t.conditions.excellent}</option>
                  <option value="good">{t.conditions.good}</option>
                  <option value="fair">{t.conditions.fair}</option>
                  <option value="poor">{t.conditions.poor}</option>
                </select>
              </CrudField>
              <CrudField label={t.common.notes}>
                <textarea
                  rows={3}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder={
                    isRtl
                      ? "ملاحظات حالة الجهاز والملحقات عند الاسترجاع..."
                      : "Remarks on asset condition, accessories returned, or damage..."
                  }
                  className={cn(crudTextareaClass, "fluent-input")}
                />
              </CrudField>
            </div>
          </CrudSection>
        </CrudPageLayout>
      </form>
    );
  }

  const selectedRoleLabel =
    SIGNOFF_ROLE_OPTIONS.find((r) => r.id === signoffRole) ?? SIGNOFF_ROLE_OPTIONS[0];
  const activeChecklist = record.inspectionChecklist ?? checklist;
  const activeRecipientSig = recipientSig ?? record.recipientSignature;
  const activeSignoffSig = signoffSig ?? record.signoffSignature;

  // ===================== PRINT RECEIPT PREVIEW PAGE =====================
  if (mode === "print") {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: t.nav.custody, onClick: goBackToCustody },
          {
            label: record.id,
            onClick: () => openCrudPage("custody", "view", record.id),
          },
          { label: isRtl ? "معاينة السند والطباعة" : "Receipt Print Preview" },
        ]}
        onBack={() => openCrudPage("custody", "view", record.id)}
        title={
          isRtl
            ? `سند استلام عهدة: ${record.id}`
            : `Custody Handover Receipt: ${record.id}`
        }
        subtitle={`${record.assetId} · ${localize(record.assigneeName, lang)}`}
        commandBar={
          <FluentCommandBar
            actions={[
              {
                id: "print",
                label: isRtl ? "طباعة / حفظ PDF" : "Print / Save PDF",
                icon: Printer,
                tone: "primary",
                onClick: () => window.print(),
              },
              {
                id: "sign",
                label: isRtl ? "التوقيع والفحص" : "Edit Signatures",
                icon: FileSignature,
                onClick: () => {
                  setActiveTab("signoff");
                  openCrudPage("custody", "view", record.id);
                },
              },
            ]}
          />
        }
        maxWidthClass="max-w-4xl"
      >
        <div
          id="printable-custody-receipt"
          className="rounded-lg border border-[#d1d1d1] bg-white text-[#141414] shadow-[var(--shadow-4)] p-6 sm:p-10 space-y-6"
        >
          {/* Masthead */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#141414] pb-5">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#525252]">
                {state.organization
                  ? localize(state.organization.legalName, lang)
                  : "MANDAB PRO"}{" "}
                ·{" "}
                {isRtl
                  ? "العهد والتسليم الطبي والتشغيلي"
                  : "Hospital Asset & Biomedical Custody"}
              </p>
              <h2 className="text-xl font-bold text-[#141414] mt-1">
                {isRtl
                  ? "محضر استلام وتسليم عهدة رسمي"
                  : "Official Asset Custody Handover Receipt"}
              </h2>
              <p className="font-mono text-xs text-[#525252] mt-1 tabular-nums">
                {record.id} · {t.custodyStatuses[record.status]}
                {record.signedAt
                  ? ` · ${isRtl ? "تاريخ التوقيع" : "Signed"} ${formatDate(
                      record.signedAt,
                      lang
                    )}`
                  : ""}
              </p>
            </div>
            <QrCodeGraphic value={record.assetId} size={76} />
          </div>

          {/* Asset & Custody Metadata */}
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3.5 text-xs">
            <div>
              <dt className="text-[#525252]">{t.assets.assetId}</dt>
              <dd className="font-mono font-semibold text-[#141414] mt-0.5">
                {record.assetId}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[#525252]">{t.assets.specs}</dt>
              <dd className="font-semibold text-[#141414] mt-0.5">
                {linkedAsset ? localize(linkedAsset.name, lang) : "—"}
                {linkedAsset ? ` (${linkedAsset.manufacturer} · ${linkedAsset.model})` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.assets.serialNumber}</dt>
              <dd className="font-mono text-[#141414] mt-0.5">
                {linkedAsset?.serialNumber ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.common.location}</dt>
              <dd className="text-[#141414] mt-0.5">
                {linkedDept ? localize(linkedDept.name, lang) : record.departmentId}
                {linkedAsset ? ` · ${linkedAsset.room}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.custody.handoverCondition}</dt>
              <dd className="text-[#141414] mt-0.5">
                {t.conditions[record.conditionAtHandover]}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.assets.custodian}</dt>
              <dd className="font-semibold text-[#141414] mt-0.5">
                {localize(record.assigneeName, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.custody.handedOverBy}</dt>
              <dd className="text-[#141414] mt-0.5">
                {localize(record.handedOverBy, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.custody.handoverDate}</dt>
              <dd className="font-mono text-[#141414] mt-0.5 tabular-nums">
                {formatDate(record.handoverDate, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">{t.custody.dueAckDate}</dt>
              <dd className="font-mono text-[#141414] mt-0.5 tabular-nums">
                {formatDate(record.dueAckDate, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[#525252]">
                {record.returnDate ? t.custody.returnedDate : t.custody.ackDate}
              </dt>
              <dd className="font-mono text-[#141414] mt-0.5 tabular-nums">
                {record.returnDate
                  ? formatDate(record.returnDate, lang)
                  : record.acknowledgedDate
                  ? formatDate(record.acknowledgedDate, lang)
                  : "—"}
              </dd>
            </div>
            {record.notes && (
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-[#525252]">{t.common.notes}</dt>
                <dd className="mt-0.5 text-[#141414]">{record.notes}</dd>
              </div>
            )}
          </dl>

          {/* Inspection Checklist Summary */}
          <div className="border-t border-[#d1d1d1] pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#525252] mb-2">
              {isRtl ? "نتائج الفحص قبل التسليم" : "Handover Inspection Verification"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[#141414]">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold">
                  [{activeChecklist.visualOk ? "✓" : " "}]
                </span>
                <span>
                  {isRtl ? "سلامة الهيكل الخارجي" : "Visual & housing intact"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold">
                  [{activeChecklist.functionalOk ? "✓" : " "}]
                </span>
                <span>
                  {isRtl ? "التشغيل والمعايرة" : "Functional & calibrated"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold">
                  [{activeChecklist.accessoriesOk ? "✓" : " "}]
                </span>
                <span>{isRtl ? "اكتمال الملحقات" : "Accessories complete"}</span>
              </div>
            </div>
          </div>

          {/* Three Formal Sign-Off Blocks */}
          <div className="border-t border-[#d1d1d1] pt-4 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#525252]">
              {isRtl
                ? "التواقيع والاعتمادات الرسمية"
                : "Official Handover & Clinical / Technical Sign-Offs"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
              <div className="border border-[#d1d1d1] rounded-md p-3 flex flex-col justify-between min-h-[150px]">
                <div>
                  <p className="text-[11px] font-semibold text-[#525252]">
                    {isRtl ? "١. المُسلّم (مسؤول الأصول)" : "1. Handed Over By"}
                  </p>
                  <p className="text-[#141414] font-semibold mt-1">
                    {localize(record.handedOverBy, lang)}
                  </p>
                  <p className="text-[11px] text-[#525252] font-mono mt-0.5 tabular-nums">
                    {formatDate(record.handoverDate, lang)}
                  </p>
                </div>
                <div className="pt-4">
                  <div className="border-b border-[#737373] h-10 flex items-end pb-1 text-[10px] font-mono text-[#737373]">
                    {isRtl ? "التوقيع" : "Signature"}
                  </div>
                  <p className="text-[10px] text-[#525252] mt-1.5">
                    {isRtl ? "التاريخ: ____ / ____ / 20__" : "Date: ____ / ____ / 20__"}
                  </p>
                </div>
              </div>

              <div className="border border-[#d1d1d1] rounded-md p-3 flex flex-col justify-between min-h-[150px]">
                <div>
                  <p className="text-[11px] font-semibold text-[#525252]">
                    {isRtl ? "٢. المُستلم (أمين العهدة)" : "2. Receiving Custodian"}
                  </p>
                  <p className="text-[#141414] font-semibold mt-1">
                    {localize(record.assigneeName, lang)}
                  </p>
                  <p className="text-[11px] text-[#525252] mt-0.5">
                    {linkedDept ? localize(linkedDept.name, lang) : record.departmentId}
                  </p>
                </div>
                <div className="pt-2">
                  <div className="border-b border-[#737373] h-14 flex items-center justify-center">
                    {activeRecipientSig ? (
                      <img
                        src={activeRecipientSig}
                        alt="Recipient digital signature"
                        className="max-h-12 w-auto object-contain"
                      />
                    ) : (
                      <span className="text-[10px] font-mono text-[#737373]">
                        {isRtl ? "توقيع المستلم" : "Custodian Signature"}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#525252] mt-1.5 font-mono tabular-nums">
                    {activeRecipientSig && record.signedAt
                      ? `${isRtl ? "تم التوقيع رقمياً:" : "Signed:"} ${formatDate(
                          record.signedAt,
                          lang
                        )}`
                      : isRtl
                      ? "التاريخ: ____ / ____ / 20__"
                      : "Date: ____ / ____ / 20__"}
                  </p>
                </div>
              </div>

              <div className="border border-[#737373] rounded-md p-3 flex flex-col justify-between min-h-[150px] bg-[#fafafa]">
                <div>
                  <p className="text-[11px] font-semibold text-[#141414]">
                    {isRtl
                      ? `٣. اعتماد ${selectedRoleLabel.ar}`
                      : `3. ${selectedRoleLabel.en}`}
                  </p>
                  <p className="text-[#141414] font-semibold mt-1">
                    {signoffName.trim() ||
                      record.signoffName ||
                      (isRtl
                        ? "الاسم: ______________________"
                        : "Name: ______________________")}
                  </p>
                  <p className="text-[11px] text-[#525252] font-mono mt-0.5">
                    {(signoffBadge.trim() || record.signoffBadge)
                      ? `ID: ${signoffBadge.trim() || record.signoffBadge}`
                      : isRtl
                      ? "الترخيص / الرقم: ____________"
                      : "ID / License: ____________"}
                  </p>
                </div>
                <div className="pt-2">
                  <div className="border-b border-[#737373] h-14 flex items-center justify-center">
                    {activeSignoffSig ? (
                      <img
                        src={activeSignoffSig}
                        alt="Doctor or technician digital signature"
                        className="max-h-12 w-auto object-contain"
                      />
                    ) : (
                      <span className="text-[10px] font-mono text-[#737373]">
                        {isRtl
                          ? "توقيع الطبيب / الفني والختم"
                          : "Doctor / Technician Signature & Stamp"}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#525252] mt-1.5 font-mono">
                    {isRtl
                      ? "التاريخ / الختم: ____ / ____ / 20__"
                      : "Date / Stamp: ____ / ____ / 20__"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </CrudPageLayout>
    );
  }

  // ===================== VIEW DETAIL + DIGITAL SIGN-OFF PAGE =====================
  const canSign =
    can("custody:acknowledge") || can("custody:assign") || can("maintenance:manage");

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
      openCrudPage("custody", "print", record.id);
    }
  };

  const commandActions: CommandBarAction[] = [];
  if (
    (record.status === "pending_ack" || record.status === "overdue") &&
    can("custody:acknowledge")
  ) {
    commandActions.push({
      id: "ack-custody",
      label: t.custody.acknowledge,
      icon: Check,
      tone: "primary",
      onClick: () => acknowledgeCustody(record.id),
    });
  }
  if (record.status !== "returned" && can("custody:return")) {
    commandActions.push({
      id: "return-custody",
      label: t.custody.returnAsset,
      icon: CornerDownLeft,
      onClick: () => openCrudPage("custody", "edit", record.id),
    });
  }
  if (canSign) {
    commandActions.push({
      id: "sign-receipt",
      label: isRtl ? "التوقيع والفحص" : "Digital Sign-Off",
      icon: FileSignature,
      onClick: () => setActiveTab("signoff"),
    });
  }
  commandActions.push({
    id: "print-receipt",
    label: isRtl ? "طباعة السند" : "Print Receipt",
    icon: Printer,
    onClick: () => openCrudPage("custody", "print", record.id),
  });
  if (linkedAsset) {
    commandActions.push({
      id: "view-asset",
      label: isRtl ? "فتح بطاقة الأصل" : "Open Asset Card",
      icon: Box,
      onClick: () => openCrudPage("asset", "view", linkedAsset.id),
    });
  }

  const pivotItems: FluentPivotItem<CustodyViewTab>[] = [
    {
      id: "overview",
      label: isRtl ? "تفاصيل العهدة والجدول الزمني" : "Custody Overview & Log",
      icon: HandCoins,
    },
    ...(canSign
      ? [
          {
            id: "signoff" as const,
            label: isRtl ? "الفحص والتوقيع الرقمي" : "Inspection & Digital Sign-Off",
            icon: FileSignature,
          },
        ]
      : []),
  ];

  return (
    <CrudPageLayout
      lang={lang}
      crumbs={[
        { label: t.nav.custody, onClick: goBackToCustody },
        { label: record.id },
      ]}
      onBack={goBackToCustody}
      title={linkedAsset ? localize(linkedAsset.name, lang) : record.assetId}
      subtitle={`${record.id} · ${record.assetId} · ${localize(record.assigneeName, lang)}`}
      statusLabel={t.custodyStatuses[record.status]}
      statusTone={getCustodyTone(record.status)}
      commandBar={<FluentCommandBar actions={commandActions} />}
    >
      {record.status === "overdue" && (
        <FluentMessageBar intent="error" icon={AlertTriangle}>
          {isRtl
            ? "تجاوزت هذه العهدة مهلة تأكيد الاستلام المحددة ويجب اعتماد الاستلام أو مراجعة التسليم."
            : "This custody handover has passed its acknowledgment due date."}
        </FluentMessageBar>
      )}

      <FluentPivot
        items={pivotItems}
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel={isRtl ? "تبويبات سجل العهدة" : "Custody record sections"}
      />

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CrudSection
            title={isRtl ? "أطراف العهدة والتواريخ" : "Custody Parties & Dates"}
            icon={UserCheck}
          >
            <dl>
              <CrudDetailRow label={isRtl ? "رقم العهدة" : "Custody ID"} value={record.id} mono />
              <CrudDetailRow label={t.assets.assetId} value={record.assetId} mono />
              <CrudDetailRow
                label={t.assets.custodian}
                value={localize(record.assigneeName, lang)}
              />
              <CrudDetailRow
                label={t.custody.assigneeType}
                value={
                  record.assigneeType === "employee"
                    ? t.custody.employee
                    : t.custody.departmentOption
                }
              />
              <CrudDetailRow
                label={t.common.department}
                value={linkedDept ? localize(linkedDept.name, lang) : record.departmentId}
              />
              <CrudDetailRow
                label={t.custody.handedOverBy}
                value={localize(record.handedOverBy, lang)}
              />
              <CrudDetailRow
                label={t.custody.handoverDate}
                value={formatDateTime(record.handoverDate, lang)}
                mono
              />
              <CrudDetailRow
                label={t.custody.dueAckDate}
                value={formatDate(record.dueAckDate, lang)}
                mono
              />
              <CrudDetailRow
                label={t.custody.ackDate}
                value={formatDateTime(record.acknowledgedDate, lang)}
                mono
              />
              <CrudDetailRow
                label={t.custody.handoverCondition}
                value={t.conditions[record.conditionAtHandover]}
              />
              {record.returnDate && (
                <>
                  <CrudDetailRow
                    label={t.custody.returnedDate}
                    value={formatDateTime(record.returnDate, lang)}
                    mono
                  />
                  {record.conditionAtReturn && (
                    <CrudDetailRow
                      label={t.custody.returnCondition}
                      value={t.conditions[record.conditionAtReturn]}
                    />
                  )}
                </>
              )}
              {record.notes && (
                <CrudDetailRow label={t.common.notes} value={record.notes} />
              )}
            </dl>
          </CrudSection>

          <div className="space-y-4">
            <CrudSection
              title={isRtl ? "حالة التوقيع والفحص" : "Receipt & Signature Status"}
              icon={CheckCircle2}
            >
              <dl>
                <CrudDetailRow
                  label={isRtl ? "سلامة الهيكل" : "Visual Intact"}
                  value={activeChecklist.visualOk ? "✓" : "—"}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? "التشغيل والمعايرة" : "Functional OK"}
                  value={activeChecklist.functionalOk ? "✓" : "—"}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? "اكتمال الملحقات" : "Accessories Complete"}
                  value={activeChecklist.accessoriesOk ? "✓" : "—"}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? "توقيع المستلم" : "Custodian Signature"}
                  value={
                    record.recipientSignature
                      ? isRtl
                        ? "موقّع رقمياً"
                        : "Captured"
                      : isRtl
                      ? "بانتظار التوقيع"
                      : "Pending"
                  }
                />
                <CrudDetailRow
                  label={isRtl ? "اعتماد الطبيب / الفني" : "Clinical / Tech Sign-Off"}
                  value={
                    record.signoffSignature
                      ? `${record.signoffName ?? "—"}`
                      : isRtl
                      ? "بانتظار الاعتماد"
                      : "Pending"
                  }
                />
                {record.signedAt && (
                  <CrudDetailRow
                    label={isRtl ? "تاريخ التوقيع" : "Signed At"}
                    value={formatDateTime(record.signedAt, lang)}
                    mono
                  />
                )}
              </dl>
            </CrudSection>

            <CrudSection title={isRtl ? "سجل التدقيق" : "Custody Audit Trail"} icon={History}>
              {custodyLogs.length === 0 ? (
                <p className="text-xs text-[var(--muted)] py-3 text-center">
                  {isRtl ? "لا توجد أحداث مسجلة." : "No audit trail events logged."}
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)] max-h-60 overflow-y-auto">
                  {custodyLogs.map((log) => (
                    <div key={log.id} className="py-2 text-xs space-y-0.5">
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
        </div>
      )}

      {activeTab === "signoff" && canSign && (
        <div className="space-y-4">
          <CrudSection
            title={
              isRtl
                ? "قائمة الفحص الفني والسريري قبل التسليم"
                : "Pre-Handover Inspection Checklist"
            }
            icon={CheckCircle2}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {(
                [
                  [
                    "visualOk",
                    isRtl ? "سلامة الهيكل الخارجي" : "Visual & housing intact",
                  ],
                  [
                    "functionalOk",
                    isRtl
                      ? "التشغيل والمعايرة معتمدة"
                      : "Functional & calibration OK",
                  ],
                  [
                    "accessoriesOk",
                    isRtl
                      ? "اكتمال الكوابل والملحقات"
                      : "Cables & accessories complete",
                  ],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 min-h-[44px] px-3 py-2 border border-[var(--border)] rounded-lg cursor-pointer hover:bg-[var(--surface-muted)]"
                >
                  <input
                    type="checkbox"
                    checked={checklist[key]}
                    onChange={(e) =>
                      setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[var(--primary)]"
                  />
                  <span className="text-[var(--foreground)] font-medium">{label}</span>
                </label>
              ))}
            </div>
          </CrudSection>

          <CrudSection
            title={
              isRtl
                ? `توقيع المستلم الرقمي (${localize(record.assigneeName, lang)})`
                : `Recipient Digital Signature (${localize(record.assigneeName, lang)})`
            }
            icon={FileSignature}
          >
            <div className="space-y-3">
              <SignaturePad
                label={isRtl ? "توقيع أمين العهدة" : "Custodian Signature"}
                hint={
                  isRtl
                    ? "ارسم توقيع أمين العهدة أو ممثل القسم المستلم."
                    : "Draw the receiving custodian or department representative signature."
                }
                initialValue={recipientSig}
                onChange={setRecipientSig}
                clearLabel={isRtl ? "مسح التوقيع" : "Clear"}
              />
              {(record.status === "pending_ack" || record.status === "overdue") &&
                can("custody:acknowledge") && (
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer pt-1 min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={markAcknowledged}
                      onChange={(e) => setMarkAcknowledged(e.target.checked)}
                      className="w-4 h-4 accent-[var(--primary)]"
                    />
                    <span>
                      {isRtl
                        ? "تأكيد استلام العهدة وتحديث الحالة إلى «مستلمة» عند الحفظ"
                        : "Also mark this custody handover as Acknowledged when saving"}
                    </span>
                  </label>
                )}
            </div>
          </CrudSection>

          <CrudSection
            title={
              isRtl
                ? "اعتماد الطبيب أو فني الأجهزة الطبية"
                : "Doctor / Biomedical Technician Sign-Off"
            }
            icon={signoffRole === "doctor" ? Stethoscope : Wrench}
            actions={
              <div className="flex items-center gap-1 p-0.5 bg-[var(--surface-subtle)] border border-[var(--border)] rounded text-[11px]">
                {SIGNOFF_ROLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSignoffRole(opt.id)}
                    className={cn(
                      "px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap",
                      signoffRole === opt.id
                        ? "bg-[var(--surface)] text-[var(--primary)] font-semibold shadow-[var(--shadow-2)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)]"
                    )}
                  >
                    {isRtl ? opt.ar : opt.en}
                  </button>
                ))}
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <CrudField label={isRtl ? "اختيار سريع من الكادر" : "Quick Select Staff"}>
                  <select
                    value=""
                    onChange={(e) => {
                      const stf = state.staff.find((s) => s.id === e.target.value);
                      if (!stf) return;
                      setSignoffName(localize(stf.name, lang));
                      setSignoffBadge(stf.employeeCode);
                      if (stf.role === "biomedical_staff") setSignoffRole("technician");
                    }}
                    className={cn(crudInputClass, "fluent-input text-xs")}
                  >
                    <option value="">
                      {isRtl ? "— اختر أو اكتب بالأسفل —" : "— Pick or type manually —"}
                    </option>
                    {state.staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {localize(s.name, lang)} ({s.employeeCode})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? "اسم الطبيب / الفني" : "Sign-Off Full Name"}>
                  <input
                    value={signoffName}
                    onChange={(e) => setSignoffName(e.target.value)}
                    placeholder={
                      signoffRole === "doctor"
                        ? isRtl
                          ? "د. أحمد القحطاني"
                          : "Dr. Ahmed Al-Qahtani"
                        : isRtl
                        ? "م. فيصل العتيبي"
                        : "Eng. Faisal Al-Otaibi"
                    }
                    className={cn(crudInputClass, "fluent-input text-xs")}
                  />
                </CrudField>
                <CrudField label={isRtl ? "رقم الترخيص / البطاقة" : "License / Badge ID"}>
                  <input
                    value={signoffBadge}
                    onChange={(e) => setSignoffBadge(e.target.value)}
                    placeholder={signoffRole === "doctor" ? "SCFHS-4410" : "BME-204"}
                    className={cn(crudInputClass, "fluent-input font-mono text-xs")}
                  />
                </CrudField>
              </div>

              <SignaturePad
                label={
                  isRtl
                    ? `توقيع ${selectedRoleLabel.ar}`
                    : `${selectedRoleLabel.en} Digital Signature`
                }
                hint={
                  isRtl
                    ? "يمكن التوقيع رقمياً هنا أو تركه فارغاً للتوقيع اليدوي بعد الطباعة."
                    : "Sign digitally here or leave blank to sign in ink on the printed line."
                }
                initialValue={signoffSig}
                onChange={setSignoffSig}
                clearLabel={isRtl ? "مسح التوقيع" : "Clear"}
              />

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => openCrudPage("custody", "print", record.id)}
                  className={fluentBtnSecondary}
                >
                  <Printer className="w-4 h-4" />
                  <span>{isRtl ? "معاينة بدون حفظ" : "Print Preview"}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSignatures}
                  className={fluentBtnPrimary}
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {isRtl ? "حفظ التواقيع ومعاينة الطباعة" : "Save Signatures & Print"}
                  </span>
                </button>
              </div>
            </div>
          </CrudSection>
        </div>
      )}
    </CrudPageLayout>
  );
}
