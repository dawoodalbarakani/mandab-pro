'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Briefcase,
  Building2,
  FolderTree,
  GitBranch,
  Info,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Power,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { formatDate, formatNumber, localize } from '@mandab/domain/legacy';
import { CrudEntity, CrudMode, EnterpriseTabId, useMandab } from '../MandabContext';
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
} from '../ui/CrudPageLayout';
import { EmptyState, StatusTone } from '../ui/primitives';

export type EnterpriseCrudEntity = Exclude<
  CrudEntity,
  'asset' | 'supply' | 'audit_session' | 'custody'
>;

interface EnterpriseCrudPageProps {
  entity: EnterpriseCrudEntity;
  mode: CrudMode;
  id?: string;
}

const ENTITY_TO_TAB: Record<EnterpriseCrudEntity, EnterpriseTabId> = {
  organization: 'organization',
  branch: 'branches',
  cost_center: 'branches',
  exchange_rate: 'currencies',
  category: 'classification',
  person: 'people',
  company: 'people',
  journal_entry: 'books',
};

export function EnterpriseCrudPage({ entity, mode, id }: EnterpriseCrudPageProps) {
  const ctx = useMandab();
  const { state, lang, can, openCrudPage, setActiveNav, setFocusedEnterpriseTab, closeCrudPage } =
    ctx;
  const isRtl = lang === 'ar';
  const [busy, setBusy] = useState(false);

  const returnToTab = () => {
    setActiveNav('enterprise');
    setFocusedEnterpriseTab(ENTITY_TO_TAB[entity]);
    closeCrudPage();
  };

  const orgName = state.organization ? localize(state.organization.legalName, lang) : 'MANDAB Pro';

  // Dedicated full-page DELETE / DISABLE / PRINT handlers for all Enterprise entities
  if (mode === 'delete' && id) {
    const goBack = () => openCrudPage(entity, 'view', id);
    if (entity === 'branch') {
      const b = state.branches.find((x) => x.id === id);
      if (b) {
        return (
          <CrudDeleteConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الفروع' : 'Branches', onClick: returnToTab },
              { label: b.branchCode, onClick: goBack },
              { label: isRtl ? 'حذف' : 'Delete' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.deleteBranch(b.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'حذف الفرع' : 'Delete Branch'}
            recordTitle={localize(b.name, lang)}
            recordCode={b.branchCode}
            description={
              isRtl
                ? 'لا يمكن حذف فرع مرتبط بمراكز تكلفة أو موظفين أو قيود محاسبية.'
                : 'Branches linked to cost centers, people, or journal lines cannot be removed.'
            }
            impacts={[
              {
                label: isRtl ? 'مراكز التكلفة' : 'Cost Centers',
                value: state.costCenters.filter((c) => c.branchId === b.id).length,
              },
            ]}
            loading={busy}
            disabled={b.isHeadquarters || !(can('enterprise:manage') || can('admin:manage'))}
          />
        );
      }
    }
    if (entity === 'cost_center') {
      const cc = state.costCenters.find((x) => x.id === id);
      if (cc) {
        return (
          <CrudDeleteConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'مراكز التكلفة' : 'Cost Centers', onClick: returnToTab },
              { label: cc.code, onClick: goBack },
              { label: isRtl ? 'حذف' : 'Delete' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.deleteCostCenter(cc.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'حذف مركز التكلفة' : 'Delete Cost Center'}
            recordTitle={localize(cc.name, lang)}
            recordCode={cc.code}
            description={
              isRtl
                ? 'سيتم حذف مركز التكلفة نهائياً من قاعدة البيانات.'
                : 'This cost center will be permanently removed.'
            }
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
    if (entity === 'exchange_rate') {
      const xr = state.exchangeRates.find((x) => x.id === id);
      if (xr) {
        return (
          <CrudDeleteConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'أسعار الصرف' : 'FX Rates', onClick: returnToTab },
              { label: `${xr.fromCurrency}/${xr.toCurrency}`, onClick: goBack },
              { label: isRtl ? 'حذف' : 'Delete' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.deleteExchangeRate(xr.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'حذف سعر الصرف' : 'Delete Exchange Rate'}
            recordTitle={`${xr.fromCurrency} → ${xr.toCurrency}`}
            recordCode={`${formatNumber(xr.rate, lang)} · ${xr.rateDate}`}
            description={
              isRtl
                ? 'سيتم حذف سعر الصرف المحدد من السجل.'
                : 'This exchange rate record will be permanently deleted.'
            }
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
    if (entity === 'category') {
      const cat = state.assetCategories.find((x) => x.id === id);
      if (cat) {
        return (
          <CrudDeleteConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'فئات الأصول' : 'Categories', onClick: returnToTab },
              { label: cat.code, onClick: goBack },
              { label: isRtl ? 'حذف' : 'Delete' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.deleteCategory(cat.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'حذف فئة الأصول' : 'Delete Asset Category'}
            recordTitle={localize(cat.name, lang)}
            recordCode={cat.code}
            description={
              isRtl
                ? 'لا يمكن حذف فئة تحتوي على فئات فرعية أو أصناف مرتبطة.'
                : 'Categories with child categories or linked classes cannot be deleted.'
            }
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
    if (entity === 'person') {
      const p = state.people.find((x) => x.id === id);
      if (p) {
        return (
          <CrudDeleteConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الموظفون' : 'People', onClick: returnToTab },
              { label: p.employeeCode, onClick: goBack },
              { label: isRtl ? 'حذف' : 'Delete' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.deletePerson(p.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'حذف سجل الموظف' : 'Delete Person'}
            recordTitle={localize(p.name, lang)}
            recordCode={p.employeeCode}
            description={
              isRtl
                ? 'سيتم حذف هذا الموظف نهائياً من دليل المؤسسة.'
                : 'This person record will be removed from the enterprise directory.'
            }
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
    if (entity === 'company') {
      const c = state.companies.find((x) => x.id === id);
      if (c) {
        return (
          <CrudDeleteConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الموردون' : 'Vendors', onClick: returnToTab },
              { label: c.code, onClick: goBack },
              { label: isRtl ? 'حذف' : 'Delete' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.deleteCompany(c.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'حذف المورد / الشركة' : 'Delete Vendor / Company'}
            recordTitle={localize(c.name, lang)}
            recordCode={c.code}
            description={
              isRtl
                ? 'سيتم حذف المورد نهائياً من قاعدة البيانات.'
                : 'This vendor record will be permanently removed.'
            }
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
  }

  if (mode === 'disable' && id) {
    const goBack = () => openCrudPage(entity, 'view', id);
    if (entity === 'branch') {
      const b = state.branches.find((x) => x.id === id);
      if (b) {
        const isInactive = b.status === 'inactive';
        return (
          <CrudDisableConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الفروع' : 'Branches', onClick: returnToTab },
              { label: b.branchCode, onClick: goBack },
              { label: isInactive ? (isRtl ? 'تفعيل' : 'Enable') : isRtl ? 'تعطيل' : 'Disable' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.updateBranch({
                  id: b.id,
                  branchCode: b.branchCode,
                  name: b.name,
                  address: b.address,
                  countryCode: b.countryCode,
                  cityId: b.cityId,
                  isHeadquarters: b.isHeadquarters,
                  status: isInactive ? 'active' : 'inactive',
                });
                if (res.ok) goBack();
              } finally {
                setBusy(false);
              }
            }}
            title={
              isInactive
                ? isRtl
                  ? 'تفعيل الفرع'
                  : 'Enable Branch'
                : isRtl
                  ? 'تعطيل الفرع'
                  : 'Disable Branch'
            }
            recordTitle={localize(b.name, lang)}
            recordCode={b.branchCode}
            currentStatusLabel={b.status}
            nextStatusLabel={isInactive ? 'active' : 'inactive'}
            description={
              isRtl
                ? 'سيتم تغيير حالة الفرع مع الحفاظ على جميع السجلات التاريخية.'
                : 'Changes branch operational status while preserving historical records.'
            }
            isActivating={isInactive}
            loading={busy}
            disabled={!(can('enterprise:manage') || can('admin:manage'))}
          />
        );
      }
    }
    if (entity === 'person') {
      const p = state.people.find((x) => x.id === id);
      if (p) {
        const isInactive = p.status === 'inactive';
        return (
          <CrudDisableConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الموظفون' : 'People', onClick: returnToTab },
              { label: p.employeeCode, onClick: goBack },
              { label: isInactive ? (isRtl ? 'تفعيل' : 'Enable') : isRtl ? 'تعطيل' : 'Disable' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.updatePerson({
                  id: p.id,
                  employeeCode: p.employeeCode,
                  name: p.name,
                  title: p.title,
                  email: p.email,
                  phone: p.phone,
                  branchId: p.branchId,
                  departmentId: p.departmentId,
                  status: isInactive ? 'active' : 'inactive',
                });
                if (res.ok) goBack();
              } finally {
                setBusy(false);
              }
            }}
            title={
              isInactive
                ? isRtl
                  ? 'تفعيل الموظف'
                  : 'Enable Person'
                : isRtl
                  ? 'تعطيل الموظف'
                  : 'Disable Person'
            }
            recordTitle={localize(p.name, lang)}
            recordCode={p.employeeCode}
            currentStatusLabel={p.status}
            nextStatusLabel={isInactive ? 'active' : 'inactive'}
            description={
              isRtl
                ? 'سيتم تحديث حالة الموظف مع بقاء سجل العهد التاريخي محفوظاً.'
                : 'Updates employee status while keeping historical custody logs intact.'
            }
            isActivating={isInactive}
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
    if (entity === 'company') {
      const c = state.companies.find((x) => x.id === id);
      if (c) {
        const isInactive = c.status === 'inactive';
        return (
          <CrudDisableConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الموردون' : 'Vendors', onClick: returnToTab },
              { label: c.code, onClick: goBack },
              { label: isInactive ? (isRtl ? 'تفعيل' : 'Enable') : isRtl ? 'تعطيل' : 'Disable' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.updateCompany({
                  id: c.id,
                  code: c.code,
                  name: c.name,
                  taxReference: c.taxReference,
                  contactPerson: c.contactPerson,
                  phone: c.phone,
                  email: c.email,
                  city: c.city,
                  countryCode: c.countryCode,
                  status: isInactive ? 'active' : 'inactive',
                });
                if (res.ok) goBack();
              } finally {
                setBusy(false);
              }
            }}
            title={
              isInactive
                ? isRtl
                  ? 'تفعيل المورد'
                  : 'Enable Vendor'
                : isRtl
                  ? 'تعطيل المورد'
                  : 'Disable Vendor'
            }
            recordTitle={localize(c.name, lang)}
            recordCode={c.code}
            currentStatusLabel={c.status}
            nextStatusLabel={isInactive ? 'active' : 'inactive'}
            description={
              isRtl
                ? 'سيتم تحديث حالة المورد دون حذف تعاملاته السابقة.'
                : 'Updates vendor status without deleting historical transactions.'
            }
            isActivating={isInactive}
            loading={busy}
            disabled={!can('enterprise:manage')}
          />
        );
      }
    }
    if (entity === 'journal_entry') {
      const je = state.journalEntries.find((x) => x.id === id);
      if (je) {
        return (
          <CrudDisableConfirmPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'دفتر اليومية' : 'Journal Entries', onClick: returnToTab },
              { label: je.entryNumber, onClick: goBack },
              { label: isRtl ? 'عكس القيد' : 'Reverse' },
            ]}
            onBack={goBack}
            onConfirm={async () => {
              setBusy(true);
              try {
                const res = await ctx.reverseJournalEntry(je.id);
                if (res.ok) returnToTab();
              } finally {
                setBusy(false);
              }
            }}
            title={isRtl ? 'عكس القيد المحاسبي' : 'Reverse Journal Entry'}
            recordTitle={localize(je.description, lang)}
            recordCode={je.entryNumber}
            currentStatusLabel={je.status}
            nextStatusLabel="reversed"
            confirmLabel={isRtl ? 'تأكيد عكس القيد' : 'Reverse Entry'}
            description={
              isRtl
                ? 'سيتم إنشاء قيد عكسي مقابل (REV) تلقائياً مع حفظ القيد الأصلي في السجل التاريخي.'
                : 'A balanced offsetting REV entry will be posted automatically while preserving the original entry.'
            }
            loading={busy}
            disabled={!can('enterprise:manage') || je.status !== 'posted'}
          />
        );
      }
    }
  }

  if (mode === 'print' && entity === 'organization') {
    const org = state.organization;
    if (org) {
      return (
        <CrudPrintSheetPage
          lang={lang}
          crumbs={[
            { label: isRtl ? 'المنظمة' : 'Organization', onClick: returnToTab },
            { label: isRtl ? 'طباعة' : 'Print' },
          ]}
          onBack={returnToTab}
          title={localize(org.legalName, lang)}
          docCode={org.registrationRef}
          orgName={orgName}
          rows={[
            {
              label: isRtl ? 'الاسم القانوني (إنجليزي)' : 'Legal Name (EN)',
              value: org.legalName.en,
            },
            { label: isRtl ? 'الاسم القانوني (عربي)' : 'Legal Name (AR)', value: org.legalName.ar },
            {
              label: isRtl ? 'رقم السجل التجاري' : 'Commercial Registration',
              value: org.registrationRef,
              mono: true,
            },
            {
              label: isRtl ? 'الرقم الضريبي' : 'Tax Reference Number',
              value: org.taxNumber,
              mono: true,
            },
            {
              label: isRtl ? 'العملة الوظيفية' : 'Functional Currency',
              value: org.functionalCurrencyCode,
              mono: true,
            },
            {
              label: isRtl ? 'بداية السنة المالية' : 'Fiscal Year Start',
              value: org.fiscalYearStart,
              mono: true,
            },
            { label: isRtl ? 'المنطقة الزمنية' : 'Timezone', value: org.timezone, mono: true },
            {
              label: isRtl ? 'عدد الفروع' : 'Total Branches',
              value: formatNumber(state.branches.length, lang),
              mono: true,
            },
            {
              label: isRtl ? 'عدد مراكز التكلفة' : 'Total Cost Centers',
              value: formatNumber(state.costCenters.length, lang),
              mono: true,
            },
          ]}
        />
      );
    }
  }

  if (mode === 'print' && id) {
    const goBack = () => openCrudPage(entity, 'view', id);
    if (entity === 'branch') {
      const b = state.branches.find((x) => x.id === id);
      if (b) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الفروع' : 'Branches', onClick: returnToTab },
              { label: b.branchCode, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={localize(b.name, lang)}
            docCode={b.branchCode}
            orgName={orgName}
            rows={[
              { label: isRtl ? 'رمز الفرع' : 'Branch Code', value: b.branchCode, mono: true },
              { label: isRtl ? 'الحالة' : 'Status', value: b.status },
              { label: isRtl ? 'الاسم (إنجليزي)' : 'Name (EN)', value: b.name.en },
              { label: isRtl ? 'الاسم (عربي)' : 'Name (AR)', value: b.name.ar },
              { label: isRtl ? 'الدولة' : 'Country', value: b.countryCode, mono: true },
              {
                label: isRtl ? 'المقر الرئيسي' : 'Headquarters',
                value: b.isHeadquarters ? (isRtl ? 'نعم' : 'Yes') : isRtl ? 'لا' : 'No',
              },
              { label: isRtl ? 'العنوان' : 'Address', value: localize(b.address, lang) },
              {
                label: isRtl ? 'تاريخ الإنشاء' : 'Created',
                value: formatDate(b.createdAt, lang),
                mono: true,
              },
            ]}
          />
        );
      }
    }
    if (entity === 'cost_center') {
      const cc = state.costCenters.find((x) => x.id === id);
      if (cc) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'مراكز التكلفة' : 'Cost Centers', onClick: returnToTab },
              { label: cc.code, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={localize(cc.name, lang)}
            docCode={cc.code}
            orgName={orgName}
            rows={[
              { label: isRtl ? 'الرمز' : 'Code', value: cc.code, mono: true },
              {
                label: isRtl ? 'الفرع' : 'Branch',
                value: localize(state.branches.find((b) => b.id === cc.branchId)?.name, lang),
              },
              { label: isRtl ? 'الاسم (إنجليزي)' : 'Name (EN)', value: cc.name.en },
              { label: isRtl ? 'الاسم (عربي)' : 'Name (AR)', value: cc.name.ar },
              { label: isRtl ? 'المسؤول' : 'Manager', value: cc.managerName || '—' },
            ]}
          />
        );
      }
    }
    if (entity === 'exchange_rate') {
      const xr = state.exchangeRates.find((x) => x.id === id);
      if (xr) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'أسعار الصرف' : 'FX Rates', onClick: returnToTab },
              { label: `${xr.fromCurrency}/${xr.toCurrency}`, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={`${xr.fromCurrency} → ${xr.toCurrency}`}
            docCode={xr.rateDate}
            orgName={orgName}
            rows={[
              { label: isRtl ? 'من عملة' : 'From', value: xr.fromCurrency, mono: true },
              { label: isRtl ? 'إلى عملة' : 'To', value: xr.toCurrency, mono: true },
              { label: isRtl ? 'السعر' : 'Rate', value: formatNumber(xr.rate, lang), mono: true },
              {
                label: isRtl ? 'التاريخ' : 'Date',
                value: formatDate(xr.rateDate, lang),
                mono: true,
              },
              { label: isRtl ? 'المصدر' : 'Source', value: xr.source },
              { label: isRtl ? 'الحالة' : 'Status', value: xr.approvalStatus },
            ]}
          />
        );
      }
    }
    if (entity === 'category') {
      const cat = state.assetCategories.find((x) => x.id === id);
      if (cat) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'فئات الأصول' : 'Categories', onClick: returnToTab },
              { label: cat.code, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={localize(cat.name, lang)}
            docCode={cat.code}
            orgName={orgName}
            rows={[
              { label: isRtl ? 'الرمز' : 'Code', value: cat.code, mono: true },
              {
                label: isRtl ? 'العمر الافتراضي' : 'Useful Life',
                value: `${cat.usefulLifeYears}y`,
                mono: true,
              },
              { label: isRtl ? 'الاسم (إنجليزي)' : 'Name (EN)', value: cat.name.en },
              { label: isRtl ? 'الاسم (عربي)' : 'Name (AR)', value: cat.name.ar },
              { label: isRtl ? 'طريقة الإهلاك' : 'Method', value: cat.depreciationMethod },
            ]}
          />
        );
      }
    }
    if (entity === 'person') {
      const p = state.people.find((x) => x.id === id);
      if (p) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الموظفون' : 'People', onClick: returnToTab },
              { label: p.employeeCode, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={localize(p.name, lang)}
            docCode={p.employeeCode}
            orgName={orgName}
            rows={[
              {
                label: isRtl ? 'الرقم الوظيفي' : 'Employee Code',
                value: p.employeeCode,
                mono: true,
              },
              { label: isRtl ? 'الحالة' : 'Status', value: p.status },
              { label: isRtl ? 'الاسم' : 'Name', value: localize(p.name, lang) },
              { label: isRtl ? 'المسمى الوظيفي' : 'Title', value: localize(p.title, lang) },
              {
                label: isRtl ? 'الفرع' : 'Branch',
                value: localize(state.branches.find((b) => b.id === p.branchId)?.name, lang),
              },
              {
                label: isRtl ? 'القسم' : 'Department',
                value: localize(state.departments.find((d) => d.id === p.departmentId)?.name, lang),
              },
              { label: isRtl ? 'البريد الإلكتروني' : 'Email', value: p.email || '—', mono: true },
              { label: isRtl ? 'الهاتف' : 'Phone', value: p.phone || '—', mono: true },
            ]}
          />
        );
      }
    }
    if (entity === 'company') {
      const c = state.companies.find((x) => x.id === id);
      if (c) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'الموردون' : 'Vendors', onClick: returnToTab },
              { label: c.code, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={localize(c.name, lang)}
            docCode={`${c.code} · ${c.taxReference}`}
            orgName={orgName}
            rows={[
              { label: isRtl ? 'الرمز' : 'Code', value: c.code, mono: true },
              {
                label: isRtl ? 'الرقم الضريبي' : 'Tax Reference',
                value: c.taxReference,
                mono: true,
              },
              { label: isRtl ? 'الاسم' : 'Name', value: localize(c.name, lang) },
              { label: isRtl ? 'المسؤول' : 'Contact Person', value: c.contactPerson || '—' },
              { label: isRtl ? 'الهاتف' : 'Phone', value: c.phone || '—', mono: true },
              { label: isRtl ? 'البريد الإلكتروني' : 'Email', value: c.email || '—', mono: true },
              {
                label: isRtl ? 'المدينة / الدولة' : 'City / Country',
                value: `${localize(c.city, lang)} (${c.countryCode})`,
              },
              { label: isRtl ? 'الحالة' : 'Status', value: c.status },
            ]}
          />
        );
      }
    }
    if (entity === 'journal_entry') {
      const je = state.journalEntries.find((x) => x.id === id);
      if (je) {
        return (
          <CrudPrintSheetPage
            lang={lang}
            crumbs={[
              { label: isRtl ? 'دفتر اليومية' : 'Journal Entries', onClick: returnToTab },
              { label: je.entryNumber, onClick: goBack },
              { label: isRtl ? 'طباعة' : 'Print' },
            ]}
            onBack={goBack}
            title={je.entryNumber}
            docCode={je.accountingDate}
            orgName={orgName}
            rows={[
              { label: isRtl ? 'رقم القيد' : 'Entry Number', value: je.entryNumber, mono: true },
              {
                label: isRtl ? 'التاريخ' : 'Accounting Date',
                value: formatDate(je.accountingDate, lang),
                mono: true,
              },
              {
                label: isRtl ? 'الدفتر' : 'Book',
                value: localize(state.accountingBooks.find((b) => b.id === je.bookId)?.name, lang),
              },
              { label: isRtl ? 'الحالة' : 'Status', value: je.status },
              {
                label: isRtl ? 'إجمالي المدين' : 'Total Debit',
                value: formatNumber(je.totalDebit, lang),
                mono: true,
              },
              {
                label: isRtl ? 'إجمالي الدائن' : 'Total Credit',
                value: formatNumber(je.totalCredit, lang),
                mono: true,
              },
              { label: isRtl ? 'البيان' : 'Description', value: localize(je.description, lang) },
            ]}
          >
            <div className="pt-4 border-t border-[#d1d1d1]">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-[#141414]">
                    <th className="py-2 text-start font-semibold">
                      {isRtl ? 'الحساب' : 'Account'}
                    </th>
                    <th className="py-2 text-end font-semibold">{isRtl ? 'مدين' : 'Debit'}</th>
                    <th className="py-2 text-end font-semibold">{isRtl ? 'دائن' : 'Credit'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e5e5]">
                  {(je.lines ?? []).map((l) => {
                    const acc = state.chartOfAccounts.find((a) => a.id === l.accountId);
                    return (
                      <tr key={l.id}>
                        <td className="py-2">
                          {acc ? `${acc.code} — ${localize(acc.name, lang)}` : l.accountId}
                        </td>
                        <td className="py-2 text-end font-mono tabular-nums">
                          {l.debit > 0 ? formatNumber(l.debit, lang) : '—'}
                        </td>
                        <td className="py-2 text-end font-mono tabular-nums">
                          {l.credit > 0 ? formatNumber(l.credit, lang) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CrudPrintSheetPage>
        );
      }
    }
  }

  switch (entity) {
    case 'organization':
      return <OrganizationCrudPage onBack={returnToTab} />;
    case 'branch':
      return <BranchCrudPage mode={mode} id={id} onBack={returnToTab} />;
    case 'cost_center':
      return <CostCenterCrudPage mode={mode} id={id} onBack={returnToTab} />;
    case 'exchange_rate':
      return <ExchangeRateCrudPage mode={mode} id={id} onBack={returnToTab} />;
    case 'category':
      return <CategoryCrudPage mode={mode} id={id} onBack={returnToTab} />;
    case 'person':
      return <PersonCrudPage mode={mode} id={id} onBack={returnToTab} />;
    case 'company':
      return <CompanyCrudPage mode={mode} id={id} onBack={returnToTab} />;
    case 'journal_entry':
      return <JournalEntryCrudPage mode={mode} id={id} onBack={returnToTab} />;
  }
}

/* ============================================================================
 * 1. Organization Edit Page
 * ============================================================================ */
function OrganizationCrudPage({ onBack }: { onBack: () => void }) {
  const { state, lang, can, updateOrganization, notify } = useMandab();
  const isRtl = lang === 'ar';
  const org = state.organization;
  const canManage = can('enterprise:manage');

  const [legalNameEn, setLegalNameEn] = useState(org?.legalName.en ?? '');
  const [legalNameAr, setLegalNameAr] = useState(org?.legalName.ar ?? '');
  const [registrationRef, setRegistrationRef] = useState(org?.registrationRef ?? '');
  const [taxNumber, setTaxNumber] = useState(org?.taxNumber ?? '');
  const [fiscalYearStart, setFiscalYearStart] = useState(org?.fiscalYearStart ?? '01-01');
  const [timezone, setTimezone] = useState(org?.timezone ?? 'Asia/Aden');
  const [cityEn, setCityEn] = useState(org?.city.en ?? '');
  const [cityAr, setCityAr] = useState(org?.city.ar ?? '');
  const [status, setStatus] = useState<'active' | 'suspended'>(org?.status ?? 'active');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!legalNameEn.trim() && !legalNameAr.trim()) {
      next.legalNameEn = isRtl ? 'الاسم القانوني مطلوب' : 'Legal name is required';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح الحقول المطلوبة' : 'Please fix required fields', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await updateOrganization({
        legalName: {
          en: legalNameEn.trim() || legalNameAr.trim(),
          ar: legalNameAr.trim() || legalNameEn.trim(),
        },
        registrationRef: registrationRef.trim(),
        taxNumber: taxNumber.trim(),
        fiscalYearStart: fiscalYearStart.trim() || '01-01',
        timezone,
        city: { en: cityEn.trim() || cityAr.trim(), ar: cityAr.trim() || cityEn.trim() },
        status,
      });
      if (res.ok) onBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave}>
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: isRtl ? 'المؤسسة والبيانات الرئيسية' : 'Enterprise', onClick: onBack },
          { label: isRtl ? 'تعديل المنظمة' : 'Edit Organization' },
        ]}
        onBack={onBack}
        title={isRtl ? 'تعديل ملف المنظمة القانونية' : 'Edit Legal Entity Profile'}
        subtitle={org ? `${org.code} • ${org.functionalCurrencyCode}` : undefined}
        statusLabel={
          status === 'active' ? (isRtl ? 'نشط' : 'Active') : isRtl ? 'معلق' : 'Suspended'
        }
        statusTone={status === 'active' ? 'ok' : 'warn'}
        sidebar={
          <CrudSection title={isRtl ? 'معلومات ثابتة' : 'Core Entity Info'} icon={Info}>
            <dl>
              <CrudDetailRow label={isRtl ? 'الرمز' : 'Code'} value={org?.code ?? '—'} mono />
              <CrudDetailRow
                label={isRtl ? 'العملة الوظيفية' : 'Functional Currency'}
                value={org?.functionalCurrencyCode ?? 'YER'}
                mono
              />
              <CrudDetailRow
                label={isRtl ? 'الدولة' : 'Country'}
                value={org?.countryCode ?? 'YE'}
                mono
              />
            </dl>
          </CrudSection>
        }
        footer={
          <>
            <p className="text-xs text-[var(--muted)]">
              {canManage
                ? isRtl
                  ? 'تؤثر هذه الإعدادات على تقارير المؤسسة كاملة.'
                  : 'These settings represent the single legal entity across all branches.'
                : isRtl
                  ? 'لا تملك صلاحية تعديل بيانات المؤسسة.'
                  : 'You do not have permission to edit organization settings.'}
            </p>
            <div className="flex items-center gap-2 ms-auto">
              <button
                type="button"
                onClick={onBack}
                className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium cursor-pointer"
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
                <span>{isRtl ? 'حفظ التعديلات' : 'Save Organization'}</span>
              </button>
            </div>
          </>
        }
      >
        <CrudSection
          title={isRtl ? 'الهوية القانونية والضريبية' : 'Legal & Tax Identity'}
          icon={Building2}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CrudField
              label={isRtl ? 'الاسم القانوني (إنجليزي)' : 'Legal Name (English)'}
              required
              error={errors.legalNameEn}
            >
              <input
                type="text"
                value={legalNameEn}
                onChange={(e) => setLegalNameEn(e.target.value)}
                className={crudInputClass}
              />
            </CrudField>
            <CrudField label={isRtl ? 'الاسم القانوني (عربي)' : 'Legal Name (Arabic)'}>
              <input
                type="text"
                dir="rtl"
                value={legalNameAr}
                onChange={(e) => setLegalNameAr(e.target.value)}
                className={crudInputClass}
              />
            </CrudField>
            <CrudField label={isRtl ? 'السجل التجاري' : 'Commercial Registration Ref'}>
              <input
                type="text"
                value={registrationRef}
                onChange={(e) => setRegistrationRef(e.target.value)}
                className={`${crudInputClass} font-mono`}
              />
            </CrudField>
            <CrudField label={isRtl ? 'الرقم الضريبي' : 'Tax Identification Number'}>
              <input
                type="text"
                value={taxNumber}
                onChange={(e) => setTaxNumber(e.target.value)}
                className={`${crudInputClass} font-mono`}
              />
            </CrudField>
            <CrudField label={isRtl ? 'بداية السنة المالية (MM-DD)' : 'Fiscal Year Start (MM-DD)'}>
              <input
                type="text"
                value={fiscalYearStart}
                onChange={(e) => setFiscalYearStart(e.target.value)}
                placeholder="01-01"
                className={`${crudInputClass} font-mono`}
              />
            </CrudField>
            <CrudField label={isRtl ? 'المنطقة الزمنية' : 'Timezone'}>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className={crudInputClass}
              >
                {state.timezones.map((tz) => (
                  <option key={tz.code} value={tz.code}>
                    {tz.code} ({tz.offsetStr})
                  </option>
                ))}
              </select>
            </CrudField>
            <CrudField label={isRtl ? 'المدينة (إنجليزي)' : 'City (English)'}>
              <input
                type="text"
                value={cityEn}
                onChange={(e) => setCityEn(e.target.value)}
                className={crudInputClass}
              />
            </CrudField>
            <CrudField label={isRtl ? 'المدينة (عربي)' : 'City (Arabic)'}>
              <input
                type="text"
                dir="rtl"
                value={cityAr}
                onChange={(e) => setCityAr(e.target.value)}
                className={crudInputClass}
              />
            </CrudField>
            <CrudField label={isRtl ? 'الحالة' : 'Status'}>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'suspended')}
                className={crudInputClass}
              >
                <option value="active">{isRtl ? 'نشط' : 'Active'}</option>
                <option value="suspended">{isRtl ? 'معلق' : 'Suspended'}</option>
              </select>
            </CrudField>
          </div>
        </CrudSection>
      </CrudPageLayout>
    </form>
  );
}

