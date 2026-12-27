"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Calculator,
  CheckCircle,
  Coins,
  FileSpreadsheet,
  Globe,
  Layers,
  Landmark,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useMandab } from "./MandabContext";
import { formatNumber } from "@/lib/utils";

type EnterpriseTab = "organization" | "branches" | "currencies" | "regional" | "classification" | "people" | "books";

export default function EnterpriseView() {
  const { state, lang, can, createBranch, addExchangeRate, createPerson, createCompany, runDepreciation, notify } = useMandab();
  const [tab, setTab] = useState<EnterpriseTab>("organization");

  // Branch Modal
  const [branchModal, setBranchModal] = useState(false);
  const [bCode, setBCode] = useState("");
  const [bNameEn, setBNameEn] = useState("");
  const [bNameAr, setBNameAr] = useState("");
  const [bAddrEn, setBAddrEn] = useState("");
  const [bAddrAr, setBAddrAr] = useState("");
  const [bCityId, setBCityId] = useState(state.cities[0]?.id ?? "");
  const [bIsHq, setBIsHq] = useState(false);

  // Exchange Rate Modal
  const [xrModal, setXrModal] = useState(false);
  const [xrFrom, setXrFrom] = useState("USD");
  const [xrTo, setXrTo] = useState("YER");
  const [xrRate, setXrRate] = useState("535.50");
  const [xrSource, setXrSource] = useState("Central Bank Spot / السوق المصرفي");

  // Person Modal
  const [personModal, setPersonModal] = useState(false);
  const [pCode, setPCode] = useState("");
  const [pNameEn, setPNameEn] = useState("");
  const [pNameAr, setPNameAr] = useState("");
  const [pBranchId, setPBranchId] = useState(state.branches[0]?.id ?? "");

  // Company Modal
  const [compModal, setCompModal] = useState(false);
  const [cCode, setCCode] = useState("");
  const [cNameEn, setCNameEn] = useState("");
  const [cNameAr, setCNameAr] = useState("");
  const [cTax, setCTax] = useState("");
  const [cContact, setCContact] = useState("");
  const [cPhone, setCPhone] = useState("");

  // Depreciation Run Modal
  const [depModal, setDepModal] = useState(false);
  const [depBookId, setDepBookId] = useState(state.accountingBooks[0]?.id ?? "bk-fin");
  const [depPeriod, setDepPeriod] = useState("2026-02");

  // Calculator state
  const [calcAmount, setCalcAmount] = useState("1000");
  const [calcCurr, setCalcCurr] = useState("USD");

  const computedConversion = useMemo(() => {
    const amt = parseFloat(calcAmount) || 0;
    if (calcCurr === "YER") return amt;
    const rateObj = state.exchangeRates.find(
      (x) => x.fromCurrency === calcCurr && x.toCurrency === "YER"
    );
    const rate = rateObj?.rate ?? (calcCurr === "USD" ? 535.5 : calcCurr === "SAR" ? 142.2 : 580);
    return amt * rate;
  }, [calcAmount, calcCurr, state.exchangeRates]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createBranch({
      branchCode: bCode,
      name: { en: bNameEn, ar: bNameAr || bNameEn },
      address: { en: bAddrEn, ar: bAddrAr || bAddrEn },
      countryCode: "YE",
      cityId: bCityId,
      isHeadquarters: bIsHq,
    });
    if (res.ok) {
      setBranchModal(false);
      setBCode("");
      setBNameEn("");
      setBNameAr("");
      setBAddrEn("");
      setBAddrAr("");
      notify(lang === "ar" ? "تمت إضافة الفرع بنجاح" : "Branch created successfully", "success");
    } else {
      notify(res.error || "Failed to create branch", "error");
    }
  };

  const handleAddExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addExchangeRate({
      fromCurrency: xrFrom,
      toCurrency: xrTo,
      rate: parseFloat(xrRate) || 1,
      source: xrSource,
    });
    if (res.ok) {
      setXrModal(false);
      notify(lang === "ar" ? "تم تسجيل سعر الصرف" : "Exchange rate registered", "success");
    } else {
      notify(res.error || "Failed to add exchange rate", "error");
    }
  };

  const handleCreatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createPerson({
      employeeCode: pCode,
      name: { en: pNameEn, ar: pNameAr || pNameEn },
      title: { en: "Asset Custodian", ar: "أمين عهدة أصول" },
      branchId: pBranchId,
      departmentId: state.departments[0]?.id ?? "dept-icu",
    });
    if (res.ok) {
      setPersonModal(false);
      setPCode("");
      setPNameEn("");
      setPNameAr("");
      notify(lang === "ar" ? "تمت إضافة أمين العهدة" : "Personnel profile created", "success");
    } else {
      notify(res.error || "Failed to create personnel profile", "error");
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createCompany({
      code: cCode,
      name: { en: cNameEn, ar: cNameAr || cNameEn },
      taxReference: cTax,
      contactPerson: cContact,
      phone: cPhone,
      city: { en: "Sana'a", ar: "صنعاء" },
      countryCode: "YE",
    });
    if (res.ok) {
      setCompModal(false);
      setCCode("");
      setCNameEn("");
      setCNameAr("");
      setCTax("");
      notify(lang === "ar" ? "تم تسجيل المورد أو الشركة" : "Company/supplier registered", "success");
    } else {
      notify(res.error || "Failed to register company", "error");
    }
  };

  const handleRunDepreciation = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runDepreciation({
      bookId: depBookId,
      periodCode: depPeriod,
    });
    if (res.ok) {
      setDepModal(false);
      notify(lang === "ar" ? "تم تنفيذ دورة الإهلاك وترحيل القيود المحاسبية بنجاح" : "Depreciation run posted with balanced GL entries", "success");
    } else {
      notify(res.error || "Depreciation run failed", "error");
    }
  };

  const org = state.organization;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-cyan-900 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-300 text-sm font-medium mb-1">
            <Landmark className="w-4 h-4" />
            <span>{lang === "ar" ? "إدارة المؤسسة والكيان المالي المتكامل (EFAM v1.0)" : "Enterprise Fixed Assets Management & Dimensions"}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {org ? (lang === "ar" ? org.legalName.ar : org.legalName.en) : "Al-Barakani Enterprise Holdings Ltd."}
          </h1>
          <p className="text-teal-100/80 text-sm mt-1">
            {lang === "ar"
              ? "نظام المؤسسة الموحد متعدد الفروع والعملات والدفاتر المالية المزدوجة (تجارية وضريبية)."
              : "Unified single-legal entity with multi-branch structure, dual-book accounting, and multi-currency controls."}
          </p>
        </div>
        <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-2 rounded-xl border border-white/20">
          <Globe className="w-5 h-5 text-teal-300" />
          <div className="text-xs">
            <div className="text-teal-200 font-medium">{lang === "ar" ? "العملة الأساسية (Functional Currency)" : "Functional Currency"}</div>
            <div className="text-white font-bold text-sm">YER (اليمن) — تطابق تام</div>
          </div>
        </div>
      </div>

      {/* Tabs navigation */}
      <div className="flex overflow-x-auto gap-2 border-b border-gray-200 pb-2">
        {[
          { id: "organization", label: { en: "Organization Profile", ar: "الملف المؤسسي" }, icon: Landmark },
          { id: "branches", label: { en: `Branches (${state.branches.length})`, ar: `الفروع والمواقع (${state.branches.length})` }, icon: Building2 },
          { id: "currencies", label: { en: "Currencies & FX Rates", ar: "العملات وأسعار الصرف" }, icon: Coins },
          { id: "regional", label: { en: "Regional & Timezones", ar: "المناطق والتوقيتات" }, icon: Globe },
          { id: "classification", label: { en: "Classification & Conditions", ar: "التصنيفات والحالات" }, icon: Layers },
          { id: "people", label: { en: `People & Suppliers (${state.people.length + state.companies.length})`, ar: `الأفراد والموردين (${state.people.length + state.companies.length})` }, icon: Users },
          { id: "books", label: { en: `Dual-Book & GL (${state.accountingBooks.length})`, ar: `الدفاتر المزدوجة والأستاذ (${state.accountingBooks.length})` }, icon: FileSpreadsheet },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as EnterpriseTab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm whitespace-nowrap transition-all ${
                active
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-200"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{lang === "ar" ? item.label.ar : item.label.en}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Organization */}
      {tab === "organization" && org && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-6">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Landmark className="w-5 h-5 text-emerald-600" />
              <span>{lang === "ar" ? "بيانات الكيان القانوني الرئيسي" : "Legal Entity & Corporate Profile"}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="text-xs text-gray-500 font-medium">{lang === "ar" ? "الاسم القانوني الرسمي" : "Legal Entity Name"}</div>
                <div className="text-base font-bold text-gray-900 mt-1">{lang === "ar" ? org.legalName.ar : org.legalName.en}</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="text-xs text-gray-500 font-medium">{lang === "ar" ? "رقم السجل التجاري" : "Commercial Registration"}</div>
                <div className="text-base font-bold text-gray-900 mt-1">{org.registrationRef}</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="text-xs text-gray-500 font-medium">{lang === "ar" ? "الرقم الضريبي الموحد" : "Tax Reference Number"}</div>
                <div className="text-base font-bold text-gray-900 mt-1">{org.taxNumber}</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="text-xs text-gray-500 font-medium">{lang === "ar" ? "العملة الوظيفية المعتمدة" : "Functional Currency"}</div>
                <div className="text-base font-bold text-emerald-700 mt-1">{org.functionalCurrencyCode} (YER)</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="text-xs text-gray-500 font-medium">{lang === "ar" ? "بداية السنة المالية" : "Fiscal Year Start"}</div>
                <div className="text-base font-bold text-gray-900 mt-1">{org.fiscalYearStart} (يناير / January 1st)</div>
              </div>
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="text-xs text-gray-500 font-medium">{lang === "ar" ? "المنطقة الزمنية" : "Timezone"}</div>
                <div className="text-base font-bold text-gray-900 mt-1">{org.timezone} (UTC+3)</div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <h3 className="text-md font-bold text-gray-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-600" />
              <span>{lang === "ar" ? "الامتثال والرقابة المؤسسية" : "Compliance & Governance"}</span>
            </h3>
            <ul className="space-y-3 text-sm text-gray-700">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{lang === "ar" ? "فصل كامل بين الدفتر التجاري (IFRS) والدفتر الضريبي (قانون 17)." : "Strict segregation between IFRS commercial book and Tax Law No. 17 book."}</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{lang === "ar" ? "دقة حسابية عشرية ثابتة مع اعتماد كامل بالريال اليمني (YER)." : "Fixed-precision decimal arithmetic denominated in functional YER."}</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{lang === "ar" ? "إلزامية تدقيق الحركة والتوقيع الرقمي للعهد وتسليم الأصول." : "Mandated audit trail and digital sign-off for all asset custody handovers."}</span>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Tab 2: Branches */}
      {tab === "branches" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-gray-900">
              {lang === "ar" ? "فروع ومراكز المنشأة" : "Enterprise Branches & Operating Centers"}
            </h2>
            {can("enterprise:manage") && (
              <button
                onClick={() => setBranchModal(true)}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === "ar" ? "إضافة فرع جديد" : "Add Branch"}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {state.branches.map((b) => (
              <div key={b.id} className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <span className="bg-emerald-50 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">
                      {b.branchCode}
                    </span>
                    {b.isHeadquarters && (
                      <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2 py-0.5 rounded">
                        {lang === "ar" ? "المقر الرئيسي" : "HQ"}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-gray-900">{lang === "ar" ? b.name.ar : b.name.en}</h3>
                  <p className="text-xs text-gray-500 mt-1">{lang === "ar" ? b.address.ar : b.address.en}</p>
                </div>
                <div className="pt-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-500">
                  <span>{b.countryCode}</span>
                  <span className="text-emerald-600 font-semibold">{b.status === "active" ? (lang === "ar" ? "نشط" : "Active") : "Inactive"}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Currencies & FX */}
      {tab === "currencies" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-gray-900">
                  {lang === "ar" ? "أسعار الصرف والعملات المعتمدة" : "Active Currencies & Exchange Rates"}
                </h2>
                {can("enterprise:manage") && (
                  <button
                    onClick={() => setXrModal(true)}
                    className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === "ar" ? "إضافة سعر صرف" : "Add Rate"}</span>
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase bg-gray-50">
                      <th className="p-3">{lang === "ar" ? "العملة" : "Currency"}</th>
                      <th className="p-3">{lang === "ar" ? "مقابل (YER)" : "Rate to YER"}</th>
                      <th className="p-3">{lang === "ar" ? "المصدر" : "Source"}</th>
                      <th className="p-3">{lang === "ar" ? "الحالة" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {state.exchangeRates.map((xr) => (
                      <tr key={xr.id} className="hover:bg-gray-50 whitespace-nowrap align-middle">
                        <td className="p-3 font-semibold text-gray-900">{xr.fromCurrency} → {xr.toCurrency}</td>
                        <td className="p-3 font-mono font-bold text-emerald-700">{formatNumber(xr.rate, lang)} YER</td>
                        <td className="p-3 text-gray-600 text-xs">{xr.source}</td>
                        <td className="p-3">
                          <span className="bg-green-50 text-green-700 text-xs px-2 py-0.5 rounded-full font-medium">
                            {xr.approvalStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live Converter Calculator */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
              <h3 className="text-md font-bold text-gray-900 flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-600" />
                <span>{lang === "ar" ? "محول العملات الفوري للتقارير" : "Live Conversion Calculator"}</span>
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{lang === "ar" ? "المبلغ" : "Amount"}</label>
                  <input
                    type="number"
                    value={calcAmount}
                    onChange={(e) => setCalcAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{lang === "ar" ? "العملة" : "Currency"}</label>
                  <select
                    value={calcCurr}
                    onChange={(e) => setCalcCurr(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm bg-white"
                  >
                    <option value="USD">USD (دولار أمريكي)</option>
                    <option value="SAR">SAR (ريال سعودي)</option>
                    <option value="EUR">EUR (يورو)</option>
                    <option value="YER">YER (ريال يمني)</option>
                  </select>
                </div>
                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 text-center mt-4">
                  <div className="text-xs text-emerald-700 font-medium">{lang === "ar" ? "القيمة المعادلة بالريال اليمني (YER)" : "Equivalent Functional Amount"}</div>
                  <div className="text-xl font-bold font-mono text-emerald-900 mt-1">{formatNumber(computedConversion, lang)} YER</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Regional */}
      {tab === "regional" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "الدول والمدن المعتمدة" : "Supported Countries & Cities"}</h2>
            <div className="space-y-3">
              {state.countries.map((c) => (
                <div key={c.code} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-gray-900">{lang === "ar" ? c.name.ar : c.name.en} ({c.code})</div>
                    <div className="text-xs text-gray-500">Phone: {c.phoneCode} | Currency: {c.currencyCode}</div>
                  </div>
                  <span className="text-xs font-medium bg-white px-2.5 py-1 rounded-lg border border-gray-200">
                    {state.cities.filter((ct) => ct.countryCode === c.code).length} {lang === "ar" ? "مدن" : "Cities"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "اللغات والتوقيتات" : "Languages & Timezones"}</h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">{lang === "ar" ? "اللغات المدعومة" : "Languages"}</h3>
                <div className="grid grid-cols-2 gap-3">
                  {state.languages.map((l) => (
                    <div key={l.code} className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                      <div className="font-bold text-gray-900">{lang === "ar" ? l.name.ar : l.name.en}</div>
                      <div className="text-xs text-emerald-700 uppercase">{l.direction} {l.isDefault ? "• Default" : ""}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">{lang === "ar" ? "التوقيتات" : "Timezones"}</h3>
                <div className="space-y-2">
                  {state.timezones.map((tz) => (
                    <div key={tz.code} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-center">
                      <span className="font-semibold text-gray-900">{lang === "ar" ? tz.name.ar : tz.name.en}</span>
                      <span className="text-xs font-mono bg-white px-2 py-1 rounded border border-gray-200">{tz.offsetStr}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Classification */}
      {tab === "classification" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "تصنيفات الأصول وفترات الإهلاك" : "Asset Categories & Useful Life Policies"}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase bg-gray-50">
                    <th className="p-3">{lang === "ar" ? "الكود" : "Code"}</th>
                    <th className="p-3">{lang === "ar" ? "التصنيف" : "Category Name"}</th>
                    <th className="p-3">{lang === "ar" ? "العمر الافتراضي (سنوات)" : "Useful Life (Yrs)"}</th>
                    <th className="p-3">{lang === "ar" ? "طريقة الإهلاك" : "Depreciation Method"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {state.assetCategories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-gray-50 whitespace-nowrap align-middle">
                      <td className="p-3 font-bold text-gray-900">{cat.code}</td>
                      <td className="p-3 font-medium text-gray-800">{lang === "ar" ? cat.name.ar : cat.name.en}</td>
                      <td className="p-3 font-mono">{cat.usefulLifeYears} yrs</td>
                      <td className="p-3"><span className="bg-emerald-50 text-emerald-800 text-xs px-2.5 py-1 rounded-lg font-medium">{cat.depreciationMethod}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "حالات الأصول" : "Asset Condition Definitions"}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {state.conditions.map((c) => (
                <div key={c.code} className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex flex-col justify-between space-y-2">
                  <div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded ${c.isOperational ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                      {c.isOperational ? (lang === "ar" ? "تشغيلي" : "Operational") : (lang === "ar" ? "غير تشغيلي" : "Impaired")}
                    </span>
                    <div className="font-bold text-gray-900 mt-2">{lang === "ar" ? c.name.ar : c.name.en}</div>
                  </div>
                  <div className="text-xs text-gray-400 uppercase font-mono">{c.code}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: People & Suppliers */}
      {tab === "people" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "أمناء العهد والموظفون" : "Custodians & Personnel"}</h2>
              {can("enterprise:manage") && (
                <button
                  onClick={() => setPersonModal(true)}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === "ar" ? "إضافة أمين عهدة" : "Add Person"}</span>
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase bg-gray-50">
                    <th className="p-3">{lang === "ar" ? "الرقم الوظيفي" : "Emp Code"}</th>
                    <th className="p-3">{lang === "ar" ? "الاسم" : "Name"}</th>
                    <th className="p-3">{lang === "ar" ? "المسمى الوظيفي" : "Title"}</th>
                    <th className="p-3">{lang === "ar" ? "البريد / الهاتف" : "Email & Phone"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {state.people.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50 whitespace-nowrap align-middle">
                      <td className="p-3 font-mono font-bold text-gray-900">{p.employeeCode}</td>
                      <td className="p-3 font-semibold text-gray-900">{lang === "ar" ? p.name.ar : p.name.en}</td>
                      <td className="p-3 text-gray-600">{lang === "ar" ? p.title.ar : p.title.en}</td>
                      <td className="p-3 text-gray-500 text-xs">{p.email} | {p.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "الشركات والموردون المعتمدون" : "Companies & Approved Vendors"}</h2>
              {can("enterprise:manage") && (
                <button
                  onClick={() => setCompModal(true)}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === "ar" ? "إضافة مورد / شركة" : "Add Vendor"}</span>
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase bg-gray-50">
                    <th className="p-3">{lang === "ar" ? "الكود" : "Code"}</th>
                    <th className="p-3">{lang === "ar" ? "الشركة / المورد" : "Company Name"}</th>
                    <th className="p-3">{lang === "ar" ? "الرقم الضريبي" : "Tax Reference"}</th>
                    <th className="p-3">{lang === "ar" ? "مسؤول التواصل" : "Contact Person"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {state.companies.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50 whitespace-nowrap align-middle">
                      <td className="p-3 font-mono font-bold text-gray-900">{c.code}</td>
                      <td className="p-3 font-semibold text-gray-900">{lang === "ar" ? c.name.ar : c.name.en}</td>
                      <td className="p-3 font-mono text-xs text-emerald-700">{c.taxReference}</td>
                      <td className="p-3 text-gray-600">{c.contactPerson} ({c.phone})</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 7: Dual-Book & GL */}
      {tab === "books" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "دفاتر الاستهلاك والالتزام المزدوج" : "Dual-Book Accounting & Depreciation Runs"}</h2>
              {can("enterprise:manage") && (
                <button
                  onClick={() => setDepModal(true)}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{lang === "ar" ? "تشغيل دورة الاستهلاك الشهرية" : "Execute Depreciation Run"}</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.accountingBooks.map((bk) => (
                <div key={bk.id} className="p-5 bg-gray-50 rounded-2xl border border-gray-200 space-y-3">
                  <div className="flex justify-between items-start">
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">{bk.code}</span>
                    <span className="text-xs text-gray-500 font-mono">{bk.functionalCurrency}</span>
                  </div>
                  <h3 className="text-base font-bold text-gray-900">{lang === "ar" ? bk.name.ar : bk.name.en}</h3>
                  <p className="text-xs text-gray-600">{bk.framework}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-900">{lang === "ar" ? "قيود الأستاذ العام المتوازنة (General Ledger Entries)" : "Balanced Double-Entry GL Journal Postings"}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase bg-gray-50">
                    <th className="p-3">{lang === "ar" ? "رقم القيد" : "Entry Number"}</th>
                    <th className="p-3">{lang === "ar" ? "التاريخ" : "Date"}</th>
                    <th className="p-3">{lang === "ar" ? "البيان" : "Description"}</th>
                    <th className="p-3">{lang === "ar" ? "إجمالي المدين (YER)" : "Total Debit (YER)"}</th>
                    <th className="p-3">{lang === "ar" ? "إجمالي الدائن (YER)" : "Total Credit (YER)"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {state.journalEntries.map((je) => (
                    <tr key={je.id} className="hover:bg-gray-50 whitespace-nowrap align-middle">
                      <td className="p-3 font-mono font-bold text-emerald-700">{je.entryNumber}</td>
                      <td className="p-3 text-gray-500 text-xs">{je.accountingDate}</td>
                      <td className="p-3 font-medium text-gray-900">{lang === "ar" ? je.description.ar : je.description.en}</td>
                      <td className="p-3 font-mono font-bold text-gray-900">{formatNumber(je.totalDebit, lang)} YER</td>
                      <td className="p-3 font-mono font-bold text-gray-900">{formatNumber(je.totalCredit, lang)} YER</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {branchModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{lang === "ar" ? "إضافة فرع جديد للمنشأة" : "Add New Enterprise Branch"}</h3>
            <form onSubmit={handleCreateBranch} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "كود الفرع (Branch Code)" : "Branch Code"}</label>
                <input type="text" value={bCode} onChange={(e) => setBCode(e.target.value)} placeholder="e.g. IBB-01" required className="w-full px-3 py-2 border rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Name (English)</label>
                  <input type="text" value={bNameEn} onChange={(e) => setBNameEn(e.target.value)} required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">الاسم بالعربية</label>
                  <input type="text" value={bNameAr} onChange={(e) => setBNameAr(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Address (English)</label>
                  <input type="text" value={bAddrEn} onChange={(e) => setBAddrEn(e.target.value)} required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">العنوان بالعربية</label>
                  <input type="text" value={bAddrAr} onChange={(e) => setBAddrAr(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "المدينة" : "City"}</label>
                <select value={bCityId} onChange={(e) => setBCityId(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm bg-white">
                  {state.cities.map((ct) => (
                    <option key={ct.id} value={ct.id}>{ct.name.en} / {ct.name.ar}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="isHq" checked={bIsHq} onChange={(e) => setBIsHq(e.target.checked)} className="rounded text-emerald-600" />
                <label htmlFor="isHq" className="text-xs font-medium text-gray-700">{lang === "ar" ? "تعيين كالمقر الرئيسي (HQ)" : "Set as Headquarters"}</label>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setBranchModal(false)} className="px-4 py-2 border rounded-xl text-sm">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">{lang === "ar" ? "حفظ الفرع" : "Save Branch"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {xrModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{lang === "ar" ? "إضافة سعر صرف جديد" : "Add Exchange Rate"}</h3>
            <form onSubmit={handleAddExchangeRate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">From Currency</label>
                  <input type="text" value={xrFrom} onChange={(e) => setXrFrom(e.target.value.toUpperCase())} placeholder="USD" required className="w-full px-3 py-2 border rounded-xl text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">To Currency</label>
                  <input type="text" value={xrTo} onChange={(e) => setXrTo(e.target.value.toUpperCase())} placeholder="YER" required className="w-full px-3 py-2 border rounded-xl text-sm font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "سعر الصرف" : "Exchange Rate"}</label>
                <input type="number" step="0.01" value={xrRate} onChange={(e) => setXrRate(e.target.value)} required className="w-full px-3 py-2 border rounded-xl text-sm font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "المصدر" : "Source / Reference"}</label>
                <input type="text" value={xrSource} onChange={(e) => setXrSource(e.target.value)} required className="w-full px-3 py-2 border rounded-xl text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setXrModal(false)} className="px-4 py-2 border rounded-xl text-sm">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">{lang === "ar" ? "حفظ" : "Save Rate"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {personModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{lang === "ar" ? "إضافة أمين عهدة أو موظف" : "Add Personnel / Custodian"}</h3>
            <form onSubmit={handleCreatePerson} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "الرقم الوظيفي (Employee Code)" : "Employee Code"}</label>
                <input type="text" value={pCode} onChange={(e) => setPCode(e.target.value)} placeholder="EMP-YE-999" required className="w-full px-3 py-2 border rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Name (English)</label>
                  <input type="text" value={pNameEn} onChange={(e) => setPNameEn(e.target.value)} required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">الاسم بالعربية</label>
                  <input type="text" value={pNameAr} onChange={(e) => setPNameAr(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "الفرع" : "Branch"}</label>
                <select value={pBranchId} onChange={(e) => setPBranchId(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm bg-white">
                  {state.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name.en} / {b.name.ar}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setPersonModal(false)} className="px-4 py-2 border rounded-xl text-sm">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">{lang === "ar" ? "حفظ" : "Save Profile"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {compModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{lang === "ar" ? "إضافة شركة أو مورد جديد" : "Add Company / Supplier"}</h3>
            <form onSubmit={handleCreateCompany} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Vendor Code</label>
                  <input type="text" value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="VEND-XYZ" required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Tax Reference</label>
                  <input type="text" value={cTax} onChange={(e) => setCTax(e.target.value)} placeholder="YE-TAX-000" required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Name (English)</label>
                  <input type="text" value={cNameEn} onChange={(e) => setCNameEn(e.target.value)} required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">الاسم بالعربية</label>
                  <input type="text" value={cNameAr} onChange={(e) => setCNameAr(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "مسؤول التواصل" : "Contact Person"}</label>
                  <input type="text" value={cContact} onChange={(e) => setCContact(e.target.value)} placeholder="Manager Name" required className="w-full px-3 py-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "رقم الهاتف" : "Phone"}</label>
                  <input type="text" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="+967-1-..." required className="w-full px-3 py-2 border rounded-xl text-sm font-mono" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setCompModal(false)} className="px-4 py-2 border rounded-xl text-sm">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">{lang === "ar" ? "حفظ المورد" : "Save Vendor"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {depModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{lang === "ar" ? "تشغيل دورة الاستهلاك الشهرية وتوليد القيود" : "Execute Monthly Depreciation Run"}</h3>
            <form onSubmit={handleRunDepreciation} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "الدَفتر المالي (Accounting Book)" : "Accounting Book"}</label>
                <select value={depBookId} onChange={(e) => setDepBookId(e.target.value)} className="w-full px-3 py-2 border rounded-xl text-sm bg-white">
                  {state.accountingBooks.map((bk) => (
                    <option key={bk.id} value={bk.id}>{bk.code} — {bk.name.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">{lang === "ar" ? "فترة الاستهلاك (Period Code)" : "Period Code"}</label>
                <input type="text" value={depPeriod} onChange={(e) => setDepPeriod(e.target.value)} placeholder="2026-02" required className="w-full px-3 py-2 border rounded-xl text-sm font-mono" />
              </div>
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-xs text-amber-800">
                {lang === "ar"
                  ? "سيقوم النظام بحساب الإهلاك الشهري التلقائي لجميع الأصول المشمولة وتوليد قيد أستاذ عام متوازن (مدين 6500 / دائن 1590)."
                  : "System will automatically calculate monthly depreciation for active assets and generate a balanced double-entry GL journal posting (Debit 6500 / Credit 1590)."}
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setDepModal(false)} className="px-4 py-2 border rounded-xl text-sm">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">{lang === "ar" ? "تنفيذ وترحيل" : "Run & Post"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
