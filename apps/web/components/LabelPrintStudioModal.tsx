'use client';

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, Sparkles, Settings2, Sliders, Tag } from 'lucide-react';
import { useMandab } from './MandabContext';
import { cn, localize } from '@mandab/domain/legacy';
import { fluentBtnPrimary } from './ui/CrudPageLayout';

// Code 39 Barcode Table
const CODE39_MAP: Record<string, string> = {
  '0': '000110100',
  '1': '100100001',
  '2': '001100001',
  '3': '101100000',
  '4': '000110001',
  '5': '100110000',
  '6': '001110000',
  '7': '000100101',
  '8': '100100100',
  '9': '001100100',
  A: '100001001',
  B: '001001001',
  C: '101001000',
  D: '000011001',
  E: '100011000',
  F: '001011000',
  G: '000001101',
  H: '100001100',
  I: '001001100',
  J: '000011100',
  K: '100000011',
  L: '001000011',
  M: '101000010',
  N: '000010011',
  O: '100010010',
  P: '001010010',
  Q: '000000111',
  R: '100000110',
  S: '001000110',
  T: '000010110',
  U: '110000001',
  V: '011000001',
  W: '111000000',
  X: '010010001',
  Y: '110010000',
  Z: '011010000',
  '-': '010000101',
  '.': '110000100',
  ' ': '011000100',
  $: '010101000',
  '/': '010100010',
  '+': '010001010',
  '%': '000101010',
  '*': '010010100',
};

