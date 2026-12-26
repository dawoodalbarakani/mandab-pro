"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Search, X } from "lucide-react";
import { useMandab } from "./MandabContext";

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export default function ScannerModal() {
  const {
    scannerOpen,
    setScannerOpen,
    t,
    lookupByCode,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    state,
    notify,
    lang,
  } = useMandab();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detectorSupported, setDetectorSupported] = useState(true);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!scannerOpen) {
      stopCamera();
      setErrorMsg(null);
      setCameraError(null);
    }
    return () => {
      stopCamera();
    };
  }, [scannerOpen]);

  const handleOpenRecord = (raw: string) => {
    const match = lookupByCode(raw);
    if (!match) {
      setErrorMsg(t.scanner.notFound);
      return;
    }
    setErrorMsg(null);
    stopCamera();
    setScannerOpen(false);
    setManualCode("");
    if (match.type === "asset") {
      setActiveNav("assets");
      setFocusedAssetId(match.id);
      notify(
        lang === "ar" ? `تم فتح بطاقة الأصل ${match.id}` : `Opened asset record ${match.id}`,
        "success"
      );
    } else {
      setActiveNav("inventory");
      setFocusedSupplyId(match.id);
      notify(
        lang === "ar" ? `تم فتح الصنف ${match.id}` : `Opened supply item ${match.id}`,
        "success"
      );
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t.scanner.cameraUnavailable);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      const hasDetector = typeof window.BarcodeDetector === "function";
      setDetectorSupported(hasDetector);
    } catch {
      setCameraError(t.scanner.cameraUnavailable);
    }
  };

  useEffect(() => {
    if (!cameraActive || !detectorSupported || !window.BarcodeDetector) return;
    const detector = new window.BarcodeDetector({
      formats: ["qr_code", "code_128", "code_39", "ean_13"],
    });
    const timer = window.setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length > 0 && codes[0].rawValue) {
          handleOpenRecord(codes[0].rawValue);
        }
      } catch {
        // Ignore transient decode frames
      }
    }, 550);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, detectorSupported]);

  if (!scannerOpen) return null;

  const sampleLabels = [
    state.assets[0]?.id,
    state.assets[3]?.id,
    state.supplies[1]?.sku,
    state.supplies[4]?.sku,
  ].filter(Boolean) as string[];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.scanner.title}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t.scanner.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.scanner.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Camera viewport */}
          <div className="relative aspect-[16/9] w-full rounded-lg bg-slate-900 overflow-hidden border border-slate-200 flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={cameraActive ? "w-full h-full object-cover" : "hidden"}
            />
            {cameraActive && (
              <>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-48 h-32 border-2 border-teal-400/90 rounded-lg" />
                </div>
                <p className="absolute bottom-2.5 inset-x-4 text-center text-xs text-white bg-slate-900/70 rounded py-1 px-2">
                  {detectorSupported ? t.scanner.scanning : t.scanner.detectorUnsupported}
                </p>
              </>
            )}
            {!cameraActive && (
              <div className="text-center px-6 space-y-3">
                <Camera className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} />
                {cameraError ? (
                  <p className="text-xs text-slate-300 max-w-sm leading-relaxed">{cameraError}</p>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {t.scanner.startCamera}
                  </button>
                )}
              </div>
            )}
            {cameraActive && (
              <button
                type="button"
                onClick={stopCamera}
                className="absolute top-3 end-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900/80 hover:bg-slate-900 rounded-md cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                {t.scanner.stopCamera}
              </button>
            )}
          </div>

          {/* Manual lookup */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleOpenRecord(manualCode);
            }}
            className="space-y-2"
          >
            <label htmlFor="manual-scan-code" className="block text-xs font-medium text-slate-700">
              {t.scanner.manualLabel}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  id="manual-scan-code"
                  type="text"
                  value={manualCode}
                  onChange={(e) => {
                    setManualCode(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={t.scanner.manualPlaceholder}
                  className="w-full ps-9 pe-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.scanner.lookupBtn}
              </button>
            </div>
            {errorMsg && <p className="text-xs text-red-700 font-medium">{errorMsg}</p>}
          </form>

          {/* Sample labels */}
          <div className="pt-3 border-t border-slate-200">
            <p className="text-xs text-slate-500 mb-2">{t.scanner.quickSamples}</p>
            <div className="flex flex-wrap gap-2">
              {sampleLabels.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleOpenRecord(code)}
                  className="px-2.5 py-1 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 rounded-md transition-colors tabular-nums cursor-pointer"
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