/* ============================================================================
 * 2. Branch Full CRUD Page
 * ============================================================================ */
function BranchCrudPage({ mode, id, onBack }: { mode: CrudMode; id?: string; onBack: () => void }) {
  const { state, lang, can, openCrudPage, createBranch, updateBranch, deleteBranch, notify } =
    useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';
  const canManage = can('enterprise:manage') || can('admin:manage');

  const branch = useMemo(
    () => (id ? state.branches.find((b) => b.id === id) : undefined),
    [state.branches, id],
  );
  const linkedCostCenters = useMemo(
    () => (branch ? state.costCenters.filter((cc) => cc.branchId === branch.id) : []),
    [state.costCenters, branch],
  );

  const [branchCode, setBranchCode] = useState(branch?.branchCode ?? '');
  const [nameEn, setNameEn] = useState(branch?.name.en ?? '');
  const [nameAr, setNameAr] = useState(branch?.name.ar ?? '');
  const [addressEn, setAddressEn] = useState(branch?.address.en ?? '');
  const [addressAr, setAddressAr] = useState(branch?.address.ar ?? '');
  const [countryCode, setCountryCode] = useState(branch?.countryCode ?? 'YE');
  const [cityId, setCityId] = useState(branch?.cityId ?? state.cities[0]?.id ?? '');
  const [isHeadquarters, setIsHeadquarters] = useState(branch?.isHeadquarters ?? false);
  const [status, setStatus] = useState<'active' | 'inactive'>(branch?.status ?? 'active');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isCreate && !branch) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'الفروع' : 'Branches', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'الفرع غير موجود' : 'Branch Not Found'}
      >
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={GitBranch}
            title={isRtl ? 'الفرع غير موجود' : 'Branch not found'}
            actionLabel={isRtl ? 'رجوع' : 'Back'}
            onAction={onBack}
          />
        </div>
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!branchCode.trim()) next.branchCode = isRtl ? 'رمز الفرع مطلوب' : 'Branch code is required';
    if (!nameEn.trim() && !nameAr.trim())
      next.nameEn = isRtl ? 'اسم الفرع مطلوب' : 'Branch name is required';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح الحقول المطلوبة' : 'Please fix required fields', 'error');
      return;
    }

    setSaving(true);
    try {
      const payloadName = {
        en: nameEn.trim() || nameAr.trim(),
        ar: nameAr.trim() || nameEn.trim(),
      };
      const payloadAddress = {
        en: addressEn.trim() || addressAr.trim(),
        ar: addressAr.trim() || addressEn.trim(),
      };
      if (isCreate) {
        const res = await createBranch({
          branchCode: branchCode.trim().toUpperCase(),
          name: payloadName,
          address: payloadAddress,
          countryCode,
          cityId: cityId || undefined,
          isHeadquarters,
        });
        if (res.ok) onBack();
      } else if (branch) {
        const res = await updateBranch({
          id: branch.id,
          branchCode: branchCode.trim().toUpperCase(),
          name: payloadName,
          address: payloadAddress,
          countryCode,
          cityId: cityId || undefined,
          isHeadquarters,
          status,
        });
        if (res.ok) openCrudPage('branch', 'view', branch.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!branch) return;
    setDeleting(true);
    try {
      const res = await deleteBranch(branch.id);
      if (res.ok) {
        setDeleteOpen(false);
        onBack();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'المؤسسة' : 'Enterprise', onClick: onBack },
            { label: isRtl ? 'الفروع ومراكز التكلفة' : 'Branches', onClick: onBack },
            { label: isCreate ? (isRtl ? 'فرع جديد' : 'New Branch') : (branch?.branchCode ?? '') },
          ]}
          onBack={isEdit && branch ? () => openCrudPage('branch', 'view', branch.id) : onBack}
          title={
            isCreate
              ? isRtl
                ? 'إضافة فرع جديد'
                : 'Create Branch'
              : isEdit
                ? isRtl
                  ? 'تعديل الفرع'
                  : 'Edit Branch'
                : localize(branch?.name, lang)
          }
          subtitle={
            branch
              ? `${branch.branchCode}${branch.isHeadquarters ? (isRtl ? ' • المقر الرئيسي' : ' • HQ') : ''}`
              : undefined
          }
          statusLabel={
            branch
              ? branch.status === 'active'
                ? isRtl
                  ? 'نشط'
                  : 'Active'
                : isRtl
                  ? 'غير نشط'
                  : 'Inactive'
              : undefined
          }
          statusTone={branch?.status === 'active' ? 'ok' : 'neutral'}
          commandBar={
            isView && branch ? (
              <FluentCommandBar
                actions={
                  [
                    ...(canManage
                      ? [
                          {
                            id: 'edit',
                            label: isRtl ? 'تعديل' : 'Edit',
                            icon: Pencil,
                            tone: 'primary' as const,
                            onClick: () => openCrudPage('branch', 'edit', branch.id),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isRtl ? 'طباعة' : 'Print',
                      icon: Printer,
                      onClick: () => openCrudPage('branch', 'print', branch.id),
                    },
                    ...(canManage
                      ? [
                          {
                            id: 'disable',
                            label:
                              branch.status === 'inactive'
                                ? isRtl
                                  ? 'تفعيل'
                                  : 'Enable'
                                : isRtl
                                  ? 'تعطيل'
                                  : 'Disable',
                            icon: Power,
                            tone: 'warning' as const,
                            onClick: () => openCrudPage('branch', 'disable', branch.id),
                          },
                        ]
                      : []),
                    ...(canManage && !branch.isHeadquarters
                      ? [
                          {
                            id: 'delete',
                            label: isRtl ? 'حذف' : 'Delete',
                            icon: Trash2,
                            tone: 'danger' as const,
                            onClick: () => openCrudPage('branch', 'delete', branch.id),
                          },
                        ]
                      : []),
                  ] as CommandBarAction[]
                }
              />
            ) : undefined
          }
          sidebar={
            branch && (
              <CrudSection title={isRtl ? 'ملخص الفرع' : 'Branch Summary'} icon={Info}>
                <dl>
                  <CrudDetailRow
                    label={isRtl ? 'مراكز التكلفة' : 'Cost Centers'}
                    value={linkedCostCenters.length}
                    mono
                  />
                  <CrudDetailRow
                    label={isRtl ? 'مقر رئيسي' : 'Headquarters'}
                    value={branch.isHeadquarters ? (isRtl ? 'نعم' : 'Yes') : isRtl ? 'لا' : 'No'}
                  />
                  <CrudDetailRow
                    label={isRtl ? 'تاريخ الإنشاء' : 'Created'}
                    value={formatDate(branch.createdAt, lang)}
                    mono
                  />
                </dl>
              </CrudSection>
            )
          }
          footer={
            !isView ? (
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={
                    isEdit && branch ? () => openCrudPage('branch', 'view', branch.id) : onBack
                  }
                  className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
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
                        ? 'حفظ الفرع'
                        : 'Create Branch'
                      : isRtl
                        ? 'حفظ التعديلات'
                        : 'Save Changes'}
                  </span>
                </button>
              </div>
            ) : undefined
          }
        >
          <CrudSection title={isRtl ? 'بيانات الفرع' : 'Branch Details'} icon={GitBranch}>
            {isView && branch ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow
                  label={isRtl ? 'رمز الفرع' : 'Code'}
                  value={branch.branchCode}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الدولة' : 'Country'}
                  value={branch.countryCode}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={branch.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={branch.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'العنوان (إنجليزي)' : 'Address (English)'}
                  value={branch.address.en || '—'}
                />
                <CrudDetailRow
                  label={isRtl ? 'العنوان (عربي)' : 'Address (Arabic)'}
                  value={branch.address.ar || '—'}
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'رمز الفرع' : 'Branch Code'}
                  required
                  error={errors.branchCode}
                >
                  <input
                    type="text"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    placeholder="BR-ADN"
                    className={`${crudInputClass} font-mono uppercase`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الحالة' : 'Status'}>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                    className={crudInputClass}
                    disabled={isCreate}
                  >
                    <option value="active">{isRtl ? 'نشط' : 'Active'}</option>
                    <option value="inactive">{isRtl ? 'غير نشط' : 'Inactive'}</option>
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                >
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الدولة' : 'Country'}>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {localize(c.name, lang)} ({c.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'المدينة' : 'City'}>
                  <select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className={crudInputClass}
                  >
                    <option value="">{isRtl ? '— اختياري —' : '— Optional —'}</option>
                    {state.cities
                      .filter((c) => c.countryCode === countryCode)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {localize(c.name, lang)}
                        </option>
                      ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'العنوان (إنجليزي)' : 'Address (English)'}>
                  <input
                    type="text"
                    value={addressEn}
                    onChange={(e) => setAddressEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'العنوان (عربي)' : 'Address (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={addressAr}
                    onChange={(e) => setAddressAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <label className="md:col-span-2 inline-flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={isHeadquarters}
                    onChange={(e) => setIsHeadquarters(e.target.checked)}
                    className="rounded border-[var(--border)] accent-[var(--primary)]"
                  />
                  <span>
                    {isRtl ? 'تعيين هذا الفرع كمقر رئيسي' : 'Designate as Headquarters (HQ)'}
                  </span>
                </label>
              </div>
            )}
          </CrudSection>

          {isView && branch && (
            <CrudSection
              title={isRtl ? 'مراكز التكلفة المرتبطة' : 'Linked Cost Centers'}
              icon={Landmark}
              actions={
                canManage ? (
                  <button
                    type="button"
                    onClick={() => openCrudPage('cost_center', 'create')}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[var(--border)] text-xs font-medium hover:bg-[var(--surface-muted)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'إضافة' : 'Add'}</span>
                  </button>
                ) : undefined
              }
            >
              {linkedCostCenters.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  {isRtl ? 'لا توجد مراكز تكلفة مرتبطة.' : 'No cost centers linked to this branch.'}
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {linkedCostCenters.map((cc) => (
                    <li key={cc.id} className="py-2.5 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => openCrudPage('cost_center', 'view', cc.id)}
                        className="font-medium text-[var(--foreground)] hover:text-[var(--primary)] cursor-pointer"
                      >
                        <span className="font-mono text-[var(--muted)] me-2">{cc.code}</span>
                        {localize(cc.name, lang)}
                      </button>
                      <span className="text-[var(--muted)]">{cc.managerName || '—'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CrudSection>
          )}
        </CrudPageLayout>
      </form>
      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        lang={lang}
        loading={deleting}
        recordLabel={branch ? `${branch.branchCode} — ${localize(branch.name, lang)}` : undefined}
      />
    </>
  );
}

/* ============================================================================
 * 3. Cost Center Full CRUD Page
 * ============================================================================ */
function CostCenterCrudPage({
  mode,
  id,
  onBack,
}: {
  mode: CrudMode;
  id?: string;
  onBack: () => void;
}) {
  const {
    state,
    lang,
    can,
    openCrudPage,
    createCostCenter,
    updateCostCenter,
    deleteCostCenter,
    notify,
  } = useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';
  const canManage = can('enterprise:manage');

  const cc = useMemo(
    () => (id ? state.costCenters.find((c) => c.id === id) : undefined),
    [state.costCenters, id],
  );
  const [branchId, setBranchId] = useState(cc?.branchId ?? state.branches[0]?.id ?? '');
  const [code, setCode] = useState(cc?.code ?? '');
  const [nameEn, setNameEn] = useState(cc?.name.en ?? '');
  const [nameAr, setNameAr] = useState(cc?.name.ar ?? '');
  const [managerName, setManagerName] = useState(cc?.managerName ?? '');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isCreate && !cc) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'مراكز التكلفة' : 'Cost Centers', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'مركز التكلفة غير موجود' : 'Cost Center Not Found'}
      >
        <EmptyState
          icon={Landmark}
          title={isRtl ? 'غير موجود' : 'Not found'}
          actionLabel={isRtl ? 'رجوع' : 'Back'}
          onAction={onBack}
        />
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!code.trim()) next.code = isRtl ? 'الرمز مطلوب' : 'Code is required';
    if (!nameEn.trim() && !nameAr.trim()) next.nameEn = isRtl ? 'الاسم مطلوب' : 'Name is required';
    if (!branchId) next.branchId = isRtl ? 'الفرع مطلوب' : 'Branch is required';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح الحقول المطلوبة' : 'Please fix required fields', 'error');
      return;
    }

    setSaving(true);
    try {
      const payloadName = {
        en: nameEn.trim() || nameAr.trim(),
        ar: nameAr.trim() || nameEn.trim(),
      };
      if (isCreate) {
        const res = await createCostCenter({
          branchId,
          code: code.trim().toUpperCase(),
          name: payloadName,
          managerName: managerName.trim(),
        });
        if (res.ok) onBack();
      } else if (cc) {
        const res = await updateCostCenter({
          id: cc.id,
          branchId,
          code: code.trim().toUpperCase(),
          name: payloadName,
          managerName: managerName.trim(),
        });
        if (res.ok) openCrudPage('cost_center', 'view', cc.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!cc) return;
    setDeleting(true);
    try {
      const res = await deleteCostCenter(cc.id);
      if (res.ok) {
        setDeleteOpen(false);
        onBack();
      }
    } finally {
      setDeleting(false);
    }
  };

  const branchName = (bId: string) =>
    localize(state.branches.find((b) => b.id === bId)?.name, lang);

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'الفروع ومراكز التكلفة' : 'Branches & Cost Centers', onClick: onBack },
            {
              label: isCreate ? (isRtl ? 'مركز تكلفة جديد' : 'New Cost Center') : (cc?.code ?? ''),
            },
          ]}
          onBack={isEdit && cc ? () => openCrudPage('cost_center', 'view', cc.id) : onBack}
          title={
            isCreate
              ? isRtl
                ? 'إضافة مركز تكلفة'
                : 'Create Cost Center'
              : isEdit
                ? isRtl
                  ? 'تعديل مركز التكلفة'
                  : 'Edit Cost Center'
                : localize(cc?.name, lang)
          }
          subtitle={cc?.code}
          commandBar={
            isView && cc ? (
              <FluentCommandBar
                actions={
                  [
                    ...(canManage
                      ? [
                          {
                            id: 'edit',
                            label: isRtl ? 'تعديل' : 'Edit',
                            icon: Pencil,
                            tone: 'primary' as const,
                            onClick: () => openCrudPage('cost_center', 'edit', cc.id),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isRtl ? 'طباعة' : 'Print',
                      icon: Printer,
                      onClick: () => openCrudPage('cost_center', 'print', cc.id),
                    },
                    ...(canManage
                      ? [
                          {
                            id: 'delete',
                            label: isRtl ? 'حذف' : 'Delete',
                            icon: Trash2,
                            tone: 'danger' as const,
                            onClick: () => openCrudPage('cost_center', 'delete', cc.id),
                          },
                        ]
                      : []),
                  ] as CommandBarAction[]
                }
              />
            ) : undefined
          }
          footer={
            !isView ? (
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={isEdit && cc ? () => openCrudPage('cost_center', 'view', cc.id) : onBack}
                  className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || !canManage}
                  className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'حفظ' : 'Save'}</span>
                </button>
              </div>
            ) : undefined
          }
        >
          <CrudSection
            title={isRtl ? 'تفاصيل مركز التكلفة' : 'Cost Center Details'}
            icon={Landmark}
          >
            {isView && cc ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow label={isRtl ? 'الرمز' : 'Code'} value={cc.code} mono />
                <CrudDetailRow label={isRtl ? 'الفرع' : 'Branch'} value={branchName(cc.branchId)} />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={cc.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={cc.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'المدير المسؤول' : 'Manager'}
                  value={cc.managerName || '—'}
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField label={isRtl ? 'الرمز' : 'Code'} required error={errors.code}>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="CC-101"
                    className={`${crudInputClass} font-mono uppercase`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الفرع' : 'Branch'} required error={errors.branchId}>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {localize(b.name, lang)} ({b.branchCode})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                >
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'المدير المسؤول' : 'Manager Name'}
                  className="md:col-span-2"
                >
                  <input
                    type="text"
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
              </div>
            )}
          </CrudSection>
        </CrudPageLayout>
      </form>
      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        lang={lang}
        loading={deleting}
        recordLabel={cc ? `${cc.code} — ${localize(cc.name, lang)}` : undefined}
      />
    </>
  );
}

