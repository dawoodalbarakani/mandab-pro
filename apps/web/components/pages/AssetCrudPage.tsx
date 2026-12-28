'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  FileText,
  Info,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Power,
  Printer,
  Save,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { AssetCategory, AssetCondition, AssetStatus } from '@mandab/domain/legacy';
import { formatCurrency, formatDate, localize } from '@mandab/domain/legacy';
import { useMandab, CrudMode } from '../MandabContext';
import {
  CommandBarAction,
  ConfirmDeleteModal,
  CrudDeleteConfirmPage,
  CrudDetailRow,
  CrudDisableConfirmPage,
  CrudField,
  CrudPageLayout,
  CrudPrintSheetPage,
  CrudSection,
  FluentCommandBar,
  crudInputClass,
  crudTextareaClass,
} from '../ui/CrudPageLayout';
import { EmptyState, StatusTone } from '../ui/primitives';
import { LinearBarcode, QrCodeGraphic } from '../BarcodeQr';

interface AssetCrudPageProps {
  mode: CrudMode;
  id?: string;
}

const CATEGORY_OPTIONS: { value: AssetCategory; en: string; ar: string }[] = [
  { value: 'medical', en: 'Medical Equipment', ar: 'أجهزة طبية' },
  { value: 'it_equipment', en: 'IT Equipment', ar: 'تقنية معلومات' },
  { value: 'non_medical', en: 'Non-Medical Equipment', ar: 'معدات غير طبية' },
  { value: 'furniture', en: 'Furniture & Fixtures', ar: 'أثاث وتجهيزات' },
];

const CONDITION_OPTIONS: { value: AssetCondition; en: string; ar: string }[] = [
  { value: 'excellent', en: 'Excellent', ar: 'ممتازة' },
  { value: 'good', en: 'Good', ar: 'جيدة' },
  { value: 'fair', en: 'Fair', ar: 'مقبولة' },
  { value: 'poor', en: 'Poor', ar: 'ضعيفة' },
];

const STATUS_OPTIONS: { value: AssetStatus; en: string; ar: string }[] = [
  { value: 'active', en: 'Active', ar: 'نشط' },
  { value: 'in_maintenance', en: 'In Maintenance', ar: 'تحت الصيانة' },
  { value: 'retired', en: 'Retired', ar: 'متقاعد' },
  { value: 'deactivated', en: 'Deactivated', ar: 'معطل' },
];

function getStatusTone(status: AssetStatus): StatusTone {
  switch (status) {
    case 'active':
      return 'ok';
    case 'in_maintenance':
      return 'warn';
    case 'deactivated':
      return 'err';
    default:
      return 'neutral';
  }
}

