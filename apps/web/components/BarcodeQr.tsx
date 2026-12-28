'use client';

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { generateBarcodeBars, getTotalBarcodeWidth } from '@mandab/domain/legacy';
import { useMandab } from './MandabContext';

export function QrCodeGraphic({ value, size = 128 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-400 font-mono"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${value}`}
      width={size}
      height={size}
      className="block rounded-sm border border-slate-200 bg-white"
    />
  );
}

export function LinearBarcode({ value, height = 46 }: { value: string; height?: number }) {
  const bars = useMemo(() => generateBarcodeBars(value), [value]);
  const totalWidth = useMemo(() => getTotalBarcodeWidth(bars), [bars]);

  return (
    <div className="w-full flex flex-col items-center">
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full max-w-[240px] h-11 bg-white"
        role="img"
        aria-label={`Barcode ${value}`}
        preserveAspectRatio="none"
      >
        {bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={0} width={bar.width} height={height} fill="#0f172a" />
        ))}
      </svg>
      <span className="mt-1 font-mono text-[11px] tracking-[0.18em] text-slate-800 tabular-nums">
        {value}
      </span>
    </div>
  );
}

export function PrintableLabelModal({
  open,
  onClose,
  code,
  titleEn,
  titleAr,
  metaLine,
}: {
  open: boolean;
  onClose: () => void;
  code: string;
  titleEn: string;
  titleAr: string;
  metaLine: string;
}) {
  const { t } = useMandab();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.assets.printDialogTitle}
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">{t.assets.printDialogTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 bg-slate-50 flex flex-col items-center">
          <div
            id="printable-label"
            className="w-full max-w-[330px] bg-white border border-slate-300 rounded-lg p-5 text-center"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 border-b border-slate-200 pb-2 mb-3">
              <span className="tracking-wide">MANDAB PRO</span>
              <span className="font-mono text-teal-800">{code}</span>
            </div>

            <div className="flex justify-center mb-3">
              <QrCodeGraphic value={code} size={124} />
            </div>

            <div className="mb-3 space-y-0.5">
              <p className="text-sm font-semibold text-slate-900 leading-snug">{titleEn}</p>
              <p className="text-xs font-medium text-slate-600 leading-snug" dir="rtl">
                {titleAr}
              </p>
              <p className="text-[11px] text-slate-500 pt-1">{metaLine}</p>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <LinearBarcode value={code} height={38} />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.common.close}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t.assets.printNow}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface BulkLabelItem {
  code: string;
  titleEn: string;
  titleAr: string;
  metaLine: string;
}

export function BulkLabelSheetModal({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: BulkLabelItem[];
}) {
  const { lang, t } = useMandab();
  if (!open || items.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'طباعة ملصقات مجمعة' : 'Bulk Label Sheet'}
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {lang === 'ar' ? 'ورقة ملصقات QR والباركود المجمعة' : 'Bulk QR & Barcode Label Sheet'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {items.length}{' '}
              {lang === 'ar' ? 'ملصق جاهز للطباعة (A4)' : 'labels ready for A4 print'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
          <div
            id="printable-bulk-labels"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-white p-4 border border-slate-200 rounded-lg"
          >
            {items.map((item) => (
              <div
                key={item.code}
                className="label-card bg-white border border-slate-300 rounded-md p-3 text-center flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-700 border-b border-slate-200 pb-1.5 mb-2">
                  <span className="tracking-wide">MANDAB PRO</span>
                  <span className="font-mono text-teal-800">{item.code}</span>
                </div>
                <div className="flex justify-center mb-2">
                  <QrCodeGraphic value={item.code} size={78} />
                </div>
                <div className="mb-2 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 leading-tight line-clamp-1">
                    {item.titleEn}
                  </p>
                  <p
                    className="text-[11px] font-medium text-slate-600 leading-tight line-clamp-1"
                    dir="rtl"
                  >
                    {item.titleAr}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">{item.metaLine}</p>
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <LinearBarcode value={item.code} height={26} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            {t.common.close}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {lang === 'ar' ? 'طباعة الورقة' : 'Print Sheet'}
          </button>
        </div>
      </div>
    </div>
  );
}
