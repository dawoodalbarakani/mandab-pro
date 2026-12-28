"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  Columns2,
  Columns3,
  Columns4,
  MapPin,
  Printer,
  QrCode,
  Search,
  Square,
  X,
} from "lucide-react";
import { useMandab } from "./MandabContext";
import { Asset, AssetCategory } from "@/lib/types";
import { localize } from "@/lib/utils";
import { LinearBarcode, QrCodeGraphic } from "./BarcodeQr";

export type SheetLayoutType = "3_col" | "4_col" | "2_col";
export type QrPayloadType = "code_only" | "deep_link";

interface BatchAssetQrLabelModalProps {
  open: boolean;
  onClose: () => void;
  filteredAssets: Asset[];
  selectedAssetIds?: string[];
  filterSummary?: {
    category?: string;
    building?: string;
    department?: string;
    status?: string;
    query?: string;
  };
}

export default function BatchAssetQrLabelModal({
  open,
  onClose,
  filteredAssets,
  selectedAssetIds = [],
  filterSummary,
}: BatchAssetQrLabelModalProps) {
  const { lang, t, state } = useMandab();

  // Print selection state
  const [activeIds, setActiveIds] = useState<string[]>([]);
  const [layout, setLayout] = useState<SheetLayoutType>("3_col");
  const [showBarcode, setShowBarcode] = useState<boolean>(true);
  const [showLocation, setShowLocation] = useState<boolean>(true);
  const [showSerial, setShowSerial] = useState<boolean>(true);
  const [showCategory, setShowCategory] = useState<boolean>(true);
  const [qrPayload, setQrPayload] = useState<QrPayloadType>("code_only");
  const [modalSearch, setModalSearch] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"all" | "selected">("all");

  // Sync initial selection whenever modal opens or inputs change
  useEffect(() => {
    if (!open) return;
    if (selectedAssetIds && selectedAssetIds.length > 0) {
      setActiveIds(selectedAssetIds);
      setActiveTab("selected");
    } else {
      setActiveIds(filteredAssets.map((a) => a.id));
      setActiveTab("all");
    }
    setModalSearch("");
  }, [open, selectedAssetIds, filteredAssets]);

  const activeIdSet = useMemo(() => new Set(activeIds), [activeIds]);

  // Assets to display in preview (filtered by modal search and tab)
  const displayAssets = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return filteredAssets.filter((a) => {
      if (activeTab === "selected" && !activeIdSet.has(a.id)) return false;
      if (!q) return true;
      const dept = state.departments.find((d) => d.id === a.departmentId);
      return [
        a.id,
        a.name.en,
        a.name.ar,
        a.serialNumber,
        a.manufacturer,
        a.model,
        a.room,
        dept?.name.en ?? "",
        dept?.name.ar ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [filteredAssets, activeTab, activeIdSet, modalSearch, state.departments]);

  // Final assets that will actually be printed (in activeIdSet)
  const printAssets = useMemo(
    () => filteredAssets.filter((a) => activeIdSet.has(a.id)),
    [filteredAssets, activeIdSet]
  );

  const toggleAssetCheck = (id: string) => {
    setActiveIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllVisible = () => {
    const visibleIds = displayAssets.map((a) => a.id);
    setActiveIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const handleDeselectAllVisible = () => {
    const visibleSet = new Set(displayAssets.map((a) => a.id));
    setActiveIds((prev) => prev.filter((id) => !visibleSet.has(id)));
  };

  // Sheet layout calculations
  const pageSize = layout === "3_col" ? 24 : layout === "4_col" ? 32 : 10;
  const totalSheets = Math.max(1, Math.ceil(printAssets.length / pageSize));

  const getQrValue = (assetId: string) => {
    if (qrPayload === "code_only") return assetId;
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}/?asset=${encodeURIComponent(assetId)}`;
    }
    return `mandab://asset/${assetId}`;
  };

  const qrSize = layout === "4_col" ? 70 : layout === "3_col" ? 82 : 100;
  const barcodeHeight = layout === "4_col" ? 22 : layout === "3_col" ? 28 : 34;

  const categoryLabels: Record<AssetCategory, { en: string; ar: string }> = {
    medical: { en: "Medical", ar: "طبي" },
    non_medical: { en: "Non-Medical", ar: "غير طبي" },
    it_equipment: { en: "IT Eq.", ar: "تقنية" },
    furniture: { en: "Furniture", ar: "أثاث" },
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === "ar"
          ? "طباعة ملصقات QR المجمعة للأصول"
          : "Batch Asset QR Code Label Printing"
      }
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-6xl max-h-[94vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
        {/* Modal Top Header (Screen Only) */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white no-print">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                <QrCode className="w-4 h-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900">
                {lang === "ar"
                  ? "طباعة ملصقات QR المجمعة للأصول"
                  : "Batch Asset QR Code Label Printing"}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {lang === "ar"
                ? `جاهز للطباعة: ${printAssets.length} من إجمالي ${filteredAssets.length} أصل مفلتر · تقدير ${totalSheets} صفحة A4`
                : `Ready to print: ${printAssets.length} of ${filteredAssets.length} filtered assets · Est. ${totalSheets} A4 sheet(s)`}
            </p>
            {filterSummary &&
              Boolean(
                filterSummary.category ||
                  filterSummary.department ||
                  filterSummary.building ||
                  filterSummary.status ||
                  filterSummary.query
              ) && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-600">
                    {lang === "ar" ? "نطاق التصفية:" : "Filter Scope:"}
                  </span>
                  {filterSummary.query && (
                    <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700 font-mono">
                      &quot;{filterSummary.query}&quot;
                    </span>
                  )}
                  {filterSummary.category && (
                    <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                      {filterSummary.category}
                    </span>
                  )}
                  {filterSummary.department && (
                    <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                      {filterSummary.department}
                    </span>
                  )}
                  {filterSummary.building && (
                    <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                      {filterSummary.building}
                    </span>
                  )}
                  {filterSummary.status && (
                    <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700 font-mono">
                      {filterSummary.status}
                    </span>
                  )}
                </div>
              )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={printAssets.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              {lang === "ar"
                ? `طباعة الملصقات (${printAssets.length})`
                : `Print Labels (${printAssets.length})`}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Options Toolbar (Screen Only) */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/80 space-y-3 no-print">
          {/* Top Options Row: Layout + Content Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Sheet Layout Selector */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1 text-xs">
              <span className="text-[11px] font-medium text-slate-500 px-1.5">
                {lang === "ar" ? "تنسيق الورقة:" : "Layout:"}
              </span>
              <button
                type="button"
                onClick={() => setLayout("3_col")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  layout === "3_col"
                    ? "bg-teal-700 text-white font-medium"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title={
                  lang === "ar"
                    ? "3 أعمدة · قياسي A4 (24 ملصق)"
                    : "3 Columns · Standard A4 (24/sheet)"
                }
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>{lang === "ar" ? "3 أعمدة (24)" : "3-Col (24)"}</span>
              </button>
              <button
                type="button"
                onClick={() => setLayout("4_col")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  layout === "4_col"
                    ? "bg-teal-700 text-white font-medium"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title={
                  lang === "ar"
                    ? "4 أعمدة · مكثف A4 (32 ملصق)"
                    : "4 Columns · Compact A4 (32/sheet)"
                }
              >
                <Columns4 className="w-3.5 h-3.5" />
                <span>{lang === "ar" ? "4 أعمدة (32)" : "4-Col (32)"}</span>
              </button>
              <button
                type="button"
                onClick={() => setLayout("2_col")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  layout === "2_col"
                    ? "bg-teal-700 text-white font-medium"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title={
                  lang === "ar"
                    ? "عمودان · بطاقة طبية كبرى (10 ملصقات)"
                    : "2 Columns · Large Device Tag (10/sheet)"
                }
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>{lang === "ar" ? "عمودان كبار (10)" : "2-Col Tag (10)"}</span>
              </button>
            </div>

            {/* Content Toggles */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-md cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBarcode}
                  onChange={(e) => setShowBarcode(e.target.checked)}
                  className="rounded text-teal-700 focus:ring-teal-700 w-3.5 h-3.5"
                />
                <span className="text-slate-700">
                  {lang === "ar" ? "باركود 1D" : "1D Barcode"}
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-md cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showLocation}
                  onChange={(e) => setShowLocation(e.target.checked)}
                  className="rounded text-teal-700 focus:ring-teal-700 w-3.5 h-3.5"
                />
                <span className="text-slate-700">
                  {lang === "ar" ? "الموقع والغرفة" : "Location / Room"}
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-md cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showSerial}
                  onChange={(e) => setShowSerial(e.target.checked)}
                  className="rounded text-teal-700 focus:ring-teal-700 w-3.5 h-3.5"
                />
                <span className="text-slate-700">
                  {lang === "ar" ? "الرقم التسلسلي" : "Serial No."}
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-md cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCategory}
                  onChange={(e) => setShowCategory(e.target.checked)}
                  className="rounded text-teal-700 focus:ring-teal-700 w-3.5 h-3.5"
                />
                <span className="text-slate-700">
                  {lang === "ar" ? "التصنيف" : "Category"}
                </span>
              </label>

              {/* QR Payload Format Selector */}
              <select
                value={qrPayload}
                onChange={(e) => setQrPayload(e.target.value as QrPayloadType)}
                aria-label={lang === "ar" ? "صيغة بيانات QR" : "QR payload format"}
                className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700 cursor-pointer"
              >
                <option value="code_only">
                  {lang === "ar" ? "QR: رمز الأصل فقط" : "QR: Asset ID Only"}
                </option>
                <option value="deep_link">
                  {lang === "ar" ? "QR: رابط مباشر للمنظومة" : "QR: Web Deep-Link"}
                </option>
              </select>
            </div>
          </div>

          {/* Bottom Filter & Selection Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-200/80">
            <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder={
                    lang === "ar"
                      ? "تصفية سريعة داخل قائمة الملصقات..."
                      : "Filter assets in label queue..."
                  }
                  className="w-full ps-8 pe-3 py-1 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-white border border-slate-200 rounded-md p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    activeTab === "all"
                      ? "bg-slate-800 text-white font-medium"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {lang === "ar" ? "كل المفلترة" : "All Filtered"} (
                  {filteredAssets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("selected")}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    activeTab === "selected"
                      ? "bg-slate-800 text-white font-medium"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {lang === "ar" ? "المحدد فقط" : "Selected Only"} (
                  {printAssets.length})
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="inline-flex items-center gap-1 px-2 py-1 text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  <CheckSquare className="w-3 h-3 text-teal-700" />
                  <span>{lang === "ar" ? "تحديد الظاهر" : "Select Visible"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeselectAllVisible}
                  className="inline-flex items-center gap-1 px-2 py-1 text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  <Square className="w-3 h-3 text-slate-400" />
                  <span>{lang === "ar" ? "إلغاء الظاهر" : "Clear Visible"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Labels Sheet Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100">
          {printAssets.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-500 space-y-2">
              <QrCode className="w-8 h-8 mx-auto text-slate-300" />
              <p className="font-medium text-slate-800">
                {lang === "ar"
                  ? "لم يتم تحديد أي أصل للطباعة."
                  : "No assets selected for printing."}
              </p>
              <p className="text-xs text-slate-500">
                {lang === "ar"
                  ? "انقر على 'تحديد الظاهر' أو حدد المربعات بجانب الأصول لإضافتها إلى ورقة الطباعة."
                  : "Click 'Select Visible' or check assets to add them to the print sheet."}
              </p>
            </div>
          ) : (
            <div
              id="printable-batch-qr-labels"
              className="bg-white border border-slate-300 rounded-lg p-5 shadow-xs"
            >
              {/* Sheet Header Information (Prints clean top header) */}
              <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-mono font-bold tracking-widest text-teal-800 uppercase text-[11px]">
                    MANDAB PRO · HOSPITAL ASSET GOVERNANCE SYSTEM
                  </p>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                    {lang === "ar"
                      ? "ملصقات QR والباركود المجمعة للأصول والمعدات الطبية"
                      : "Hospital Equipment Batch QR & Barcode Asset Tags"}
                  </h3>
                </div>
                <div className="text-end font-mono text-[11px] text-slate-600">
                  <p>
                    {lang === "ar" ? "إجمالي الملصقات:" : "Total Tags:"}{" "}
                    <span className="font-bold text-slate-900">
                      {printAssets.length}
                    </span>
                  </p>
                  <p>
                    {lang === "ar" ? "تاريخ الإصدار:" : "Date:"}{" "}
                    {new Date().toISOString().slice(0, 10)}
                  </p>
                </div>
              </div>

              {/* Grid of Printable Labels */}
              <div
                className={`grid gap-3.5 ${
                  layout === "4_col"
                    ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                    : layout === "2_col"
                    ? "grid-cols-1 sm:grid-cols-2"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                }`}
              >
                {printAssets.map((asset, index) => {
                  const dept = state.departments.find(
                    (d) => d.id === asset.departmentId
                  );
                  const isChecked = activeIdSet.has(asset.id);
                  const qrValue = getQrValue(asset.id);

                  return (
                    <div
                      key={asset.id}
                      className={`batch-label-card relative bg-white border border-slate-300 rounded-lg p-3.5 flex flex-col justify-between text-start transition-shadow hover:shadow-xs ${
                        layout === "2_col" ? "min-h-[220px]" : "min-h-[185px]"
                      }`}
                    >
                      {/* Screen-Only Checkbox in top right to exclude/include item */}
                      <div className="absolute top-2 end-2 no-print z-10">
                        <button
                          type="button"
                          onClick={() => toggleAssetCheck(asset.id)}
                          className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-teal-700 cursor-pointer"
                          title={
                            isChecked
                              ? lang === "ar"
                                ? "إلغاء التحديد من الطباعة"
                                : "Exclude from print"
                              : lang === "ar"
                              ? "إضافة للطباعة"
                              : "Include in print"
                          }
                          aria-label={`Toggle label for ${asset.id}`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-teal-700" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300" />
                          )}
                        </button>
                      </div>

                      {/* Label Card Header */}
                      <div>
                        <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-2 pe-6">
                          <span className="text-[9px] font-bold tracking-wider text-slate-600 uppercase">
                            MANDAB PRO
                          </span>
                          <span className="font-mono text-xs font-bold text-teal-900 tabular-nums">
                            {asset.id}
                          </span>
                        </div>

                        {/* QR Code and Main Information */}
                        <div className="flex items-start gap-3 mb-2">
                          <div className="shrink-0 flex flex-col items-center bg-white p-0.5 rounded border border-slate-200">
                            <QrCodeGraphic value={qrValue} size={qrSize} />
                            <span className="font-mono text-[8px] text-slate-400 mt-0.5 tabular-nums">
                              #{index + 1}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-bold text-xs text-slate-900 leading-snug line-clamp-2">
                              {asset.name.en}
                            </p>
                            <p
                              dir="rtl"
                              className="font-medium text-[11px] text-slate-700 leading-snug line-clamp-1"
                            >
                              {asset.name.ar}
                            </p>

                            {/* Manufacturer & Serial */}
                            <div className="text-[10px] text-slate-600 font-mono">
                              <p className="truncate font-sans font-medium text-slate-800">
                                {asset.manufacturer} · {asset.model}
                              </p>
                              {showSerial && asset.serialNumber && (
                                <p className="text-slate-500 truncate">
                                  SN: {asset.serialNumber}
                                </p>
                              )}
                            </div>

                            {/* Location Details */}
                            {showLocation && (
                              <div className="flex items-center gap-1 text-[10px] text-slate-600 pt-0.5">
                                <MapPin className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                                <span className="truncate">
                                  {dept ? localize(dept.name, lang) : asset.departmentId} · {asset.room}
                                </span>
                              </div>
                            )}

                            {/* Category & Status Badge */}
                            {showCategory && (
                              <div className="flex items-center gap-1 pt-0.5 text-[9px] font-medium text-slate-700">
                                <span className="px-1.5 py-0.2 bg-slate-100 border border-slate-200 rounded">
                                  {localize(categoryLabels[asset.category], lang)}
                                </span>
                                <span className="px-1.5 py-0.2 bg-slate-50 border border-slate-200 rounded font-mono">
                                  {asset.status}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 1D Linear Barcode Footer (if enabled) */}
                      {showBarcode && (
                        <div className="border-t border-slate-200 pt-1.5 mt-auto">
                          <LinearBarcode value={asset.id} height={barcodeHeight} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Sheet Footer Notes (Prints at bottom) */}
              <div className="border-t border-slate-200 pt-3 mt-4 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                <span>
                  MANDAB PRO ASSET IDENTIFICATION · ISO-13485 COMPLIANT TAGGING
                </span>
                <span>
                  {lang === "ar"
                    ? `صفحة ملصقات A4 (${layout})`
                    : `A4 Batch Label Sheet (${layout})`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Action Footer (Screen Only) */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span className="font-semibold text-slate-700">
              {lang === "ar" ? "نصيحة طباعة الملصقات:" : "Printer Tip:"}
            </span>
            <span>
              {lang === "ar"
                ? "اختر مقاس A4، اتجاه عمودي (Portrait)، وهوامش صغيرة أو بدون، وفعّل 'رسومات الخلفية' (Background Graphics)."
                : "Select A4 paper, Portrait orientation, Minimum margins, and enable 'Background Graphics'."}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {t.common.close}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={printAssets.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              {lang === "ar"
                ? `طباعة الآن (${printAssets.length} ملصق)`
                : `Print Sheet (${printAssets.length} Labels)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