/* ============================================================================
 * 4. Exchange Rate Full CRUD Page
 * ============================================================================ */
function ExchangeRateCrudPage({
  mode,
  id,
  onBack,
}: {
  mode: CrudMode;
  id?: string;
  onBack: () => void;
}) {
  const {
    state,
    lang,
    can,
    openCrudPage,
    addExchangeRate,
    updateExchangeRate,
    deleteExchangeRate,
    notify,
  } = useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';
  const canManage = can('enterprise:manage');

  const xr = useMemo(
    () => (id ? state.exchangeRates.find((r) => r.id === id) : undefined),
    [state.exchangeRates, id],
  );
  const [fromCurrency, setFromCurrency] = useState(xr?.fromCurrency ?? 'USD');
  const [toCurrency, setToCurrency] = useState(xr?.toCurrency ?? 'YER');
  const [rate, setRate] = useState(xr ? String(xr.rate) : '');
  const [rateDate, setRateDate] = useState(xr?.rateDate ?? new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState(xr?.source ?? 'CBY');
  const [approvalStatus, setApprovalStatus] = useState<'approved' | 'pending' | 'rejected'>(
    xr?.approvalStatus ?? 'approved',
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isCreate && !xr) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'أسعار الصرف' : 'FX Rates', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'سعر الصرف غير موجود' : 'Rate Not Found'}
      >
        <EmptyState
          icon={ArrowLeftRight}
          title={isRtl ? 'غير موجود' : 'Not found'}
          actionLabel={isRtl ? 'رجوع' : 'Back'}
          onAction={onBack}
        />
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const rateNum = Number(rate);
    const next: Record<string, string> = {};
    if (!rate || Number.isNaN(rateNum) || rateNum <= 0) {
      next.rate = isRtl ? 'أدخل سعر صرف أكبر من صفر' : 'Enter a positive exchange rate';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح سعر الصرف' : 'Invalid exchange rate', 'error');
      return;
    }

    setSaving(true);
    try {
      if (isCreate) {
        const res = await addExchangeRate({
          fromCurrency,
          toCurrency,
          rate: rateNum,
          source: source.trim() || 'CBY',
        });
        if (res.ok) onBack();
      } else if (xr) {
        const res = await updateExchangeRate({
          id: xr.id,
          fromCurrency,
          toCurrency,
          rate: rateNum,
          rateDate,
          source: source.trim() || 'CBY',
          approvalStatus,
        });
        if (res.ok) openCrudPage('exchange_rate', 'view', xr.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!xr) return;
    setDeleting(true);
    try {
      const res = await deleteExchangeRate(xr.id);
      if (res.ok) {
        setDeleteOpen(false);
        onBack();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'العملات وأسعار الصرف' : 'Currencies & FX', onClick: onBack },
            {
              label: isCreate
                ? isRtl
                  ? 'سعر صرف جديد'
                  : 'New FX Rate'
                : `${xr?.fromCurrency}/${xr?.toCurrency}`,
            },
          ]}
          onBack={isEdit && xr ? () => openCrudPage('exchange_rate', 'view', xr.id) : onBack}
          title={
            isCreate
              ? isRtl
                ? 'إضافة سعر صرف'
                : 'Add Exchange Rate'
              : `${xr?.fromCurrency} → ${xr?.toCurrency}`
          }
          subtitle={xr ? `${formatNumber(xr.rate, lang)} • ${xr.rateDate}` : undefined}
          statusLabel={xr?.approvalStatus}
          statusTone={
            xr?.approvalStatus === 'approved'
              ? 'ok'
              : xr?.approvalStatus === 'rejected'
                ? 'err'
                : 'warn'
          }
          commandBar={
            isView && xr ? (
              <FluentCommandBar
                actions={
                  [
                    ...(canManage
                      ? [
                          {
                            id: 'edit',
                            label: isRtl ? 'تعديل' : 'Edit',
                            icon: Pencil,
                            tone: 'primary' as const,
                            onClick: () => openCrudPage('exchange_rate', 'edit', xr.id),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isRtl ? 'طباعة' : 'Print',
                      icon: Printer,
                      onClick: () => openCrudPage('exchange_rate', 'print', xr.id),
                    },
                    ...(canManage
                      ? [
                          {
                            id: 'delete',
                            label: isRtl ? 'حذف' : 'Delete',
                            icon: Trash2,
                            tone: 'danger' as const,
                            onClick: () => openCrudPage('exchange_rate', 'delete', xr.id),
                          },
                        ]
                      : []),
                  ] as CommandBarAction[]
                }
              />
            ) : undefined
          }
          footer={
            !isView ? (
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={
                    isEdit && xr ? () => openCrudPage('exchange_rate', 'view', xr.id) : onBack
                  }
                  className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || !canManage}
                  className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'حفظ' : 'Save'}</span>
                </button>
              </div>
            ) : undefined
          }
        >
          <CrudSection
            title={isRtl ? 'بيانات سعر الصرف' : 'Exchange Rate Details'}
            icon={ArrowLeftRight}
          >
            {isView && xr ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow
                  label={isRtl ? 'من عملة' : 'From Currency'}
                  value={xr.fromCurrency}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'إلى عملة' : 'To Currency'}
                  value={xr.toCurrency}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'السعر' : 'Rate'}
                  value={formatNumber(xr.rate, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'تاريخ السعر' : 'Rate Date'}
                  value={formatDate(xr.rateDate, lang)}
                  mono
                />
                <CrudDetailRow label={isRtl ? 'المصدر' : 'Source'} value={xr.source} />
                <CrudDetailRow
                  label={isRtl ? 'حالة الاعتماد' : 'Approval Status'}
                  value={xr.approvalStatus}
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField label={isRtl ? 'من عملة' : 'From Currency'}>
                  <select
                    value={fromCurrency}
                    onChange={(e) => setFromCurrency(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {localize(c.name, lang)}
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'إلى عملة' : 'To Currency'}>
                  <select
                    value={toCurrency}
                    onChange={(e) => setToCurrency(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {localize(c.name, lang)}
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'سعر الصرف' : 'Exchange Rate'}
                  required
                  error={errors.rate}
                >
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'المصدر' : 'Rate Source'}>
                  <input
                    type="text"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder="CBY / Market"
                    className={crudInputClass}
                  />
                </CrudField>
                {isEdit && (
                  <>
                    <CrudField label={isRtl ? 'تاريخ السعر' : 'Rate Date'}>
                      <input
                        type="date"
                        value={rateDate}
                        onChange={(e) => setRateDate(e.target.value)}
                        className={`${crudInputClass} font-mono`}
                      />
                    </CrudField>
                    <CrudField label={isRtl ? 'حالة الاعتماد' : 'Approval Status'}>
                      <select
                        value={approvalStatus}
                        onChange={(e) =>
                          setApprovalStatus(e.target.value as 'approved' | 'pending' | 'rejected')
                        }
                        className={crudInputClass}
                      >
                        <option value="approved">{isRtl ? 'معتمد' : 'Approved'}</option>
                        <option value="pending">{isRtl ? 'قيد المراجعة' : 'Pending'}</option>
                        <option value="rejected">{isRtl ? 'مرفوض' : 'Rejected'}</option>
                      </select>
                    </CrudField>
                  </>
                )}
              </div>
            )}
          </CrudSection>
        </CrudPageLayout>
      </form>
      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        lang={lang}
        loading={deleting}
        recordLabel={xr ? `${xr.fromCurrency}/${xr.toCurrency} @ ${xr.rate}` : undefined}
      />
    </>
  );
}