function renderCode39Svg(text: string, height = 24) {
  const clean = text.toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '-');
  const full = `*${clean}*`;
  const elements: { isBar: boolean; width: number }[] = [];

  for (let c = 0; c < full.length; c++) {
    const char = full[c];
    const pattern = CODE39_MAP[char] || CODE39_MAP['-'];
    for (let i = 0; i < 9; i++) {
      const isBar = i % 2 === 0;
      const isWide = pattern[i] === '1';
      elements.push({ isBar, width: isWide ? 2.5 : 1 });
    }
    // Narrow inter-character space
    elements.push({ isBar: false, width: 1 });
  }

  const totalWidth = elements.reduce((acc, el) => acc + el.width, 0);
  let currentX = 0;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height}`}
      className="w-full h-full block"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {elements.map((el, idx) => {
        const x = currentX;
        currentX += el.width;
        if (!el.isBar) return null;
        return <rect key={idx} x={x} y={0} width={el.width} height={height} fill="#000000" />;
      })}
    </svg>
  );
}

export type LabelFormat = 'thermal_50x25' | 'thermal_70x35' | 'sheet_a4_24';
export type LabelMode = 'single' | 'department' | 'blank_tags';

interface LabelItem {
  id: string;
  tag: string;
  titleAr: string;
  titleEn: string;
  department: string;
  room?: string;
  serialNumber?: string;
  isKit?: boolean;
  isBlank?: boolean;
}

export default function LabelPrintStudioModal() {
  const {
    labelStudioOpen,
    setLabelStudioOpen,
    labelStudioAssetId,
    setLabelStudioAssetId,
    state,
    lang,
  } = useMandab();

  const isRtl = lang === 'ar';

  const [mode, setMode] = useState<LabelMode>('single');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [format, setFormat] = useState<LabelFormat>('thermal_50x25');

  // Blank tags config (Shelf.nu style!)
  const [blankCount, setBlankCount] = useState<number>(24);
  const [blankPrefix, setBlankPrefix] = useState<string>('MND-TAG-');
  const [blankStartNum, setBlankStartNum] = useState<number>(101);

  // Customization options
  const [showOrg, setShowOrg] = useState(true);
  const [showNameAr, setShowNameAr] = useState(true);
  const [showNameEn, setShowNameEn] = useState(true);
  const [showQr, setShowQr] = useState(true);
  const [showBarcode, setShowBarcode] = useState(true);
  const [showLocation, setShowLocation] = useState(true);
  const [showSerial, setShowSerial] = useState(true);

  // QR Code data URL cache
  const [qrCache, setQrCache] = useState<Record<string, string>>({});

  useEffect(() => {
    if (labelStudioOpen) {
      if (labelStudioAssetId) {
        setMode('single');
        setSelectedAssetId(labelStudioAssetId);
      } else if (!selectedAssetId && state.assets.length > 0) {
        setSelectedAssetId(state.assets[0].id);
      }
      if (!selectedDeptId && state.departments.length > 0) {
        setSelectedDeptId(state.departments[0].id);
      }
    }
  }, [
    labelStudioOpen,
    labelStudioAssetId,
    state.assets,
    state.departments,
    selectedAssetId,
    selectedDeptId,
  ]);

  // Determine items to print
  const itemsToPrint: LabelItem[] = useMemo(() => {
    if (mode === 'single') {
      const asset = state.assets.find((a) => a.id === selectedAssetId) ?? state.assets[0];
      if (!asset) return [];
      return [
        {
          id: asset.id,
          tag: asset.id,
          titleAr: asset.name.ar || asset.name.en,
          titleEn: asset.name.en,
          department: asset.departmentId,
          room: asset.room,
          serialNumber: asset.serialNumber,
          isKit: asset.isKit,
        },
      ];
    }

    if (mode === 'department') {
      const filtered = selectedDeptId
        ? state.assets.filter((a) => a.departmentId === selectedDeptId)
        : state.assets;
      return filtered.map((asset) => ({
        id: asset.id,
        tag: asset.id,
        titleAr: asset.name.ar || asset.name.en,
        titleEn: asset.name.en,
        department: asset.departmentId,
        room: asset.room,
        serialNumber: asset.serialNumber,
        isKit: asset.isKit,
      }));
    }

    if (mode === 'blank_tags') {
      const list: LabelItem[] = [];
      const count = Math.min(Math.max(1, blankCount), 96);
      for (let i = 0; i < count; i++) {
        const num = blankStartNum + i;
        const tag = `${blankPrefix}${num}`;
        list.push({
          id: tag,
          tag,
          titleAr: 'ملصق جرد غير مخصص',
          titleEn: 'Unclaimed Equipment Tag',
          department: isRtl ? 'مستشفى الأمل التخصصي' : 'MANDAB Healthcare',
          room: isRtl ? 'امسح للربط السريع' : 'Scan to Onboard',
          isBlank: true,
        });
      }
      return list;
    }

    return [];
  }, [
    mode,
    selectedAssetId,
    selectedDeptId,
    state.assets,
    blankCount,
    blankPrefix,
    blankStartNum,
    isRtl,
  ]);

  // Generate QR codes for visible tags
  useEffect(() => {
    let cancelled = false;
    const generateQrs = async () => {
      const missing = itemsToPrint.filter((item) => !qrCache[item.tag]);
      if (missing.length === 0) return;

      const newEntries: Record<string, string> = {};
      for (const item of missing.slice(0, 48)) {
        try {
          const url = await QRCode.toDataURL(item.tag, {
            margin: 0,
            width: 140,
            errorCorrectionLevel: 'M',
          });
          newEntries[item.tag] = url;
        } catch {
          // Ignore transient QR encode errors
        }
      }
      if (!cancelled && Object.keys(newEntries).length > 0) {
        setQrCache((prev) => ({ ...prev, ...newEntries }));
      }
    };
    void generateQrs();
    return () => {
      cancelled = true;
    };
  }, [itemsToPrint, qrCache]);

  if (!labelStudioOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const orgName = state.organization?.legalName
    ? localize(state.organization.legalName, lang)
    : isRtl
      ? 'مستشفى الأمل التخصصي'
      : 'MANDAB Clinical Assets';

  return (
    <>
      {/* Print-only CSS */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #mandab-printable-labels,
          #mandab-printable-labels * {
            visibility: visible !important;
          }
          #mandab-printable-labels {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            z-index: 999999 !important;
          }
          @page {
            margin: 0;
            size: auto;
          }
        }
      `}</style>

      {/* Interactive Modal Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={isRtl ? 'استوديو طباعة الملصقات' : 'Label Print Studio'}
      >
        <div className="relative bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                  <span>{isRtl ? 'استوديو طباعة وتخصيص الملصقات' : 'Label Print Studio'}</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                    <Sparkles className="w-3 h-3" />
                    <span>Shelf Physical Tags</span>
                  </span>
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  {isRtl
                    ? 'طباعة باركود ورموز QR للطابعات الحرارية وورق A4 المجمع وملصقات الجرد الفارغة'
                    : 'Generate scannable QR and linear barcode labels for thermal printers and A4 sheets'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className={cn(fluentBtnPrimary, 'shadow-sm')}
              >
                <Printer className="w-4 h-4" />
                <span>
                  {isRtl
                    ? `طباعة الآن (${itemsToPrint.length})`
                    : `Print Labels (${itemsToPrint.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLabelStudioOpen(false);
                  setLabelStudioAssetId(null);
                }}
                className="p-2 rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Modal Grid: Left Controls / Right WYSIWYG Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden min-h-0">
            {/* Sidebar Controls */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-e border-[var(--border)] p-5 space-y-5 overflow-y-auto bg-[var(--surface-subtle)]/40">
              {/* Mode Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{isRtl ? 'نطاق الطباعة' : 'Print Scope'}</span>
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setMode('single')}
                    className={cn(
                      'text-[11px] font-semibold py-1.5 px-2 rounded-md transition-colors cursor-pointer text-center truncate',
                      mode === 'single'
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]',
                    )}
                  >
                    {isRtl ? 'أصل فردي' : 'Single'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('department')}
                    className={cn(
                      'text-[11px] font-semibold py-1.5 px-2 rounded-md transition-colors cursor-pointer text-center truncate',
                      mode === 'department'
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]',
                    )}
                  >
                    {isRtl ? 'قسم كامل' : 'Department'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('blank_tags')}
                    className={cn(
                      'text-[11px] font-semibold py-1.5 px-2 rounded-md transition-colors cursor-pointer text-center truncate',
                      mode === 'blank_tags'
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]',
                    )}
                  >
                    {isRtl ? 'ملصقات فارغة' : 'Blank Tags'}
                  </button>
                </div>
              </div>

              {/* Scope specific settings */}
              {mode === 'single' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--foreground)]">
                    {isRtl ? 'اختر الأصل' : 'Select Asset'}
                  </label>
                  <select
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs font-mono"
                  >
                    {state.assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} - {localize(a.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mode === 'department' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--foreground)]">
                    {isRtl ? 'القسم المستهدف' : 'Target Department'}
                  </label>
                  <select
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(e.target.value)}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  >
                    <option value="">{isRtl ? 'جميع الأقسام' : 'All Departments'}</option>
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {localize(d.name, lang)} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mode === 'blank_tags' && (
                <div className="p-3 rounded-lg border border-[var(--primary)]/30 bg-[var(--primary-soft)] space-y-2.5">
                  <p className="text-[11px] text-[var(--foreground)] font-medium">
                    {isRtl
                      ? 'توليد رول أو صفحة ملصقات فارغة مرقمة مسبقاً لاستخدامها في الميدان وربطها فورياً بالأجهزة عبر المسح.'
                      : 'Pre-printed blank tags ready for technicians to stick onto field equipment and scan to register.'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-[var(--foreground)]">
                        {isRtl ? 'بادئة الرمز' : 'Prefix'}
                      </label>
                      <input
                        type="text"
                        value={blankPrefix}
                        onChange={(e) => setBlankPrefix(e.target.value)}
                        className="fluent-input w-full min-h-[34px] px-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-[var(--foreground)]">
                        {isRtl ? 'رقم البداية' : 'Start #'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={blankStartNum}
                        onChange={(e) => setBlankStartNum(Math.max(1, Number(e.target.value)))}
                        className="fluent-input w-full min-h-[34px] px-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-[var(--foreground)]">
                      {isRtl ? 'عدد الملصقات المطلوب' : 'Tag Quantity'}
                    </label>
                    <div className="flex gap-1.5">
                      {[12, 24, 48].map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => setBlankCount(qty)}
                          className={cn(
                            'flex-1 py-1 text-xs rounded border transition-colors cursor-pointer text-center',
                            blankCount === qty
                              ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                              : 'bg-[var(--surface)] text-[var(--foreground)] border-[var(--border)]',
                          )}
                        >
                          {qty}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Label Dimensions / Format */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{isRtl ? 'مقاس ونوع الملصق' : 'Label Format'}</span>
                </label>
                <div className="space-y-1.5">
                  <label
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-all',
                      format === 'thermal_50x25'
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="label_format"
                        checked={format === 'thermal_50x25'}
                        onChange={() => setFormat('thermal_50x25')}
                        className="accent-[var(--primary)]"
                      />
                      <span>
                        {isRtl ? 'طابعة حرارية رول (50 × 25 مم)' : 'Thermal Roll 50x25 mm'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--muted)]">Zebra / Dymo</span>
                  </label>

                  <label
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-all',
                      format === 'thermal_70x35'
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="label_format"
                        checked={format === 'thermal_70x35'}
                        onChange={() => setFormat('thermal_70x35')}
                        className="accent-[var(--primary)]"
                      />
                      <span>
                        {isRtl ? 'طابعة حرارية متوسطة (70 × 35 مم)' : 'Thermal Roll 70x35 mm'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--muted)]">Medium Roll</span>
                  </label>

                  <label
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-all',
                      format === 'sheet_a4_24'
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="label_format"
                        checked={format === 'sheet_a4_24'}
                        onChange={() => setFormat('sheet_a4_24')}
                        className="accent-[var(--primary)]"
                      />
                      <span>
                        {isRtl ? 'ورق A4 مجمع (24 ملصق/ورقة)' : 'A4 Sheet (24 labels/page)'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--muted)]">3 x 8 Avery</span>
                  </label>
                </div>
              </div>

              {/* Elements Customization Toggles */}
              <div className="space-y-2 pt-1 border-t border-[var(--border)]">
                <label className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
                  <Settings2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{isRtl ? 'بيانات الملصق المعروضة' : 'Visible Information'}</span>
                </label>
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showOrg}
                      onChange={(e) => setShowOrg(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'اسم المستشفى / المؤسسة' : 'Hospital / Org Header'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showNameAr}
                      onChange={(e) => setShowNameAr(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'اسم الأصل (عربي)' : 'Asset Name (Arabic)'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showNameEn}
                      onChange={(e) => setShowNameEn(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'اسم الأصل (إنجليزي)' : 'Asset Name (English)'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showQr}
                      onChange={(e) => setShowQr(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'رمز QR الذكي' : 'QR Code'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showBarcode}
                      onChange={(e) => setShowBarcode(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'باركود خطي (Code 39/128)' : 'Linear Barcode'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showLocation}
                      onChange={(e) => setShowLocation(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'القسم والموقع' : 'Department & Room'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showSerial}
                      onChange={(e) => setShowSerial(e.target.checked)}
                      className="accent-[var(--primary)] rounded"
                    />
                    <span>{isRtl ? 'الرقم التسلسلي' : 'Serial Number'}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Right Live WYSIWYG Preview */}
            <div className="lg:col-span-8 p-5 overflow-y-auto bg-neutral-200 dark:bg-neutral-900/60 flex flex-col items-center">
              <div className="w-full flex items-center justify-between pb-3 text-xs text-[var(--muted)]">
                <span>
                  {isRtl
                    ? `معاينة الطباعة الحية (${itemsToPrint.length} ملصق)`
                    : `Live Print Preview (${itemsToPrint.length} labels)`}
                </span>
                <span className="font-mono text-[11px]">
                  {format === 'thermal_50x25'
                    ? '50mm × 25mm'
                    : format === 'thermal_70x35'
                      ? '70mm × 35mm'
                      : 'A4 (210mm × 297mm)'}
                </span>
              </div>

              {/* Interactive Preview Container */}
              <div
                className={cn(
                  'w-full flex flex-wrap gap-4 items-start justify-center p-4',
                  format === 'sheet_a4_24' &&
                    'bg-white text-black shadow-xl rounded border border-neutral-300 max-w-[720px] min-h-[900px] grid grid-cols-3 gap-2.5 p-6',
                )}
              >
                {itemsToPrint.slice(0, format === 'sheet_a4_24' ? 24 : 12).map((item) => (
                  <div
                    key={item.tag}
                    style={{
                      width:
                        format === 'thermal_50x25'
                          ? '260px'
                          : format === 'thermal_70x35'
                            ? '340px'
                            : '100%',
                      height:
                        format === 'thermal_50x25'
                          ? '130px'
                          : format === 'thermal_70x35'
                            ? '170px'
                            : '120px',
                    }}
                    className={cn(
                      'bg-white text-black border border-neutral-400 rounded-md p-2 flex flex-col justify-between shadow-sm relative overflow-hidden select-none',
                      format === 'sheet_a4_24' && 'border border-neutral-300 shadow-none rounded',
                    )}
                  >
                    {/* Header: Org Name */}
                    {showOrg && (
                      <div className="flex items-center justify-between border-b border-neutral-300 pb-0.5 mb-1">
                        <span className="text-[9px] font-bold text-neutral-800 tracking-tight truncate">
                          {orgName}
                        </span>
                        {item.isKit && (
                          <span className="text-[8px] font-bold px-1 rounded bg-neutral-200 text-neutral-800">
                            KIT
                          </span>
                        )}
                      </div>
                    )}

                    {/* Middle: QR + Text Info */}
                    <div className="flex items-center gap-2 flex-1 min-h-0">
                      {showQr && qrCache[item.tag] && (
                        <div className="w-16 h-16 shrink-0 bg-white flex items-center justify-center">
                          <img
                            src={qrCache[item.tag]}
                            alt={item.tag}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <div className="text-[12px] font-mono font-bold tracking-tight text-neutral-900 leading-none">
                          {item.tag}
                        </div>
                        {showNameAr && (
                          <div className="text-[10px] font-bold text-neutral-800 truncate mt-0.5">
                            {item.titleAr}
                          </div>
                        )}
                        {showNameEn && (
                          <div className="text-[9px] text-neutral-600 truncate leading-tight">
                            {item.titleEn}
                          </div>
                        )}
                        {showLocation && (
                          <div className="text-[8px] text-neutral-500 truncate mt-0.5">
                            {item.department} {item.room ? `· ${item.room}` : ''}
                          </div>
                        )}
                        {showSerial && item.serialNumber && (
                          <div className="text-[8px] font-mono text-neutral-500 truncate">
                            SN: {item.serialNumber}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom: Linear Barcode */}
                    {showBarcode && (
                      <div className="pt-1 mt-0.5 border-t border-neutral-200 flex flex-col items-center">
                        <div className="w-full h-4">{renderCode39Svg(item.tag, 16)}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {itemsToPrint.length > (format === 'sheet_a4_24' ? 24 : 12) && (
                <p className="text-xs text-[var(--muted)] mt-4">
                  {isRtl
                    ? `... والمزيد من الملصقات (${itemsToPrint.length} إجمالي سيتم طباعتها بالكامل)`
                    : `... and ${itemsToPrint.length - (format === 'sheet_a4_24' ? 24 : 12)} more labels will be included in full print.`}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Hidden printable target container rendered purely for native window.print() */}
      <div id="mandab-printable-labels" className="hidden">
        <div
          style={{
            display: format === 'sheet_a4_24' ? 'grid' : 'block',
            gridTemplateColumns: format === 'sheet_a4_24' ? 'repeat(3, 1fr)' : 'none',
            gap: format === 'sheet_a4_24' ? '4mm' : '0',
            padding: format === 'sheet_a4_24' ? '8mm' : '0',
          }}
        >
          {itemsToPrint.map((item) => (
            <div
              key={`print-${item.tag}`}
              style={{
                width:
                  format === 'thermal_50x25'
                    ? '50mm'
                    : format === 'thermal_70x35'
                      ? '70mm'
                      : '100%',
                height:
                  format === 'thermal_50x25'
                    ? '25mm'
                    : format === 'thermal_70x35'
                      ? '35mm'
                      : '34mm',
                pageBreakInside: 'avoid',
                pageBreakAfter: format === 'sheet_a4_24' ? 'auto' : 'always',
                boxSizing: 'border-box',
                padding: '2mm',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                fontFamily: 'monospace, sans-serif',
                color: '#000000',
                backgroundColor: '#ffffff',
                border: format === 'sheet_a4_24' ? '1px dashed #cccccc' : 'none',
              }}
            >
              {showOrg && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '7pt',
                    fontWeight: 'bold',
                    borderBottom: '0.5pt solid #000',
                    paddingBottom: '0.5mm',
                    marginBottom: '0.5mm',
                  }}
                >
                  <span
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {orgName}
                  </span>
                  {item.isKit && <span>KIT</span>}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2mm',
                  flex: 1,
                  overflow: 'hidden',
                }}
              >
                {showQr && qrCache[item.tag] && (
                  <div style={{ width: '16mm', height: '16mm', flexShrink: 0 }}>
                    <img
                      src={qrCache[item.tag]}
                      alt={item.tag}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                )}

                <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <div style={{ fontSize: '9pt', fontWeight: 'bold', lineHeight: 1.1 }}>
                    {item.tag}
                  </div>
                  {showNameAr && (
                    <div
                      style={{
                        fontSize: '7.5pt',
                        fontWeight: 'bold',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.titleAr}
                    </div>
                  )}
                  {showNameEn && (
                    <div
                      style={{
                        fontSize: '6.5pt',
                        color: '#333333',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.titleEn}
                    </div>
                  )}
                  {showLocation && (
                    <div
                      style={{
                        fontSize: '6pt',
                        color: '#555555',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.department} {item.room ? `· ${item.room}` : ''}
                    </div>
                  )}
                  {showSerial && item.serialNumber && (
                    <div style={{ fontSize: '6pt', color: '#555555' }}>SN: {item.serialNumber}</div>
                  )}
                </div>
              </div>

              {showBarcode && (
                <div style={{ width: '100%', height: '4mm', marginTop: '1mm' }}>
                  {renderCode39Svg(item.tag, 16)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
