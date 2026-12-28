'use client';

import React, { useMemo, useState } from 'react';
import {
  Boxes,
  Info,
  Layers,
  Loader2,
  Pencil,
  Printer,
  Save,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { SupplyItem } from '@mandab/domain/legacy';
import { formatCurrency, formatDate, formatNumber, localize } from '@mandab/domain/legacy';
import { CrudMode, useMandab } from '../MandabContext';
import {
  CommandBarAction,
  ConfirmDeleteModal,
  CrudDeleteConfirmPage,
  CrudDetailRow,
  CrudField,
  CrudPageLayout,
  CrudPrintSheetPage,
  CrudSection,
  FluentCommandBar,
  crudInputClass,
} from '../ui/CrudPageLayout';
import { EmptyState, StatusTone } from '../ui/primitives';
import { LinearBarcode, QrCodeGraphic } from '../BarcodeQr';

interface SupplyCrudPageProps {
  mode: CrudMode;
  id?: string;
}

const SUPPLY_CATEGORIES: { value: SupplyItem['category']; en: string; ar: string }[] = [
  { value: 'consumables', en: 'Consumables', ar: 'مستهلكات' },
  { value: 'surgical', en: 'Surgical', ar: 'جراحية' },
  { value: 'diagnostic', en: 'Diagnostic', ar: 'تشخيصية' },
  { value: 'ppe', en: 'PPE & Safety', ar: 'وقاية وسلامة' },
  { value: 'biomedical_parts', en: 'Biomedical Parts', ar: 'قطع غيار طبية' },
];

export function SupplyCrudPage({ mode, id }: SupplyCrudPageProps) {
  const {
    state,
    lang,
    can,
    openCrudPage,
    closeCrudPage,
    setActiveNav,
    createSupplyItem,
    updateSupplyItem,
    deleteSupplyItem,
    notify,
  } = useMandab();
  const isRtl = lang === 'ar';

  const item = useMemo(
    () => (id ? state.supplies.find((s) => s.id === id) : undefined),
    [state.supplies, id],
  );

  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';

  const canManage = can('inventory:create');

  const [sku, setSku] = useState(item?.sku ?? '');
  const [nameEn, setNameEn] = useState(item?.name.en ?? '');
  const [nameAr, setNameAr] = useState(item?.name.ar ?? '');
  const [category, setCategory] = useState<SupplyItem['category']>(item?.category ?? 'consumables');
  const [unitEn, setUnitEn] = useState(item?.unit.en ?? 'Box');
  const [unitAr, setUnitAr] = useState(item?.unit.ar ?? 'علبة');
  const [minStock, setMinStock] = useState(item ? String(item.minStock) : '10');
  const [unitCost, setUnitCost] = useState(item ? String(item.unitCost) : '');
  const [batchNumber, setBatchNumber] = useState(item?.batchNumber ?? '');
  const [expiryDate, setExpiryDate] = useState(item?.expiryDate ?? '');
  const [initialWarehouseId, setInitialWarehouseId] = useState(state.warehouses[0]?.id ?? '');
  const [initialQty, setInitialQty] = useState('0');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const totalStock = useMemo(() => {
    if (!item) return 0;
    return Object.values(item.stockByWarehouse).reduce((acc, q) => acc + q, 0);
  }, [item]);

  const itemLots = useMemo(
    () => (item ? state.supplyLots.filter((l) => l.itemId === item.id) : []),
    [state.supplyLots, item],
  );

  const goBackToList = () => {
    setActiveNav('inventory');
    closeCrudPage();
  };

  if (!isCreate && !item) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: isRtl ? 'المخزون والمستلزمات' : 'Inventory', onClick: goBackToList },
          { label: id ?? (isRtl ? 'غير موجود' : 'Not Found') },
        ]}
        onBack={goBackToList}
        title={isRtl ? 'الصنف غير موجود' : 'Supply Item Not Found'}
        subtitle={id}
      >
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={Boxes}
            title={isRtl ? 'تعذر العثور على هذا الصنف' : 'Supply item not found'}
            description={
              isRtl
                ? 'قد يكون الصنف قد حُذف أو أن المعرّف غير صحيح.'
                : 'It may have been deleted or the identifier is invalid.'
            }
            actionLabel={isRtl ? 'العودة للمخزون' : 'Back to Inventory'}
            onAction={goBackToList}
          />
        </div>
      </CrudPageLayout>
    );
  }

  const validate = () => {
    const next: Record<string, string> = {};
    if (isCreate && !sku.trim()) {
      next.sku = isRtl ? 'رمز الصنف SKU مطلوب' : 'SKU code is required';
    }
    if (!nameEn.trim() && !nameAr.trim()) {
      next.nameEn = isRtl ? 'اسم الصنف مطلوب' : 'Item name is required';
    }
    const costNum = Number(unitCost);
    if (unitCost.trim() === '' || Number.isNaN(costNum) || costNum < 0) {
      next.unitCost = isRtl ? 'أدخل تكلفة صالحة' : 'Enter a valid non-negative cost';
    }
    const minNum = Number(minStock);
    if (Number.isNaN(minNum) || minNum < 0) {
      next.minStock = isRtl ? 'حد أدنى غير صالح' : 'Enter a valid non-negative threshold';
    }
    if (!batchNumber.trim()) {
      next.batchNumber = isRtl ? 'رقم التشغيلة مطلوب' : 'Batch number is required';
    }
    if (isCreate && !initialWarehouseId) {
      next.initialWarehouseId = isRtl ? 'اختر المستودع' : 'Select an initial warehouse';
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

    const payloadName = {
      en: nameEn.trim() || nameAr.trim(),
      ar: nameAr.trim() || nameEn.trim(),
    };
    const payloadUnit = {
      en: unitEn.trim() || unitAr.trim() || 'Unit',
      ar: unitAr.trim() || unitEn.trim() || 'وحدة',
    };

    setSaving(true);
    try {
      if (isCreate) {
        const res = await createSupplyItem({
          sku: sku.trim().toUpperCase(),
          name: payloadName,
          category,
          unit: payloadUnit,
          minStock: Number(minStock) || 0,
          batchNumber: batchNumber.trim(),
          expiryDate: expiryDate || undefined,
          unitCost: Number(unitCost) || 0,
          initialWarehouseId,
          initialQty: Math.max(0, Number(initialQty) || 0),
        });
        if (res.ok) {
          goBackToList();
        }
      } else if (item) {
        const res = await updateSupplyItem({
          id: item.id,
          name: payloadName,
          category,
          unit: payloadUnit,
          minStock: Number(minStock) || 0,
          batchNumber: batchNumber.trim(),
          expiryDate: expiryDate || undefined,
          unitCost: Number(unitCost) || 0,
        });
        if (res.ok) {
          openCrudPage('supply', 'view', item.id);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!item) return;
    setDeleting(true);
    try {
      const res = await deleteSupplyItem(item.id);
      if (res.ok) {
        setDeleteOpen(false);
        goBackToList();
      }
    } finally {
      setDeleting(false);
    }
  };

  const stockTone: StatusTone = !item
    ? 'neutral'
    : totalStock <= 0
      ? 'err'
      : totalStock < item.minStock
        ? 'warn'
        : 'ok';

  const stockLabel = !item
    ? undefined
    : totalStock <= 0
      ? isRtl
        ? 'نفد المخزون'
        : 'Out of Stock'
      : totalStock < item.minStock
        ? isRtl
          ? 'مخزون منخفض'
          : 'Low Stock'
        : isRtl
          ? 'متوفر'
          : 'In Stock';

  const catLabel = (cat: SupplyItem['category']) => {
    const found = SUPPLY_CATEGORIES.find((c) => c.value === cat);
    return found ? (isRtl ? found.ar : found.en) : cat;
  };

  const pageTitle = isCreate
    ? isRtl
      ? 'إضافة صنف مخزني جديد'
      : 'Create Supply Item'
    : isEdit
      ? isRtl
        ? `تعديل الصنف: ${localize(item?.name, lang)}`
        : `Edit Supply: ${localize(item?.name, lang)}`
      : localize(item?.name, lang);

  const orgName = state.organization ? localize(state.organization.legalName, lang) : 'MANDAB Pro';

  if (mode === 'delete' && item) {
    return (
      <CrudDeleteConfirmPage
        lang={lang}
        crumbs={[
          { label: isRtl ? 'المخزون والمستلزمات' : 'Inventory', onClick: goBackToList },
          { label: item.sku, onClick: () => openCrudPage('supply', 'view', item.id) },
          { label: isRtl ? 'حذف الصنف' : 'Delete' },
        ]}
        onBack={() => openCrudPage('supply', 'view', item.id)}
        onConfirm={handleConfirmDelete}
        title={isRtl ? 'حذف الصنف المخزني' : 'Delete Supply Item'}
        recordTitle={localize(item.name, lang)}
        recordCode={`${item.id} · ${item.sku}`}
        description={
          isRtl
            ? 'سيتم التحقق من عدم ارتباط هذا الصنف بحركات مخزنية أو طلبات صرف أو أوامر شراء قبل الحذف النهائي.'
            : 'The server verifies there are no linked stock movements, requisitions, purchase orders, or maintenance parts before deleting this item.'
        }
        impacts={[
          { label: isRtl ? 'الرصيد الكلي' : 'Total Stock', value: totalStock },
          { label: isRtl ? 'التشغيلات المسجلة' : 'Registered Lots', value: itemLots.length },
        ]}
        loading={deleting}
        disabled={!canManage}
      />
    );
  }

  if (mode === 'print' && item) {
    return (
      <CrudPrintSheetPage
        lang={lang}
        crumbs={[
          { label: isRtl ? 'المخزون والمستلزمات' : 'Inventory', onClick: goBackToList },
          { label: item.sku, onClick: () => openCrudPage('supply', 'view', item.id) },
          { label: isRtl ? 'طباعة البطاقة' : 'Print Sheet' },
        ]}
        onBack={() => openCrudPage('supply', 'view', item.id)}
        title={localize(item.name, lang)}
        docCode={`${item.id} · SKU: ${item.sku}`}
        orgName={orgName}
        rows={[
          { label: isRtl ? 'الرمز SKU' : 'SKU', value: item.sku, mono: true },
          { label: isRtl ? 'الفئة' : 'Category', value: catLabel(item.category) },
          { label: isRtl ? 'الاسم (إنجليزي)' : 'Name (EN)', value: item.name.en },
          { label: isRtl ? 'الاسم (عربي)' : 'Name (AR)', value: item.name.ar },
          { label: isRtl ? 'الوحدة' : 'Unit', value: localize(item.unit, lang) },
          {
            label: isRtl ? 'الرصيد الكلي' : 'Total On Hand',
            value: formatNumber(totalStock, lang),
            mono: true,
          },
          {
            label: isRtl ? 'حد إعادة الطلب' : 'Reorder Level',
            value: formatNumber(item.minStock, lang),
            mono: true,
          },
          {
            label: isRtl ? 'تكلفة الوحدة' : 'Unit Cost',
            value: formatCurrency(item.unitCost, lang),
            mono: true,
          },
          { label: isRtl ? 'رقم التشغيلة' : 'Batch Number', value: item.batchNumber, mono: true },
          {
            label: isRtl ? 'تاريخ الانتهاء' : 'Expiry Date',
            value: item.expiryDate ? formatDate(item.expiryDate, lang) : '—',
            mono: true,
          },
        ]}
      >
        <div className="pt-4 border-t border-[#e5e5e5] flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <QrCodeGraphic value={item.sku} size={96} />
            <div className="text-xs text-[#525252] space-y-1">
              <div className="font-semibold text-[#141414]">
                {isRtl ? 'ملصق تتبع المخزون' : 'Inventory SKU Tag'}
              </div>
              <div className="font-mono">{item.sku}</div>
            </div>
          </div>
          <div className="w-full sm:w-56">
            <LinearBarcode value={item.sku} height={40} />
          </div>
        </div>
      </CrudPrintSheetPage>
    );
  }

  const viewCommandActions: CommandBarAction[] =
    isView && item
      ? [
          ...(canManage
            ? [
                {
                  id: 'edit',
                  label: isRtl ? 'تعديل' : 'Edit',
                  icon: Pencil,
                  tone: 'primary' as const,
                  onClick: () => openCrudPage('supply', 'edit', item.id),
                },
              ]
            : []),
          {
            id: 'print',
            label: isRtl ? 'طباعة' : 'Print',
            icon: Printer,
            onClick: () => openCrudPage('supply', 'print', item.id),
          },
          ...(canManage
            ? [
                {
                  id: 'delete',
                  label: isRtl ? 'حذف' : 'Delete',
                  icon: Trash2,
                  tone: 'danger' as const,
                  onClick: () => openCrudPage('supply', 'delete', item.id),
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
            { label: isRtl ? 'المخزون والمستلزمات' : 'Inventory', onClick: goBackToList },
            ...(item && isEdit
              ? [{ label: item.sku, onClick: () => openCrudPage('supply', 'view', item.id) }]
              : []),
            {
              label: isCreate
                ? isRtl
                  ? 'صنف جديد'
                  : 'New Item'
                : isEdit
                  ? isRtl
                    ? 'تعديل'
                    : 'Edit'
                  : (item?.sku ?? ''),
            },
          ]}
          onBack={isEdit && item ? () => openCrudPage('supply', 'view', item.id) : goBackToList}
          backLabel={
            isEdit && item
              ? isRtl
                ? 'العودة للتفاصيل'
                : 'Back to Details'
              : isRtl
                ? 'العودة للمخزون'
                : 'Back to Inventory'
          }
          title={pageTitle}
          subtitle={item ? `${item.id} • SKU: ${item.sku}` : undefined}
          statusLabel={stockLabel}
          statusTone={stockTone}
          commandBar={
            viewCommandActions.length > 0 ? (
              <FluentCommandBar actions={viewCommandActions} />
            ) : undefined
          }
          sidebar={
            <CrudSection title={isRtl ? 'ملخص المخزون' : 'Stock Summary'} icon={Info}>
              <dl>
                <CrudDetailRow
                  label={isRtl ? 'الرمز SKU' : 'SKU'}
                  value={item?.sku ?? (sku || '—')}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الرصيد الكلي' : 'Total On Hand'}
                  value={
                    item
                      ? formatNumber(totalStock, lang)
                      : formatNumber(Number(initialQty) || 0, lang)
                  }
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'حد إعادة الطلب' : 'Reorder Level'}
                  value={formatNumber(item ? item.minStock : Number(minStock) || 0, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'تكلفة الوحدة' : 'Unit Cost'}
                  value={formatCurrency(item ? item.unitCost : Number(unitCost) || 0, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'القيمة الإجمالية' : 'Total Value'}
                  value={formatCurrency(
                    (item ? totalStock : Number(initialQty) || 0) *
                      (item ? item.unitCost : Number(unitCost) || 0),
                    lang,
                  )}
                  mono
                />
              </dl>
            </CrudSection>
          }
          footer={
            !isView ? (
              <>
                <p className="text-xs text-[var(--muted)]">
                  {!canManage
                    ? isRtl
                      ? 'لا تملك صلاحية إدارة أصناف المخزون.'
                      : 'You do not have permission to manage supply items.'
                    : isRtl
                      ? 'يتم تحديث بيانات الصنف مباشرة في قاعدة البيانات.'
                      : 'Changes are committed directly to the SQLite ledger.'}
                </p>
                <div className="flex items-center gap-2 ms-auto">
                  <button
                    type="button"
                    onClick={
                      isEdit && item ? () => openCrudPage('supply', 'view', item.id) : goBackToList
                    }
                    className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--foreground)] cursor-pointer"
                  >
                    {isRtl ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !canManage}
                    className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isCreate
                        ? isRtl
                          ? 'إضافة الصنف'
                          : 'Create Item'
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
          <CrudSection title={isRtl ? 'تفاصيل الصنف' : 'Item Details'} icon={Boxes}>
            {isView && item ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={item.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={item.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'الفئة' : 'Category'}
                  value={catLabel(item.category)}
                />
                <CrudDetailRow
                  label={isRtl ? 'وحدة القياس' : 'Unit'}
                  value={localize(item.unit, lang)}
                />
                <CrudDetailRow
                  label={isRtl ? 'رقم التشغيلة' : 'Batch Number'}
                  value={item.batchNumber}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'تاريخ الانتهاء' : 'Expiry Date'}
                  value={item.expiryDate ? formatDate(item.expiryDate, lang) : '—'}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الحد الأدنى للمخزون' : 'Min Stock Threshold'}
                  value={formatNumber(item.minStock, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'تكلفة الوحدة' : 'Unit Cost'}
                  value={formatCurrency(item.unitCost, lang)}
                  mono
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'رمز الصنف SKU' : 'SKU Code'}
                  required={isCreate}
                  error={errors.sku}
                  htmlFor="supply-sku"
                >
                  <input
                    id="supply-sku"
                    type="text"
                    disabled={isEdit}
                    value={sku}
                    onChange={(e) => {
                      setSku(e.target.value);
                      if (errors.sku) setErrors((p) => ({ ...p, sku: '' }));
                    }}
                    placeholder="SKU-MED-101"
                    className={`${crudInputClass} font-mono uppercase`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الفئة' : 'Category'} htmlFor="supply-cat">
                  <select
                    id="supply-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupplyItem['category'])}
                    className={crudInputClass}
                  >
                    {SUPPLY_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isRtl ? c.ar : c.en}
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                  htmlFor="supply-name-en"
                >
                  <input
                    id="supply-name-en"
                    type="text"
                    value={nameEn}
                    onChange={(e) => {
                      setNameEn(e.target.value);
                      if (errors.nameEn) setErrors((p) => ({ ...p, nameEn: '' }));
                    }}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  htmlFor="supply-name-ar"
                >
                  <input
                    id="supply-name-ar"
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'وحدة القياس (إنجليزي)' : 'Unit (English)'}
                  htmlFor="supply-unit-en"
                >
                  <input
                    id="supply-unit-en"
                    type="text"
                    value={unitEn}
                    onChange={(e) => setUnitEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'وحدة القياس (عربي)' : 'Unit (Arabic)'}
                  htmlFor="supply-unit-ar"
                >
                  <input
                    id="supply-unit-ar"
                    type="text"
                    dir="rtl"
                    value={unitAr}
                    onChange={(e) => setUnitAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'تكلفة الوحدة' : 'Unit Cost'}
                  required
                  error={errors.unitCost}
                  htmlFor="supply-cost"
                >
                  <input
                    id="supply-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={unitCost}
                    onChange={(e) => {
                      setUnitCost(e.target.value);
                      if (errors.unitCost) setErrors((p) => ({ ...p, unitCost: '' }));
                    }}
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الحد الأدنى للمخزون' : 'Min Stock Level'}
                  required
                  error={errors.minStock}
                  htmlFor="supply-min"
                >
                  <input
                    id="supply-min"
                    type="number"
                    min="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'رقم التشغيلة' : 'Batch Number'}
                  required
                  error={errors.batchNumber}
                  htmlFor="supply-batch"
                >
                  <input
                    id="supply-batch"
                    type="text"
                    value={batchNumber}
                    onChange={(e) => {
                      setBatchNumber(e.target.value);
                      if (errors.batchNumber) setErrors((p) => ({ ...p, batchNumber: '' }));
                    }}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'تاريخ الانتهاء' : 'Expiry Date'} htmlFor="supply-expiry">
                  <input
                    id="supply-expiry"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
              </div>
            )}
          </CrudSection>

          {isCreate && (
            <CrudSection
              title={isRtl ? 'الرصيد الافتتاحي' : 'Initial Warehouse Balance'}
              icon={Warehouse}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'المستودع' : 'Warehouse'}
                  required
                  error={errors.initialWarehouseId}
                  htmlFor="supply-wh"
                >
                  <select
                    id="supply-wh"
                    value={initialWarehouseId}
                    onChange={(e) => setInitialWarehouseId(e.target.value)}
                    className={crudInputClass}
                  >
                    <option value="">{isRtl ? '— اختر المستودع —' : '— Select Warehouse —'}</option>
                    {state.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localize(w.name, lang)} ({w.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'الكمية الافتتاحية' : 'Initial Quantity'}
                  htmlFor="supply-qty"
                >
                  <input
                    id="supply-qty"
                    type="number"
                    min="0"
                    value={initialQty}
                    onChange={(e) => setInitialQty(e.target.value)}
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </CrudField>
              </div>
            </CrudSection>
          )}

          {isView && item && (
            <>
              <CrudSection
                title={isRtl ? 'توزيع الأرصدة حسب المستودعات' : 'Stock By Warehouse'}
                icon={Warehouse}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                        <th className="py-2 text-start font-medium">
                          {isRtl ? 'المستودع' : 'Warehouse'}
                        </th>
                        <th className="py-2 text-start font-medium">{isRtl ? 'الرمز' : 'Code'}</th>
                        <th className="py-2 text-end font-medium">
                          {isRtl ? 'الكمية' : 'Quantity'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {state.warehouses.map((w) => (
                        <tr key={w.id}>
                          <td className="py-2 font-medium text-[var(--foreground)]">
                            {localize(w.name, lang)}
                          </td>
                          <td className="py-2 font-mono text-[var(--muted)]">{w.code}</td>
                          <td className="py-2 font-mono text-end tabular-nums">
                            {formatNumber(item.stockByWarehouse[w.id] ?? 0, lang)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CrudSection>

              <CrudSection
                title={isRtl ? 'التشغيلات المسجلة (Lots)' : 'Registered Lots'}
                icon={Layers}
              >
                {itemLots.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    {isRtl
                      ? 'لا توجد تشغيلات فرعية مسجلة.'
                      : 'No separate lots registered for this item.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'التشغيلة' : 'Batch'}
                          </th>
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'المستودع' : 'Warehouse'}
                          </th>
                          <th className="py-2 text-start font-medium">
                            {isRtl ? 'الانتهاء' : 'Expiry'}
                          </th>
                          <th className="py-2 text-end font-medium">{isRtl ? 'الكمية' : 'Qty'}</th>
                          <th className="py-2 text-start font-medium ps-3">
                            {isRtl ? 'الحالة' : 'State'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {itemLots.map((lot) => {
                          const wh = state.warehouses.find((w) => w.id === lot.warehouseId);
                          return (
                            <tr key={lot.id}>
                              <td className="py-2 font-mono">{lot.batchNumber}</td>
                              <td className="py-2 text-[var(--muted)]">
                                {wh ? localize(wh.name, lang) : lot.warehouseId}
                              </td>
                              <td className="py-2 font-mono text-[var(--muted)]">
                                {lot.expiryDate ? formatDate(lot.expiryDate, lang) : '—'}
                              </td>
                              <td className="py-2 font-mono text-end tabular-nums">
                                {formatNumber(lot.quantity, lang)}
                              </td>
                              <td className="py-2 ps-3">
                                {lot.quarantined
                                  ? isRtl
                                    ? 'محجور'
                                    : 'Quarantined'
                                  : isRtl
                                    ? 'متاح'
                                    : 'Available'}
                              </td>
                            </tr>
                          );
                        })}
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
        recordLabel={item ? `${item.sku} — ${localize(item.name, lang)}` : undefined}
        description={
          isRtl
            ? 'سيتم حذف الصنف نهائياً إذا لم يكن مرتبطاً بحركات مخزنية أو طلبات صرف أو أوامر شراء.'
            : 'This supply item will be deleted if it is not referenced by stock movements, requisitions, purchase orders, or maintenance parts.'
        }
      />
    </>
  );
}