/* ============================================================================
 * 5. Asset Category Full CRUD Page
 * ============================================================================ */
function CategoryCrudPage({
  mode,
  id,
  onBack,
}: {
  mode: CrudMode;
  id?: string;
  onBack: () => void;
}) {
  const { state, lang, can, openCrudPage, createCategory, updateCategory, deleteCategory, notify } =
    useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';
  const canManage = can('enterprise:manage');

  const cat = useMemo(
    () => (id ? state.assetCategories.find((c) => c.id === id) : undefined),
    [state.assetCategories, id],
  );
  const [code, setCode] = useState(cat?.code ?? '');
  const [nameEn, setNameEn] = useState(cat?.name.en ?? '');
  const [nameAr, setNameAr] = useState(cat?.name.ar ?? '');
  const [usefulLifeYears, setUsefulLifeYears] = useState(cat ? String(cat.usefulLifeYears) : '5');
  const [depreciationMethod, setDepreciationMethod] = useState<
    'straight_line' | 'declining_balance'
  >(cat?.depreciationMethod ?? 'straight_line');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isCreate && !cat) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'فئات الأصول' : 'Categories', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'الفئة غير موجودة' : 'Category Not Found'}
      >
        <EmptyState
          icon={FolderTree}
          title={isRtl ? 'غير موجود' : 'Not found'}
          actionLabel={isRtl ? 'رجوع' : 'Back'}
          onAction={onBack}
        />
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!code.trim()) next.code = isRtl ? 'الرمز مطلوب' : 'Code is required';
    if (!nameEn.trim() && !nameAr.trim()) next.nameEn = isRtl ? 'الاسم مطلوب' : 'Name is required';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح الحقول المطلوبة' : 'Please fix required fields', 'error');
      return;
    }

    setSaving(true);
    try {
      const payloadName = {
        en: nameEn.trim() || nameAr.trim(),
        ar: nameAr.trim() || nameEn.trim(),
      };
      const life = Math.max(1, Number(usefulLifeYears) || 5);
      if (isCreate) {
        const res = await createCategory({
          code: code.trim().toUpperCase(),
          name: payloadName,
          usefulLifeYears: life,
          depreciationMethod,
        });
        if (res.ok) onBack();
      } else if (cat) {
        const res = await updateCategory({
          id: cat.id,
          code: code.trim().toUpperCase(),
          name: payloadName,
          usefulLifeYears: life,
          depreciationMethod,
        });
        if (res.ok) openCrudPage('category', 'view', cat.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!cat) return;
    setDeleting(true);
    try {
      const res = await deleteCategory(cat.id);
      if (res.ok) {
        setDeleteOpen(false);
        onBack();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'التصنيف والفئات' : 'Classification', onClick: onBack },
            { label: isCreate ? (isRtl ? 'فئة جديدة' : 'New Category') : (cat?.code ?? '') },
          ]}
          onBack={isEdit && cat ? () => openCrudPage('category', 'view', cat.id) : onBack}
          title={
            isCreate
              ? isRtl
                ? 'إضافة فئة أصول'
                : 'Create Asset Category'
              : isEdit
                ? isRtl
                  ? 'تعديل فئة الأصول'
                  : 'Edit Asset Category'
                : localize(cat?.name, lang)
          }
          subtitle={cat?.code}
          commandBar={
            isView && cat ? (
              <FluentCommandBar
                actions={
                  [
                    ...(canManage
                      ? [
                          {
                            id: 'edit',
                            label: isRtl ? 'تعديل' : 'Edit',
                            icon: Pencil,
                            tone: 'primary' as const,
                            onClick: () => openCrudPage('category', 'edit', cat.id),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isRtl ? 'طباعة' : 'Print',
                      icon: Printer,
                      onClick: () => openCrudPage('category', 'print', cat.id),
                    },
                    ...(canManage
                      ? [
                          {
                            id: 'delete',
                            label: isRtl ? 'حذف' : 'Delete',
                            icon: Trash2,
                            tone: 'danger' as const,
                            onClick: () => openCrudPage('category', 'delete', cat.id),
                          },
                        ]
                      : []),
                  ] as CommandBarAction[]
                }
              />
            ) : undefined
          }
          footer={
            !isView ? (
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={isEdit && cat ? () => openCrudPage('category', 'view', cat.id) : onBack}
                  className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || !canManage}
                  className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'حفظ' : 'Save'}</span>
                </button>
              </div>
            ) : undefined
          }
        >
          <CrudSection
            title={isRtl ? 'بيانات الفئة والإهلاك الافتراضي' : 'Category & Default Depreciation'}
            icon={FolderTree}
          >
            {isView && cat ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow label={isRtl ? 'الرمز' : 'Code'} value={cat.code} mono />
                <CrudDetailRow
                  label={isRtl ? 'العمر الافتراضي (سنوات)' : 'Useful Life (Years)'}
                  value={cat.usefulLifeYears}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={cat.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={cat.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'طريقة الإهلاك' : 'Depreciation Method'}
                  value={
                    cat.depreciationMethod === 'straight_line'
                      ? isRtl
                        ? 'القسط الثابت'
                        : 'Straight Line'
                      : isRtl
                        ? 'القسط المتناقص'
                        : 'Declining Balance'
                  }
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'رمز الفئة' : 'Category Code'}
                  required
                  error={errors.code}
                >
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="CAT-IT"
                    className={`${crudInputClass} font-mono uppercase`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'العمر الافتراضي (سنوات)' : 'Useful Life (Years)'}>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={usefulLifeYears}
                    onChange={(e) => setUsefulLifeYears(e.target.value)}
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                >
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'طريقة الإهلاك' : 'Depreciation Method'}
                  className="md:col-span-2"
                >
                  <select
                    value={depreciationMethod}
                    onChange={(e) =>
                      setDepreciationMethod(e.target.value as 'straight_line' | 'declining_balance')
                    }
                    className={crudInputClass}
                  >
                    <option value="straight_line">
                      {isRtl ? 'القسط الثابت (Straight Line)' : 'Straight Line'}
                    </option>
                    <option value="declining_balance">
                      {isRtl ? 'القسط المتناقص (Declining Balance)' : 'Declining Balance'}
                    </option>
                  </select>
                </CrudField>
              </div>
            )}
          </CrudSection>
        </CrudPageLayout>
      </form>
      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        lang={lang}
        loading={deleting}
        recordLabel={cat ? `${cat.code} — ${localize(cat.name, lang)}` : undefined}
      />
    </>
  );
}

