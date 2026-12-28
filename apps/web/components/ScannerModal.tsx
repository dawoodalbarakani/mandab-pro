'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Search,
  Volume2,
  VolumeX,
  X,
  Layers,
  Wrench,
  Printer,
  UserCheck,
  PlusCircle,
  Link2,
  Clock,
  MapPin,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { useMandab } from './MandabContext';
import { Asset, AuditItemFinding, MaintenanceType } from '@mandab/domain/legacy';
import { cn, formatDateTime, localize } from '@mandab/domain/legacy';
import { isScanSoundMuted, playScanTone, setScanSoundMuted } from '@/lib/soundEffects';
import { fluentBtnPrimary, fluentBtnSecondary } from './ui/CrudPageLayout';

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
    scanTargetSessionId,
    setScanTargetSessionId,
    scanTargetAnnual,
    recordAuditItem,
    recordAnnualItem,
    t,
    lookupByCode,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    state,
    notify,
    lang,
    scanPingAsset,
    linkTagToAsset,
    quickOnboardAsset,
    reportAssetIssue,
    setLabelStudioOpen,
    setLabelStudioAssetId,
  } = useMandab();
  const isRtl = lang === 'ar';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detectorSupported, setDetectorSupported] = useState(true);

  // Shelf.nu style Quick Presence / Unclaimed Tag / Quick Action state
  const [scannedAsset, setScannedAsset] = useState<Asset | null>(null);
  const [unclaimedCode, setUnclaimedCode] = useState<string | null>(null);
  const [subView, setSubView] = useState<'none' | 'onboard' | 'link' | 'issue'>('none');

  // Quick Onboard form
  const [obNameAr, setObNameAr] = useState('');
  const [obNameEn, setObNameEn] = useState('');
  const [obCategory, setObCategory] = useState('Medical Equipment');
  const [obDeptId, setObDeptId] = useState('');
  const [obRoom, setObRoom] = useState('');
  const [obSerial, setObSerial] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Link Tag form
  const [linkSearch, setLinkSearch] = useState('');
  const [selectedAssetToLink, setSelectedAssetToLink] = useState<string>('');

  // Report Issue form
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [issueType, setIssueType] = useState<MaintenanceType>('corrective');

  // Audit target mode state
  const [auditFinding, setAuditFinding] = useState<AuditItemFinding>('matched');
  const [auditQty, setAuditQty] = useState('');
  const [continuousAudit, setContinuousAudit] = useState(
    state.systemSettings?.continuousBarcodeScanDefault ?? true,
  );
  const [lastScannedNotice, setLastScannedNotice] = useState<{
    id: number;
    text: string;
    tone: 'success' | 'warning';
  } | null>(null);
  const [scanPulse, setScanPulse] = useState<{
    id: number;
    tone: 'success' | 'warning';
  } | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSoundMuted(isScanSoundMuted());
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (scannerOpen) {
      setContinuousAudit(state.systemSettings?.continuousBarcodeScanDefault ?? true);
      // Reset contextual drawer states
      setScannedAsset(null);
      setUnclaimedCode(null);
      setSubView('none');
      if (state.departments.length > 0) {
        setObDeptId(state.departments[0].id);
      }
    }
  }, [scannerOpen, state.systemSettings?.continuousBarcodeScanDefault, state.departments]);

  const triggerScanPulse = (tone: 'success' | 'warning') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setScanPulse({ id, tone });
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setScanPulse(null);
    }, 850);
  };

  const targetAuditSession = useMemo(
    () =>
      scanTargetSessionId
        ? (state.auditSessions.find(
            (s) => s.id === scanTargetSessionId && s.status === 'in_progress',
          ) ?? null)
        : null,
    [scanTargetSessionId, state.auditSessions],
  );

  const targetAnnualCampaign = useMemo(
    () =>
      scanTargetAnnual
        ? (state.annualCampaigns.find(
            (c) => c.id === scanTargetAnnual.campaignId && c.status === 'in_progress',
          ) ?? null)
        : null,
    [scanTargetAnnual, state.annualCampaigns],
  );

  const isDirectAuditMode = Boolean(targetAuditSession || targetAnnualCampaign);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const closeScanner = () => {
    stopCamera();
    setScannerOpen(false);
    setScanTargetSessionId(null);
    setLastScannedNotice(null);
    setScannedAsset(null);
    setUnclaimedCode(null);
    setSubView('none');
  };

  useEffect(() => {
    if (!scannerOpen) {
      stopCamera();
      setErrorMsg(null);
      setCameraError(null);
      setLastScannedNotice(null);
      setScannedAsset(null);
      setUnclaimedCode(null);
      setSubView('none');
    }
    return () => {
      stopCamera();
    };
  }, [scannerOpen]);

  const handleOpenRecord = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;

    // Field Audit direct scan mode
    if (targetAuditSession) {
      setErrorMsg(null);
      const parsedQty =
        auditQty.trim() !== '' ? Math.max(0, Math.floor(Number(auditQty))) : undefined;
      const res = await recordAuditItem({
        sessionId: targetAuditSession.id,
        code: trimmed,
        finding: auditFinding,
        actualLocation: localize(targetAuditSession.scopeName, lang),
        countedQty: parsedQty,
      });
      if (!res.ok) {
        playScanTone('error');
        triggerScanPulse('warning');
        setErrorMsg(res.error ?? (isRtl ? 'تعذر تسجيل الجرد' : 'Failed to record scan.'));
        return;
      }
      const scanTone: 'success' | 'warning' = auditFinding === 'matched' ? 'success' : 'warning';
      playScanTone(scanTone);
      triggerScanPulse(scanTone);
      setManualCode('');
      setAuditQty('');
      setLastScannedNotice({
        id: Date.now(),
        tone: scanTone,
        text: isRtl
          ? `تم تسجيل ${trimmed.toUpperCase()} (${t.auditFindings[auditFinding]}) في ${targetAuditSession.id}`
          : `Recorded ${trimmed.toUpperCase()} (${t.auditFindings[auditFinding]}) in ${targetAuditSession.id}`,
      });
      if (!continuousAudit) {
        closeScanner();
      }
      return;
    }

    // Annual Inventory Campaign direct scan mode (Building -> Floor -> Dept -> Room)
    if (targetAnnualCampaign && scanTargetAnnual) {
      setErrorMsg(null);
      const parsedQty =
        auditQty.trim() !== '' ? Math.max(0, Math.floor(Number(auditQty))) : undefined;
      const res = await recordAnnualItem({
        campaignId: targetAnnualCampaign.id,
        code: trimmed,
        finding: auditFinding,
        buildingId: scanTargetAnnual.buildingId,
        floorId: scanTargetAnnual.floorId,
        departmentId: scanTargetAnnual.departmentId,
        locationId: scanTargetAnnual.locationId,
        warehouseId: scanTargetAnnual.warehouseId,
        actualLocationEn: scanTargetAnnual.scopeLabel.en,
        actualLocationAr: scanTargetAnnual.scopeLabel.ar,
        countedQty: parsedQty,
      });
      if (!res.ok) {
        playScanTone('error');
        triggerScanPulse('warning');
        setErrorMsg(
          res.error ?? (isRtl ? 'تعذر تسجيل الجرد السنوي' : 'Failed to record annual scan.'),
        );
        return;
      }
      const scanTone: 'success' | 'warning' = auditFinding === 'matched' ? 'success' : 'warning';
      playScanTone(scanTone);
      triggerScanPulse(scanTone);
      setManualCode('');
      setAuditQty('');
      setLastScannedNotice({
        id: Date.now(),
        tone: scanTone,
        text: isRtl
          ? `تم تسجيل ${trimmed.toUpperCase()} (${t.auditFindings[auditFinding]}) · ${localize(scanTargetAnnual.scopeLabel, lang)}`
          : `Recorded ${trimmed.toUpperCase()} (${t.auditFindings[auditFinding]}) · ${localize(scanTargetAnnual.scopeLabel, lang)}`,
      });
      if (!continuousAudit) {
        closeScanner();
      }
      return;
    }

    // General Scanning Mode: Look up asset or supply
    const match = lookupByCode(trimmed);
    if (!match) {
      // Shelf.nu Inspiration: Unclaimed Physical Tag Detected!
      playScanTone('warning');
      triggerScanPulse('warning');
      setErrorMsg(null);
      setUnclaimedCode(trimmed);
      setScannedAsset(null);
      setSubView('none');
      return;
    }

    // Found match
    playScanTone('success');
    triggerScanPulse('success');
    setErrorMsg(null);
    setUnclaimedCode(null);

    if (match.type === 'asset') {
      const asset = state.assets.find((a) => a.id === match.id);
      if (asset) {
        // Shelf.nu Inspiration: Ping Presence Breadcrumb (lastSeen)
        void scanPingAsset(asset.id);
        setScannedAsset(asset);
        setSubView('none');
        return;
      }
    }

    // Supply item matched
    closeScanner();
    setManualCode('');
    setActiveNav('inventory');
    setFocusedSupplyId(match.id);
    notify(isRtl ? `تم فتح الصنف ${match.id}` : `Opened supply item ${match.id}`, 'success');
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t.scanner.cameraUnavailable);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      const hasDetector = typeof window.BarcodeDetector === 'function';
      setDetectorSupported(hasDetector);
    } catch {
      setCameraError(t.scanner.cameraUnavailable);
    }
  };

  useEffect(() => {
    if (!cameraActive || !detectorSupported || !window.BarcodeDetector) return;
    const detector = new window.BarcodeDetector({
      formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
    });
    const timer = window.setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      // Do not auto-detect if already showing asset quick card or unclaimed sheet
      if (scannedAsset || unclaimedCode) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length > 0 && codes[0].rawValue) {
          void handleOpenRecord(codes[0].rawValue);
        }
      } catch {
        // Ignore transient decode frames
      }
    }, 650);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cameraActive,
    detectorSupported,
    targetAuditSession,
    targetAnnualCampaign,
    scanTargetAnnual,
    auditFinding,
    auditQty,
    continuousAudit,
    scannedAsset,
    unclaimedCode,
  ]);

  if (!scannerOpen) return null;

  const sampleLabels = [
    state.assets[0]?.id,
    state.assets[3]?.id,
    state.supplies[1]?.sku,
    state.supplies[4]?.sku,
  ].filter(Boolean) as string[];

  // Filtered assets for linking
  const filteredAssetsForLink = state.assets
    .filter((a) => {
      if (!linkSearch.trim()) return true;
      const q = linkSearch.toLowerCase();
      return (
        a.id.toLowerCase().includes(q) ||
        a.name.en.toLowerCase().includes(q) ||
        a.name.ar.includes(q) ||
        (a.serialNumber && a.serialNumber.toLowerCase().includes(q))
      );
    })
    .slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={t.scanner.title}
    >
      <div className="relative bg-[var(--surface)] border border-[var(--border)] rounded-t-2xl sm:rounded-xl w-full max-w-lg shadow-[var(--shadow-16)] overflow-hidden pb-safe my-auto max-h-[94vh] flex flex-col">
        {scanPulse && (
          <div
            key={`modal-pulse-${scanPulse.id}`}
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent z-10',
              scanPulse.tone === 'success' ? 'animate-scan-pulse-ok' : 'animate-scan-pulse-warn',
            )}
          />
        )}

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-[var(--border)] shrink-0">
          <div>
            <h2 className="text-base font-semibold text-[var(--foreground)] flex items-center gap-2">
              <span>
                {targetAuditSession
                  ? isRtl
                    ? 'ماسح الجرد الميداني المباشر'
                    : 'Direct Field Audit Scanner'
                  : targetAnnualCampaign
                    ? isRtl
                      ? 'ماسح الجرد السنوي المباشر'
                      : 'Annual Inventory Scanner'
                    : isRtl
                      ? 'ماسح الأصول والباركود الذكي'
                      : 'Smart Asset & Barcode Scanner'}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                <Sparkles className="w-3 h-3" />
                <span>Shelf Ready</span>
              </span>
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {targetAuditSession
                ? `${targetAuditSession.id} · ${localize(targetAuditSession.title, lang)}`
                : targetAnnualCampaign && scanTargetAnnual
                  ? `${targetAnnualCampaign.id} · ${localize(scanTargetAnnual.scopeLabel, lang)}`
                  : isRtl
                    ? 'تتبع مباشر للوجود، مجموعات الأجهزة، وربط الملصقات الفارغة'
                    : 'Presence tracking, composite kits, and blank tag onboarding'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMuted(next);
                setScanSoundMuted(next);
                if (!next) playScanTone('success');
              }}
              aria-label={
                soundMuted
                  ? isRtl
                    ? 'تفعيل صوت المسح'
                    : 'Unmute scan sound'
                  : isRtl
                    ? 'كتم صوت المسح'
                    : 'Mute scan sound'
              }
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4 text-[var(--primary)]" />
              )}
            </button>
            <button
              type="button"
              onClick={closeScanner}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer shrink-0"
              aria-label={t.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Direct Audit Mode Banner */}
          {isDirectAuditMode && (
            <div className="rounded-lg border border-[var(--primary)]/30 bg-[var(--primary-soft)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] truncate">
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {targetAnnualCampaign && scanTargetAnnual
                      ? isRtl
                        ? `تسجيل مباشر · ${localize(scanTargetAnnual.scopeLabel, lang)}`
                        : `Scanning · ${localize(scanTargetAnnual.scopeLabel, lang)}`
                      : isRtl
                        ? 'تسجيل مباشر في جلسة الجرد'
                        : 'Recording directly to audit session'}
                  </span>
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--foreground)] cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={continuousAudit}
                    onChange={(e) => setContinuousAudit(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  <span>{isRtl ? 'مسح متواصل' : 'Continuous scan'}</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={auditFinding}
                  onChange={(e) => setAuditFinding(e.target.value as AuditItemFinding)}
                  className="fluent-input min-h-[38px] px-2.5 text-xs"
                >
                  <option value="matched">{t.auditFindings.matched}</option>
                  <option value="misplaced">{t.auditFindings.misplaced}</option>
                  <option value="damaged">{t.auditFindings.damaged}</option>
                  <option value="missing">{t.auditFindings.missing}</option>
                </select>
                {(targetAuditSession?.scopeType === 'warehouse' ||
                  Boolean(scanTargetAnnual?.warehouseId)) && (
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={auditQty}
                    onChange={(e) => setAuditQty(e.target.value)}
                    placeholder={t.audit.countedQty}
                    className="fluent-input min-h-[38px] px-2.5 font-mono tabular-nums text-xs"
                  />
                )}
              </div>
              {lastScannedNotice && (
                <motion.div
                  key={`notice-${lastScannedNotice.id}`}
                  initial={{ opacity: 0, scale: 0.97, y: 3 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={cn(
                    'flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium',
                    lastScannedNotice.tone === 'success'
                      ? 'border-[var(--status-ok)]/35 bg-[var(--status-ok-bg)] text-[var(--status-ok)]'
                      : 'border-[var(--status-warn)]/35 bg-[var(--status-warn-bg)] text-[var(--status-warn)]',
                  )}
                >
                  {lastScannedNotice.tone === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{lastScannedNotice.text}</span>
                </motion.div>
              )}
            </div>
          )}

          {/* Quick Scanned Asset Contactless Card (Shelf.nu Inspired) */}
          <AnimatePresence mode="wait">
            {scannedAsset && (
              <motion.div
                key="scanned-asset-card"
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                className="rounded-xl border-2 border-[var(--primary)] bg-[var(--surface-elevated)] p-4 shadow-lg space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--foreground)]">
                        {scannedAsset.id}
                      </span>
                      <span
                        className={cn(
                          'text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize',
                          scannedAsset.status === 'active'
                            ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok)] border border-[var(--status-ok)]/30'
                            : scannedAsset.status === 'in_maintenance'
                              ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border border-[var(--status-warn)]/30'
                              : 'bg-[var(--surface-subtle)] text-[var(--muted)]',
                        )}
                      >
                        {scannedAsset.status.replace('_', ' ')}
                      </span>
                      {scannedAsset.isKit && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                          <Layers className="w-3 h-3" />
                          <span>{isRtl ? 'طاقم متكامل (Kit)' : 'Composite Kit'}</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[var(--foreground)]">
                      {localize(scannedAsset.name, lang)}
                    </h3>
                    <p className="text-xs text-[var(--muted)] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--primary)]" />
                      <span>{scannedAsset.departmentId}</span>
                      {scannedAsset.room && <span>· {scannedAsset.room}</span>}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setScannedAsset(null)}
                    className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                    title={isRtl ? 'مسح رمز آخر' : 'Scan another'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Last Seen Presence Breadcrumb */}
                <div className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] p-2.5 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--muted)] truncate">
                    <Clock className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                    <span className="truncate">
                      {isRtl ? 'آخر ظهور مسجل:' : 'Last Seen Presence:'}{' '}
                      <strong className="text-[var(--foreground)]">
                        {scannedAsset.lastSeenAt
                          ? formatDateTime(scannedAsset.lastSeenAt, lang)
                          : isRtl
                            ? 'تم تسجيله الآن'
                            : 'Just now'}
                      </strong>
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--muted)] shrink-0">
                    {scannedAsset.lastSeenBy
                      ? localize(scannedAsset.lastSeenBy, lang)
                      : isRtl
                        ? 'الماسح الميداني'
                        : 'Field Scanner'}
                  </span>
                </div>

                {/* Kit Components Breakdown (if kit) */}
                {scannedAsset.isKit &&
                  scannedAsset.kitComponents &&
                  scannedAsset.kitComponents.length > 0 && (
                    <div className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-purple-700 dark:text-purple-300 font-semibold">
                        <span className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5" />
                          <span>
                            {isRtl
                              ? `مكونات الطاقم المعتمدة (${scannedAsset.kitComponents.length})`
                              : `Kit Bundle Components (${scannedAsset.kitComponents.length})`}
                          </span>
                        </span>
                      </div>
                      <div className="divide-y divide-purple-500/10">
                        {scannedAsset.kitComponents.map((comp) => (
                          <div
                            key={comp.id}
                            className="py-1 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-[var(--foreground)] truncate">
                              {localize(comp.name, lang)}
                            </span>
                            <span className="font-mono text-[var(--muted)] text-[10px]">
                              {comp.serialNumber ?? comp.model ?? 'Verified'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Quick Action Buttons (Shelf.nu Style) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      closeScanner();
                      setActiveNav('assets');
                      setFocusedAssetId(scannedAsset.id);
                    }}
                    className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/50 transition-all text-center cursor-pointer group"
                  >
                    <ExternalLink className="w-4 h-4 text-[var(--primary)] mb-1 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      {isRtl ? 'الملف الكامل' : 'Full File'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubView('issue')}
                    className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 transition-all text-center cursor-pointer group"
                  >
                    <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 mb-1 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                      {isRtl ? 'طلب صيانة' : 'Report Issue'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLabelStudioAssetId(scannedAsset.id);
                      setLabelStudioOpen(true);
                      closeScanner();
                    }}
                    className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/50 transition-all text-center cursor-pointer group"
                  >
                    <Printer className="w-4 h-4 text-[var(--primary)] mb-1 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      {isRtl ? 'طباعة لاصق' : 'Print Label'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeScanner();
                      setActiveNav('custody');
                    }}
                    className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/50 transition-all text-center cursor-pointer group"
                  >
                    <UserCheck className="w-4 h-4 text-[var(--primary)] mb-1 group-hover:scale-110 transition-transform" />
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      {isRtl ? 'تسليم عهدة' : 'Assign Custody'}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Unclaimed Physical Tag Detected (Shelf.nu Inspired) */}
          <AnimatePresence mode="wait">
            {unclaimedCode && (
              <motion.div
                key="unclaimed-tag-card"
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                className="rounded-xl border-2 border-amber-500/50 bg-amber-500/10 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {isRtl ? 'ملصق غير مسجل (Unclaimed Tag)' : 'Unclaimed Physical Tag'}
                      </span>
                    </span>
                    <h3 className="text-base font-bold font-mono text-[var(--foreground)]">
                      {unclaimedCode}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">
                      {isRtl
                        ? 'هذا الباركود أو الـ QR غير مرتبط بأي أصل مسجل. يمكنك تسجيل أصل جديد في 15 ثانية أو ربطه بأصل موجود مسبقاً.'
                        : 'This physical barcode/QR code is not linked to any asset yet. You can fast-onboard a new equipment or link it to an existing asset.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUnclaimedCode(null)}
                    className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setObNameAr('');
                      setObNameEn('');
                      setObRoom('');
                      setObSerial('');
                      setSubView('onboard');
                    }}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:brightness-110 transition-all cursor-pointer shadow-sm"
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" />
                    <span>{isRtl ? 'تسجيل أصل سريعاً (15 ثانية)' : 'Fast Onboard Asset (15s)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLinkSearch('');
                      setSelectedAssetToLink('');
                      setSubView('link');
                    }}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--foreground)] text-xs font-semibold hover:bg-[var(--surface-subtle)] transition-all cursor-pointer"
                  >
                    <Link2 className="w-4 h-4 shrink-0 text-[var(--primary)]" />
                    <span>{isRtl ? 'ربط الرمز بأصل موجود' : 'Link Tag to Existing Asset'}</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* SubView: Fast Onboard Form */}
          {subView === 'onboard' && unclaimedCode && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-xl border border-[var(--primary)]/40 bg-[var(--surface-elevated)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <h4 className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {isRtl
                      ? `تسجيل أصل للملصق: ${unclaimedCode}`
                      : `Fast Onboard for ${unclaimedCode}`}
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={() => setSubView('none')}
                  className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'اسم الأصل (عربي) *' : 'Asset Name (Arabic) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={obNameAr}
                    onChange={(e) => setObNameAr(e.target.value)}
                    placeholder={isRtl ? 'مثال: مضخة تسريب سريرية' : 'e.g. مضخة تسريب'}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'اسم الأصل (إنجليزي) *' : 'Asset Name (English) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={obNameEn}
                    onChange={(e) => setObNameEn(e.target.value)}
                    placeholder="e.g. Infusion Pump"
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'القسم المسؤول *' : 'Department *'}
                  </label>
                  <select
                    value={obDeptId}
                    onChange={(e) => setObDeptId(e.target.value)}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {localize(d.name, lang)} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'التصنيف' : 'Category'}
                  </label>
                  <select
                    value={obCategory}
                    onChange={(e) => setObCategory(e.target.value)}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  >
                    <option value="Medical Equipment">
                      {isRtl ? 'أجهزة طبية' : 'Medical Equipment'}
                    </option>
                    <option value="Laboratory">{isRtl ? 'أجهزة مخبرية' : 'Laboratory'}</option>
                    <option value="Radiology">{isRtl ? 'أشعة وتصوير' : 'Radiology'}</option>
                    <option value="Surgical">{isRtl ? 'أدوات جراحية' : 'Surgical'}</option>
                    <option value="IT & Hospital Devices">
                      {isRtl ? 'تقنية ومستلزمات' : 'IT & Devices'}
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'الغرفة / الجناح' : 'Room / Office'}
                  </label>
                  <input
                    type="text"
                    value={obRoom}
                    onChange={(e) => setObRoom(e.target.value)}
                    placeholder={isRtl ? 'مثال: ICU-Bed-04' : 'e.g. OR-Room-2'}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'الرقم التسلسلي (اختياري)' : 'Serial Number (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={obSerial}
                    onChange={(e) => setObSerial(e.target.value)}
                    placeholder="SN-XXXXX"
                    className="fluent-input w-full min-h-[38px] px-2.5 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubView('none')}
                  className={fluentBtnSecondary}
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !obNameEn.trim()}
                  onClick={async () => {
                    if (!unclaimedCode || !obNameEn.trim()) return;
                    setIsSubmitting(true);
                    const res = await quickOnboardAsset({
                      tag: unclaimedCode,
                      nameEn: obNameEn.trim(),
                      nameAr: obNameAr.trim() || obNameEn.trim(),
                      category: obCategory,
                      departmentId: obDeptId || state.departments[0]?.id || 'DEP-MED',
                      room: obRoom.trim() || undefined,
                      serialNumber: obSerial.trim() || undefined,
                    });
                    setIsSubmitting(false);
                    if (res.ok) {
                      playScanTone('success');
                      notify(
                        isRtl
                          ? `تم تسجيل الأصل ${unclaimedCode} بنجاح!`
                          : `Asset ${unclaimedCode} onboarded successfully!`,
                        'success',
                      );
                      const newlyCreated = state.assets.find((a) => a.id === unclaimedCode);
                      if (newlyCreated) {
                        setScannedAsset(newlyCreated);
                      }
                      setUnclaimedCode(null);
                      setSubView('none');
                    } else {
                      playScanTone('error');
                      notify(res.error ?? 'Failed to onboard', 'error');
                    }
                  }}
                  className={fluentBtnPrimary}
                >
                  {isSubmitting ? (
                    <span>{isRtl ? 'جاري الحفظ...' : 'Saving...'}</span>
                  ) : (
                    <span>{isRtl ? 'اعتماد وتسجيل الأصل' : 'Confirm Onboarding'}</span>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {/* SubView: Link Tag to Existing Asset */}
          {subView === 'link' && unclaimedCode && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-xl border border-[var(--primary)]/40 bg-[var(--surface-elevated)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <h4 className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {isRtl
                      ? `ربط الملصق ${unclaimedCode} بأصل حالي`
                      : `Link Tag ${unclaimedCode} to Existing Asset`}
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={() => setSubView('none')}
                  className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="text"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder={
                    isRtl ? 'ابحث برقم الأصل أو الاسم...' : 'Search asset by ID or name...'
                  }
                  className="fluent-input w-full min-h-[38px] ps-8 pe-3 text-xs"
                />
              </div>

              <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg">
                {filteredAssetsForLink.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedAssetToLink(a.id)}
                    className={cn(
                      'w-full text-start p-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                      selectedAssetToLink === a.id
                        ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'hover:bg-[var(--surface-subtle)] text-[var(--foreground)]',
                    )}
                  >
                    <div className="truncate">
                      <span className="font-mono font-bold me-2">{a.id}</span>
                      <span>{localize(a.name, lang)}</span>
                    </div>
                    {selectedAssetToLink === a.id && (
                      <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    )}
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubView('none')}
                  className={fluentBtnSecondary}
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !selectedAssetToLink}
                  onClick={async () => {
                    if (!unclaimedCode || !selectedAssetToLink) return;
                    setIsSubmitting(true);
                    const res = await linkTagToAsset(selectedAssetToLink, unclaimedCode);
                    setIsSubmitting(false);
                    if (res.ok) {
                      playScanTone('success');
                      notify(
                        isRtl
                          ? `تم ربط الملصق ${unclaimedCode} بالأصل ${selectedAssetToLink} بنجاح`
                          : `Successfully linked tag ${unclaimedCode} to ${selectedAssetToLink}`,
                        'success',
                      );
                      const linked = state.assets.find((a) => a.id === unclaimedCode);
                      if (linked) {
                        setScannedAsset(linked);
                      }
                      setUnclaimedCode(null);
                      setSubView('none');
                    } else {
                      playScanTone('error');
                      notify(res.error ?? 'Failed to link tag', 'error');
                    }
                  }}
                  className={fluentBtnPrimary}
                >
                  {isSubmitting ? (
                    <span>{isRtl ? 'جاري الربط...' : 'Linking...'}</span>
                  ) : (
                    <span>{isRtl ? 'تأكيد ربط الملصق' : 'Confirm Link'}</span>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {/* SubView: Fast Report Issue / Work Order */}
          {subView === 'issue' && scannedAsset && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-xl border border-amber-500/40 bg-[var(--surface-elevated)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <h4 className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5" />
                  <span>
                    {isRtl
                      ? `طلب صيانة عاجلة للأصل: ${scannedAsset.id}`
                      : `Fast Issue Report for: ${scannedAsset.id}`}
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={() => setSubView('none')}
                  className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'نوع الصيانة' : 'Maintenance Type'}
                  </label>
                  <select
                    value={issueType}
                    onChange={(e) => setIssueType(e.target.value as MaintenanceType)}
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  >
                    <option value="corrective">
                      {isRtl ? 'تصحيحية / عطل طارئ' : 'Corrective / Breakdown'}
                    </option>
                    <option value="preventive">{isRtl ? 'وقائية دورية' : 'Preventive'}</option>
                    <option value="calibration">{isRtl ? 'معايرة دقة' : 'Calibration'}</option>
                    <option value="safety_inspection">
                      {isRtl ? 'فحص سلامة حيوية' : 'Safety Inspection'}
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'عنوان العطل أو المشكلة *' : 'Issue Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={issueTitle}
                    onChange={(e) => setIssueTitle(e.target.value)}
                    placeholder={
                      isRtl
                        ? 'مثال: تسريب سوائل أو توقف الشاشة'
                        : 'e.g. Fluid leakage or screen unresponsive'
                    }
                    className="fluent-input w-full min-h-[38px] px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[var(--foreground)]">
                    {isRtl ? 'ملاحظات إضافية / وصف المشكلة' : 'Notes / Failure Details'}
                  </label>
                  <textarea
                    rows={2}
                    value={issueDesc}
                    onChange={(e) => setIssueDesc(e.target.value)}
                    placeholder={
                      isRtl
                        ? 'تفاصيل حالة الجهاز ومكانه الدقيق...'
                        : 'Details on machine behavior...'
                    }
                    className="fluent-input w-full p-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubView('none')}
                  className={fluentBtnSecondary}
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !issueTitle.trim()}
                  onClick={async () => {
                    if (!issueTitle.trim() || !scannedAsset) return;
                    setIsSubmitting(true);
                    const res = await reportAssetIssue({
                      assetId: scannedAsset.id,
                      titleEn: issueTitle.trim(),
                      titleAr: issueTitle.trim(),
                      notes: issueDesc.trim(),
                      type: issueType,
                    });
                    setIsSubmitting(false);
                    if (res.ok) {
                      playScanTone('success');
                      notify(
                        isRtl
                          ? `تم فتح أمر صيانة فوري للأصل ${scannedAsset.id}`
                          : `Maintenance order created for ${scannedAsset.id}`,
                        'success',
                      );
                      setScannedAsset((prev) =>
                        prev ? { ...prev, status: 'in_maintenance' } : null,
                      );
                      setSubView('none');
                    } else {
                      playScanTone('error');
                      notify(res.error ?? 'Failed to report issue', 'error');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors cursor-pointer"
                >
                  {isSubmitting ? (
                    <span>{isRtl ? 'جاري الإرسال...' : 'Sending...'}</span>
                  ) : (
                    <span>{isRtl ? 'إرسال أمر الصيانة فوراً' : 'Submit Work Order'}</span>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {/* Camera Viewport (hidden when viewing asset quick card to conserve battery & focus) */}
          {!scannedAsset && !unclaimedCode && (
            <div className="relative aspect-[16/9] w-full rounded-lg bg-[#141414] overflow-hidden border border-[var(--border)] flex items-center justify-center">
              <video
                ref={videoRef}
                muted
                playsInline
                className={cameraActive ? 'w-full h-full object-cover' : 'hidden'}
              />
              {cameraActive && (
                <>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div
                      className={cn(
                        'relative w-48 h-32 border-2 rounded-lg transition-colors duration-200',
                        scanPulse?.tone === 'success'
                          ? 'border-[var(--status-ok)]'
                          : scanPulse?.tone === 'warning'
                            ? 'border-[var(--status-warn)]'
                            : 'border-[var(--primary)]',
                      )}
                    >
                      {scanPulse && (
                        <motion.div
                          key={`modal-reticle-${scanPulse.id}`}
                          initial={{ opacity: 0.9, scale: 0.94 }}
                          animate={{ opacity: 0, scale: 1.18 }}
                          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                          className={cn(
                            'absolute inset-0 rounded-lg border-2',
                            scanPulse.tone === 'success'
                              ? 'border-[var(--status-ok)] bg-[var(--status-ok)]/15'
                              : 'border-[var(--status-warn)] bg-[var(--status-warn)]/15',
                          )}
                        />
                      )}
                    </div>
                  </div>
                  <p className="absolute bottom-2.5 inset-x-4 text-center text-xs text-white bg-black/70 rounded py-1 px-2">
                    {detectorSupported ? t.scanner.scanning : t.scanner.detectorUnsupported}
                  </p>
                </>
              )}
              {!cameraActive && (
                <div className="text-center px-6 space-y-3">
                  <Camera className="w-8 h-8 text-neutral-400 mx-auto" strokeWidth={1.5} />
                  {cameraError ? (
                    <p className="text-xs text-neutral-300 max-w-sm leading-relaxed">
                      {cameraError}
                    </p>
                  ) : (
                    <button type="button" onClick={startCamera} className={fluentBtnPrimary}>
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
                  className="absolute top-3 end-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-black/75 hover:bg-black rounded-md cursor-pointer"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  {t.scanner.stopCamera}
                </button>
              )}
            </div>
          )}

          {/* Manual barcode lookup */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleOpenRecord(manualCode);
            }}
            className="space-y-2"
          >
            <label
              htmlFor="manual-scan-code"
              className="block text-xs font-semibold text-[var(--foreground)]"
            >
              {t.scanner.manualLabel}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  id="manual-scan-code"
                  type="text"
                  value={manualCode}
                  onChange={(e) => {
                    setManualCode(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={t.scanner.manualPlaceholder}
                  className="fluent-input w-full min-h-[42px] sm:min-h-[38px] ps-9 pe-3 text-sm font-mono"
                />
              </div>
              <button type="submit" className={fluentBtnPrimary}>
                {isDirectAuditMode ? (isRtl ? 'تسجيل' : 'Verify') : t.scanner.lookupBtn}
              </button>
            </div>
            {errorMsg && <p className="text-xs text-[var(--status-err)] font-medium">{errorMsg}</p>}
          </form>

          {/* Quick Samples / Shelf Test Tags */}
          <div className="pt-3 border-t border-[var(--border)]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-[var(--muted)]">{t.scanner.quickSamples}</p>
              <button
                type="button"
                onClick={() => void handleOpenRecord('MND-UNCLAIMED-99')}
                className="text-[11px] text-[var(--primary)] hover:underline cursor-pointer"
              >
                {isRtl ? 'تجربة ملصق غير معرف' : 'Test Unclaimed Tag'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {sampleLabels.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => void handleOpenRecord(code)}
                  className={cn(
                    'min-h-[34px] px-2.5 py-1 text-xs font-mono text-[var(--foreground)] bg-[var(--surface-subtle)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)] border border-[var(--border)] rounded transition-colors tabular-nums cursor-pointer',
                  )}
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
