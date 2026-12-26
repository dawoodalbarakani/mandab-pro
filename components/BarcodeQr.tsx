"use client";

import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Printer, X } from "lucide-react";
import { generateBarcodeBars, getTotalBarcodeWidth } from "@/lib/utils";
import { useMandab } from "./MandabContext";

export function QrCodeGraphic({ value, size = 128 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl("");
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
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.assets.printDialogTitle}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">{t.assets.printDialogTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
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