export function AssetCrudPage({ mode, id }: AssetCrudPageProps) {
  const {
    state,
    lang,
    can,
    openCrudPage,
    closeCrudPage,
    setActiveNav,
    createAsset,
    updateAsset,
    deleteAsset,
    toggleAssetDeactivation,
    notify,
  } = useMandab();
  const isRtl = lang === 'ar';

  const asset = useMemo(
    () => (id ? state.assets.find((a) => a.id === id) : undefined),
    [state.assets, id],
  );

  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';

  const defaultDept = state.departments[0];
  const initialLocation = useMemo(() => {
    if (asset?.locationId) {
      return state.locations.find((l) => l.id === asset.locationId);
    }
    return undefined;
  }, [asset, state.locations]);

  const [nameEn, setNameEn] = useState(asset?.name.en ?? '');
  const [nameAr, setNameAr] = useState(asset?.name.ar ?? '');
  const [descEn, setDescEn] = useState(asset?.description.en ?? '');
  const [descAr, setDescAr] = useState(asset?.description.ar ?? '');
  const [category, setCategory] = useState<AssetCategory>(asset?.category ?? 'medical');
  const [condition, setCondition] = useState<AssetCondition>(asset?.condition ?? 'excellent');
  const [status, setStatus] = useState<AssetStatus>(asset?.status ?? 'active');
  const [manufacturer, setManufacturer] = useState(asset?.manufacturer ?? '');
  const [model, setModel] = useState(asset?.model ?? '');
  const [serialNumber, setSerialNumber] = useState(asset?.serialNumber ?? '');
  const [acquisitionDate, setAcquisitionDate] = useState(
    asset?.acquisitionDate ?? new Date().toISOString().slice(0, 10),
  );
  const [acquisitionCost, setAcquisitionCost] = useState(
    asset ? String(asset.acquisitionCost) : '',
  );
  const [warrantyUntil, setWarrantyUntil] = useState(
    asset?.warrantyUntil ?? new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10),
  );
  const [lastMaintenanceDate, setLastMaintenanceDate] = useState(
    asset?.lastMaintenanceDate ?? new Date().toISOString().slice(0, 10),
  );
  const [buildingId, setBuildingId] = useState(
    initialLocation?.buildingId ??
      state.departments.find((d) => d.id === asset?.departmentId)?.buildingId ??
      state.buildings[0]?.id ??
      '',
  );
  const [floorId, setFloorId] = useState(initialLocation?.floorId ?? '');
  const [departmentId, setDepartmentId] = useState(asset?.departmentId ?? defaultDept?.id ?? '');
  const [locationId, setLocationId] = useState(asset?.locationId ?? '');
  const [room, setRoom] = useState(asset?.room ?? '');
  const [notes, setNotes] = useState(asset?.notes ?? '');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can('asset:create');
  const canEdit = can('asset:edit');
  const canDeactivate = can('asset:deactivate');

  // Cascading location lists
  const floorsForBuilding = useMemo(
    () => state.floors.filter((f) => !buildingId || f.buildingId === buildingId),
    [state.floors, buildingId],
  );

  const roomsForSelection = useMemo(
    () =>
      state.locations.filter(
        (loc) =>
          (!buildingId || loc.buildingId === buildingId) &&
          (!floorId || loc.floorId === floorId) &&
          (!departmentId || loc.departmentId === departmentId),
      ),
    [state.locations, buildingId, floorId, departmentId],
  );

  const relatedDocs = useMemo(
    () => (asset ? state.assetDocuments.filter((d) => d.assetId === asset.id) : []),
    [state.assetDocuments, asset],
  );

  const relatedMaintenance = useMemo(
    () => (asset ? state.maintenanceOrders.filter((m) => m.assetId === asset.id) : []),
    [state.maintenanceOrders, asset],
  );

  const relatedCustody = useMemo(
    () => (asset ? state.custodyRecords.filter((c) => c.assetId === asset.id) : []),
    [state.custodyRecords, asset],
  );

  const goBackToList = () => {
    setActiveNav('assets');
    closeCrudPage();
  };

  if (!isCreate && !asset) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: isRtl ? 'الأصول' : 'Assets', onClick: goBackToList },
          { label: id ?? (isRtl ? 'غير موجود' : 'Not Found') },
        ]}
        onBack={goBackToList}
        title={isRtl ? 'الأصل غير موجود' : 'Asset Not Found'}
        subtitle={id}
      >
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={Package}
            title={isRtl ? 'تعذر العثور على هذا الأصل' : 'This asset could not be found'}
            description={
              isRtl
                ? 'قد يكون الأصل قد حُذف أو أن المعرّف غير صحيح.'
                : 'It may have been removed or the identifier is invalid.'
            }
            actionLabel={isRtl ? 'العودة إلى قائمة الأصول' : 'Back to Assets List'}
            onAction={goBackToList}
          />
        </div>
      </CrudPageLayout>
    );
  }

  const validate = () => {
    const next: Record<string, string> = {};
    if (!nameEn.trim() && !nameAr.trim()) {
      next.nameEn = isRtl ? 'اسم الأصل مطلوب' : 'Asset name is required';
    }
    if (!serialNumber.trim()) {
      next.serialNumber = isRtl ? 'الرقم التسلسلي مطلوب' : 'Serial number is required';
    }
    if (!departmentId) {
      next.departmentId = isRtl ? 'القسم مطلوب' : 'Department is required';
    }
    const cost = Number(acquisitionCost);
    if (acquisitionCost.trim() === '' || Number.isNaN(cost) || cost < 0) {
      next.acquisitionCost = isRtl ? 'قيمة غير صالحة' : 'Enter a valid non-negative cost';
    }
    if (!acquisitionDate) {
      next.acquisitionDate = isRtl ? 'تاريخ الاستحواذ مطلوب' : 'Acquisition date is required';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isView) return;
    if (!validate()) {
      notify(
        isRtl ? 'يرجى تصحيح الحقول المطلوبة قبل الحفظ' : 'Please fix the highlighted fields',
        'error',
      );
      return;
    }

    const selectedBuilding = state.buildings.find((b) => b.id === buildingId);
    const selectedFloor = state.floors.find((f) => f.id === floorId);
    const selectedRoom = state.locations.find((l) => l.id === locationId);
    const dept = state.departments.find((d) => d.id === departmentId);

    const payloadName = {
      en: nameEn.trim() || nameAr.trim(),
      ar: nameAr.trim() || nameEn.trim(),
    };
    const payloadDesc = {
      en: descEn.trim() || descAr.trim(),
      ar: descAr.trim() || descEn.trim(),
    };

    const buildingLabel = selectedBuilding
      ? selectedBuilding.name
      : (dept?.building ?? { en: 'Main Building', ar: 'المبنى الرئيسي' });
    const floorLabel = selectedFloor?.code ?? dept?.floor ?? '1';
    const roomLabel = selectedRoom ? localize(selectedRoom.name, lang) : room.trim() || '—';

    setSaving(true);
    try {
      if (isCreate) {
        const res = await createAsset({
          category,
          name: payloadName,
          description: payloadDesc,
          manufacturer: manufacturer.trim(),
          model: model.trim(),
          serialNumber: serialNumber.trim(),
          acquisitionDate,
          acquisitionCost: Number(acquisitionCost) || 0,
          warrantyUntil,
          condition,
          departmentId,
          locationId: locationId || undefined,
          building: buildingLabel,
          floor: floorLabel,
          room: roomLabel,
          lastMaintenanceDate,
          notes: notes.trim() || undefined,
        });
        if (res.ok) {
          goBackToList();
        }
      } else if (asset) {
        const res = await updateAsset(asset.id, {
          category,
          name: payloadName,
          description: payloadDesc,
          manufacturer: manufacturer.trim(),
          model: model.trim(),
          serialNumber: serialNumber.trim(),
          acquisitionDate,
          acquisitionCost: Number(acquisitionCost) || 0,
          warrantyUntil,
          condition,
          status,
          departmentId,
          locationId: locationId || undefined,
          building: buildingLabel,
          floor: floorLabel,
          room: roomLabel,
          lastMaintenanceDate,
          notes: notes.trim() || undefined,
        });
        if (res.ok) {
          openCrudPage('asset', 'view', asset.id);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!asset) return;
    setDeleting(true);
    try {
      const res = await deleteAsset(asset.id);
      if (res.ok) {
        setDeleteOpen(false);
        goBackToList();
      }
    } finally {
      setDeleting(false);
    }
  };

  const statusMeta = asset ? STATUS_OPTIONS.find((s) => s.value === asset.status) : undefined;

  const pageTitle = isCreate
    ? isRtl
      ? 'إضافة أصل جديد'
      : 'Create New Asset'
    : isEdit
      ? isRtl
        ? `تعديل الأصل: ${localize(asset?.name, lang)}`
        : `Edit Asset: ${localize(asset?.name, lang)}`
      : localize(asset?.name, lang);

  const deptName = asset
    ? localize(state.departments.find((d) => d.id === asset.departmentId)?.name, lang)
    : '—';

  const catLabel = (cat: AssetCategory) => {
    const found = CATEGORY_OPTIONS.find((c) => c.value === cat);
    return found ? (isRtl ? found.ar : found.en) : cat;
  };

  const condLabel = (cond: AssetCondition) => {
    const found = CONDITION_OPTIONS.find((c) => c.value === cond);
    return found ? (isRtl ? found.ar : found.en) : cond;
  };

  const orgName = state.organization ? localize(state.organization.legalName, lang) : 'MANDAB Pro';

  // Dedicated Full-Page DELETE Confirmation
  if (mode === 'delete' && asset) {
    return (
      <CrudDeleteConfirmPage
        lang={lang}
        crumbs={[
          { label: isRtl ? 'الأصول' : 'Assets', onClick: goBackToList },
          { label: asset.id, onClick: () => openCrudPage('asset', 'view', asset.id) },
          { label: isRtl ? 'حذف الأصل' : 'Delete' },
        ]}
        onBack={() => openCrudPage('asset', 'view', asset.id)}
        onConfirm={handleConfirmDelete}
        title={isRtl ? 'حذف الأصل الثابت' : 'Delete Asset'}
        recordTitle={localize(asset.name, lang)}
        recordCode={asset.id}
        description={
          isRtl
            ? 'سيتم التحقق من عدم ارتباط هذا الأصل بسجلات عهدة أو إهلاك أو قيود محاسبية قبل الحذف النهائي.'
            : 'The server verifies there are no linked custody, depreciation, or journal records before removing this asset.'
        }
        impacts={[
          {
            label: isRtl ? 'سجلات العهدة المرتبطة' : 'Custody Records',
            value: relatedCustody.length,
          },
          {
            label: isRtl ? 'أوامر الصيانة المرتبطة' : 'Maintenance Orders',
            value: relatedMaintenance.length,
          },
          { label: isRtl ? 'المستندات المرفقة' : 'Attached Documents', value: relatedDocs.length },
        ]}
        loading={deleting}
        disabled={!canDeactivate}
      />
    );
  }

  // Dedicated Full-Page DISABLE / REACTIVATE Confirmation
  if (mode === 'disable' && asset) {
    const isDeactivated = asset.status === 'deactivated';
    return (
      <CrudDisableConfirmPage
        lang={lang}
        crumbs={[
          { label: isRtl ? 'الأصول' : 'Assets', onClick: goBackToList },
          { label: asset.id, onClick: () => openCrudPage('asset', 'view', asset.id) },
          {
            label: isDeactivated
              ? isRtl
                ? 'إعادة التفعيل'
                : 'Reactivate'
              : isRtl
                ? 'تعطيل الأصل'
                : 'Disable',
          },
        ]}
        onBack={() => openCrudPage('asset', 'view', asset.id)}
        onConfirm={async () => {
          setDeleting(true);
          try {
            const res = await toggleAssetDeactivation(asset.id);
            if (res.ok) openCrudPage('asset', 'view', asset.id);
          } finally {
            setDeleting(false);
          }
        }}
        title={
          isDeactivated
            ? isRtl
              ? 'إعادة تفعيل الأصل'
              : 'Reactivate Asset'
            : isRtl
              ? 'تعطيل الأصل الثابت'
              : 'Disable Asset'
        }
        recordTitle={localize(asset.name, lang)}
        recordCode={asset.id}
        currentStatusLabel={statusMeta ? (isRtl ? statusMeta.ar : statusMeta.en) : asset.status}
        nextStatusLabel={
          isDeactivated
            ? isRtl
              ? 'نشط (Active)'
              : 'Active'
            : isRtl
              ? 'معطّل (Deactivated)'
              : 'Deactivated'
        }
        description={
          isDeactivated
            ? isRtl
              ? 'سيعود هذا الأصل للعمل في السجل ويمكن إسناده للعهد وأوامر الصيانة مجدداً.'
              : 'This asset will return to active service and become available for custody and maintenance assignments.'
            : isRtl
              ? 'سيتم إيقاف استخدام هذا الأصل مؤقتاً مع الاحتفاظ بكامل تاريخه المالي وسجل التدقيق.'
              : 'This asset will be marked deactivated while preserving its full financial, maintenance, and audit history.'
        }
        isActivating={isDeactivated}
        loading={deleting}
        disabled={!canDeactivate}
      />
    );
  }

  // Dedicated Full-Page PRINT Preview Sheet with QR & Barcode
  if (mode === 'print' && asset) {
    return (
      <CrudPrintSheetPage
        lang={lang}
        crumbs={[
          { label: isRtl ? 'الأصول' : 'Assets', onClick: goBackToList },
          { label: asset.id, onClick: () => openCrudPage('asset', 'view', asset.id) },
          { label: isRtl ? 'طباعة البطاقة' : 'Print Sheet' },
        ]}
        onBack={() => openCrudPage('asset', 'view', asset.id)}
        title={localize(asset.name, lang)}
        docCode={`${asset.id} · SN: ${asset.serialNumber}`}
        orgName={orgName}
        rows={[
          { label: isRtl ? 'المعرّف' : 'Asset ID', value: asset.id, mono: true },
          {
            label: isRtl ? 'الرقم التسلسلي' : 'Serial Number',
            value: asset.serialNumber,
            mono: true,
          },
          { label: isRtl ? 'الاسم (إنجليزي)' : 'Name (EN)', value: asset.name.en },
          { label: isRtl ? 'الاسم (عربي)' : 'Name (AR)', value: asset.name.ar },
          { label: isRtl ? 'الفئة' : 'Category', value: catLabel(asset.category) },
          { label: isRtl ? 'الحالة الفنية' : 'Condition', value: condLabel(asset.condition) },
          {
            label: isRtl ? 'الحالة التشغيلية' : 'Status',
            value: statusMeta ? (isRtl ? statusMeta.ar : statusMeta.en) : asset.status,
          },
          {
            label: isRtl ? 'الشركة / الطراز' : 'Manufacturer / Model',
            value: [asset.manufacturer, asset.model].filter(Boolean).join(' · ') || '—',
          },
          { label: isRtl ? 'القسم' : 'Department', value: deptName },
          {
            label: isRtl ? 'الموقع' : 'Location',
            value: `${localize(asset.building, lang)} · F${asset.floor} · ${asset.room}`,
          },
          {
            label: isRtl ? 'تاريخ الاستحواذ' : 'Acquisition Date',
            value: formatDate(asset.acquisitionDate, lang),
            mono: true,
          },
          {
            label: isRtl ? 'تكلفة الاستحواذ' : 'Acquisition Cost',
            value: formatCurrency(asset.acquisitionCost, lang),
            mono: true,
          },
          {
            label: isRtl ? 'انتهاء الضمان' : 'Warranty Until',
            value: formatDate(asset.warrantyUntil, lang),
            mono: true,
          },
          {
            label: isRtl ? 'أمين العهدة' : 'Custodian',
            value: asset.custodianName
              ? localize(asset.custodianName, lang)
              : isRtl
                ? 'غير معين'
                : 'Unassigned',
          },
        ]}
      >
        <div className="pt-4 border-t border-[#e5e5e5] flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <QrCodeGraphic value={asset.id} size={96} />
            <div className="text-xs text-[#525252] space-y-1">
              <div className="font-semibold text-[#141414]">
                {isRtl ? 'ملصق التعريف الرقمي' : 'Asset Tracking Tag'}
              </div>
              <div className="font-mono">{asset.id}</div>
              <div>{isRtl ? 'امسح الرمز للوصول السريع' : 'Scan for quick lookup'}</div>
            </div>
          </div>
          <div className="w-full sm:w-56">
            <LinearBarcode value={asset.id} height={40} />
          </div>
        </div>
      </CrudPrintSheetPage>
    );
  }

  const viewCommandActions: CommandBarAction[] =
    isView && asset
      ? [
          ...(canEdit
            ? [
                {
                  id: 'edit',
                  label: isRtl ? 'تعديل' : 'Edit',
                  icon: Pencil,
                  tone: 'primary' as const,
                  onClick: () => openCrudPage('asset', 'edit', asset.id),
                },
              ]
            : []),
          {
            id: 'print',
            label: isRtl ? 'طباعة' : 'Print',
            icon: Printer,
            onClick: () => openCrudPage('asset', 'print', asset.id),
          },
          ...(canDeactivate
            ? [
                {
                  id: 'disable',
                  label:
                    asset.status === 'deactivated'
                      ? isRtl
                        ? 'إعادة تفعيل'
                        : 'Enable'
                      : isRtl
                        ? 'تعطيل'
                        : 'Disable',
                  icon: Power,
                  tone: 'warning' as const,
                  onClick: () => openCrudPage('asset', 'disable', asset.id),
                },
                {
                  id: 'delete',
                  label: isRtl ? 'حذف' : 'Delete',
                  icon: Trash2,
                  tone: 'danger' as const,
                  onClick: () => openCrudPage('asset', 'delete', asset.id),
                },
              ]
            : []),
        ]
      : [];

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'الأصول' : 'Assets', onClick: goBackToList },
            ...(asset && isEdit
              ? [
                  {
                    label: asset.id,
                    onClick: () => openCrudPage('asset', 'view', asset.id),
                  },
                ]
              : []),
            {
              label: isCreate
                ? isRtl
                  ? 'أصل جديد'
                  : 'New Asset'
                : isEdit
                  ? isRtl
                    ? 'تعديل'
                    : 'Edit'
                  : (asset?.id ?? ''),
            },
          ]}
          onBack={isEdit && asset ? () => openCrudPage('asset', 'view', asset.id) : goBackToList}
          backLabel={
            isEdit && asset
              ? isRtl
                ? 'العودة للتفاصيل'
                : 'Back to Details'
              : isRtl
                ? 'العودة للأصول'
                : 'Back to Assets'
          }
          title={pageTitle}
          subtitle={asset ? `${asset.id} • SN: ${asset.serialNumber}` : undefined}
          statusLabel={asset && statusMeta ? (isRtl ? statusMeta.ar : statusMeta.en) : undefined}
          statusTone={asset ? getStatusTone(asset.status) : undefined}
          commandBar={
            viewCommandActions.length > 0 ? (
              <FluentCommandBar actions={viewCommandActions} />
            ) : undefined
          }
          sidebar={
            <>
              <CrudSection title={isRtl ? 'ملخص الأصل' : 'Asset Summary'} icon={Info}>
                <dl>
                  <CrudDetailRow
                    label={isRtl ? 'المعرّف' : 'Asset ID'}
                    value={asset?.id ?? (isRtl ? 'يُولَّد تلقائياً' : 'Auto-generated')}
                    mono
                  />
                  <CrudDetailRow
                    label={isRtl ? 'الفئة' : 'Category'}
                    value={catLabel(isView && asset ? asset.category : category)}
                  />
                  <CrudDetailRow
                    label={isRtl ? 'الحالة الفنية' : 'Condition'}
                    value={condLabel(isView && asset ? asset.condition : condition)}
                  />
                  <CrudDetailRow
                    label={isRtl ? 'القيمة الدفترية / الشراء' : 'Acquisition Cost'}
                    value={formatCurrency(
                      isView && asset ? asset.acquisitionCost : Number(acquisitionCost) || 0,
                      lang,
                    )}
                    mono
                  />
                  <CrudDetailRow
                    label={isRtl ? 'العهدة الحالية' : 'Current Custodian'}
                    value={
                      asset?.custodianName
                        ? localize(asset.custodianName, lang)
                        : isRtl
                          ? 'غير معين'
                          : 'Unassigned'
                    }
                  />
                </dl>
              </CrudSection>

              {isView && asset && (
                <CrudSection
                  title={isRtl ? 'المستندات والارتباطات' : 'Linked Records'}
                  icon={ShieldCheck}
                >
                  <dl>
                    <CrudDetailRow
                      label={isRtl ? 'المستندات المرفقة' : 'Documents'}
                      value={relatedDocs.length}
                      mono
                    />
                    <CrudDetailRow
                      label={isRtl ? 'أوامر الصيانة' : 'Maintenance Orders'}
                      value={relatedMaintenance.length}
                      mono
                    />
                    <CrudDetailRow
                      label={isRtl ? 'سجلات العهدة' : 'Custody Records'}
                      value={relatedCustody.length}
                      mono
                    />
                  </dl>
                </CrudSection>
              )}
            </>
          }
          footer={
            !isView ? (
              <>
                <p className="text-xs text-[var(--muted)]">
                  {isCreate
                    ? canCreate
                      ? isRtl
                        ? 'سيتم حفظ الأصل مباشرة في قاعدة البيانات وتوليد رمز فريد.'
                        : 'Asset will be saved directly to the database with a generated ID.'
                      : isRtl
                        ? 'لا تملك صلاحية إضافة أصول.'
                        : 'You do not have permission to create assets.'
                    : isRtl
                      ? 'تأكد من مراجعة البيانات قبل حفظ التعديلات.'
                      : 'Review updated fields before saving changes.'}
                </p>
                <div className="flex items-center gap-2 ms-auto">
                  <button
                    type="button"
                    onClick={
                      isEdit && asset ? () => openCrudPage('asset', 'view', asset.id) : goBackToList
                    }
                    className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--foreground)] transition-colors cursor-pointer"
                  >
                    {isRtl ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving || (isCreate ? !canCreate : !canEdit)}
                    className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isCreate
                        ? isRtl
                          ? 'حفظ الأصل'
                          : 'Create Asset'
                        : isRtl
                          ? 'حفظ التعديلات'
                          : 'Save Changes'}
                    </span>
                  </button>
                </div>
              </>
            ) : undefined
          }
        >
          {/* Section 1: Core Identification */}
          <CrudSection
            title={isRtl ? 'البيانات الأساسية' : 'Core Identification'}
            description={
              isRtl
                ? 'الاسم ثنائي اللغة، التصنيف، والمواصفات الفنية.'
                : 'Bilingual naming, classification, and hardware specifications.'
            }
            icon={Package}
          >
            {isView && asset ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={asset.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={asset.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'الشركة المصنّعة' : 'Manufacturer'}
                  value={asset.manufacturer || '—'}
                />
                <CrudDetailRow label={isRtl ? 'الطراز' : 'Model'} value={asset.model || '—'} />
                <CrudDetailRow
                  label={isRtl ? 'الرقم التسلسلي' : 'Serial Number'}
                  value={asset.serialNumber}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الفئة' : 'Category'}
                  value={catLabel(asset.category)}
                />
                <CrudDetailRow
                  label={isRtl ? 'الوصف' : 'Description'}
                  value={localize(asset.description, lang)}
                  className="md:col-span-2"
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                  htmlFor="asset-name-en"
                >
                  <input
                    id="asset-name-en"
                    type="text"
                    value={nameEn}
                    onChange={(e) => {
                      setNameEn(e.target.value);
                      if (errors.nameEn) setErrors((p) => ({ ...p, nameEn: '' }));
                    }}
                    placeholder="e.g. Patient Monitor"
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'} htmlFor="asset-name-ar">
                  <input
                    id="asset-name-ar"
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="مثال: جهاز مراقبة المريض"
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الفئة' : 'Category'} htmlFor="asset-category">
                  <select
                    id="asset-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AssetCategory)}
                    className={crudInputClass}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isRtl ? c.ar : c.en}
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'الحالة الفنية' : 'Condition'} htmlFor="asset-condition">
                  <select
                    id="asset-condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as AssetCondition)}
                    className={crudInputClass}
                  >
                    {CONDITION_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isRtl ? c.ar : c.en}
                      </option>
                    ))}
                  </select>
                </CrudField>
                {isEdit && (
                  <CrudField label={isRtl ? 'الحالة التشغيلية' : 'Status'} htmlFor="asset-status">
                    <select
                      id="asset-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as AssetStatus)}
                      className={crudInputClass}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {isRtl ? s.ar : s.en}
                        </option>
                      ))}
                    </select>
                  </CrudField>
                )}
                <CrudField
                  label={isRtl ? 'الرقم التسلسلي' : 'Serial Number'}
                  required
                  error={errors.serialNumber}
                  htmlFor="asset-serial"
                >
                  <input
                    id="asset-serial"
                    type="text"
                    value={serialNumber}
                    onChange={(e) => {
                      setSerialNumber(e.target.value);
                      if (errors.serialNumber) setErrors((p) => ({ ...p, serialNumber: '' }));
                    }}
                    placeholder="SN-000000"
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الشركة المصنّعة' : 'Manufacturer'} htmlFor="asset-mfr">
                  <input
                    id="asset-mfr"
                    type="text"
                    value={manufacturer}
                    onChange={(e) => setManufacturer(e.target.value)}
                    placeholder="e.g. Philips"
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الطراز' : 'Model'} htmlFor="asset-model">
                  <input
                    id="asset-model"
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. IntelliVue MX750"
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الوصف (إنجليزي)' : 'Description (English)'}
                  htmlFor="asset-desc-en"
                  className="md:col-span-2"
                >
                  <textarea
                    id="asset-desc-en"
                    rows={2}
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    className={crudTextareaClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الوصف (عربي)' : 'Description (Arabic)'}
                  htmlFor="asset-desc-ar"
                  className="md:col-span-2"
                >
                  <textarea
                    id="asset-desc-ar"
                    dir="rtl"
                    rows={2}
                    value={descAr}
                    onChange={(e) => setDescAr(e.target.value)}
                    className={crudTextareaClass}
                  />
                </CrudField>
              </div>
            )}
          </CrudSection>

          {/* Section 2: Financial & Dates */}
          <CrudSection
            title={isRtl ? 'البيانات المالية والضمان' : 'Financial & Lifecycle Dates'}
            icon={Calendar}
          >
            {isView && asset ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow
                  label={isRtl ? 'تاريخ الاستحواذ' : 'Acquisition Date'}
                  value={formatDate(asset.acquisitionDate, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'تكلفة الاستحواذ' : 'Acquisition Cost'}
                  value={formatCurrency(asset.acquisitionCost, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'انتهاء الضمان' : 'Warranty Until'}
                  value={formatDate(asset.warrantyUntil, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'آخر صيانة' : 'Last Maintenance'}
                  value={formatDate(asset.lastMaintenanceDate, lang)}
                  mono
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'تاريخ الاستحواذ' : 'Acquisition Date'}
                  required
                  error={errors.acquisitionDate}
                  htmlFor="asset-acq-date"
                >
                  <input
                    id="asset-acq-date"
                    type="date"
                    value={acquisitionDate}
                    onChange={(e) => setAcquisitionDate(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'تكلفة الاستحواذ' : 'Acquisition Cost'}
                  required
                  error={errors.acquisitionCost}
                  htmlFor="asset-acq-cost"
                >
                  <input
                    id="asset-acq-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={acquisitionCost}
                    onChange={(e) => {
                      setAcquisitionCost(e.target.value);
                      if (errors.acquisitionCost) setErrors((p) => ({ ...p, acquisitionCost: '' }));
                    }}
                    placeholder="0.00"
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'انتهاء الضمان' : 'Warranty Until'}
                  htmlFor="asset-warranty"
                >
                  <input
                    id="asset-warranty"
                    type="date"
                    value={warrantyUntil}
                    onChange={(e) => setWarrantyUntil(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'تاريخ آخر صيانة' : 'Last Maintenance Date'}
                  htmlFor="asset-last-maint"
                >
                  <input
                    id="asset-last-maint"
                    type="date"
                    value={lastMaintenanceDate}
                    onChange={(e) => setLastMaintenanceDate(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
              </div>
            )}
          </CrudSection>

          {/* Section 3: Location Hierarchy */}
          <CrudSection title={isRtl ? 'الموقع والقسم' : 'Location & Assignment'} icon={MapPin}>
            {isView && asset ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow label={isRtl ? 'القسم' : 'Department'} value={deptName} />
                <CrudDetailRow
                  label={isRtl ? 'المبنى' : 'Building'}
                  value={localize(asset.building, lang)}
                />
                <CrudDetailRow label={isRtl ? 'الطابق' : 'Floor'} value={asset.floor} mono />
                <CrudDetailRow
                  label={isRtl ? 'الغرفة / الموقع' : 'Room / Bay'}
                  value={asset.room}
                />
                {asset.notes && (
                  <CrudDetailRow
                    label={isRtl ? 'ملاحظات' : 'Notes'}
                    value={asset.notes}
                    className="md:col-span-2"
                  />
                )}
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField label={isRtl ? 'المبنى' : 'Building'} htmlFor="asset-building">
                  <select
                    id="asset-building"
                    value={buildingId}
                    onChange={(e) => {
                      setBuildingId(e.target.value);
                      setFloorId('');
                      setLocationId('');
                    }}
                    className={crudInputClass}
                  >
                    <option value="">{isRtl ? '— اختر المبنى —' : '— Select Building —'}</option>
                    {state.buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {localize(b.name, lang)} ({b.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'الطابق' : 'Floor'} htmlFor="asset-floor">
                  <select
                    id="asset-floor"
                    value={floorId}
                    onChange={(e) => {
                      setFloorId(e.target.value);
                      setLocationId('');
                    }}
                    className={crudInputClass}
                  >
                    <option value="">{isRtl ? '— اختر الطابق —' : '— Select Floor —'}</option>
                    {floorsForBuilding.map((f) => (
                      <option key={f.id} value={f.id}>
                        {localize(f.name, lang)} ({f.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'القسم' : 'Department'}
                  required
                  error={errors.departmentId}
                  htmlFor="asset-dept"
                >
                  <select
                    id="asset-dept"
                    value={departmentId}
                    onChange={(e) => {
                      setDepartmentId(e.target.value);
                      setLocationId('');
                    }}
                    className={crudInputClass}
                  >
                    <option value="">{isRtl ? '— اختر القسم —' : '— Select Department —'}</option>
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {localize(d.name, lang)} ({d.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'الغرفة المسجلة' : 'Registered Room'} htmlFor="asset-loc">
                  <select
                    id="asset-loc"
                    value={locationId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setLocationId(nextId);
                      const loc = state.locations.find((l) => l.id === nextId);
                      if (loc) setRoom(localize(loc.name, lang));
                    }}
                    className={crudInputClass}
                  >
                    <option value="">{isRtl ? '— اختياري —' : '— Optional —'}</option>
                    {roomsForSelection.map((l) => (
                      <option key={l.id} value={l.id}>
                        {localize(l.name, lang)} ({l.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'اسم الغرفة / الموقع (نص حر)' : 'Room Label'}
                  htmlFor="asset-room"
                  className="md:col-span-2"
                >
                  <input
                    id="asset-room"
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder={isRtl ? 'مثال: غرفة 204 - العناية المركزة' : 'e.g. Room 204 - ICU'}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'ملاحظات تشغيلية' : 'Operational Notes'}
                  htmlFor="asset-notes"
                  className="md:col-span-2"
                >
                  <textarea
                    id="asset-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={crudTextareaClass}
                  />
                </CrudField>
              </div>
            )}
          </CrudSection>

          {/* View mode only: Maintenance & Documents tables */}
          {isView && asset && (
            <>
              <CrudSection title={isRtl ? 'سجل الصيانة' : 'Maintenance History'} icon={Wrench}>
                {relatedMaintenance.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    {isRtl
                      ? 'لا توجد أوامر صيانة مسجلة لهذا الأصل.'
                      : 'No maintenance orders logged for this asset.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'العنوان' : 'Title'}
                          </th>
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'النوع' : 'Type'}
                          </th>
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'الموعد' : 'Scheduled'}
                          </th>
                          <th className="py-2 text-end font-medium">
                            {isRtl ? 'التكلفة' : 'Cost'}
                          </th>
                          <th className="py-2 text-start font-medium ps-3">
                            {isRtl ? 'الحالة' : 'Status'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {relatedMaintenance.map((m) => (
                          <tr key={m.id}>
                            <td className="py-2 text-[var(--foreground)] font-medium">
                              {localize(m.title, lang)}
                            </td>
                            <td className="py-2 text-[var(--muted)]">{m.type}</td>
                            <td className="py-2 font-mono text-[var(--muted)]">
                              {formatDate(m.scheduledDate, lang)}
                            </td>
                            <td className="py-2 font-mono text-end tabular-nums">
                              {formatCurrency(m.cost, lang)}
                            </td>
                            <td className="py-2 ps-3 text-[var(--muted)]">{m.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CrudSection>

              <CrudSection
                title={isRtl ? 'المستندات المرفقة' : 'Attached Documents'}
                icon={FileText}
              >
                {relatedDocs.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    {isRtl
                      ? 'لا توجد مستندات مرفقة حالياً.'
                      : 'No documents attached to this asset yet.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {relatedDocs.map((d) => (
                      <li
                        key={d.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--foreground)] truncate">
                            {d.fileName}
                          </p>
                          <p className="text-[var(--muted)] font-mono">
                            {Math.max(1, Math.round(d.sizeBytes / 1024))} KB •{' '}
                            {formatDate(d.uploadedAt, lang)}
                          </p>
                        </div>
                        <span className="text-[var(--muted)] shrink-0">
                          {localize(d.uploadedBy, lang)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CrudSection>

              <CrudSection title={isRtl ? 'تاريخ العهدة' : 'Custody History'} icon={Building2}>
                {relatedCustody.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    {isRtl
                      ? 'لا توجد سجلات عهدة لهذا الأصل.'
                      : 'No custody assignments recorded for this asset.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'المستلم' : 'Assignee'}
                          </th>
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'تاريخ التسليم' : 'Handover'}
                          </th>
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'الحالة' : 'Status'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {relatedCustody.map((c) => (
                          <tr key={c.id}>
                            <td className="py-2 text-[var(--foreground)] font-medium">
                              {localize(c.assigneeName, lang)}
                            </td>
                            <td className="py-2 font-mono text-[var(--muted)]">
                              {formatDate(c.handoverDate, lang)}
                            </td>
                            <td className="py-2 text-[var(--muted)]">{c.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CrudSection>
            </>
          )}
        </CrudPageLayout>
      </form>

      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        lang={lang}
        loading={deleting}
        recordLabel={asset ? `${asset.id} — ${localize(asset.name, lang)}` : undefined}
        description={
          isRtl
            ? 'سيتم حذف الأصل نهائياً إذا لم يكن مرتبطاً بسجلات عهدة أو إهلاك أو قيود محاسبية.'
            : 'This asset will be permanently deleted if it has no linked custody, depreciation, or journal entries.'
        }
      />
    </>
  );
}
