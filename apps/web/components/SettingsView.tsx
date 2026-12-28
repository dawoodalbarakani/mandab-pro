'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  Check,
  ClipboardCheck,
  Database,
  Download,
  ExternalLink,
  Globe,
  Moon,
  Package,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TableDensity, useMandab, ViewLayoutMode } from './MandabContext';
import { createDefaultSystemSettings } from '@/lib/seed';
import { DateFormatOption, Language, SystemSettings } from '@mandab/domain/legacy';
import { cn, formatDate, formatNumber, localize } from '@mandab/domain/legacy';
import { isScanSoundMuted, playScanTone, setScanSoundMuted } from '@/lib/soundEffects';
import {
  FluentMessageBar,
  FluentPageHeader,
  FluentPivot,
  fluentBtnPrimary,
  fluentBtnSecondary,
  fluentBtnSubtleAccent,
} from './ui/CrudPageLayout';

const fluentBtnDanger =
  'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 rounded text-xs font-semibold text-white bg-[#c50f1f] hover:bg-[#a90d1a] dark:bg-[#d13438] dark:hover:bg-[#b52b2f] transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap';

type SettingsTab =
  'general' | 'assets_barcode' | 'audit_custody' | 'inventory_procurement' | 'security_data';

type DraftSettings = Omit<SystemSettings, 'id' | 'updatedAt'>;

const MONTH_NAMES: { num: number; en: string; ar: string }[] = [
  { num: 1, en: 'January (01)', ar: 'يناير (01)' },
  { num: 2, en: 'February (02)', ar: 'فبراير (02)' },
  { num: 3, en: 'March (03)', ar: 'مارس (03)' },
  { num: 4, en: 'April (04)', ar: 'أبريل (04)' },
  { num: 5, en: 'May (05)', ar: 'مايو (05)' },
  { num: 6, en: 'June (06)', ar: 'يونيو (06)' },
  { num: 7, en: 'July (07)', ar: 'يوليو (07)' },
  { num: 8, en: 'August (08)', ar: 'أغسطس (08)' },
  { num: 9, en: 'September (09)', ar: 'سبتمبر (09)' },
  { num: 10, en: 'October (10)', ar: 'أكتوبر (10)' },
  { num: 11, en: 'November (11)', ar: 'نوفمبر (11)' },
  { num: 12, en: 'December (12)', ar: 'ديسمبر (12)' },
];

function toDraft(cfg: SystemSettings): DraftSettings {
  return {
    defaultLanguage: cfg.defaultLanguage,
    defaultCurrency: cfg.defaultCurrency,
    fiscalYearStartMonth: cfg.fiscalYearStartMonth,
    dateFormat: cfg.dateFormat,
    assetTagPrefix: cfg.assetTagPrefix,
    supplySkuPrefix: cfg.supplySkuPrefix,
    autoGenerateTags: cfg.autoGenerateTags,
    warrantyAlertDays: cfg.warrantyAlertDays,
    expiryAlertDays: cfg.expiryAlertDays,
    lowStockThresholdPercent: cfg.lowStockThresholdPercent,
    enforceFefoIssue: cfg.enforceFefoIssue,
    requirePoApprovalAbove: cfg.requirePoApprovalAbove,
    requireCustodyChecklist: cfg.requireCustodyChecklist,
    custodyAckSlaDays: cfg.custodyAckSlaDays,
    allowUnregisteredAuditTags: cfg.allowUnregisteredAuditTags,
    continuousBarcodeScanDefault: cfg.continuousBarcodeScanDefault,
    annualFiscalYear: cfg.annualFiscalYear,
    sessionTimeoutMinutes: cfg.sessionTimeoutMinutes,
    auditLogRetentionDays: cfg.auditLogRetentionDays,
  };
}

