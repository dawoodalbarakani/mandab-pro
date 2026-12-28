'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  Coins,
  Eye,
  FileSpreadsheet,
  Globe,
  Landmark,
  Layers,
  Pencil,
  Plus,
  Power,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { EnterpriseTabId, SavedTableView, useMandab } from './MandabContext';
import { cn, formatNumber, localize } from '@mandab/domain/legacy';
import {
  DataTableToolbar,
  EmptyState,
  getDensityClasses,
  InlineFieldError,
  StatusText,
} from './ui/primitives';
import { GlComposerModal } from './ui/GlComposerModal';
import { FluentPivot, ViewLayoutToggle, fluentBtnPrimary } from './ui/CrudPageLayout';

export default function EnterpriseView() {
  const {
    state,
    lang,
    can,
    tableDensity,
    setTableDensity,
    savedViews,
    saveTableView,
    deleteTableView,
    focusedEnterpriseTab,
    setFocusedEnterpriseTab,
    glComposerOpen,
    setGlComposerOpen,
    openCrudPage,
    createBranch,
    addExchangeRate,
    createPerson,
    createCompany,
    runDepreciation,
    viewLayout,
    setViewLayout,
  } = useMandab();

  const isRtl = lang === 'ar';
  const dc = getDensityClasses(tableDensity);
  const [tab, setTab] = useState<EnterpriseTabId>('organization');

  useEffect(() => {
    if (focusedEnterpriseTab) {
      setTab(focusedEnterpriseTab);
      setFocusedEnterpriseTab(null);
    }
  }, [focusedEnterpriseTab, setFocusedEnterpriseTab]);

  // Inline table search states
  const [fxQuery, setFxQuery] = useState('');
  const [catQuery, setCatQuery] = useState('');
  const [peopleQuery, setPeopleQuery] = useState('');
  const [compQuery, setCompQuery] = useState('');
  const [jeQuery, setJeQuery] = useState('');
  const [jeBookFilter, setJeBookFilter] = useState<string>('all');

  // Branch Modal
  const [branchModal, setBranchModal] = useState(false);
  const [bCode, setBCode] = useState('');
  const [bNameEn, setBNameEn] = useState('');
  const [bNameAr, setBNameAr] = useState('');
  const [bAddrEn, setBAddrEn] = useState('');
  const [bAddrAr, setBAddrAr] = useState('');
  const [bCityId, setBCityId] = useState(state.cities[0]?.id ?? '');
  const [bIsHq, setBIsHq] = useState(false);
  const [bSubmitted, setBSubmitted] = useState(false);

  // Exchange Rate Modal
  const [xrModal, setXrModal] = useState(false);
  const [xrFrom, setXrFrom] = useState('USD');
  const [xrTo, setXrTo] = useState('YER');
  const [xrRate, setXrRate] = useState('535.50');
  const [xrSource, setXrSource] = useState('Central Bank Spot');
  const [xrSubmitted, setXrSubmitted] = useState(false);

  // Person Modal
  const [personModal, setPersonModal] = useState(false);
  const [pCode, setPCode] = useState('');
  const [pNameEn, setPNameEn] = useState('');
  const [pNameAr, setPNameAr] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pBranchId, setPBranchId] = useState(state.branches[0]?.id ?? '');
  const [pSubmitted, setPSubmitted] = useState(false);

  // Company Modal
  const [compModal, setCompModal] = useState(false);
  const [cCode, setCCode] = useState('');
  const [cNameEn, setCNameEn] = useState('');
  const [cNameAr, setCNameAr] = useState('');
  const [cTax, setCTax] = useState('');
  const [cContact, setCContact] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cSubmitted, setCSubmitted] = useState(false);

  // Depreciation Run Modal + Dry-run Preview
  const [depModal, setDepModal] = useState(false);
  const [depBookId, setDepBookId] = useState(state.accountingBooks[0]?.id ?? 'bk-fin');
  const [depPeriod, setDepPeriod] = useState('2026-03');
  const [depRunning, setDepRunning] = useState(false);

  // Calculator state
  const [calcAmount, setCalcAmount] = useState('1000');
  const [calcCurr, setCalcCurr] = useState('USD');

  const computedConversion = useMemo(() => {
    const amt = parseFloat(calcAmount) || 0;
    if (calcCurr === 'YER') return amt;
    const rateObj = state.exchangeRates.find(
      (x) => x.fromCurrency === calcCurr && x.toCurrency === 'YER',
    );
    const rate = rateObj?.rate ?? (calcCurr === 'USD' ? 535.5 : calcCurr === 'SAR' ? 142.2 : 580);
    return amt * rate;
  }, [calcAmount, calcCurr, state.exchangeRates]);

  // Filtered datasets
  const filteredFx = useMemo(() => {
    const q = fxQuery.trim().toLowerCase();
    if (!q) return state.exchangeRates;
    return state.exchangeRates.filter((xr) =>
      `${xr.fromCurrency} ${xr.toCurrency} ${xr.source} ${xr.approvalStatus}`
        .toLowerCase()
        .includes(q),
    );
  }, [fxQuery, state.exchangeRates]);

  const filteredCats = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return state.assetCategories;
    return state.assetCategories.filter((c) =>
      `${c.code} ${c.name.en} ${c.name.ar} ${c.depreciationMethod}`.toLowerCase().includes(q),
    );
  }, [catQuery, state.assetCategories]);

  const filteredPeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    if (!q) return state.people;
    return state.people.filter((p) =>
      `${p.employeeCode} ${p.name.en} ${p.name.ar} ${p.email} ${p.phone}`.toLowerCase().includes(q),
    );
  }, [peopleQuery, state.people]);

  const filteredCompanies = useMemo(() => {
    const q = compQuery.trim().toLowerCase();
    if (!q) return state.companies;
    return state.companies.filter((c) =>
      `${c.code} ${c.name.en} ${c.name.ar} ${c.taxReference} ${c.contactPerson}`
        .toLowerCase()
        .includes(q),
    );
  }, [compQuery, state.companies]);

  const filteredJournals = useMemo(() => {
    const q = jeQuery.trim().toLowerCase();
    return state.journalEntries.filter((je) => {
      if (jeBookFilter !== 'all' && je.bookId !== jeBookFilter) return false;
      if (!q) return true;
      return `${je.entryNumber} ${je.accountingDate} ${je.description.en} ${je.description.ar}`
        .toLowerCase()
        .includes(q);
    });
  }, [jeBookFilter, jeQuery, state.journalEntries]);

  // Depreciation dry-run preview calculation
  const depPreview = useMemo(() => {
    const settings = state.assetBookSettings.filter((s) => s.bookId === depBookId);
    const conflict = state.depreciationRuns.some(
      (r) => r.bookId === depBookId && r.periodCode === depPeriod && r.status === 'posted',
    );
    const rows = settings.map((s) => {
      const asset = state.assets.find((a) => a.id === s.assetId);
      const months = Math.max(1, s.usefulLifeYears * 12);
      const netDepreciable = Math.max(0, s.depreciableBasis - s.residualValue);
      const rawMonthly = Math.round((netDepreciable / months) * 100) / 100;
      const maxRemaining = Math.max(0, s.currentBookValue - s.residualValue);
      const charge = Math.round(Math.min(rawMonthly, maxRemaining) * 100) / 100;
      const nextAccum = Math.round((s.accumulatedDepreciation + charge) * 100) / 100;
      const closingBv = Math.round((s.currentBookValue - charge) * 100) / 100;
      return {
        assetId: s.assetId,
        assetName: asset ? localize(asset.name, lang) : s.assetId,
        openingBv: s.currentBookValue,
        charge,
        nextAccum,
        closingBv,
      };
    });
    const totalCharge = Math.round(rows.reduce((sum, r) => sum + r.charge, 0) * 100) / 100;
    const book = state.accountingBooks.find((b) => b.id === depBookId);
    return { rows, totalCharge, conflict, currency: book?.functionalCurrency ?? 'YER' };
  }, [
    depBookId,
    depPeriod,
    lang,
    state.accountingBooks,
    state.assetBookSettings,
    state.assets,
    state.depreciationRuns,
  ]);

  // Inline Validation Handlers
  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBSubmitted(true);
    if (
      !bCode.trim() ||
      (!bNameEn.trim() && !bNameAr.trim()) ||
      (!bAddrEn.trim() && !bAddrAr.trim())
    )
      return;
    const res = await createBranch({
      branchCode: bCode.trim().toUpperCase(),
      name: { en: bNameEn.trim() || bNameAr.trim(), ar: bNameAr.trim() || bNameEn.trim() },
      address: { en: bAddrEn.trim() || bAddrAr.trim(), ar: bAddrAr.trim() || bAddrEn.trim() },
      countryCode: 'YE',
      cityId: bCityId,
      isHeadquarters: bIsHq,
    });
    if (res.ok) {
      setBranchModal(false);
      setBCode('');
      setBNameEn('');
      setBNameAr('');
      setBAddrEn('');
      setBAddrAr('');
      setBSubmitted(false);
    }
  };

  const handleAddExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setXrSubmitted(true);
    const parsedRate = parseFloat(xrRate);
    if (
      !xrFrom.trim() ||
      !xrTo.trim() ||
      !Number.isFinite(parsedRate) ||
      parsedRate <= 0 ||
      !xrSource.trim()
    )
      return;
    const res = await addExchangeRate({
      fromCurrency: xrFrom.trim().toUpperCase(),
      toCurrency: xrTo.trim().toUpperCase(),
      rate: parsedRate,
      source: xrSource.trim(),
    });
    if (res.ok) {
      setXrModal(false);
      setXrSubmitted(false);
    }
  };

  const handleCreatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setPSubmitted(true);
    if (!pCode.trim() || (!pNameEn.trim() && !pNameAr.trim())) return;
    const res = await createPerson({
      employeeCode: pCode.trim().toUpperCase(),
      name: { en: pNameEn.trim() || pNameAr.trim(), ar: pNameAr.trim() || pNameEn.trim() },
      email: pEmail.trim(),
      phone: pPhone.trim(),
      title: { en: 'Asset Custodian', ar: 'أمين عهدة أصول' },
      branchId: pBranchId,
      departmentId: state.departments[0]?.id ?? 'dept-icu',
    });
    if (res.ok) {
      setPersonModal(false);
      setPCode('');
      setPNameEn('');
      setPNameAr('');
      setPEmail('');
      setPPhone('');
      setPSubmitted(false);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCSubmitted(true);
    if (!cCode.trim() || !cTax.trim() || (!cNameEn.trim() && !cNameAr.trim())) return;
    const res = await createCompany({
      code: cCode.trim().toUpperCase(),
      name: { en: cNameEn.trim() || cNameAr.trim(), ar: cNameAr.trim() || cNameEn.trim() },
      taxReference: cTax.trim(),
      contactPerson: cContact.trim(),
      phone: cPhone.trim(),
      city: { en: "Sana'a", ar: 'صنعاء' },
      countryCode: 'YE',
    });
    if (res.ok) {
      setCompModal(false);
      setCCode('');
      setCNameEn('');
      setCNameAr('');
      setCTax('');
      setCContact('');
      setCPhone('');
      setCSubmitted(false);
    }
  };

  const handleRunDepreciation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (depPreview.conflict || depPreview.totalCharge <= 0) return;
    setDepRunning(true);
    const res = await runDepreciation({
      bookId: depBookId,
      periodCode: depPeriod,
    });
    setDepRunning(false);
    if (res.ok) {
      setDepModal(false);
    }
  };

  const applyJournalView = (view: SavedTableView) => {
    setTableDensity(view.density);
    if (typeof view.filters.query === 'string') setJeQuery(view.filters.query);
    if (typeof view.filters.bookId === 'string') setJeBookFilter(view.filters.bookId);
  };

  const org = state.organization;

  const tabs: {
    id: EnterpriseTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'organization', label: isRtl ? 'الملف المؤسسي' : 'Organization', icon: Landmark },
    {
      id: 'branches',
      label: isRtl ? `الفروع (${state.branches.length})` : `Branches (${state.branches.length})`,
      icon: Building2,
    },
    { id: 'currencies', label: isRtl ? 'العملات والصرف' : 'Currencies & FX', icon: Coins },
    { id: 'regional', label: isRtl ? 'المناطق والتوقيت' : 'Regional', icon: Globe },
    { id: 'classification', label: isRtl ? 'التصنيفات والحالات' : 'Classification', icon: Layers },
    {
      id: 'people',
      label: isRtl
        ? `الأفراد والموردون (${state.people.length + state.companies.length})`
        : `People & Vendors (${state.people.length + state.companies.length})`,
      icon: Users,
    },
    {
      id: 'books',
      label: isRtl
        ? `الدفاتر والأستاذ (${state.journalEntries.length})`
        : `Dual-Book & GL (${state.journalEntries.length})`,
      icon: FileSpreadsheet,
    },
  ];

  const inputClass = 'fluent-input w-full min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm';

  return (
    <div className="space-y-5 pb-10">
      {/* Microsoft Fluent 2 Enterprise Header */}
      <div className="fluent-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--primary)] mb-1">
            <Landmark className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isRtl
                ? 'إدارة المؤسسة والأبعاد المالية المزدوجة'
                : 'Enterprise Fixed Assets & Financial Dimensions'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--foreground)] truncate">
            {org ? localize(org.legalName, lang) : 'Al-Barakani Enterprise Holdings Ltd.'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
            {isRtl
              ? 'كيان قانوني موحد متعدد الفروع والعملات مع فصل كامل بين الدفتر التجاري (IFRS) والضريبي (قانون 17).'
              : 'Single legal entity with multi-branch governance, functional currency integrity, and segregated IFRS & Tax books.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0 border-t lg:border-t-0 lg:border-s border-[var(--border)] pt-3 lg:pt-0 lg:ps-5">
          <div>
            <div className="text-[11px] text-[var(--muted)]">
              {isRtl ? 'العملة الوظيفية' : 'Functional CCY'}
            </div>
            <div className="text-sm font-mono font-bold text-[var(--foreground)]">
              {org?.functionalCurrencyCode ?? 'YER'} · YE
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--muted)]">
              {isRtl ? 'القيود المرحّلة' : 'GL Entries'}
            </div>
            <div className="text-sm font-mono font-bold text-[var(--primary)] tabular-nums">
              {formatNumber(state.journalEntries.length, lang)}
            </div>
          </div>
          {can('enterprise:manage') && (
            <button
              type="button"
              onClick={() => openCrudPage('journal_entry', 'create')}
              className={fluentBtnPrimary}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{isRtl ? 'قيد يومية جديد' : 'New GL Entry'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Fluent 2 Pivot Tabs */}
      <FluentPivot
        ariaLabel={isRtl ? 'أبعاد المؤسسة' : 'Enterprise dimensions'}
        value={tab}
        onChange={setTab}
        items={tabs}
      />

      {/* Tab 1: Organization */}
      {tab === 'organization' && org && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 fluent-card p-5 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--foreground)] flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[var(--primary)]" />
                <span>
                  {isRtl ? 'بيانات الكيان القانوني الرئيسي' : 'Legal Entity & Corporate Profile'}
                </span>
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openCrudPage('organization', 'print')}
                  className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--foreground)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <span>{isRtl ? 'طباعة' : 'Print'}</span>
                </button>
                {can('enterprise:manage') && (
                  <button
                    type="button"
                    onClick={() => openCrudPage('organization', 'edit')}
                    className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--foreground)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>{isRtl ? 'تعديل المنظمة' : 'Edit Organization'}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 border-t border-[var(--border)] pt-2">
              {[
                {
                  label: isRtl ? 'الاسم القانوني الرسمي' : 'Legal Entity Name',
                  value: localize(org.legalName, lang),
                  mono: false,
                },
                {
                  label: isRtl ? 'رقم السجل التجاري' : 'Commercial Registration',
                  value: org.registrationRef,
                  mono: true,
                },
                {
                  label: isRtl ? 'الرقم الضريبي الموحد' : 'Tax Reference Number',
                  value: org.taxNumber,
                  mono: true,
                },
                {
                  label: isRtl ? 'العملة الوظيفية المعتمدة' : 'Functional Currency',
                  value: `${org.functionalCurrencyCode} (YER)`,
                  mono: true,
                },
                {
                  label: isRtl ? 'بداية السنة المالية' : 'Fiscal Year Start',
                  value: `${org.fiscalYearStart} · Jan 01`,
                  mono: true,
                },
                {
                  label: isRtl ? 'المنطقة الزمنية' : 'Timezone',
                  value: `${org.timezone} (UTC+3)`,
                  mono: true,
                },
              ].map((field) => (
                <div key={field.label} className="py-3 border-b border-[var(--border)]">
                  <div className="text-[11px] text-[var(--muted)]">{field.label}</div>
                  <div
                    className={cn(
                      'text-sm font-semibold text-[var(--foreground)] mt-0.5',
                      field.mono && 'font-mono tabular-nums',
                    )}
                  >
                    {field.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
              <span>{isRtl ? 'الامتثال والرقابة المؤسسية' : 'Compliance & Governance'}</span>
            </h3>
            <ul className="space-y-3 text-xs text-[var(--muted)] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isRtl
                    ? 'فصل كامل بين الدفتر التجاري (IFRS) والدفتر الضريبي (قانون 17).'
                    : 'Strict segregation between IFRS commercial book and Tax Law No. 17 book.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isRtl
                    ? 'دقة حسابية عشرية ثابتة مع اعتماد كامل بالريال اليمني (YER).'
                    : 'Fixed-precision decimal arithmetic denominated in functional YER.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isRtl
                    ? 'إلزامية تدقيق الحركة والتوقيع الرقمي للعهد وتسليم الأصول.'
                    : 'Mandated audit trail and digital sign-off for all asset custody handovers.'}
                </span>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Tab 2: Branches */}
      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'فروع ومراكز المنشأة' : 'Enterprise Branches & Operating Centers'}
            </h2>
            {can('enterprise:manage') && (
              <button
                type="button"
                onClick={() => openCrudPage('branch', 'create')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isRtl ? 'إضافة فرع' : 'Add Branch'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {state.branches.map((b) => (
              <article
                key={b.id}
                onClick={() => openCrudPage('branch', 'view', b.id)}
                className="fluent-card text-start p-4 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--muted)] mb-2">
                    <span className="font-semibold text-[var(--primary)]">{b.branchCode}</span>
                    {b.isHeadquarters && (
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">
                        {isRtl ? 'المقر الرئيسي' : 'HQ'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">
                    {localize(b.name, lang)}
                  </h3>
                  <p className="text-xs text-[var(--muted)] mt-1 line-clamp-2">
                    {localize(b.address, lang)}
                  </p>
                </div>
                <div className="space-y-2.5">
                  <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
                    <span className="font-mono text-[var(--muted)]">{b.countryCode}</span>
                    <StatusText
                      tone={b.status === 'active' ? 'ok' : 'neutral'}
                      label={
                        b.status === 'active'
                          ? isRtl
                            ? 'نشط'
                            : 'Active'
                          : isRtl
                            ? 'غير نشط'
                            : 'Inactive'
                      }
                      showIcon={false}
                    />
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-1 pt-2 border-t border-[var(--border)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openCrudPage('branch', 'view', b.id)}
                      title={isRtl ? 'عرض' : 'View'}
                      aria-label={isRtl ? 'عرض' : 'View'}
                      className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openCrudPage('branch', 'print', b.id)}
                      title={isRtl ? 'طباعة' : 'Print'}
                      aria-label={isRtl ? 'طباعة' : 'Print'}
                      className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    {can('enterprise:manage') && (
                      <>
                        <button
                          type="button"
                          onClick={() => openCrudPage('branch', 'edit', b.id)}
                          title={isRtl ? 'تعديل' : 'Edit'}
                          aria-label={isRtl ? 'تعديل' : 'Edit'}
                          className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--primary)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openCrudPage('branch', 'disable', b.id)}
                          title={
                            b.status === 'active'
                              ? isRtl
                                ? 'تعطيل'
                                : 'Disable'
                              : isRtl
                                ? 'تفعيل'
                                : 'Enable'
                          }
                          aria-label={
                            b.status === 'active'
                              ? isRtl
                                ? 'تعطيل'
                                : 'Disable'
                              : isRtl
                                ? 'تفعيل'
                                : 'Enable'
                          }
                          className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-400 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        {!b.isHeadquarters && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('branch', 'delete', b.id)}
                            title={isRtl ? 'حذف' : 'Delete'}
                            aria-label={isRtl ? 'حذف' : 'Delete'}
                            className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 cursor-pointer ms-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Cost Centers Full CRUD Section */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 mt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {isRtl ? 'مراكز التكلفة' : 'Cost Centers'}
              </h2>
              <div className="flex items-center gap-2">
                <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
                {can('enterprise:manage') && (
                  <button
                    type="button"
                    onClick={() => openCrudPage('cost_center', 'create')}
                    className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--foreground)] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>{isRtl ? 'إضافة مركز تكلفة' : 'Add Cost Center'}</span>
                  </button>
                )}
              </div>
            </div>
            {viewLayout === 'grid' ? (
              state.costCenters.length === 0 ? (
                <EmptyState
                  compact
                  title={isRtl ? 'لا توجد مراكز تكلفة' : 'No cost centers configured'}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {state.costCenters.map((cc) => {
                    const br = state.branches.find((b) => b.id === cc.branchId);
                    return (
                      <article
                        key={cc.id}
                        onClick={() => openCrudPage('cost_center', 'view', cc.id)}
                        className="fluent-card p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="font-semibold text-[var(--primary)]">{cc.code}</span>
                            <span className="text-[var(--muted)]">
                              {br ? localize(br.name, lang) : cc.branchId}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-[var(--foreground)]">
                            {localize(cc.name, lang)}
                          </h3>
                          <p className="text-xs text-[var(--muted)]">{cc.managerName || '—'}</p>
                        </div>
                        <div
                          className="flex items-center justify-end gap-1 pt-2 border-t border-[var(--border)]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openCrudPage('cost_center', 'view', cc.id)}
                            aria-label={isRtl ? 'عرض' : 'View'}
                            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {can('enterprise:manage') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('cost_center', 'edit', cc.id)}
                              aria-label={isRtl ? 'تعديل' : 'Edit'}
                              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openCrudPage('cost_center', 'print', cc.id)}
                            aria-label={isRtl ? 'طباعة' : 'Print'}
                            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {can('enterprise:manage') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('cost_center', 'delete', cc.id)}
                              aria-label={isRtl ? 'حذف' : 'Delete'}
                              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الرمز' : 'Code'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الاسم' : 'Name'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الفرع' : 'Branch'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'المسؤول' : 'Manager'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {state.costCenters.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState
                            compact
                            title={isRtl ? 'لا توجد مراكز تكلفة' : 'No cost centers configured'}
                          />
                        </td>
                      </tr>
                    ) : (
                      state.costCenters.map((cc) => {
                        const br = state.branches.find((b) => b.id === cc.branchId);
                        return (
                          <tr
                            key={cc.id}
                            onClick={() => openCrudPage('cost_center', 'view', cc.id)}
                            className="hover:bg-[var(--surface-muted)]/60 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <td
                              className={cn(
                                dc.cell,
                                'font-mono font-semibold text-[var(--primary)]',
                              )}
                            >
                              {cc.code}
                            </td>
                            <td className={cn(dc.cell, 'font-medium text-[var(--foreground)]')}>
                              {localize(cc.name, lang)}
                            </td>
                            <td className={cn(dc.cell, 'text-[var(--muted)]')}>
                              {br ? localize(br.name, lang) : cc.branchId}
                            </td>
                            <td className={cn(dc.cell, 'text-[var(--muted)]')}>
                              {cc.managerName || '—'}
                            </td>
                            <td
                              className={cn(dc.cell, 'text-end')}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-0.5">
                                {can('enterprise:manage') && (
                                  <button
                                    type="button"
                                    onClick={() => openCrudPage('cost_center', 'edit', cc.id)}
                                    title={isRtl ? 'تعديل' : 'Edit'}
                                    className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('cost_center', 'print', cc.id)}
                                  title={isRtl ? 'طباعة' : 'Print'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                                {can('enterprise:manage') && (
                                  <button
                                    type="button"
                                    onClick={() => openCrudPage('cost_center', 'delete', cc.id)}
                                    title={isRtl ? 'حذف' : 'Delete'}
                                    className="p-1.5 rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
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
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Currencies & FX */}
      {tab === 'currencies' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <DataTableToolbar
              lang={lang}
              tableKey="enterprise_fx"
              searchValue={fxQuery}
              onSearchChange={setFxQuery}
              searchPlaceholder={isRtl ? 'بحث في العملات أو المصدر...' : 'Search pair or source...'}
              density={tableDensity}
              onDensityChange={setTableDensity}
              savedViews={savedViews}
              currentFilters={{ query: fxQuery }}
              onApplyView={(v) => {
                setTableDensity(v.density);
                if (typeof v.filters.query === 'string') setFxQuery(v.filters.query);
              }}
              onSaveView={saveTableView}
              onDeleteView={deleteTableView}
              resultCount={filteredFx.length}
              rightSlot={
                <div className="flex items-center gap-2">
                  <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
                  {can('enterprise:manage') && (
                    <button
                      type="button"
                      onClick={() => openCrudPage('exchange_rate', 'create')}
                      className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 rounded bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'إضافة سعر صرف' : 'Add Rate'}</span>
                    </button>
                  )}
                </div>
              }
            />

            {viewLayout === 'grid' ? (
              filteredFx.length === 0 ? (
                <EmptyState
                  compact
                  title={isRtl ? 'لا توجد أسعار صرف مطابقة' : 'No matching exchange rates'}
                  actionLabel={isRtl ? 'مسح البحث' : 'Clear search'}
                  onAction={() => setFxQuery('')}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredFx.map((xr) => (
                    <article
                      key={xr.id}
                      onClick={() => openCrudPage('exchange_rate', 'view', xr.id)}
                      className="fluent-card p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-bold text-[var(--foreground)]">
                            {xr.fromCurrency} → {xr.toCurrency}
                          </div>
                          <div className="text-[11px] text-[var(--muted)] mt-0.5">{xr.source}</div>
                        </div>
                        <StatusText
                          tone={
                            xr.approvalStatus === 'approved'
                              ? 'ok'
                              : xr.approvalStatus === 'rejected'
                                ? 'err'
                                : 'warn'
                          }
                          label={xr.approvalStatus}
                        />
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                        <span className="font-mono text-base font-bold tabular-nums text-[var(--primary)]">
                          {formatNumber(xr.rate, lang)} {xr.toCurrency}
                        </span>
                        <div
                          className="flex items-center gap-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {can('enterprise:manage') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('exchange_rate', 'edit', xr.id)}
                              aria-label={isRtl ? 'تعديل' : 'Edit'}
                              className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openCrudPage('exchange_rate', 'print', xr.id)}
                            aria-label={isRtl ? 'طباعة' : 'Print'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {can('enterprise:manage') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('exchange_rate', 'delete', xr.id)}
                              aria-label={isRtl ? 'حذف' : 'Delete'}
                              className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الزوج' : 'Pair'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'السعر' : 'Rate'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'المصدر' : 'Source'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الحالة' : 'Status'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredFx.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState
                            compact
                            title={
                              isRtl ? 'لا توجد أسعار صرف مطابقة' : 'No matching exchange rates'
                            }
                            actionLabel={isRtl ? 'مسح البحث' : 'Clear search'}
                            onAction={() => setFxQuery('')}
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredFx.map((xr) => (
                        <tr
                          key={xr.id}
                          onClick={() => openCrudPage('exchange_rate', 'view', xr.id)}
                          className="hover:bg-[var(--surface-muted)]/60 transition-colors whitespace-nowrap align-middle cursor-pointer"
                        >
                          <td
                            className={cn(
                              dc.cell,
                              'font-mono font-semibold text-[var(--foreground)]',
                            )}
                          >
                            {xr.fromCurrency} → {xr.toCurrency}
                          </td>
                          <td
                            className={cn(
                              dc.cell,
                              'font-mono font-semibold tabular-nums text-end text-[var(--primary)]',
                            )}
                          >
                            {formatNumber(xr.rate, lang)} {xr.toCurrency}
                          </td>
                          <td className={cn(dc.cell, 'text-[var(--muted)]')}>{xr.source}</td>
                          <td className={dc.cell}>
                            <StatusText
                              tone={
                                xr.approvalStatus === 'approved'
                                  ? 'ok'
                                  : xr.approvalStatus === 'rejected'
                                    ? 'err'
                                    : 'warn'
                              }
                              label={xr.approvalStatus}
                            />
                          </td>
                          <td
                            className={cn(dc.cell, 'text-end')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-0.5">
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('exchange_rate', 'edit', xr.id)}
                                  title={isRtl ? 'تعديل' : 'Edit'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCrudPage('exchange_rate', 'print', xr.id)}
                                title={isRtl ? 'طباعة' : 'Print'}
                                className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('exchange_rate', 'delete', xr.id)}
                                  title={isRtl ? 'حذف' : 'Delete'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)] flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[var(--primary)]" />
              <span>{isRtl ? 'محول العملات الفوري' : 'Live FX Converter'}</span>
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'المبلغ' : 'Amount'}
                </label>
                <input
                  type="number"
                  value={calcAmount}
                  onChange={(e) => setCalcAmount(e.target.value)}
                  className={cn(inputClass, 'font-mono tabular-nums')}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'العملة' : 'Currency'}
                </label>
                <select
                  value={calcCurr}
                  onChange={(e) => setCalcCurr(e.target.value)}
                  className={inputClass}
                >
                  <option value="USD">USD</option>
                  <option value="SAR">SAR</option>
                  <option value="EUR">EUR</option>
                  <option value="YER">YER</option>
                </select>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--primary-soft)]/50 p-4 text-center">
                <div className="text-[11px] text-[var(--muted)] font-medium">
                  {isRtl ? 'القيمة المعادلة (YER)' : 'Functional Equivalent'}
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-[var(--primary)] mt-1">
                  {formatNumber(computedConversion, lang)} YER
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Regional */}
      {tab === 'regional' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'الدول والمدن المعتمدة' : 'Supported Countries & Cities'}
            </h2>
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg overflow-hidden">
              {state.countries.map((c) => (
                <div
                  key={c.code}
                  className="px-4 py-3 flex items-center justify-between gap-3 bg-[var(--surface)]"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--foreground)]">
                      {localize(c.name, lang)}{' '}
                      <span className="font-mono text-[var(--muted)]">({c.code})</span>
                    </div>
                    <div className="text-[11px] font-mono text-[var(--muted)] mt-0.5">
                      {c.phoneCode} · {c.currencyCode}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--muted)] tabular-nums">
                    {state.cities.filter((ct) => ct.countryCode === c.code).length}{' '}
                    {isRtl ? 'مدن' : 'cities'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'اللغات والتوقيتات' : 'Languages & Timezones'}
            </h2>
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {isRtl ? 'اللغات' : 'Languages'}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {state.languages.map((l) => (
                  <div
                    key={l.code}
                    className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40"
                  >
                    <div className="text-xs font-semibold text-[var(--foreground)]">
                      {localize(l.name, lang)}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--primary)] uppercase mt-0.5">
                      {l.direction}
                      {l.isDefault ? ' · default' : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {isRtl ? 'التوقيتات' : 'Timezones'}
              </h3>
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg overflow-hidden">
                {state.timezones.map((tz) => (
                  <div
                    key={tz.code}
                    className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-[var(--surface)]"
                  >
                    <span className="font-medium text-[var(--foreground)]">
                      {localize(tz.name, lang)}
                    </span>
                    <span className="font-mono text-[var(--muted)]">{tz.offsetStr}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Classification */}
      {tab === 'classification' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <DataTableToolbar
              lang={lang}
              tableKey="enterprise_categories"
              searchValue={catQuery}
              onSearchChange={setCatQuery}
              searchPlaceholder={isRtl ? 'بحث في التصنيفات...' : 'Search categories...'}
              density={tableDensity}
              onDensityChange={setTableDensity}
              savedViews={savedViews}
              currentFilters={{ query: catQuery }}
              onApplyView={(v) => {
                setTableDensity(v.density);
                if (typeof v.filters.query === 'string') setCatQuery(v.filters.query);
              }}
              onSaveView={saveTableView}
              onDeleteView={deleteTableView}
              resultCount={filteredCats.length}
              rightSlot={
                <div className="flex items-center gap-2">
                  <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
                  {can('enterprise:manage') && (
                    <button
                      type="button"
                      onClick={() => openCrudPage('category', 'create')}
                      className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 rounded bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'إضافة فئة' : 'Add Category'}</span>
                    </button>
                  )}
                </div>
              }
            />
            {viewLayout === 'grid' ? (
              filteredCats.length === 0 ? (
                <EmptyState
                  compact
                  title={isRtl ? 'لا توجد تصنيفات مطابقة' : 'No matching categories'}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCats.map((cat) => (
                    <article
                      key={cat.id}
                      onClick={() => openCrudPage('category', 'view', cat.id)}
                      className="fluent-card p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                          <span className="font-semibold text-[var(--primary)]">{cat.code}</span>
                          <span className="text-[var(--muted)] tabular-nums">
                            {cat.usefulLifeYears}y · {cat.depreciationMethod}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--foreground)]">
                          {localize(cat.name, lang)}
                        </h3>
                      </div>
                      <div
                        className="flex items-center justify-end gap-0.5 pt-2 border-t border-[var(--border)]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openCrudPage('category', 'view', cat.id)}
                          aria-label={isRtl ? 'عرض' : 'View'}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {can('enterprise:manage') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('category', 'edit', cat.id)}
                            aria-label={isRtl ? 'تعديل' : 'Edit'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openCrudPage('category', 'print', cat.id)}
                          aria-label={isRtl ? 'طباعة' : 'Print'}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {can('enterprise:manage') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('category', 'delete', cat.id)}
                            aria-label={isRtl ? 'حذف' : 'Delete'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الكود' : 'Code'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'التصنيف' : 'Category'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'العمر الافتراضي' : 'Useful Life'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'طريقة الإهلاك' : 'Method'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredCats.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState
                            compact
                            title={isRtl ? 'لا توجد تصنيفات مطابقة' : 'No matching categories'}
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredCats.map((cat) => (
                        <tr
                          key={cat.id}
                          onClick={() => openCrudPage('category', 'view', cat.id)}
                          className="hover:bg-[var(--surface-muted)]/60 whitespace-nowrap align-middle cursor-pointer"
                        >
                          <td
                            className={cn(
                              dc.cell,
                              'font-mono font-semibold text-[var(--foreground)]',
                            )}
                          >
                            {cat.code}
                          </td>
                          <td className={cn(dc.cell, 'font-medium text-[var(--foreground)]')}>
                            {localize(cat.name, lang)}
                          </td>
                          <td
                            className={cn(
                              dc.cell,
                              'font-mono tabular-nums text-end text-[var(--foreground)]',
                            )}
                          >
                            {cat.usefulLifeYears}y
                          </td>
                          <td className={cn(dc.cell, 'font-mono text-[var(--muted)]')}>
                            {cat.depreciationMethod}
                          </td>
                          <td
                            className={cn(dc.cell, 'text-end')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-0.5">
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('category', 'edit', cat.id)}
                                  title={isRtl ? 'تعديل' : 'Edit'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCrudPage('category', 'print', cat.id)}
                                title={isRtl ? 'طباعة' : 'Print'}
                                className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('category', 'delete', cat.id)}
                                  title={isRtl ? 'حذف' : 'Delete'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'حالات الأصول' : 'Asset Condition Definitions'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {state.conditions.map((c) => (
                <div
                  key={c.code}
                  className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 space-y-1.5"
                >
                  <StatusText
                    tone={c.isOperational ? 'ok' : 'err'}
                    label={
                      c.isOperational
                        ? isRtl
                          ? 'تشغيلي'
                          : 'Operational'
                        : isRtl
                          ? 'غير تشغيلي'
                          : 'Impaired'
                    }
                    showIcon={false}
                  />
                  <div className="text-sm font-semibold text-[var(--foreground)]">
                    {localize(c.name, lang)}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--muted)] uppercase">
                    {c.code}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: People & Vendors */}
      {tab === 'people' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {isRtl ? 'أمناء العهد والموظفون' : 'Custodians & Personnel'}
              </h2>
              {can('enterprise:manage') && (
                <button
                  type="button"
                  onClick={() => openCrudPage('person', 'create')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'إضافة فرد' : 'Add Person'}</span>
                </button>
              )}
            </div>
            <DataTableToolbar
              lang={lang}
              tableKey="enterprise_people"
              searchValue={peopleQuery}
              onSearchChange={setPeopleQuery}
              searchPlaceholder={isRtl ? 'بحث في الموظفين...' : 'Search personnel...'}
              density={tableDensity}
              onDensityChange={setTableDensity}
              savedViews={savedViews}
              currentFilters={{ query: peopleQuery }}
              onApplyView={(v) => {
                setTableDensity(v.density);
                if (typeof v.filters.query === 'string') setPeopleQuery(v.filters.query);
              }}
              onSaveView={saveTableView}
              onDeleteView={deleteTableView}
              resultCount={filteredPeople.length}
              rightSlot={
                <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              }
            />
            {viewLayout === 'grid' ? (
              filteredPeople.length === 0 ? (
                <EmptyState compact title={isRtl ? 'لا توجد نتائج' : 'No matching personnel'} />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredPeople.map((p) => (
                    <article
                      key={p.id}
                      onClick={() => openCrudPage('person', 'view', p.id)}
                      className="fluent-card p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="font-mono text-[11px] font-semibold text-[var(--primary)]">
                          {p.employeeCode}
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--foreground)]">
                          {localize(p.name, lang)}
                        </h3>
                        <p className="text-xs text-[var(--muted)]">{localize(p.title, lang)}</p>
                        <p className="text-[11px] font-mono text-[var(--muted)] truncate">
                          {[p.email, p.phone].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </div>
                      <div
                        className="flex items-center justify-end gap-0.5 pt-2 border-t border-[var(--border)]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openCrudPage('person', 'view', p.id)}
                          aria-label={isRtl ? 'عرض' : 'View'}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {can('enterprise:manage') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('person', 'edit', p.id)}
                            aria-label={isRtl ? 'تعديل' : 'Edit'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openCrudPage('person', 'print', p.id)}
                          aria-label={isRtl ? 'طباعة' : 'Print'}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {can('enterprise:manage') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('person', 'delete', p.id)}
                            aria-label={isRtl ? 'حذف' : 'Delete'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الرقم الوظيفي' : 'Code'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الاسم' : 'Name'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'المسمى' : 'Title'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'التواصل' : 'Contact'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredPeople.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState
                            compact
                            title={isRtl ? 'لا توجد نتائج' : 'No matching personnel'}
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredPeople.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => openCrudPage('person', 'view', p.id)}
                          className="hover:bg-[var(--surface-muted)]/60 transition-colors whitespace-nowrap align-middle cursor-pointer"
                        >
                          <td
                            className={cn(dc.cell, 'font-mono font-semibold text-[var(--primary)]')}
                          >
                            {p.employeeCode}
                          </td>
                          <td className={cn(dc.cell, 'font-medium text-[var(--foreground)]')}>
                            {localize(p.name, lang)}
                          </td>
                          <td className={cn(dc.cell, 'text-[var(--muted)]')}>
                            {localize(p.title, lang)}
                          </td>
                          <td className={cn(dc.cell, 'text-[var(--muted)] font-mono')}>
                            {[p.email, p.phone].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td
                            className={cn(dc.cell, 'text-end')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-0.5">
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('person', 'edit', p.id)}
                                  title={isRtl ? 'تعديل' : 'Edit'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCrudPage('person', 'print', p.id)}
                                title={isRtl ? 'طباعة' : 'Print'}
                                className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('person', 'delete', p.id)}
                                  title={isRtl ? 'حذف' : 'Delete'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {isRtl ? 'الشركات والموردون المعتمدون' : 'Companies & Approved Vendors'}
              </h2>
              {can('enterprise:manage') && (
                <button
                  type="button"
                  onClick={() => openCrudPage('company', 'create')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'إضافة مورد' : 'Add Vendor'}</span>
                </button>
              )}
            </div>
            <DataTableToolbar
              lang={lang}
              tableKey="enterprise_companies"
              searchValue={compQuery}
              onSearchChange={setCompQuery}
              searchPlaceholder={isRtl ? 'بحث في الشركات...' : 'Search vendors...'}
              density={tableDensity}
              onDensityChange={setTableDensity}
              savedViews={savedViews}
              currentFilters={{ query: compQuery }}
              onApplyView={(v) => {
                setTableDensity(v.density);
                if (typeof v.filters.query === 'string') setCompQuery(v.filters.query);
              }}
              onSaveView={saveTableView}
              onDeleteView={deleteTableView}
              resultCount={filteredCompanies.length}
              rightSlot={
                <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              }
            />
            {viewLayout === 'grid' ? (
              filteredCompanies.length === 0 ? (
                <EmptyState
                  compact
                  title={isRtl ? 'لا توجد شركات مطابقة' : 'No matching vendors'}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCompanies.map((c) => (
                    <article
                      key={c.id}
                      onClick={() => openCrudPage('company', 'view', c.id)}
                      className="fluent-card p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="font-semibold text-[var(--primary)]">{c.code}</span>
                          <span className="text-[var(--muted)]">{c.taxReference}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--foreground)]">
                          {localize(c.name, lang)}
                        </h3>
                        <p className="text-xs text-[var(--muted)]">
                          {c.contactPerson || '—'} {c.phone ? `· ${c.phone}` : ''}
                        </p>
                      </div>
                      <div
                        className="flex items-center justify-end gap-0.5 pt-2 border-t border-[var(--border)]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openCrudPage('company', 'view', c.id)}
                          aria-label={isRtl ? 'عرض' : 'View'}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {can('enterprise:manage') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('company', 'edit', c.id)}
                            aria-label={isRtl ? 'تعديل' : 'Edit'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openCrudPage('company', 'print', c.id)}
                          aria-label={isRtl ? 'طباعة' : 'Print'}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {can('enterprise:manage') && (
                          <button
                            type="button"
                            onClick={() => openCrudPage('company', 'delete', c.id)}
                            aria-label={isRtl ? 'حذف' : 'Delete'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الكود' : 'Code'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الشركة' : 'Company'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الرقم الضريبي' : 'Tax Ref'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'مسؤول التواصل' : 'Contact'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredCompanies.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState
                            compact
                            title={isRtl ? 'لا توجد شركات مطابقة' : 'No matching vendors'}
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredCompanies.map((c) => (
                        <tr
                          key={c.id}
                          onClick={() => openCrudPage('company', 'view', c.id)}
                          className="hover:bg-[var(--surface-muted)]/60 transition-colors whitespace-nowrap align-middle cursor-pointer"
                        >
                          <td
                            className={cn(dc.cell, 'font-mono font-semibold text-[var(--primary)]')}
                          >
                            {c.code}
                          </td>
                          <td className={cn(dc.cell, 'font-medium text-[var(--foreground)]')}>
                            {localize(c.name, lang)}
                          </td>
                          <td className={cn(dc.cell, 'font-mono text-[var(--muted)]')}>
                            {c.taxReference}
                          </td>
                          <td className={cn(dc.cell, 'text-[var(--muted)]')}>
                            {c.contactPerson || '—'} {c.phone ? `· ${c.phone}` : ''}
                          </td>
                          <td
                            className={cn(dc.cell, 'text-end')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-0.5">
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('company', 'edit', c.id)}
                                  title={isRtl ? 'تعديل' : 'Edit'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCrudPage('company', 'print', c.id)}
                                title={isRtl ? 'طباعة' : 'Print'}
                                className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {can('enterprise:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('company', 'delete', c.id)}
                                  title={isRtl ? 'حذف' : 'Delete'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 7: Dual-Book & GL */}
      {tab === 'books' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {isRtl
                  ? 'دفاتر الاستهلاك والالتزام المزدوج'
                  : 'Dual-Book Accounting & Depreciation Runs'}
              </h2>
              {can('enterprise:manage') && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCrudPage('journal_entry', 'create')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>{isRtl ? 'إنشاء قيد يومية' : 'Compose GL Entry'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepModal(true)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'تشغيل دورة الإهلاك' : 'Depreciation Run Preview'}</span>
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.accountingBooks.map((bk) => {
                const runCount = state.depreciationRuns.filter((r) => r.bookId === bk.id).length;
                const assetCount = state.assetBookSettings.filter((s) => s.bookId === bk.id).length;
                return (
                  <div
                    key={bk.id}
                    className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-semibold text-[var(--primary)]">{bk.code}</span>
                      <span className="text-[var(--muted)]">{bk.functionalCurrency}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">
                      {localize(bk.name, lang)}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">
                      {bk.framework} · {assetCount} {isRtl ? 'أصل' : 'assets'} · {runCount}{' '}
                      {isRtl ? 'دورات' : 'runs'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'قيود الأستاذ العام المتوازنة' : 'Balanced Double-Entry GL Journal Postings'}
            </h2>
            <DataTableToolbar
              lang={lang}
              tableKey="enterprise_gl"
              searchValue={jeQuery}
              onSearchChange={setJeQuery}
              searchPlaceholder={
                isRtl ? 'بحث برقم القيد أو البيان...' : 'Search entry number or description...'
              }
              density={tableDensity}
              onDensityChange={setTableDensity}
              savedViews={savedViews}
              currentFilters={{ query: jeQuery, bookId: jeBookFilter }}
              onApplyView={applyJournalView}
              onSaveView={saveTableView}
              onDeleteView={deleteTableView}
              resultCount={filteredJournals.length}
              filtersSlot={
                <select
                  value={jeBookFilter}
                  onChange={(e) => setJeBookFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-lg text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                >
                  <option value="all">{isRtl ? 'كل الدفاتر' : 'All Books'}</option>
                  {state.accountingBooks.map((bk) => (
                    <option key={bk.id} value={bk.id}>
                      {bk.code}
                    </option>
                  ))}
                </select>
              }
              rightSlot={
                <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              }
            />
            {viewLayout === 'grid' ? (
              filteredJournals.length === 0 ? (
                <EmptyState
                  compact
                  title={isRtl ? 'لا توجد قيود مطابقة' : 'No matching journal entries'}
                  actionLabel={isRtl ? 'مسح الفلاتر' : 'Reset filters'}
                  onAction={() => {
                    setJeQuery('');
                    setJeBookFilter('all');
                  }}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredJournals.map((je) => (
                    <article
                      key={je.id}
                      onClick={() => openCrudPage('journal_entry', 'view', je.id)}
                      className="fluent-card p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--primary)]">
                            {je.entryNumber}
                          </span>
                          <StatusText
                            tone={
                              je.status === 'posted'
                                ? 'ok'
                                : je.status === 'reversed'
                                  ? 'err'
                                  : 'warn'
                            }
                            label={je.status}
                          />
                        </div>
                        <p className="text-xs font-medium text-[var(--foreground)] line-clamp-2">
                          {localize(je.description, lang)}
                        </p>
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border)] text-[11px] font-mono tabular-nums">
                          <div>
                            <div className="text-[var(--muted)] font-sans">
                              {isRtl ? 'مدين' : 'Debit'}
                            </div>
                            <div className="font-semibold text-[var(--foreground)]">
                              {formatNumber(je.totalDebit, lang)}
                            </div>
                          </div>
                          <div className="text-end">
                            <div className="text-[var(--muted)] font-sans">
                              {isRtl ? 'دائن' : 'Credit'}
                            </div>
                            <div className="font-semibold text-[var(--foreground)]">
                              {formatNumber(je.totalCredit, lang)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex items-center justify-between pt-2 border-t border-[var(--border)]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-mono text-[11px] text-[var(--muted)]">
                          {je.accountingDate}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openCrudPage('journal_entry', 'view', je.id)}
                            aria-label={isRtl ? 'عرض' : 'View'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openCrudPage('journal_entry', 'print', je.id)}
                            aria-label={isRtl ? 'طباعة' : 'Print'}
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {can('enterprise:manage') && je.status === 'posted' && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('journal_entry', 'disable', je.id)}
                              aria-label={isRtl ? 'عكس القيد' : 'Reverse'}
                              className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'رقم القيد' : 'Entry #'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'التاريخ' : 'Date'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'البيان' : 'Description'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'مدين' : 'Debit'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'دائن' : 'Credit'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-start whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'الحالة' : 'Status'}
                      </th>
                      <th
                        className={cn(
                          dc.headCell,
                          'font-semibold text-[var(--muted)] text-end whitespace-nowrap',
                        )}
                      >
                        {isRtl ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredJournals.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <EmptyState
                            compact
                            title={isRtl ? 'لا توجد قيود مطابقة' : 'No matching journal entries'}
                            actionLabel={isRtl ? 'مسح الفلاتر' : 'Reset filters'}
                            onAction={() => {
                              setJeQuery('');
                              setJeBookFilter('all');
                            }}
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredJournals.map((je) => (
                        <tr
                          key={je.id}
                          onClick={() => openCrudPage('journal_entry', 'view', je.id)}
                          className="hover:bg-[var(--surface-muted)]/60 transition-colors whitespace-nowrap align-middle cursor-pointer"
                        >
                          <td
                            className={cn(dc.cell, 'font-mono font-semibold text-[var(--primary)]')}
                          >
                            {je.entryNumber}
                          </td>
                          <td className={cn(dc.cell, 'font-mono text-[var(--muted)]')}>
                            {je.accountingDate}
                          </td>
                          <td className={cn(dc.cell, 'font-medium text-[var(--foreground)]')}>
                            {localize(je.description, lang)}
                          </td>
                          <td
                            className={cn(
                              dc.cell,
                              'font-mono tabular-nums text-end font-medium text-[var(--foreground)]',
                            )}
                          >
                            {formatNumber(je.totalDebit, lang)}
                          </td>
                          <td
                            className={cn(
                              dc.cell,
                              'font-mono tabular-nums text-end font-medium text-[var(--foreground)]',
                            )}
                          >
                            {formatNumber(je.totalCredit, lang)}
                          </td>
                          <td className={dc.cell}>
                            <StatusText
                              tone={
                                je.status === 'posted'
                                  ? 'ok'
                                  : je.status === 'reversed'
                                    ? 'err'
                                    : 'warn'
                              }
                              label={je.status}
                            />
                          </td>
                          <td
                            className={cn(dc.cell, 'text-end')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openCrudPage('journal_entry', 'print', je.id)}
                                title={isRtl ? 'طباعة' : 'Print'}
                                className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {can('enterprise:manage') && je.status === 'posted' && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('journal_entry', 'disable', je.id)}
                                  title={isRtl ? 'عكس القيد' : 'Reverse Entry'}
                                  className="p-1.5 rounded text-[var(--muted)] hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GL Composer Modal */}
      <GlComposerModal open={glComposerOpen} onClose={() => setGlComposerOpen(false)} />

      {/* Depreciation Run Preview Modal */}
      <AnimatePresence>
        {depModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDepModal(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.form
              onSubmit={handleRunDepreciation}
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              className="relative z-10 w-full max-w-3xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-16)] overflow-hidden pb-safe"
            >
              <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">
                    {isRtl
                      ? 'معاينة تشغيل دورة الإهلاك الشهرية'
                      : 'Depreciation Run Dry-Run Preview'}
                  </h3>
                  <p className="text-[11px] text-[var(--muted)]">
                    {isRtl
                      ? 'مراجعة الأثر الدفتري وقيد الأستاذ المقابل قبل الترحيل النهائي'
                      : 'Inspect opening/closing book values and auto-generated GL posting before confirming'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDepModal(false)}
                  className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      {isRtl ? 'الدفتر المحاسبي' : 'Accounting Book'}
                    </label>
                    <select
                      value={depBookId}
                      onChange={(e) => setDepBookId(e.target.value)}
                      className={inputClass}
                    >
                      {state.accountingBooks.map((bk) => (
                        <option key={bk.id} value={bk.id}>
                          {localize(bk.name, lang)} ({bk.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      {isRtl ? 'الفترة المحاسبية (YYYY-MM)' : 'Period Code (YYYY-MM)'}
                    </label>
                    <input
                      type="text"
                      value={depPeriod}
                      onChange={(e) => setDepPeriod(e.target.value)}
                      placeholder="2026-03"
                      className={cn(inputClass, 'font-mono')}
                    />
                  </div>
                </div>

                {depPreview.conflict && (
                  <div className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {isRtl
                        ? `تم ترحيل دورة إهلاك مسبقاً للدفتر المحدد في الفترة ${depPeriod}. اختر فترة أخرى لمنع التكرار.`
                        : `A posted depreciation run already exists for this book in period ${depPeriod}. Choose another period to prevent duplicate posting.`}
                    </span>
                  </div>
                )}

                <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                      <tr>
                        <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-start whitespace-nowrap">
                          {isRtl ? 'الأصل' : 'Asset'}
                        </th>
                        <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap">
                          {isRtl ? 'افتتاحي' : 'Opening BV'}
                        </th>
                        <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap">
                          {isRtl ? 'إهلاك الفترة' : 'Charge'}
                        </th>
                        <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap">
                          {isRtl ? 'إغلاق' : 'Closing BV'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] text-xs">
                      {depPreview.rows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-6 text-center text-[var(--muted)]">
                            {isRtl
                              ? 'لا توجد أصول مرتبطة بهذا الدفتر'
                              : 'No assets configured on this book'}
                          </td>
                        </tr>
                      ) : (
                        depPreview.rows.map((row) => (
                          <tr key={row.assetId} className="whitespace-nowrap">
                            <td className="px-3 py-2 font-medium text-[var(--foreground)]">
                              <span className="font-mono text-[var(--muted)] me-1.5">
                                {row.assetId}
                              </span>
                              {row.assetName}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-end text-[var(--muted)]">
                              {formatNumber(row.openingBv, lang)}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-end font-semibold text-[var(--primary)]">
                              {formatNumber(row.charge, lang)}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-end text-[var(--foreground)]">
                              {formatNumber(row.closingBv, lang)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Auto-generated GL preview */}
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3.5 text-xs space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {isRtl ? 'معاينة قيد اليومية التلقائي' : 'Projected Balanced GL Entry'}
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-[var(--foreground)]">
                      Dr 6500 · {isRtl ? 'مصروف الإهلاك' : 'Depreciation Expense'}
                    </span>
                    <span className="font-semibold text-[var(--foreground)]">
                      {formatNumber(depPreview.totalCharge, lang)} {depPreview.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-[var(--foreground)]">
                      Cr 1590 · {isRtl ? 'مجمع الإهلاك' : 'Accumulated Depreciation'}
                    </span>
                    <span className="font-semibold text-[var(--foreground)]">
                      {formatNumber(depPreview.totalCharge, lang)} {depPreview.currency}
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-muted)]/60">
                <button
                  type="button"
                  onClick={() => setDepModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={depPreview.conflict || depPreview.totalCharge <= 0 || depRunning}
                  className={cn(
                    'px-4 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer',
                    depPreview.conflict || depPreview.totalCharge <= 0 || depRunning
                      ? 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-70'
                      : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
                  )}
                >
                  {depRunning
                    ? isRtl
                      ? 'جاري الترحيل...'
                      : 'Posting...'
                    : isRtl
                      ? 'تأكيد وترحيل الدورة'
                      : 'Confirm & Post Run'}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Branch Modal */}
      {branchModal && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-t-2xl sm:rounded-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 pb-safe shadow-[var(--shadow-16)] space-y-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'إضافة فرع جديد للمنشأة' : 'Add New Enterprise Branch'}
            </h3>
            <form onSubmit={handleCreateBranch} className="space-y-3.5" noValidate>
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'كود الفرع' : 'Branch Code'}
                </label>
                <input
                  type="text"
                  value={bCode}
                  onChange={(e) => setBCode(e.target.value)}
                  placeholder="e.g. IBB-01"
                  className={cn(inputClass, 'font-mono')}
                />
                {bSubmitted && !bCode.trim() && (
                  <InlineFieldError
                    message={isRtl ? 'كود الفرع مطلوب' : 'Branch code is required'}
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Name (English)
                  </label>
                  <input
                    type="text"
                    value={bNameEn}
                    onChange={(e) => setBNameEn(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    الاسم بالعربية
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={bNameAr}
                    onChange={(e) => setBNameAr(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              {bSubmitted && !bNameEn.trim() && !bNameAr.trim() && (
                <InlineFieldError message={isRtl ? 'اسم الفرع مطلوب' : 'Branch name is required'} />
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Address (English)
                  </label>
                  <input
                    type="text"
                    value={bAddrEn}
                    onChange={(e) => setBAddrEn(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    العنوان بالعربية
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={bAddrAr}
                    onChange={(e) => setBAddrAr(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              {bSubmitted && !bAddrEn.trim() && !bAddrAr.trim() && (
                <InlineFieldError message={isRtl ? 'العنوان مطلوب' : 'Address is required'} />
              )}
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'المدينة' : 'City'}
                </label>
                <select
                  value={bCityId}
                  onChange={(e) => setBCityId(e.target.value)}
                  className={inputClass}
                >
                  {state.cities.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {localize(ct.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bIsHq}
                  onChange={(e) => setBIsHq(e.target.checked)}
                  className="rounded border-[var(--border)] text-[var(--primary)]"
                />
                <span>{isRtl ? 'تعيين كالمقر الرئيسي (HQ)' : 'Set as Headquarters'}</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBranchModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border)] text-[var(--foreground)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
                >
                  {isRtl ? 'حفظ الفرع' : 'Save Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FX Rate Modal */}
      {xrModal && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-t-2xl sm:rounded-xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 pb-safe shadow-[var(--shadow-16)] space-y-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'إضافة سعر صرف جديد' : 'Add Exchange Rate'}
            </h3>
            <form onSubmit={handleAddExchangeRate} className="space-y-3.5" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'من' : 'From'}
                  </label>
                  <input
                    type="text"
                    value={xrFrom}
                    onChange={(e) => setXrFrom(e.target.value.toUpperCase())}
                    className={cn(inputClass, 'font-mono')}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'إلى' : 'To'}
                  </label>
                  <input
                    type="text"
                    value={xrTo}
                    onChange={(e) => setXrTo(e.target.value.toUpperCase())}
                    className={cn(inputClass, 'font-mono')}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'سعر الصرف' : 'Rate'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={xrRate}
                  onChange={(e) => setXrRate(e.target.value)}
                  className={cn(inputClass, 'font-mono tabular-nums')}
                />
                {xrSubmitted &&
                  (!Number.isFinite(parseFloat(xrRate)) || parseFloat(xrRate) <= 0) && (
                    <InlineFieldError
                      message={isRtl ? 'أدخل سعراً موجباً صحيحاً' : 'Enter a valid positive rate'}
                    />
                  )}
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'المصدر' : 'Source'}
                </label>
                <input
                  type="text"
                  value={xrSource}
                  onChange={(e) => setXrSource(e.target.value)}
                  className={inputClass}
                />
                {xrSubmitted && !xrSource.trim() && (
                  <InlineFieldError message={isRtl ? 'المصدر مطلوب' : 'Source is required'} />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setXrModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border)] text-[var(--foreground)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
                >
                  {isRtl ? 'حفظ' : 'Save Rate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Person Modal */}
      {personModal && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-t-2xl sm:rounded-xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 pb-safe shadow-[var(--shadow-16)] space-y-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'إضافة أمين عهدة أو موظف' : 'Add Personnel / Custodian'}
            </h3>
            <form onSubmit={handleCreatePerson} className="space-y-3.5" noValidate>
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'الرقم الوظيفي' : 'Employee Code'}
                </label>
                <input
                  type="text"
                  value={pCode}
                  onChange={(e) => setPCode(e.target.value)}
                  placeholder="EMP-YE-999"
                  className={cn(inputClass, 'font-mono')}
                />
                {pSubmitted && !pCode.trim() && (
                  <InlineFieldError
                    message={isRtl ? 'الرقم الوظيفي مطلوب' : 'Employee code is required'}
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Name (English)
                  </label>
                  <input
                    type="text"
                    value={pNameEn}
                    onChange={(e) => setPNameEn(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    الاسم بالعربية
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={pNameAr}
                    onChange={(e) => setPNameAr(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              {pSubmitted && !pNameEn.trim() && !pNameAr.trim() && (
                <InlineFieldError message={isRtl ? 'الاسم مطلوب' : 'Name is required'} />
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'البريد الإلكتروني' : 'Email'}
                  </label>
                  <input
                    type="email"
                    value={pEmail}
                    onChange={(e) => setPEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'الهاتف' : 'Phone'}
                  </label>
                  <input
                    type="text"
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className={cn(inputClass, 'font-mono')}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  {isRtl ? 'الفرع' : 'Branch'}
                </label>
                <select
                  value={pBranchId}
                  onChange={(e) => setPBranchId(e.target.value)}
                  className={inputClass}
                >
                  {state.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {localize(b.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPersonModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border)] text-[var(--foreground)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
                >
                  {isRtl ? 'حفظ' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Company Modal */}
      {compModal && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-t-2xl sm:rounded-xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 pb-safe shadow-[var(--shadow-16)] space-y-4">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              {isRtl ? 'إضافة شركة أو مورد جديد' : 'Add Company / Supplier'}
            </h3>
            <form onSubmit={handleCreateCompany} className="space-y-3.5" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'كود المورد' : 'Vendor Code'}
                  </label>
                  <input
                    type="text"
                    value={cCode}
                    onChange={(e) => setCCode(e.target.value)}
                    placeholder="VEND-XYZ"
                    className={cn(inputClass, 'font-mono')}
                  />
                  {cSubmitted && !cCode.trim() && (
                    <InlineFieldError message={isRtl ? 'مطلوب' : 'Required'} />
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'الرقم الضريبي' : 'Tax Reference'}
                  </label>
                  <input
                    type="text"
                    value={cTax}
                    onChange={(e) => setCTax(e.target.value)}
                    placeholder="YE-TAX-000"
                    className={cn(inputClass, 'font-mono')}
                  />
                  {cSubmitted && !cTax.trim() && (
                    <InlineFieldError message={isRtl ? 'مطلوب' : 'Required'} />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Name (English)
                  </label>
                  <input
                    type="text"
                    value={cNameEn}
                    onChange={(e) => setCNameEn(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    الاسم بالعربية
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={cNameAr}
                    onChange={(e) => setCNameAr(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              {cSubmitted && !cNameEn.trim() && !cNameAr.trim() && (
                <InlineFieldError
                  message={isRtl ? 'اسم الشركة مطلوب' : 'Company name is required'}
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'مسؤول التواصل' : 'Contact Person'}
                  </label>
                  <input
                    type="text"
                    value={cContact}
                    onChange={(e) => setCContact(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'الهاتف' : 'Phone'}
                  </label>
                  <input
                    type="text"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    className={cn(inputClass, 'font-mono')}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border)] text-[var(--foreground)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
                >
                  {isRtl ? 'حفظ' : 'Save Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