/* ============================================================================
 * 6. Person (Employee / Custodian) Full CRUD Page
 * ============================================================================ */
function PersonCrudPage({ mode, id, onBack }: { mode: CrudMode; id?: string; onBack: () => void }) {
  const { state, lang, can, openCrudPage, createPerson, updatePerson, deletePerson, notify } =
    useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';
  const canManage = can('enterprise:manage');

  const person = useMemo(
    () => (id ? state.people.find((p) => p.id === id) : undefined),
    [state.people, id],
  );
  const [employeeCode, setEmployeeCode] = useState(person?.employeeCode ?? '');
  const [nameEn, setNameEn] = useState(person?.name.en ?? '');
  const [nameAr, setNameAr] = useState(person?.name.ar ?? '');
  const [titleEn, setTitleEn] = useState(person?.title.en ?? '');
  const [titleAr, setTitleAr] = useState(person?.title.ar ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [branchId, setBranchId] = useState(person?.branchId ?? state.branches[0]?.id ?? '');
  const [departmentId, setDepartmentId] = useState(
    person?.departmentId ?? state.departments[0]?.id ?? '',
  );
  const [status, setStatus] = useState<'active' | 'inactive'>(person?.status ?? 'active');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isCreate && !person) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'الموظفون' : 'People', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'الموظف غير موجود' : 'Person Not Found'}
      >
        <EmptyState
          icon={Users}
          title={isRtl ? 'غير موجود' : 'Not found'}
          actionLabel={isRtl ? 'رجوع' : 'Back'}
          onAction={onBack}
        />
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!employeeCode.trim())
      next.employeeCode = isRtl ? 'الرقم الوظيفي مطلوب' : 'Employee code is required';
    if (!nameEn.trim() && !nameAr.trim()) next.nameEn = isRtl ? 'الاسم مطلوب' : 'Name is required';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح الحقول المطلوبة' : 'Please fix required fields', 'error');
      return;
    }

    setSaving(true);
    try {
      const payloadName = {
        en: nameEn.trim() || nameAr.trim(),
        ar: nameAr.trim() || nameEn.trim(),
      };
      const payloadTitle = {
        en: titleEn.trim() || titleAr.trim(),
        ar: titleAr.trim() || titleEn.trim(),
      };
      if (isCreate) {
        const res = await createPerson({
          employeeCode: employeeCode.trim().toUpperCase(),
          name: payloadName,
          title: payloadTitle,
          email: email.trim(),
          phone: phone.trim(),
          branchId,
          departmentId,
        });
        if (res.ok) onBack();
      } else if (person) {
        const res = await updatePerson({
          id: person.id,
          employeeCode: employeeCode.trim().toUpperCase(),
          name: payloadName,
          title: payloadTitle,
          email: email.trim(),
          phone: phone.trim(),
          branchId,
          departmentId,
          status,
        });
        if (res.ok) openCrudPage('person', 'view', person.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!person) return;
    setDeleting(true);
    try {
      const res = await deletePerson(person.id);
      if (res.ok) {
        setDeleteOpen(false);
        onBack();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'الأفراد والموردون' : 'People & Vendors', onClick: onBack },
            {
              label: isCreate ? (isRtl ? 'موظف جديد' : 'New Person') : (person?.employeeCode ?? ''),
            },
          ]}
          onBack={isEdit && person ? () => openCrudPage('person', 'view', person.id) : onBack}
          title={
            isCreate
              ? isRtl
                ? 'إضافة موظف'
                : 'Create Person'
              : isEdit
                ? isRtl
                  ? 'تعديل بيانات الموظف'
                  : 'Edit Person'
                : localize(person?.name, lang)
          }
          subtitle={person?.employeeCode}
          statusLabel={
            person
              ? person.status === 'active'
                ? isRtl
                  ? 'نشط'
                  : 'Active'
                : isRtl
                  ? 'غير نشط'
                  : 'Inactive'
              : undefined
          }
          statusTone={person?.status === 'active' ? 'ok' : 'neutral'}
          commandBar={
            isView && person ? (
              <FluentCommandBar
                actions={
                  [
                    ...(canManage
                      ? [
                          {
                            id: 'edit',
                            label: isRtl ? 'تعديل' : 'Edit',
                            icon: Pencil,
                            tone: 'primary' as const,
                            onClick: () => openCrudPage('person', 'edit', person.id),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isRtl ? 'طباعة' : 'Print',
                      icon: Printer,
                      onClick: () => openCrudPage('person', 'print', person.id),
                    },
                    ...(canManage
                      ? [
                          {
                            id: 'disable',
                            label:
                              person.status === 'inactive'
                                ? isRtl
                                  ? 'تفعيل'
                                  : 'Enable'
                                : isRtl
                                  ? 'تعطيل'
                                  : 'Disable',
                            icon: Power,
                            tone: 'warning' as const,
                            onClick: () => openCrudPage('person', 'disable', person.id),
                          },
                        ]
                      : []),
                    ...(canManage
                      ? [
                          {
                            id: 'delete',
                            label: isRtl ? 'حذف' : 'Delete',
                            icon: Trash2,
                            tone: 'danger' as const,
                            onClick: () => openCrudPage('person', 'delete', person.id),
                          },
                        ]
                      : []),
                  ] as CommandBarAction[]
                }
              />
            ) : undefined
          }
          footer={
            !isView ? (
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={
                    isEdit && person ? () => openCrudPage('person', 'view', person.id) : onBack
                  }
                  className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || !canManage}
                  className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'حفظ' : 'Save'}</span>
                </button>
              </div>
            ) : undefined
          }
        >
          <CrudSection title={isRtl ? 'الملف الوظيفي والتواصل' : 'Profile & Contact'} icon={Users}>
            {isView && person ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow
                  label={isRtl ? 'الرقم الوظيفي' : 'Employee Code'}
                  value={person.employeeCode}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'المسمى الوظيفي' : 'Title'}
                  value={localize(person.title, lang)}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={person.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={person.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'البريد الإلكتروني' : 'Email'}
                  value={person.email || '—'}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الهاتف' : 'Phone'}
                  value={person.phone || '—'}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الفرع' : 'Branch'}
                  value={localize(state.branches.find((b) => b.id === person.branchId)?.name, lang)}
                />
                <CrudDetailRow
                  label={isRtl ? 'القسم' : 'Department'}
                  value={localize(
                    state.departments.find((d) => d.id === person.departmentId)?.name,
                    lang,
                  )}
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField
                  label={isRtl ? 'الرقم الوظيفي' : 'Employee Code'}
                  required
                  error={errors.employeeCode}
                >
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="EMP-101"
                    className={`${crudInputClass} font-mono uppercase`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الحالة' : 'Status'}>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                    className={crudInputClass}
                    disabled={isCreate}
                  >
                    <option value="active">{isRtl ? 'نشط' : 'Active'}</option>
                    <option value="inactive">{isRtl ? 'غير نشط' : 'Inactive'}</option>
                  </select>
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                >
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'المسمى الوظيفي (إنجليزي)' : 'Title (English)'}>
                  <input
                    type="text"
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'المسمى الوظيفي (عربي)' : 'Title (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={titleAr}
                    onChange={(e) => setTitleAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'البريد الإلكتروني' : 'Email'}>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الهاتف' : 'Phone'}>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الفرع' : 'Branch'}>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {localize(b.name, lang)}
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'القسم' : 'Department'}>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {localize(d.name, lang)}
                      </option>
                    ))}
                  </select>
                </CrudField>
              </div>
            )}
          </CrudSection>
        </CrudPageLayout>
      </form>
      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        lang={lang}
        loading={deleting}
        recordLabel={person ? `${person.employeeCode} — ${localize(person.name, lang)}` : undefined}
      />
    </>
  );
}