function FluentSwitchRow({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5 border-b border-[var(--border)] last:border-b-0">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer select-none">
        <span className="block text-sm font-medium text-[var(--foreground)]">{label}</span>
        <span className="block text-xs text-[var(--muted)] mt-0.5 leading-relaxed">
          {description}
        </span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex items-center shrink-0 w-12 h-7 rounded-full border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          checked
            ? 'bg-[var(--primary)] border-[var(--primary)]'
            : 'bg-[var(--surface-muted)] border-[var(--border)]'
        }`}
      >
        <span
          className={`inline-block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsView() {
  const {
    state,
    lang,
    setLang,
    theme,
    setTheme,
    tableDensity,
    setTableDensity,
    viewLayout,
    setViewLayout,
    savedViews,
    deleteTableView,
    can,
    updateSystemSettings,
    downloadBackup,
    resetDemoData,
    openCrudPage,
    setActiveNav,
    setLabelStudioOpen,
    notify,
  } = useMandab();

  const isRtl = lang === 'ar';
  const canManage = can('admin:manage');

  const [tab, setTab] = useState<SettingsTab>('general');
  const [draft, setDraft] = useState<DraftSettings>(() => toDraft(state.systemSettings));
  const [saving, setSaving] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  // Sync draft when external settings state updates (e.g., reset or reload)
  useEffect(() => {
    setDraft(toDraft(state.systemSettings));
  }, [state.systemSettings]);

  useEffect(() => {
    setSoundMutedState(isScanSoundMuted());
  }, []);

  const isDirty = useMemo(() => {
    const base = toDraft(state.systemSettings);
    return (Object.keys(base) as (keyof DraftSettings)[]).some((k) => base[k] !== draft[k]);
  }, [draft, state.systemSettings]);

  const updateField = <K extends keyof DraftSettings>(key: K, val: DraftSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async () => {
    if (!canManage || saving) return;
    setSaving(true);
    try {
      const cleanAssetPrefix = draft.assetTagPrefix.trim().toUpperCase();
      const cleanSupplyPrefix = draft.supplySkuPrefix.trim().toUpperCase();
      if (
        !/^[A-Z0-9-]{2,16}$/.test(cleanAssetPrefix) ||
        !/^[A-Z0-9-]{2,16}$/.test(cleanSupplyPrefix)
      ) {
        notify(
          isRtl
            ? 'بادئة الترميز يجب أن تكون 2 إلى 16 حرفاً إنجليزياً أو رقماً أو (-).'
            : 'Tag prefixes must be 2–16 alphanumeric or hyphen characters.',
          'error',
        );
        setSaving(false);
        return;
      }
      await updateSystemSettings({
        ...draft,
        assetTagPrefix: cleanAssetPrefix,
        supplySkuPrefix: cleanSupplyPrefix,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraft(toDraft(state.systemSettings));
  };

  const handleRestoreDefaults = async () => {
    if (!canManage || saving) return;
    setSaving(true);
    try {
      const def = toDraft(createDefaultSystemSettings());
      setDraft(def);
      await updateSystemSettings(def);
      setRestoreConfirm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSoundMuted = (muted: boolean) => {
    setSoundMutedState(muted);
    setScanSoundMuted(muted);
    if (!muted) {
      playScanTone('success');
    }
  };

  const sampleDatePreview = useMemo(() => {
    const iso = '2026-04-18';
    const [y, m, d] = iso.split('-');
    if (draft.dateFormat === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
    if (draft.dateFormat === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
    return iso;
  }, [draft.dateFormat]);

  const headerActions = canManage ? (
    <div className="flex flex-wrap items-center gap-2">
      {isDirty && (
        <button
          type="button"
          onClick={handleDiscard}
          disabled={saving}
          className={fluentBtnSecondary}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {isRtl ? 'تجاهل التعديلات' : 'Discard'}
        </button>
      )}
      <button
        type="button"
        onClick={handleSave}
        disabled={!isDirty || saving}
        className={fluentBtnPrimary}
      >
        <Save className="w-3.5 h-3.5" />
        {saving
          ? isRtl
            ? 'جارٍ الحفظ...'
            : 'Saving...'
          : isRtl
            ? 'حفظ الإعدادات'
            : 'Save Settings'}
      </button>
    </div>
  ) : undefined;

  return (
    <div className="space-y-5">
      <FluentPageHeader
        title={isRtl ? 'الإعدادات والتكوينات' : 'Settings & Configurations'}
        subtitle={
          isRtl
            ? 'إدارة تفضيلات الجهاز، قواعد الترميز والباركود، سياسات الجرد والعهد، المخزون، والنسخ الاحتياطي.'
            : 'Manage workspace preferences, barcode numbering, audit & custody SLAs, stock controls, and data retention.'
        }
        actions={headerActions}
      />

      {!canManage && (
        <FluentMessageBar intent="info" icon={ShieldCheck}>
          {isRtl
            ? 'يمكنك تعديل تفضيلات جهازك الحالية (اللغة، المظهر، كثافة الجداول، وصوت الماسح) فوراً. تعديل السياسات المؤسسية في قاعدة البيانات يتطلب صلاحية مدير النظام.'
            : 'You can customize your local device preferences (language, theme, density, scan chimes) immediately. System-wide SQLite policies require System Administrator access.'}
        </FluentMessageBar>
      )}

      {canManage && isDirty && (
        <FluentMessageBar
          intent="warning"
          icon={AlertTriangle}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscard}
                className="text-xs font-medium text-[var(--muted)] hover:text-[var(--foreground)] cursor-pointer"
              >
                {isRtl ? 'تراجع' : 'Revert'}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {isRtl ? 'حفظ الآن' : 'Save now'}
              </button>
            </div>
          }
        >
          {isRtl
            ? 'لديك تعديلات غير محفوظة في تكوينات النظام.'
            : 'You have unsaved changes to system configurations.'}
        </FluentMessageBar>
      )}

      <FluentPivot
        ariaLabel={isRtl ? 'أقسام الإعدادات' : 'Settings sections'}
        value={tab}
        onChange={setTab}
        items={[
          {
            id: 'general',
            label: isRtl ? 'عام ومساحة العمل' : 'General & Workspace',
            icon: SlidersHorizontal,
          },
          {
            id: 'assets_barcode',
            label: isRtl ? 'الأصول والباركود' : 'Assets & Barcode',
            icon: QrCode,
          },
          {
            id: 'audit_custody',
            label: isRtl ? 'الجرد والعهد والماسح' : 'Audit, Custody & Scan',
            icon: ClipboardCheck,
          },
          {
            id: 'inventory_procurement',
            label: isRtl ? 'المخزون والمشتريات' : 'Inventory & POs',
            icon: Package,
          },
          {
            id: 'security_data',
            label: isRtl ? 'الأمان والبيانات' : 'Security & Data',
            icon: Database,
          },
        ]}
      />

      {/* TAB 1: GENERAL & WORKSPACE */}
      {tab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Device Appearance & Workspace Preferences */}
          <section className="fluent-card p-5 space-y-5">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'تفضيلات الواجهة والجهاز' : 'Interface & Device Preferences'}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {isRtl
                  ? 'تُطبق فوراً وتُحفظ محلياً لهذا المتصفح.'
                  : 'Applied immediately and saved locally for this browser.'}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-[var(--muted)] mb-2">
                  {isRtl ? 'لغة العرض الحالية' : 'Active Display Language'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'ar', label: 'العربية (RTL)' },
                      { id: 'en', label: 'English (LTR)' },
                    ] as { id: Language; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLang(opt.id)}
                      className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        lang === opt.id
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--muted)] mb-2">
                  {isRtl ? 'سمة الألوان والمظهر' : 'Color Theme'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      theme === 'light'
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <Sun className="w-4 h-4 shrink-0 text-amber-500" />
                    <span>{isRtl ? 'الوضع النهاري' : 'Light Mode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      theme === 'dark'
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <Moon className="w-4 h-4 shrink-0" />
                    <span>{isRtl ? 'الوضع الداكن' : 'Dark Mode'}</span>
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--muted)] mb-2">
                  {isRtl ? 'كثافة الجداول والسجلات' : 'Table Row Density'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'compact', en: 'Compact', ar: 'مضغوط' },
                      { id: 'comfortable', en: 'Balanced', ar: 'متوازن' },
                      { id: 'spacious', en: 'Spacious', ar: 'واسع' },
                    ] as { id: TableDensity; en: string; ar: string }[]
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setTableDensity(d.id)}
                      className={`min-h-[44px] px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        tableDensity === d.id
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      {isRtl ? d.ar : d.en}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--muted)] mb-2">
                  {isRtl ? 'طريقة عرض القوائم الافتراضية' : 'Default Data Layout'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'list', en: 'List / Table', ar: 'قائمة / جدول' },
                      { id: 'grid', en: 'Mobile Cards Grid', ar: 'شبكة بطاقات' },
                    ] as { id: ViewLayoutMode; en: string; ar: string }[]
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewLayout(v.id)}
                      className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        viewLayout === v.id
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      {isRtl ? v.ar : v.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Regional, Fiscal & Organization Defaults */}
          <section className="fluent-card p-5 space-y-5">
            <div className="border-b border-[var(--border)] pb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  {isRtl ? 'الإعدادات الإقليمية والمالية للمنشأة' : 'Regional & Fiscal Defaults'}
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {isRtl
                    ? 'تُحفظ مركزياً في قاعدة بيانات SQLite لكل المستخدمين.'
                    : 'Stored centrally in SQLite for the entire organization.'}
                </p>
              </div>
              {state.organization && (
                <button
                  type="button"
                  onClick={() => {
                    if (can('enterprise:manage')) {
                      openCrudPage('organization', 'edit');
                    } else {
                      setActiveNav('enterprise');
                    }
                  }}
                  className={fluentBtnSubtleAccent}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'ملف المنشأة' : 'Organization'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            {state.organization && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-[var(--foreground)]">
                  {localize(state.organization.legalName, lang)}
                </p>
                <p className="text-[var(--muted)] font-mono">
                  {state.organization.code} · {state.organization.taxNumber} ·{' '}
                  {state.organization.timezone}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cfg-default-lang"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'اللغة الافتراضية للنظام' : 'Default System Language'}
                </label>
                <select
                  id="cfg-default-lang"
                  disabled={!canManage}
                  value={draft.defaultLanguage}
                  onChange={(e) => updateField('defaultLanguage', e.target.value as Language)}
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm"
                >
                  <option value="ar">العربية (Arabic)</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cfg-default-currency"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'العملة التشغيلية الافتراضية' : 'Default Currency'}
                </label>
                <select
                  id="cfg-default-currency"
                  disabled={!canManage}
                  value={draft.defaultCurrency}
                  onChange={(e) => updateField('defaultCurrency', e.target.value)}
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm"
                >
                  {state.currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {localize(c.name, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cfg-fy-month"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'شهر بداية السنة المالية' : 'Fiscal Year Start Month'}
                </label>
                <select
                  id="cfg-fy-month"
                  disabled={!canManage}
                  value={draft.fiscalYearStartMonth}
                  onChange={(e) => updateField('fiscalYearStartMonth', Number(e.target.value))}
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm"
                >
                  {MONTH_NAMES.map((m) => (
                    <option key={m.num} value={m.num}>
                      {isRtl ? m.ar : m.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cfg-date-format"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'تنسيق عرض التاريخ' : 'Date Format'}
                </label>
                <select
                  id="cfg-date-format"
                  disabled={!canManage}
                  value={draft.dateFormat}
                  onChange={(e) => updateField('dateFormat', e.target.value as DateFormatOption)}
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono"
                >
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                </select>
                <p className="text-[11px] text-[var(--muted)] mt-1 font-mono tabular-nums">
                  {isRtl ? 'معاينة:' : 'Preview:'} {sampleDatePreview}
                </p>
              </div>
            </div>
          </section>

          {/* Shelf.nu Inspired Label Studio Card */}
          <section className="fluent-card p-5 space-y-4 lg:col-span-2 border-[var(--primary)]/30 bg-[var(--surface-elevated)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--foreground)] flex items-center gap-2">
                  <Printer className="w-4 h-4 text-[var(--primary)]" />
                  <span>
                    {isRtl
                      ? 'استوديو طباعة وتخصيص الملصقات المادية'
                      : 'Physical Label & Barcode Print Studio'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                    <Sparkles className="w-3 h-3" />
                    <span>Shelf.nu Ready</span>
                  </span>
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {isRtl
                    ? 'طباعة رول طابعات حرارية (50×25 مم / 70×35 مم) أو ورق ملصقات A4، وتوليد رزم ملصقات فارغة للجرد الميداني.'
                    : 'Generate thermal roll stickers (Zebra/Dymo) or A4 batch sheets with instant blank tag onboarding.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLabelStudioOpen(true)}
                className={cn(fluentBtnPrimary, 'shrink-0 shadow-sm')}
              >
                <Printer className="w-4 h-4" />
                <span>{isRtl ? 'فتح استوديو الطباعة' : 'Open Label Studio'}</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
                <span className="font-semibold block mb-1 text-[var(--foreground)]">
                  {isRtl ? 'طابعات حرارية (Zebra/Dymo)' : 'Thermal Rolls (50x25mm)'}
                </span>
                <span className="text-[var(--muted)] text-[11px]">
                  {isRtl
                    ? 'ملصقات فردية ورول بمقاسات دقيقة ومقاومة للتعقيم الطبي.'
                    : 'Precision millimeter output formatted for roll printers.'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
                <span className="font-semibold block mb-1 text-[var(--foreground)]">
                  {isRtl ? 'ورق ملصقات مجمع A4' : 'A4 Sheet (24 Labels/Page)'}
                </span>
                <span className="text-[var(--muted)] text-[11px]">
                  {isRtl
                    ? 'توزيع 3 أعمدة × 8 صفوف للطباعة على طابعات المكاتب العادية.'
                    : 'Standard 3x8 Avery layout printable on any laser or inkjet printer.'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
                <span className="font-semibold block mb-1 text-[var(--foreground)]">
                  {isRtl ? 'ملصقات غير معرفة مسبقاً' : 'Pre-printed Blank Tags'}
                </span>
                <span className="text-[var(--muted)] text-[11px]">
                  {isRtl
                    ? 'اطبع رول ملصقات برقم تسلسلي، والصقها بالأجهزة ثم امسحها للربط الفوري.'
                    : 'Print rolls of unassigned tags; technicians scan on-site to register in 15s.'}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: ASSETS & BARCODE */}
      {tab === 'assets_barcode' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="fluent-card p-5 space-y-5">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'قواعد ترقيم الأصول والباركود' : 'Asset Tagging & Barcode Format'}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {isRtl
                  ? 'تخصيص بادئات الملصقات التلقائية للأصول الثابتة وأصناف المخزون.'
                  : 'Customize automatic label prefixes for fixed assets and warehouse SKUs.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cfg-asset-prefix"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'بادئة رمز الأصل' : 'Asset Tag Prefix'}
                </label>
                <input
                  id="cfg-asset-prefix"
                  type="text"
                  maxLength={16}
                  disabled={!canManage}
                  value={draft.assetTagPrefix}
                  onChange={(e) => updateField('assetTagPrefix', e.target.value.toUpperCase())}
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono uppercase"
                />
                <p className="text-[11px] text-[var(--muted)] mt-1.5 font-mono">
                  {isRtl ? 'مثال:' : 'Sample:'} {draft.assetTagPrefix || 'MND-AST'}-1042
                </p>
              </div>

              <div>
                <label
                  htmlFor="cfg-sku-prefix"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'بادئة رمز الصنف (SKU)' : 'Supply SKU Prefix'}
                </label>
                <input
                  id="cfg-sku-prefix"
                  type="text"
                  maxLength={16}
                  disabled={!canManage}
                  value={draft.supplySkuPrefix}
                  onChange={(e) => updateField('supplySkuPrefix', e.target.value.toUpperCase())}
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono uppercase"
                />
                <p className="text-[11px] text-[var(--muted)] mt-1.5 font-mono">
                  {isRtl ? 'مثال:' : 'Sample:'} {draft.supplySkuPrefix || 'MND-SKU'}-2042
                </p>
              </div>
            </div>

            <FluentSwitchRow
              id="cfg-auto-tags"
              label={
                isRtl
                  ? 'توليد رموز الباركود تلقائياً عند الإضافة'
                  : 'Auto-generate asset & SKU barcodes'
              }
              description={
                isRtl
                  ? 'إنشاء رمز تسلسلي موحد تلقائياً بالبادئة المعتمدة عند تسجيل أصل أو صنف جديد.'
                  : 'Automatically assign the next sequential tag using the configured prefix on creation.'
              }
              checked={draft.autoGenerateTags}
              disabled={!canManage}
              onChange={(next) => updateField('autoGenerateTags', next)}
            />
          </section>

          <section className="fluent-card p-5 space-y-5">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'تنبيهات الضمان والصيانة' : 'Warranty & Lifecycle Alerts'}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {isRtl
                  ? 'ضبط نافذة التنبيه المبكر لانتهاء ضمان الأجهزة الطبية والتقنية.'
                  : 'Control advance notice thresholds for expiring equipment warranties.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="cfg-warranty-days"
                className="block text-xs font-medium text-[var(--muted)] mb-1.5"
              >
                {isRtl ? 'تنبيه انتهاء الضمان قبل (أيام)' : 'Warranty Expiry Alert Window (Days)'}
              </label>
              <input
                id="cfg-warranty-days"
                type="number"
                min={0}
                max={730}
                disabled={!canManage}
                value={draft.warrantyAlertDays}
                onChange={(e) =>
                  updateField('warrantyAlertDays', Math.max(0, Number(e.target.value) || 0))
                }
                className="fluent-input w-full sm:w-48 min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
              />
              <p className="text-xs text-[var(--muted)] mt-2 leading-relaxed">
                {isRtl
                  ? `سيتم إبراز جميع الأصول التي ينتهي ضمانها خلال ${formatNumber(draft.warrantyAlertDays, lang)} يوم أو أقل في صندوق التنبيهات.`
                  : `Assets with warranty expiring within ${formatNumber(draft.warrantyAlertDays, lang)} days are surfaced in the operational alert inbox.`}
              </p>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: AUDIT, CUSTODY & SCAN */}
      {tab === 'audit_custody' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="fluent-card p-5 space-y-4">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'سياسات الجرد السنوي والميداني' : 'Annual & Physical Audit Policies'}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {isRtl
                  ? 'التحكم في سلوك حملات الجرد السنوي والماسح الضوئي.'
                  : 'Control annual inventory campaign defaults and scanner behavior.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="cfg-annual-fy"
                className="block text-xs font-medium text-[var(--muted)] mb-1.5"
              >
                {isRtl ? 'السنة المالية الافتراضية للجرد السنوي' : 'Default Annual Campaign Year'}
              </label>
              <input
                id="cfg-annual-fy"
                type="number"
                min={2020}
                max={2050}
                disabled={!canManage}
                value={draft.annualFiscalYear}
                onChange={(e) => updateField('annualFiscalYear', Number(e.target.value) || 2026)}
                className="fluent-input w-full sm:w-44 min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
              />
            </div>

            <FluentSwitchRow
              id="cfg-continuous-scan"
              label={
                isRtl
                  ? 'المسح المستمر بالباركود كخيار افتراضي'
                  : 'Continuous barcode scan by default'
              }
              description={
                isRtl
                  ? 'إبقاء نافذة الماسح مفتوحة بعد كل عملية مسح لتسريع جرد الغرف والأقسام.'
                  : 'Keep the scanner active after each scanned asset for rapid room-by-room counting.'
              }
              checked={draft.continuousBarcodeScanDefault}
              disabled={!canManage}
              onChange={(next) => updateField('continuousBarcodeScanDefault', next)}
            />

            <FluentSwitchRow
              id="cfg-unregistered-audit"
              label={
                isRtl
                  ? 'السماح بتسجيل ملصقات غير معرفة في النظام أثناء الجرد'
                  : 'Allow recording unregistered barcode tags during audit'
              }
              description={
                isRtl
                  ? 'تسجيل أي ملصق ممسوح غير موجود بالسجل تحت بند (غير مسجل) للمراجعة اللاحقة.'
                  : "Log unknown scanned barcodes as 'unregistered' findings for post-audit reconciliation."
              }
              checked={draft.allowUnregisteredAuditTags}
              disabled={!canManage}
              onChange={(next) => updateField('allowUnregisteredAuditTags', next)}
            />
          </section>

          <div className="space-y-5">
            <section className="fluent-card p-5 space-y-4">
              <div className="border-b border-[var(--border)] pb-3">
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  {isRtl ? 'حوكمة العهد والتسليم' : 'Custody & Handover Governance'}
                </h2>
              </div>

              <div>
                <label
                  htmlFor="cfg-custody-sla"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'مهلة إقرار استلام العهدة (أيام)' : 'Custody Acknowledgement SLA (Days)'}
                </label>
                <input
                  id="cfg-custody-sla"
                  type="number"
                  min={1}
                  max={90}
                  disabled={!canManage}
                  value={draft.custodyAckSlaDays}
                  onChange={(e) =>
                    updateField('custodyAckSlaDays', Math.max(1, Number(e.target.value) || 1))
                  }
                  className="fluent-input w-full sm:w-44 min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
                />
              </div>

              <FluentSwitchRow
                id="cfg-custody-checklist"
                label={
                  isRtl
                    ? 'إلزام قائمة فحص الحالة والملحقات عند تسليم العهدة'
                    : 'Require handover condition checklist'
                }
                description={
                  isRtl
                    ? 'التحقق الإلزامي من حالة الطاقة والملحقات والمعايرة قبل توقيع محضر التسليم.'
                    : 'Require verification of power, accessories, and calibration status before sign-off.'
                }
                checked={draft.requireCustodyChecklist}
                disabled={!canManage}
                onChange={(next) => updateField('requireCustodyChecklist', next)}
              />
            </section>

            {/* Local Device Scan Sound Settings */}
            <section className="fluent-card p-5 space-y-4">
              <div className="border-b border-[var(--border)] pb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    {isRtl ? 'الأصوات والتنبيهات اللمسية للماسح' : 'Scanner Audio & Haptics'}
                  </h2>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    {isRtl
                      ? 'تفضيل محلي لهذا الجهاز عند مسح الباركود أو رمز QR.'
                      : 'Per-device audio chime & haptic feedback for barcode scanning.'}
                  </p>
                </div>
                {soundMuted ? (
                  <VolumeX className="w-5 h-5 text-[var(--muted)] shrink-0" />
                ) : (
                  <Volume2 className="w-5 h-5 text-[var(--primary)] shrink-0" />
                )}
              </div>

              <FluentSwitchRow
                id="cfg-device-sound"
                label={
                  isRtl
                    ? 'تفعيل نغمات التأكيد والتحذير عند المسح'
                    : 'Enable scan confirmation chimes'
                }
                description={
                  isRtl
                    ? 'إصدار نغمة خفيفة عند نجاح المسح ونغمة تنبيه عند الملاحظات أو عدم التطابق.'
                    : 'Play a subtle success chime on verified scans and a warning tone on discrepancies.'
                }
                checked={!soundMuted}
                onChange={(enabled) => handleToggleSoundMuted(!enabled)}
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => playScanTone('success')}
                  className={fluentBtnSecondary}
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {isRtl ? 'اختبار نغمة النجاح' : 'Test Success Tone'}
                </button>
                <button
                  type="button"
                  onClick={() => playScanTone('warning')}
                  className={fluentBtnSecondary}
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  {isRtl ? 'اختبار نغمة التحذير' : 'Test Warning Tone'}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: INVENTORY & PROCUREMENT */}
      {tab === 'inventory_procurement' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="fluent-card p-5 space-y-5">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'ضبط المخزون والدفعات (FEFO)' : 'Stock Control & Expiry Policies'}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {isRtl
                  ? 'تحديد عتبات التنبيه لنقص المخزون وقرب انتهاء صلاحية الدفعات.'
                  : 'Set alert windows for expiring supply batches and low-stock thresholds.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cfg-expiry-days"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'تنبيه قرب انتهاء الصلاحية (أيام)' : 'Lot Expiry Alert Window (Days)'}
                </label>
                <input
                  id="cfg-expiry-days"
                  type="number"
                  min={0}
                  max={730}
                  disabled={!canManage}
                  value={draft.expiryAlertDays}
                  onChange={(e) =>
                    updateField('expiryAlertDays', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-low-stock-pct"
                  className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                >
                  {isRtl ? 'عتبة تنبيه انخفاض المخزون (%)' : 'Low Stock Alert Threshold (%)'}
                </label>
                <input
                  id="cfg-low-stock-pct"
                  type="number"
                  min={10}
                  max={300}
                  disabled={!canManage}
                  value={draft.lowStockThresholdPercent}
                  onChange={(e) =>
                    updateField(
                      'lowStockThresholdPercent',
                      Math.max(10, Number(e.target.value) || 100),
                    )
                  }
                  className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <FluentSwitchRow
              id="cfg-fefo"
              label={isRtl ? 'فرض الصرف حسب الأقدم صلاحية (FEFO)' : 'Enforce FEFO batch deduction'}
              description={
                isRtl
                  ? 'صرف الدفعات ذات تاريخ الانتهاء الأقرب تلقائياً وتجاوز الدفعات المحجورة أو المنتهية.'
                  : 'Automatically deduct from the earliest-expiring active batch while blocking quarantined lots.'
              }
              checked={draft.enforceFefoIssue}
              disabled={!canManage}
              onChange={(next) => updateField('enforceFefoIssue', next)}
            />
          </section>

          <section className="fluent-card p-5 space-y-5">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'ضوابط أوامر الشراء والتوريد' : 'Procurement & PO Controls'}
              </h2>
            </div>

            <div>
              <label
                htmlFor="cfg-po-limit"
                className="block text-xs font-medium text-[var(--muted)] mb-1.5"
              >
                {isRtl
                  ? `حد اعتماد أوامر الشراء (${draft.defaultCurrency})`
                  : `PO Manager Approval Threshold (${draft.defaultCurrency})`}
              </label>
              <input
                id="cfg-po-limit"
                type="number"
                min={0}
                step={500}
                disabled={!canManage}
                value={draft.requirePoApprovalAbove}
                onChange={(e) =>
                  updateField('requirePoApprovalAbove', Math.max(0, Number(e.target.value) || 0))
                }
                className="fluent-input w-full sm:w-56 min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
              />
              <p className="text-xs text-[var(--muted)] mt-2 leading-relaxed">
                {isRtl
                  ? `تتطلب أوامر الشراء التي تتجاوز قيمتها ${formatNumber(draft.requirePoApprovalAbove, lang)} ${draft.defaultCurrency} مراجعة واعتماداً إضافياً.`
                  : `Purchase orders exceeding ${formatNumber(draft.requirePoApprovalAbove, lang)} ${draft.defaultCurrency} require elevated approval before ordering.`}
              </p>
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: SECURITY & DATA */}
      {tab === 'security_data' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="fluent-card p-5 space-y-4">
              <div className="border-b border-[var(--border)] pb-3">
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  {isRtl ? 'الجلسات وسجل التدقيق' : 'Sessions & Audit Log Retention'}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="cfg-session-timeout"
                    className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                  >
                    {isRtl ? 'مهلة انتهاء الجلسة (دقيقة)' : 'Session Timeout (Minutes)'}
                  </label>
                  <input
                    id="cfg-session-timeout"
                    type="number"
                    min={15}
                    max={1440}
                    disabled={!canManage}
                    value={draft.sessionTimeoutMinutes}
                    onChange={(e) =>
                      updateField(
                        'sessionTimeoutMinutes',
                        Math.max(15, Number(e.target.value) || 480),
                      )
                    }
                    className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-log-retention"
                    className="block text-xs font-medium text-[var(--muted)] mb-1.5"
                  >
                    {isRtl ? 'فترة الاحتفاظ بسجل العمليات (أيام)' : 'Audit Log Retention (Days)'}
                  </label>
                  <input
                    id="cfg-log-retention"
                    type="number"
                    min={30}
                    max={3650}
                    disabled={!canManage}
                    value={draft.auditLogRetentionDays}
                    onChange={(e) =>
                      updateField(
                        'auditLogRetentionDays',
                        Math.max(30, Number(e.target.value) || 365),
                      )
                    }
                    className="fluent-input w-full min-h-[44px] sm:min-h-[38px] px-3 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[var(--muted)] font-mono">
                {isRtl ? 'آخر تحديث للسياسات:' : 'Last policy update:'}{' '}
                {formatDate(state.systemSettings.updatedAt, lang)}
              </p>
            </section>

            {/* Saved Views Management */}
            <section className="fluent-card p-5 space-y-4">
              <div className="border-b border-[var(--border)] pb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    {isRtl ? 'طرق العرض المحفوظة للجداول' : 'Saved Table Views'}
                  </h2>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    {isRtl
                      ? 'إدارة فلاتر العرض المحفوظة على هذا الجهاز.'
                      : 'Manage saved filter presets stored on this device.'}
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--muted)] tabular-nums">
                  {formatNumber(savedViews.length, lang)}
                </span>
              </div>

              {savedViews.length === 0 ? (
                <p className="text-xs text-[var(--muted)] py-4 text-center">
                  {isRtl
                    ? 'لا توجد طرق عرض محفوظة حتى الآن. يمكنك حفظ الفلاتر من شاشات الأصول والعهد والمخزون.'
                    : 'No saved table views yet. Save custom filter views from Assets, Custody, or Inventory.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg overflow-hidden">
                  {savedViews.map((sv) => (
                    <div
                      key={sv.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[var(--surface)]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--foreground)] truncate">
                          {sv.name}
                        </p>
                        <p className="text-[11px] text-[var(--muted)] font-mono truncate">
                          {sv.tableKey} · {sv.density}
                          {sv.filters?.search ? ` · "${String(sv.filters.search)}"` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTableView(sv.id)}
                        aria-label={isRtl ? 'حذف العرض' : 'Delete view'}
                        className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Backup & Maintenance Operations */}
          <section className="fluent-card p-5 space-y-4">
            <div className="border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {isRtl ? 'النسخ الاحتياطي وإعادة الضبط' : 'Backup & Maintenance Operations'}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {isRtl
                  ? 'تصدير نسخة JSON كاملة من قاعدة البيانات أو استعادة الإعدادات والبيانات الافتراضية.'
                  : 'Download a full JSON snapshot of the SQLite database or restore default configurations.'}
              </p>
            </div>

            {!canManage ? (
              <p className="text-xs text-[var(--muted)]">
                {isRtl
                  ? 'تصدير النسخ الاحتياطية وإعادة ضبط النظام متاح فقط لمدير النظام.'
                  : 'Database backup export and system reset are restricted to System Administrators.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/50 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {isRtl ? 'تصدير نسخة احتياطية' : 'Export Full Backup'}
                    </p>
                    <p className="text-xs text-[var(--muted)] mt-1">
                      {isRtl
                        ? 'تنزيل جميع الجداول والأصول والحركات في ملف JSON.'
                        : 'Download all assets, custody, stock, and GL data as JSON.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={downloadBackup}
                    className={`${fluentBtnSubtleAccent} w-full justify-center`}
                  >
                    <Download className="w-4 h-4" />
                    {isRtl ? 'تنزيل النسخة الاحتياطية' : 'Download Backup'}
                  </button>
                </div>

                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/50 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {isRtl ? 'استعادة الإعدادات الافتراضية' : 'Restore Policy Defaults'}
                    </p>
                    <p className="text-xs text-[var(--muted)] mt-1">
                      {isRtl
                        ? 'إرجاع سياسات الترميز والتنبيهات فقط دون المساس بالسجلات.'
                        : 'Reset system policy parameters only without altering asset or ledger records.'}
                    </p>
                  </div>
                  {restoreConfirm ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRestoreDefaults}
                        disabled={saving}
                        className={`${fluentBtnPrimary} flex-1 justify-center`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isRtl ? 'تأكيد الاستعادة' : 'Confirm Restore'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestoreConfirm(false)}
                        className={fluentBtnSecondary}
                      >
                        {isRtl ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRestoreConfirm(true)}
                      className={`${fluentBtnSecondary} w-full justify-center`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      {isRtl ? 'استعادة الافتراضي' : 'Restore Defaults'}
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/50 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {isRtl ? 'إعادة ضبط البيانات التجريبية' : 'Reset Sample Dataset'}
                    </p>
                    <p className="text-xs text-[var(--muted)] mt-1">
                      {isRtl
                        ? 'حذف التعديلات الحالية وإعادة تحميل البيانات التجريبية للمستشفى.'
                        : 'Erase runtime modifications and re-seed the hospital demo dataset.'}
                    </p>
                  </div>
                  {resetConfirm ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await resetDemoData();
                          setResetConfirm(false);
                        }}
                        className={`${fluentBtnDanger} flex-1 justify-center`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {isRtl ? 'تأكيد إعادة الضبط' : 'Confirm Reset'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetConfirm(false)}
                        className={fluentBtnSecondary}
                      >
                        {isRtl ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setResetConfirm(true)}
                      className={`${fluentBtnDanger} w-full justify-center`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      {isRtl ? 'إعادة ضبط قاعدة البيانات' : 'Reset Database'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