/* ============================================================================
 * 7. Company / Supplier Full CRUD Page
 * ============================================================================ */
function CompanyCrudPage({
  mode,
  id,
  onBack,
}: {
  mode: CrudMode;
  id?: string;
  onBack: () => void;
}) {
  const { state, lang, can, openCrudPage, createCompany, updateCompany, deleteCompany, notify } =
    useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const isEdit = mode === 'edit';
  const isView = mode === 'view';
  const canManage = can('enterprise:manage');

  const company = useMemo(
    () => (id ? state.companies.find((c) => c.id === id) : undefined),
    [state.companies, id],
  );
  const [code, setCode] = useState(company?.code ?? '');
  const [nameEn, setNameEn] = useState(company?.name.en ?? '');
  const [nameAr, setNameAr] = useState(company?.name.ar ?? '');
  const [taxReference, setTaxReference] = useState(company?.taxReference ?? '');
  const [contactPerson, setContactPerson] = useState(company?.contactPerson ?? '');
  const [phone, setPhone] = useState(company?.phone ?? '');
  const [email, setEmail] = useState(company?.email ?? '');
  const [cityEn, setCityEn] = useState(company?.city.en ?? '');
  const [cityAr, setCityAr] = useState(company?.city.ar ?? '');
  const [countryCode, setCountryCode] = useState(company?.countryCode ?? 'YE');
  const [status, setStatus] = useState<'active' | 'inactive'>(company?.status ?? 'active');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isCreate && !company) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'الموردون' : 'Vendors', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'الشركة غير موجودة' : 'Company Not Found'}
      >
        <EmptyState
          icon={Briefcase}
          title={isRtl ? 'غير موجود' : 'Not found'}
          actionLabel={isRtl ? 'رجوع' : 'Back'}
          onAction={onBack}
        />
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!code.trim()) next.code = isRtl ? 'الرمز مطلوب' : 'Code is required';
    if (!nameEn.trim() && !nameAr.trim())
      next.nameEn = isRtl ? 'اسم الشركة مطلوب' : 'Name is required';
    if (!taxReference.trim())
      next.taxReference = isRtl ? 'الرقم الضريبي مطلوب' : 'Tax reference is required';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify(isRtl ? 'يرجى تصحيح الحقول المطلوبة' : 'Please fix required fields', 'error');
      return;
    }

    setSaving(true);
    try {
      const payloadName = {
        en: nameEn.trim() || nameAr.trim(),
        ar: nameAr.trim() || nameEn.trim(),
      };
      const payloadCity = {
        en: cityEn.trim() || cityAr.trim(),
        ar: cityAr.trim() || cityEn.trim(),
      };
      if (isCreate) {
        const res = await createCompany({
          code: code.trim().toUpperCase(),
          name: payloadName,
          taxReference: taxReference.trim(),
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          email: email.trim(),
          city: payloadCity,
          countryCode,
        });
        if (res.ok) onBack();
      } else if (company) {
        const res = await updateCompany({
          id: company.id,
          code: code.trim().toUpperCase(),
          name: payloadName,
          taxReference: taxReference.trim(),
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          email: email.trim(),
          city: payloadCity,
          countryCode,
          status,
        });
        if (res.ok) openCrudPage('company', 'view', company.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!company) return;
    setDeleting(true);
    try {
      const res = await deleteCompany(company.id);
      if (res.ok) {
        setDeleteOpen(false);
        onBack();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSave}>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'الأفراد والموردون' : 'People & Vendors', onClick: onBack },
            { label: isCreate ? (isRtl ? 'مورد جديد' : 'New Vendor') : (company?.code ?? '') },
          ]}
          onBack={isEdit && company ? () => openCrudPage('company', 'view', company.id) : onBack}
          title={
            isCreate
              ? isRtl
                ? 'إضافة مورد / شركة'
                : 'Create Vendor / Company'
              : isEdit
                ? isRtl
                  ? 'تعديل بيانات المورد'
                  : 'Edit Vendor'
                : localize(company?.name, lang)
          }
          subtitle={company ? `${company.code} • ${company.taxReference}` : undefined}
          statusLabel={
            company
              ? company.status === 'active'
                ? isRtl
                  ? 'نشط'
                  : 'Active'
                : isRtl
                  ? 'غير نشط'
                  : 'Inactive'
              : undefined
          }
          statusTone={company?.status === 'active' ? 'ok' : 'neutral'}
          commandBar={
            isView && company ? (
              <FluentCommandBar
                actions={
                  [
                    ...(canManage
                      ? [
                          {
                            id: 'edit',
                            label: isRtl ? 'تعديل' : 'Edit',
                            icon: Pencil,
                            tone: 'primary' as const,
                            onClick: () => openCrudPage('company', 'edit', company.id),
                          },
                        ]
                      : []),
                    {
                      id: 'print',
                      label: isRtl ? 'طباعة' : 'Print',
                      icon: Printer,
                      onClick: () => openCrudPage('company', 'print', company.id),
                    },
                    ...(canManage
                      ? [
                          {
                            id: 'disable',
                            label:
                              company.status === 'inactive'
                                ? isRtl
                                  ? 'تفعيل'
                                  : 'Enable'
                                : isRtl
                                  ? 'تعطيل'
                                  : 'Disable',
                            icon: Power,
                            tone: 'warning' as const,
                            onClick: () => openCrudPage('company', 'disable', company.id),
                          },
                        ]
                      : []),
                    ...(canManage
                      ? [
                          {
                            id: 'delete',
                            label: isRtl ? 'حذف' : 'Delete',
                            icon: Trash2,
                            tone: 'danger' as const,
                            onClick: () => openCrudPage('company', 'delete', company.id),
                          },
                        ]
                      : []),
                  ] as CommandBarAction[]
                }
              />
            ) : undefined
          }
          footer={
            !isView ? (
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={
                    isEdit && company ? () => openCrudPage('company', 'view', company.id) : onBack
                  }
                  className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || !canManage}
                  className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'حفظ' : 'Save'}</span>
                </button>
              </div>
            ) : undefined
          }
        >
          <CrudSection
            title={isRtl ? 'بيانات الشركة والمورد' : 'Company & Vendor Details'}
            icon={Briefcase}
          >
            {isView && company ? (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <CrudDetailRow label={isRtl ? 'الرمز' : 'Code'} value={company.code} mono />
                <CrudDetailRow
                  label={isRtl ? 'الرقم الضريبي' : 'Tax Reference'}
                  value={company.taxReference}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  value={company.name.en}
                />
                <CrudDetailRow
                  label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  value={company.name.ar}
                />
                <CrudDetailRow
                  label={isRtl ? 'الشخص المسؤول' : 'Contact Person'}
                  value={company.contactPerson || '—'}
                />
                <CrudDetailRow
                  label={isRtl ? 'الهاتف' : 'Phone'}
                  value={company.phone || '—'}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'البريد الإلكتروني' : 'Email'}
                  value={company.email || '—'}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'المدينة / الدولة' : 'City / Country'}
                  value={`${localize(company.city, lang)} (${company.countryCode})`}
                />
              </dl>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CrudField label={isRtl ? 'الرمز' : 'Code'} required error={errors.code}>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="VND-101"
                    className={`${crudInputClass} font-mono uppercase`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الرقم الضريبي' : 'Tax Reference'}
                  required
                  error={errors.taxReference}
                >
                  <input
                    type="text"
                    value={taxReference}
                    onChange={(e) => setTaxReference(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField
                  label={isRtl ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  required
                  error={errors.nameEn}
                >
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الاسم (عربي)' : 'Name (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الشخص المسؤول' : 'Contact Person'}>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الهاتف' : 'Phone'}>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`${crudInputClass} font-mono`}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'البريد الإلكتروني' : 'Email'}>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'الدولة' : 'Country'}>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className={crudInputClass}
                  >
                    {state.countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {localize(c.name, lang)} ({c.code})
                      </option>
                    ))}
                  </select>
                </CrudField>
                <CrudField label={isRtl ? 'المدينة (إنجليزي)' : 'City (English)'}>
                  <input
                    type="text"
                    value={cityEn}
                    onChange={(e) => setCityEn(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                <CrudField label={isRtl ? 'المدينة (عربي)' : 'City (Arabic)'}>
                  <input
                    type="text"
                    dir="rtl"
                    value={cityAr}
                    onChange={(e) => setCityAr(e.target.value)}
                    className={crudInputClass}
                  />
                </CrudField>
                {isEdit && (
                  <CrudField label={isRtl ? 'الحالة' : 'Status'}>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                      className={crudInputClass}
                    >
                      <option value="active">{isRtl ? 'نشط' : 'Active'}</option>
                      <option value="inactive">{isRtl ? 'غير نشط' : 'Inactive'}</option>
                    </select>
                  </CrudField>
                )}
              </div>
            )}
          </CrudSection>
        </CrudPageLayout>
      </form>
      <ConfirmDeleteModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        lang={lang}
        loading={deleting}
        recordLabel={company ? `${company.code} — ${localize(company.name, lang)}` : undefined}
      />
    </>
  );
}

/* ============================================================================
 * 8. Journal Entry Full-Screen Composer & View/Reverse Page
 * ============================================================================ */
interface DraftJournalLine {
  accountId: string;
  debit: string;
  credit: string;
  branchId: string;
}

function JournalEntryCrudPage({
  mode,
  id,
  onBack,
}: {
  mode: CrudMode;
  id?: string;
  onBack: () => void;
}) {
  const { state, lang, can, openCrudPage, createJournalEntry, reverseJournalEntry, notify } =
    useMandab();
  const isRtl = lang === 'ar';
  const isCreate = mode === 'create';
  const canManage = can('enterprise:manage');

  const entry = useMemo(
    () => (id ? state.journalEntries.find((j) => j.id === id) : undefined),
    [state.journalEntries, id],
  );

  const [bookId, setBookId] = useState(state.accountingBooks[0]?.id ?? '');
  const [entryNumber, setEntryNumber] = useState(
    `JE-${new Date().getFullYear()}-${String(state.journalEntries.length + 1).padStart(4, '0')}`,
  );
  const [accountingDate, setAccountingDate] = useState(new Date().toISOString().slice(0, 10));
  const [descEn, setDescEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [lines, setLines] = useState<DraftJournalLine[]>([
    {
      accountId: state.chartOfAccounts[0]?.id ?? '',
      debit: '',
      credit: '',
      branchId: state.branches[0]?.id ?? '',
    },
    {
      accountId: state.chartOfAccounts[1]?.id ?? state.chartOfAccounts[0]?.id ?? '',
      debit: '',
      credit: '',
      branchId: state.branches[0]?.id ?? '',
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reversing, setReversing] = useState(false);

  const totalDebit = useMemo(
    () => Math.round(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0) * 100) / 100,
    [lines],
  );
  const totalCredit = useMemo(
    () => Math.round(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0) * 100) / 100,
    [lines],
  );
  const variance = Math.round((totalDebit - totalCredit) * 100) / 100;
  const isBalanced = totalDebit > 0 && Math.abs(variance) < 0.005;

  const accountName = (accId: string) => {
    const acc = state.chartOfAccounts.find((a) => a.id === accId);
    return acc ? `${acc.code} — ${localize(acc.name, lang)}` : accId;
  };

  if (!isCreate && !entry) {
    return (
      <CrudPageLayout
        lang={lang}
        crumbs={[{ label: isRtl ? 'دفتر اليومية' : 'Journal Entries', onClick: onBack }]}
        onBack={onBack}
        title={isRtl ? 'القيد غير موجود' : 'Journal Entry Not Found'}
      >
        <EmptyState
          icon={BookOpen}
          title={isRtl ? 'غير موجود' : 'Not found'}
          actionLabel={isRtl ? 'رجوع' : 'Back'}
          onAction={onBack}
        />
      </CrudPageLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryNumber.trim()) {
      notify(isRtl ? 'رقم القيد مطلوب' : 'Entry number is required', 'error');
      return;
    }
    if (!descEn.trim() && !descAr.trim()) {
      notify(isRtl ? 'وصف القيد مطلوب' : 'Description is required', 'error');
      return;
    }
    if (!isBalanced) {
      notify(
        isRtl ? 'يجب أن يتوازن المدين مع الدائن' : 'Entry must balance (Debit = Credit > 0)',
        'error',
      );
      return;
    }

    setSaving(true);
    try {
      const res = await createJournalEntry({
        bookId,
        entryNumber: entryNumber.trim().toUpperCase(),
        accountingDate,
        description: { en: descEn.trim() || descAr.trim(), ar: descAr.trim() || descEn.trim() },
        lines: lines
          .filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
          .map((l) => ({
            accountId: l.accountId,
            debit: Math.round((Number(l.debit) || 0) * 100) / 100,
            credit: Math.round((Number(l.credit) || 0) * 100) / 100,
            branchId: l.branchId || undefined,
          })),
      });
      if (res.ok) onBack();
    } finally {
      setSaving(false);
    }
  };

  const handleReverse = async () => {
    if (!entry) return;
    setReversing(true);
    try {
      const res = await reverseJournalEntry(entry.id);
      if (res.ok) {
        setReverseOpen(false);
        onBack();
      }
    } finally {
      setReversing(false);
    }
  };

  if (!isCreate && entry) {
    const tone: StatusTone =
      entry.status === 'posted' ? 'ok' : entry.status === 'reversed' ? 'err' : 'warn';
    return (
      <>
        <CrudPageLayout
          lang={lang}
          crumbs={[
            { label: isRtl ? 'الدفاتر المحاسبية والقيود' : 'Books & GL', onClick: onBack },
            { label: entry.entryNumber },
          ]}
          onBack={onBack}
          title={entry.entryNumber}
          subtitle={`${localize(entry.description, lang)} • ${formatDate(entry.accountingDate, lang)}`}
          statusLabel={entry.status}
          statusTone={tone}
          commandBar={
            <FluentCommandBar
              actions={
                [
                  {
                    id: 'print',
                    label: isRtl ? 'طباعة القيد' : 'Print',
                    icon: Printer,
                    onClick: () => openCrudPage('journal_entry', 'print', entry.id),
                  },
                  ...(canManage && entry.status === 'posted'
                    ? [
                        {
                          id: 'reverse',
                          label: isRtl ? 'عكس القيد المحاسبي' : 'Reverse Entry',
                          icon: RotateCcw,
                          tone: 'warning' as const,
                          onClick: () => openCrudPage('journal_entry', 'disable', entry.id),
                        },
                      ]
                    : []),
                ] as CommandBarAction[]
              }
            />
          }
          sidebar={
            <CrudSection title={isRtl ? 'ملخص القيد' : 'Entry Summary'} icon={Info}>
              <dl>
                <CrudDetailRow
                  label={isRtl ? 'رقم القيد' : 'Entry #'}
                  value={entry.entryNumber}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'الدفتر' : 'Book'}
                  value={localize(
                    state.accountingBooks.find((b) => b.id === entry.bookId)?.name,
                    lang,
                  )}
                />
                <CrudDetailRow
                  label={isRtl ? 'إجمالي المدين' : 'Total Debit'}
                  value={formatNumber(entry.totalDebit, lang)}
                  mono
                />
                <CrudDetailRow
                  label={isRtl ? 'إجمالي الدائن' : 'Total Credit'}
                  value={formatNumber(entry.totalCredit, lang)}
                  mono
                />
              </dl>
            </CrudSection>
          }
        >
          <CrudSection title={isRtl ? 'بنود القيد' : 'Journal Lines'} icon={BookOpen}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-2 text-start font-medium">{isRtl ? 'الحساب' : 'Account'}</th>
                    <th className="py-2 text-start font-medium">{isRtl ? 'الفرع' : 'Branch'}</th>
                    <th className="py-2 text-end font-medium">{isRtl ? 'مدين' : 'Debit'}</th>
                    <th className="py-2 text-end font-medium">{isRtl ? 'دائن' : 'Credit'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(entry.lines ?? []).map((line) => (
                    <tr key={line.id}>
                      <td className="py-2.5 text-[var(--foreground)] font-medium">
                        {accountName(line.accountId)}
                      </td>
                      <td className="py-2.5 text-[var(--muted)]">
                        {line.branchId
                          ? localize(state.branches.find((b) => b.id === line.branchId)?.name, lang)
                          : '—'}
                      </td>
                      <td className="py-2.5 text-end font-mono tabular-nums">
                        {line.debit > 0 ? formatNumber(line.debit, lang) : '—'}
                      </td>
                      <td className="py-2.5 text-end font-mono tabular-nums">
                        {line.credit > 0 ? formatNumber(line.credit, lang) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[var(--border)] font-semibold">
                    <td colSpan={2} className="py-2.5">
                      {isRtl ? 'الإجمالي' : 'Totals'}
                    </td>
                    <td className="py-2.5 text-end font-mono tabular-nums">
                      {formatNumber(entry.totalDebit, lang)}
                    </td>
                    <td className="py-2.5 text-end font-mono tabular-nums">
                      {formatNumber(entry.totalCredit, lang)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </CrudSection>
        </CrudPageLayout>
        <ConfirmDeleteModal
          open={reverseOpen}
          onClose={() => setReverseOpen(false)}
          onConfirm={handleReverse}
          lang={lang}
          loading={reversing}
          tone="warning"
          title={isRtl ? 'تأكيد عكس القيد المحاسبي' : 'Confirm Journal Entry Reversal'}
          description={
            isRtl
              ? 'سيتم تمييز القيد الأصلي كـ (معكوس) وإنشاء قيد تسوية مقابل تلقائياً لتبديل المدين والدائن دون مسح السجل التاريخي.'
              : 'The original entry will be marked reversed and a balanced offsetting REV entry will be posted automatically.'
          }
          recordLabel={`${entry.entryNumber} — ${formatNumber(entry.totalDebit, lang)}`}
          confirmLabel={isRtl ? 'تأكيد العكس' : 'Reverse Entry'}
        />
      </>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <CrudPageLayout
        lang={lang}
        crumbs={[
          { label: isRtl ? 'الدفاتر المحاسبية والقيود' : 'Books & GL', onClick: onBack },
          { label: isRtl ? 'قيد يومية جديد' : 'New Journal Entry' },
        ]}
        onBack={onBack}
        title={isRtl ? 'إنشاء قيد يومية محاسبي' : 'Compose Journal Entry'}
        statusLabel={
          isBalanced ? (isRtl ? 'متوازن' : 'Balanced') : isRtl ? 'غير متوازن' : 'Unbalanced'
        }
        statusTone={isBalanced ? 'ok' : 'warn'}
        sidebar={
          <CrudSection title={isRtl ? 'التوازن المحاسبي' : 'Balance Check'} icon={Info}>
            <dl>
              <CrudDetailRow
                label={isRtl ? 'إجمالي المدين' : 'Total Debit'}
                value={totalDebit.toFixed(2)}
                mono
              />
              <CrudDetailRow
                label={isRtl ? 'إجمالي الدائن' : 'Total Credit'}
                value={totalCredit.toFixed(2)}
                mono
              />
              <CrudDetailRow
                label={isRtl ? 'الفرق' : 'Variance'}
                value={
                  <span
                    className={
                      Math.abs(variance) < 0.005
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {variance.toFixed(2)}
                  </span>
                }
                mono
              />
            </dl>
          </CrudSection>
        }
        footer={
          <>
            <span className="text-xs font-mono tabular-nums text-[var(--muted)]">
              Dr {totalDebit.toFixed(2)} / Cr {totalCredit.toFixed(2)}
            </span>
            <div className="flex items-center gap-2 ms-auto">
              <button
                type="button"
                onClick={onBack}
                className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
              >
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving || !canManage || !isBalanced}
                className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{isRtl ? 'ترحيل القيد' : 'Post Entry'}</span>
              </button>
            </div>
          </>
        }
      >
        <CrudSection title={isRtl ? 'ترويسة القيد' : 'Entry Header'} icon={BookOpen}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <CrudField label={isRtl ? 'الدفتر المحاسبي' : 'Accounting Book'}>
              <select
                value={bookId}
                onChange={(e) => setBookId(e.target.value)}
                className={crudInputClass}
              >
                {state.accountingBooks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {localize(b.name, lang)}
                  </option>
                ))}
              </select>
            </CrudField>
            <CrudField label={isRtl ? 'رقم القيد' : 'Entry Number'} required>
              <input
                type="text"
                value={entryNumber}
                onChange={(e) => setEntryNumber(e.target.value)}
                className={`${crudInputClass} font-mono uppercase`}
              />
            </CrudField>
            <CrudField label={isRtl ? 'تاريخ القيد' : 'Accounting Date'} required>
              <input
                type="date"
                value={accountingDate}
                onChange={(e) => setAccountingDate(e.target.value)}
                className={`${crudInputClass} font-mono`}
              />
            </CrudField>
            <CrudField
              label={isRtl ? 'الوصف (إنجليزي)' : 'Description (English)'}
              required
              className="md:col-span-2"
            >
              <input
                type="text"
                value={descEn}
                onChange={(e) => setDescEn(e.target.value)}
                className={crudInputClass}
              />
            </CrudField>
            <CrudField label={isRtl ? 'الوصف (عربي)' : 'Description (Arabic)'}>
              <input
                type="text"
                dir="rtl"
                value={descAr}
                onChange={(e) => setDescAr(e.target.value)}
                className={crudInputClass}
              />
            </CrudField>
          </div>
        </CrudSection>

        <CrudSection
          title={isRtl ? 'بنود القيد المزدوج' : 'Double-Entry Lines'}
          icon={ArrowLeftRight}
          actions={
            <button
              type="button"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  {
                    accountId: state.chartOfAccounts[0]?.id ?? '',
                    debit: '',
                    credit: '',
                    branchId: state.branches[0]?.id ?? '',
                  },
                ])
              }
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[var(--border)] text-xs font-medium hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRtl ? 'إضافة سطر' : 'Add Line'}</span>
            </button>
          }
        >
          <div className="space-y-2.5">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/30"
              >
                <div className="md:col-span-5">
                  <select
                    value={line.accountId}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, accountId: e.target.value } : l)),
                      )
                    }
                    className={crudInputClass}
                  >
                    {state.chartOfAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {localize(a.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={isRtl ? 'مدين' : 'Debit'}
                    value={line.debit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx
                            ? {
                                ...l,
                                debit: e.target.value,
                                credit: e.target.value ? '' : l.credit,
                              }
                            : l,
                        ),
                      )
                    }
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </div>
                <div className="md:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={isRtl ? 'دائن' : 'Credit'}
                    value={line.credit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx
                            ? { ...l, credit: e.target.value, debit: e.target.value ? '' : l.debit }
                            : l,
                        ),
                      )
                    }
                    className={`${crudInputClass} font-mono tabular-nums`}
                  />
                </div>
                <div className="md:col-span-2">
                  <select
                    value={line.branchId}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, branchId: e.target.value } : l)),
                      )
                    }
                    className={crudInputClass}
                  >
                    {state.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.branchCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={lines.length <= 2}
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 rounded-lg text-[var(--muted)] hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </CrudSection>
      </CrudPageLayout>
    </form>
  );
}
