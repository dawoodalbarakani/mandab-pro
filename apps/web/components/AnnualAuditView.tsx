'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  DoorOpen,
  Download,
  Layers,
  MapPin,
  Package,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  Warehouse as WarehouseIcon,
  X,
  XCircle,
} from 'lucide-react';
import { isScanSoundMuted, playScanTone, setScanSoundMuted } from '@/lib/soundEffects';
import { useMandab } from './MandabContext';
import {
  AnnualCampaign,
  AnnualCountEntry,
  Asset,
  AuditItemFinding,
  Department,
  FacilityLocation,
  Floor,
} from '@mandab/domain/legacy';
import {
  cn,
  downloadCsv,
  formatDate,
  formatDateTime,
  formatNumber,
  localize,
} from '@mandab/domain/legacy';
import { EmptyState } from './ui/primitives';
import {
  FluentMessageBar,
  FluentPageHeader,
  fluentBtnPrimary,
  fluentBtnSecondary,
} from './ui/CrudPageLayout';

type WorkflowStep =
  'campaigns' | 'buildings' | 'floors' | 'floor_scope' | 'department_scope' | 'scan';

type ScanScope =
  | { level: 'facility' }
  | { level: 'building'; buildingId: string }
  | { level: 'floor'; buildingId: string; floorId: string }
  | { level: 'department'; buildingId: string; floorId: string; departmentId: string }
  | {
      level: 'room';
      buildingId: string;
      floorId: string;
      departmentId?: string;
      locationId?: string;
      roomCode: string;
      roomLabel: { en: string; ar: string };
    }
  | { level: 'warehouses'; warehouseId?: string };

interface ResolvedRoom {
  key: string;
  locationId?: string;
  code: string;
  name: { en: string; ar: string };
  departmentId?: string;
  type: string;
  assets: Asset[];
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

const findingTextClass: Record<AuditItemFinding, string> = {
  matched: 'text-[var(--status-ok)]',
  misplaced: 'text-[var(--status-warn)]',
  damaged: 'text-[var(--status-err)]',
  missing: 'text-[var(--status-err)]',
  unregistered: 'text-[var(--muted)]',
};

function ProgressRing({
  percent,
  size = 52,
  stroke = 4.5,
}: {
  percent: number;
  size?: number;
  stroke?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-300"
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-bold text-[var(--foreground)] tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

export default function AnnualAuditView() {
  const {
    state,
    t,
    lang,
    can,
    createAnnualCampaign,
    recordAnnualItem,
    removeAnnualItem,
    updateAnnualCampaignStatus,
    setScanTargetAnnual,
    openCrudPage,
    notify,
  } = useMandab();
  const isRtl = lang === 'ar';
  const ForwardArrow = isRtl ? ChevronLeft : ChevronRight;
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  const campaigns = useMemo(() => state.annualCampaigns ?? [], [state.annualCampaigns]);
  const activeAssets = useMemo(
    () => state.assets.filter((a) => a.status !== 'deactivated'),
    [state.assets],
  );

  // Navigation state inside Annual Inventory workflow
  const [step, setStep] = useState<WorkflowStep>('campaigns');
  const [campaignId, setCampaignId] = useState<string>(campaigns[0]?.id ?? '');
  const [buildingId, setBuildingId] = useState<string>('');
  const [floorId, setFloorId] = useState<string>('');
  const [floorBrowseMode, setFloorBrowseMode] = useState<'department' | 'room'>('department');
  const [departmentId, setDepartmentId] = useState<string>('');
  const [scanScope, setScanScope] = useState<ScanScope>({ level: 'facility' });

  // Create new campaign sheet/panel
  const [createOpen, setCreateOpen] = useState(false);
  const [newYear, setNewYear] = useState<number>(new Date().getFullYear());
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newTitleAr, setNewTitleAr] = useState('');
  const [includeAssets, setIncludeAssets] = useState(true);
  const [includeSupplies, setIncludeSupplies] = useState(true);
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Scan workspace state
  const [scanInput, setScanInput] = useState('');
  const [scanFinding, setScanFinding] = useState<AuditItemFinding>('matched');
  const [scanQty, setScanQty] = useState('');
  const [scanNotes, setScanNotes] = useState('');
  const [roomSearch, setRoomSearch] = useState('');
  const [checklistTab, setChecklistTab] = useState<'uncounted' | 'all' | 'counted' | 'variances'>(
    'uncounted',
  );
  const [expandedRowCode, setExpandedRowCode] = useState<string | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(
    state.warehouses[0]?.id ?? '',
  );
  const [submittingCode, setSubmittingCode] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{
    id: number;
    code: string;
    name: string;
    finding: AuditItemFinding;
    crossLocationWarning?: string;
  } | null>(null);
  const [scanPulse, setScanPulse] = useState<{
    id: number;
    tone: 'success' | 'warning';
  } | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);

  // Inline mobile-first camera scanner state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectorSupported, setDetectorSupported] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSoundMuted(isScanSoundMuted());
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const triggerScanPulse = (tone: 'success' | 'warning') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setScanPulse({ id, tone });
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setScanPulse(null);
    }, 850);
  };

  const selectedCampaign: AnnualCampaign | undefined = useMemo(
    () => campaigns.find((c) => c.id === campaignId) ?? campaigns[0],
    [campaigns, campaignId],
  );

  const selectedBuilding = useMemo(
    () => state.buildings.find((b) => b.id === buildingId),
    [state.buildings, buildingId],
  );
  const selectedFloor = useMemo(
    () => state.floors.find((f) => f.id === floorId),
    [state.floors, floorId],
  );
  const selectedDepartment = useMemo(
    () => state.departments.find((d) => d.id === departmentId),
    [state.departments, departmentId],
  );

  const entriesByCode = useMemo(() => {
    const map = new Map<string, AnnualCountEntry>();
    if (!selectedCampaign) return map;
    for (const e of selectedCampaign.entries) {
      map.set(e.code.toUpperCase(), e);
    }
    return map;
  }, [selectedCampaign]);

  // Helper: map any asset to buildingId & floorId cleanly even if locationId is null
  const getAssetBuildingId = (asset: Asset): string | undefined => {
    if (asset.locationId) {
      const loc = state.locations.find((l) => l.id === asset.locationId);
      if (loc) return loc.buildingId;
    }
    const dept = state.departments.find((d) => d.id === asset.departmentId);
    if (dept?.buildingId) return dept.buildingId;
    const bld = state.buildings.find(
      (b) =>
        b.name.en.toLowerCase() === asset.building.en.toLowerCase() ||
        b.name.ar === asset.building.ar,
    );
    return bld?.id;
  };

  const getAssetFloorId = (asset: Asset): string | undefined => {
    if (asset.locationId) {
      const loc = state.locations.find((l) => l.id === asset.locationId);
      if (loc) return loc.floorId;
    }
    const bId = getAssetBuildingId(asset);
    const flr = state.floors.find(
      (f) => (!bId || f.buildingId === bId) && f.code.toLowerCase() === asset.floor.toLowerCase(),
    );
    if (flr) return flr.id;
    const dept = state.departments.find((d) => d.id === asset.departmentId);
    return dept?.floorId;
  };

  const getAssetsForScope = (scope: ScanScope): Asset[] => {
    if (scope.level === 'facility') return activeAssets;
    if (scope.level === 'building') {
      return activeAssets.filter((a) => getAssetBuildingId(a) === scope.buildingId);
    }
    if (scope.level === 'floor') {
      return activeAssets.filter(
        (a) => getAssetBuildingId(a) === scope.buildingId && getAssetFloorId(a) === scope.floorId,
      );
    }
    if (scope.level === 'department') {
      return activeAssets.filter(
        (a) =>
          a.departmentId === scope.departmentId &&
          getAssetBuildingId(a) === scope.buildingId &&
          (!scope.floorId || getAssetFloorId(a) === scope.floorId),
      );
    }
    if (scope.level === 'room') {
      return activeAssets.filter((a) => {
        if (scope.locationId && a.locationId === scope.locationId) return true;
        return (
          a.room.trim().toLowerCase() === scope.roomCode.trim().toLowerCase() &&
          getAssetBuildingId(a) === scope.buildingId &&
          getAssetFloorId(a) === scope.floorId
        );
      });
    }
    return [];
  };

  const computeProgress = (assetsList: Asset[]) => {
    let counted = 0;
    let matched = 0;
    let variances = 0;
    for (const a of assetsList) {
      const entry = entriesByCode.get(a.id.toUpperCase());
      if (entry) {
        counted += 1;
        if (entry.finding === 'matched') matched += 1;
        else variances += 1;
      }
    }
    const total = assetsList.length;
    const percent = total > 0 ? Math.round((counted / total) * 100) : 0;
    return { total, counted, matched, variances, percent };
  };

  // Building floors sorted cleanly
  const buildingFloors: Floor[] = useMemo(() => {
    return state.floors
      .filter((f) => f.buildingId === buildingId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [state.floors, buildingId]);

  // Departments on the chosen building + floor
  const floorDepartments: Department[] = useMemo(() => {
    return state.departments.filter((d) => {
      if (d.buildingId && d.floorId) {
        return d.buildingId === buildingId && d.floorId === floorId;
      }
      const flr = state.floors.find((f) => f.id === floorId);
      const bld = state.buildings.find((b) => b.id === buildingId);
      return (
        (!bld || d.building.en === bld.name.en) &&
        (!flr || d.floor.toLowerCase() === flr.code.toLowerCase())
      );
    });
  }, [state.departments, state.floors, state.buildings, buildingId, floorId]);

  // Rooms builder for a floor OR a department
  const buildRoomsList = (bId: string, fId: string, deptFilterId?: string): ResolvedRoom[] => {
    const locs: FacilityLocation[] = state.locations.filter(
      (l) =>
        l.buildingId === bId &&
        l.floorId === fId &&
        (!deptFilterId || l.departmentId === deptFilterId),
    );
    const roomMap = new Map<string, ResolvedRoom>();
    for (const loc of locs) {
      const assetsHere = activeAssets.filter(
        (a) =>
          a.locationId === loc.id ||
          (a.room.trim().toLowerCase() === loc.code.trim().toLowerCase() &&
            getAssetBuildingId(a) === bId &&
            getAssetFloorId(a) === fId),
      );
      roomMap.set(loc.code.toUpperCase(), {
        key: loc.id,
        locationId: loc.id,
        code: loc.code,
        name: loc.name,
        departmentId: loc.departmentId,
        type: loc.type,
        assets: assetsHere,
      });
    }
    // Also capture any distinct asset.room not yet listed in facility_locations
    const scopedAssets = activeAssets.filter(
      (a) =>
        getAssetBuildingId(a) === bId &&
        getAssetFloorId(a) === fId &&
        (!deptFilterId || a.departmentId === deptFilterId),
    );
    for (const a of scopedAssets) {
      const codeKey = a.room.trim().toUpperCase();
      if (!codeKey || roomMap.has(codeKey)) continue;
      roomMap.set(codeKey, {
        key: `room-${codeKey}`,
        code: a.room,
        name: { en: a.room, ar: a.room },
        departmentId: a.departmentId,
        type: 'room',
        assets: scopedAssets.filter((x) => x.room.trim().toUpperCase() === codeKey),
      });
    }
    return Array.from(roomMap.values()).sort((a, b) => a.code.localeCompare(b.code));
  };

  const floorRooms = useMemo(
    () => (buildingId && floorId ? buildRoomsList(buildingId, floorId) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buildingId, floorId, state.locations, activeAssets],
  );

  const deptRooms = useMemo(
    () =>
      buildingId && floorId && departmentId
        ? buildRoomsList(buildingId, floorId, departmentId)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buildingId, floorId, departmentId, state.locations, activeAssets],
  );

  const filteredRoomsList = useMemo(() => {
    const source = step === 'department_scope' ? deptRooms : floorRooms;
    const q = roomSearch.trim().toLowerCase();
    if (!q) return source;
    return source.filter((r) => `${r.code} ${r.name.en} ${r.name.ar}`.toLowerCase().includes(q));
  }, [step, deptRooms, floorRooms, roomSearch]);

  // Camera Scanner lifecycle
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (step !== 'scan' || !cameraOpen) {
      stopCamera();
    }
    return () => stopCamera();
  }, [step, cameraOpen]);

  // Auto-focus scan input when entering active scan mode
  useEffect(() => {
    if (step === 'scan') {
      window.setTimeout(() => {
        scanInputRef.current?.focus();
      }, 180);
    }
  }, [step, scanScope]);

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
      setDetectorSupported(typeof window.BarcodeDetector === 'function');
    } catch {
      setCameraError(t.scanner.cameraUnavailable);
    }
  };

  // Build scope labels & IDs
  const getScopeLabels = (scope: ScanScope): { en: string; ar: string } => {
    if (scope.level === 'facility') {
      return { en: 'Entire Facility', ar: 'كامل المنشأة' };
    }
    if (scope.level === 'building') {
      const b = state.buildings.find((x) => x.id === scope.buildingId);
      return b ? b.name : { en: scope.buildingId, ar: scope.buildingId };
    }
    if (scope.level === 'floor') {
      const b = state.buildings.find((x) => x.id === scope.buildingId);
      const f = state.floors.find((x) => x.id === scope.floorId);
      return {
        en: `${b?.name.en ?? ''} · ${f?.name.en ?? ''}`,
        ar: `${b?.name.ar ?? ''} · ${f?.name.ar ?? ''}`,
      };
    }
    if (scope.level === 'department') {
      const b = state.buildings.find((x) => x.id === scope.buildingId);
      const f = state.floors.find((x) => x.id === scope.floorId);
      const d = state.departments.find((x) => x.id === scope.departmentId);
      return {
        en: `${b?.name.en ?? ''} · ${f?.name.en ?? ''} · ${d?.name.en ?? ''}`,
        ar: `${b?.name.ar ?? ''} · ${f?.name.ar ?? ''} · ${d?.name.ar ?? ''}`,
      };
    }
    if (scope.level === 'room') {
      const b = state.buildings.find((x) => x.id === scope.buildingId);
      const f = state.floors.find((x) => x.id === scope.floorId);
      return {
        en: `${b?.name.en ?? ''} · F${f?.code ?? ''} · ${scope.roomCode}`,
        ar: `${b?.name.ar ?? ''} · ط${f?.code ?? ''} · ${scope.roomCode}`,
      };
    }
    const wh = state.warehouses.find((w) => w.id === (scope.warehouseId || selectedWarehouseId));
    return wh ? wh.name : { en: 'Warehouses', ar: 'المستودعات' };
  };

  // Sync active Annual Inventory scope into global ScannerModal (e.g. mobile bottom QR button)
  const scopeBuildingId = 'buildingId' in scanScope ? scanScope.buildingId : undefined;
  const scopeFloorId = 'floorId' in scanScope ? scanScope.floorId : undefined;
  const scopeDepartmentId = 'departmentId' in scanScope ? scanScope.departmentId : undefined;
  const scopeLocationId = 'locationId' in scanScope ? scanScope.locationId : undefined;
  const scopeWarehouseId =
    scanScope.level === 'warehouses' ? scanScope.warehouseId || selectedWarehouseId : undefined;
  const scopeRoomCode = scanScope.level === 'room' ? scanScope.roomCode : undefined;

  useEffect(() => {
    if (step !== 'scan' || !selectedCampaign || selectedCampaign.status !== 'in_progress') {
      setScanTargetAnnual(null);
      return;
    }
    const labels = getScopeLabels(scanScope);
    setScanTargetAnnual({
      campaignId: selectedCampaign.id,
      buildingId: scopeBuildingId,
      floorId: scopeFloorId,
      departmentId: scopeDepartmentId,
      locationId: scopeLocationId,
      warehouseId: scopeWarehouseId,
      scopeLabel: labels,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    step,
    selectedCampaign?.id,
    selectedCampaign?.status,
    scanScope.level,
    scopeBuildingId,
    scopeFloorId,
    scopeDepartmentId,
    scopeLocationId,
    scopeWarehouseId,
    scopeRoomCode,
  ]);

  useEffect(() => {
    return () => setScanTargetAnnual(null);
  }, [setScanTargetAnnual]);

  const launchScan = (nextScope: ScanScope) => {
    setScanScope(nextScope);
    setStep('scan');
    setLastFeedback(null);
    setChecklistTab('uncounted');
    setExpandedRowCode(null);
    setScanInput('');
  };

  // Current scope assets & progress
  const scopedAssets = useMemo(
    () => getAssetsForScope(scanScope),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scanScope, activeAssets, state.locations, state.departments, state.buildings, state.floors],
  );

  const scopeProgress = useMemo(() => {
    if (scanScope.level === 'warehouses') {
      const whId = scanScope.warehouseId || selectedWarehouseId;
      const itemsInWh = state.supplies.filter((s) => (s.stockByWarehouse[whId] ?? 0) > 0 || true);
      let counted = 0;
      let matched = 0;
      let variances = 0;
      for (const s of itemsInWh) {
        const entry = entriesByCode.get(s.sku.toUpperCase());
        if (entry) {
          counted += 1;
          if (entry.finding === 'matched') matched += 1;
          else variances += 1;
        }
      }
      const total = itemsInWh.length;
      return {
        total,
        counted,
        matched,
        variances,
        percent: total > 0 ? Math.round((counted / total) * 100) : 0,
      };
    }
    return computeProgress(scopedAssets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanScope, scopedAssets, entriesByCode, state.supplies, selectedWarehouseId]);

  const filteredChecklistAssets = useMemo(() => {
    const q = scanInput.trim().toLowerCase();
    return scopedAssets.filter((a) => {
      const entry = entriesByCode.get(a.id.toUpperCase());
      if (checklistTab === 'uncounted' && entry) return false;
      if (checklistTab === 'counted' && !entry) return false;
      if (checklistTab === 'variances' && (!entry || entry.finding === 'matched')) return false;
      if (!q) return true;
      return `${a.id} ${a.serialNumber} ${a.name.en} ${a.name.ar} ${a.room}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedAssets, entriesByCode, checklistTab, scanInput]);

  // Handle verifying any code (barcode scan or manual input or 1-tap row match)
  const submitVerification = async (
    rawCode: string,
    overrideFinding?: AuditItemFinding,
    overrideQty?: number,
    overrideNotes?: string,
  ) => {
    if (!selectedCampaign || selectedCampaign.status !== 'in_progress') return;
    const trimmed = rawCode.trim().toUpperCase();
    if (!trimmed) return;

    setSubmittingCode(true);
    const matchedAsset = activeAssets.find(
      (a) => a.id.toUpperCase() === trimmed || a.serialNumber.toUpperCase() === trimmed,
    );
    const matchedSupply = !matchedAsset
      ? state.supplies.find(
          (s) => s.sku.toUpperCase() === trimmed || s.id.toUpperCase() === trimmed,
        )
      : undefined;

    const chosenFinding: AuditItemFinding =
      overrideFinding ?? (!matchedAsset && !matchedSupply ? 'unregistered' : scanFinding);

    // Check cross-scope mismatch warning
    let crossWarning: string | undefined;
    if (matchedAsset && scanScope.level === 'room') {
      if (
        matchedAsset.room.trim().toUpperCase() !== scanScope.roomCode.trim().toUpperCase() ||
        getAssetBuildingId(matchedAsset) !== scanScope.buildingId ||
        getAssetFloorId(matchedAsset) !== scanScope.floorId
      ) {
        crossWarning = isRtl
          ? `مسجل بالنظام في ${localize(matchedAsset.building, lang)} · ط${matchedAsset.floor} · ${matchedAsset.room}`
          : `Registered at ${localize(matchedAsset.building, lang)} · F${matchedAsset.floor} · ${matchedAsset.room}`;
      }
    } else if (matchedAsset && scanScope.level === 'department') {
      if (matchedAsset.departmentId !== scanScope.departmentId) {
        const d = state.departments.find((x) => x.id === matchedAsset.departmentId);
        crossWarning = isRtl
          ? `مسجل لقسم ${d ? localize(d.name, lang) : matchedAsset.departmentId}`
          : `Registered to ${d ? localize(d.name, lang) : matchedAsset.departmentId}`;
      }
    }

    const locLabels = getScopeLabels(scanScope);
    const res = await recordAnnualItem({
      campaignId: selectedCampaign.id,
      code: trimmed,
      finding: chosenFinding,
      buildingId: 'buildingId' in scanScope ? scanScope.buildingId : undefined,
      floorId: 'floorId' in scanScope ? scanScope.floorId : undefined,
      departmentId: 'departmentId' in scanScope ? scanScope.departmentId : undefined,
      locationId: 'locationId' in scanScope ? scanScope.locationId : undefined,
      warehouseId:
        scanScope.level === 'warehouses' ? scanScope.warehouseId || selectedWarehouseId : undefined,
      actualLocationEn: locLabels.en,
      actualLocationAr: locLabels.ar,
      countedQty:
        overrideQty !== undefined
          ? overrideQty
          : scanQty.trim() !== ''
            ? Math.max(0, Math.floor(Number(scanQty)))
            : undefined,
      notes: (overrideNotes ?? scanNotes).trim() || undefined,
    });

    setSubmittingCode(false);
    if (res.ok) {
      const pulseTone: 'success' | 'warning' =
        chosenFinding !== 'matched' || Boolean(crossWarning) ? 'warning' : 'success';
      const feedbackId = Date.now();
      playScanTone(pulseTone);
      triggerScanPulse(pulseTone);
      setLastFeedback({
        id: feedbackId,
        code: matchedAsset ? matchedAsset.id : matchedSupply ? matchedSupply.sku : trimmed,
        name: matchedAsset
          ? localize(matchedAsset.name, lang)
          : matchedSupply
            ? localize(matchedSupply.name, lang)
            : isRtl
              ? 'وسم غير مسجل'
              : 'Unregistered Tag',
        finding: chosenFinding,
        crossLocationWarning: crossWarning,
      });
      setScanInput('');
      setScanQty('');
      setScanNotes('');
      setExpandedRowCode(null);
      window.setTimeout(() => scanInputRef.current?.focus(), 60);
    } else {
      playScanTone('error');
      triggerScanPulse('warning');
    }
  };

  // Continuous camera detection inside Scan view
  useEffect(() => {
    if (!cameraActive || !detectorSupported || !window.BarcodeDetector || step !== 'scan') {
      return;
    }
    const detector = new window.BarcodeDetector({
      formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
    });
    let busy = false;
    const timer = window.setInterval(async () => {
      if (busy || !videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length > 0 && codes[0].rawValue) {
          busy = true;
          await submitVerification(codes[0].rawValue);
          window.setTimeout(() => {
            busy = false;
          }, 1200);
        }
      } catch {
        busy = false;
      }
    }, 650);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, detectorSupported, step, scanScope, scanFinding, selectedCampaign?.id]);

  // Next room quick navigation when scanning a room
  const nextRoom = useMemo(() => {
    if (scanScope.level !== 'room') return null;
    const source = scanScope.departmentId
      ? buildRoomsList(scanScope.buildingId, scanScope.floorId, scanScope.departmentId)
      : buildRoomsList(scanScope.buildingId, scanScope.floorId);
    if (source.length <= 1) return null;
    const idx = source.findIndex((r) => r.code.toUpperCase() === scanScope.roomCode.toUpperCase());
    if (idx === -1) return source[0];
    return source[(idx + 1) % source.length];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanScope, state.locations, activeAssets]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const nextSeq = campaigns.filter((c) => c.fiscalYear === newYear).length + 1;
    const res = await createAnnualCampaign({
      fiscalYear: newYear,
      title: {
        en: newTitleEn.trim() || `Annual Inventory ${newYear} — #${nextSeq}`,
        ar: newTitleAr.trim() || `الجرد السنوي ${newYear} — رقم ${nextSeq}`,
      },
      includeAssets,
      includeSupplies,
      notes: newNotes.trim() || undefined,
    });
    setCreating(false);
    if (res.ok) {
      setCreateOpen(false);
      setNewTitleEn('');
      setNewTitleAr('');
      setNewNotes('');
    }
  };

  const handleExportCampaignCsv = () => {
    if (!selectedCampaign) return;
    const headers = [
      'Campaign ID',
      'Code',
      'Type',
      'Item Name',
      'Expected Location',
      'Verified Location',
      'Finding',
      'Expected Qty',
      'Counted Qty',
      'Verified By',
      'Timestamp',
      'Notes',
    ];
    const rows = selectedCampaign.entries.map((entry) => [
      selectedCampaign.id,
      entry.code,
      entry.entityType,
      localize(entry.name, lang),
      localize(entry.expectedLocation, lang),
      localize(entry.actualLocation, lang),
      t.auditFindings[entry.finding],
      entry.expectedQty ?? '',
      entry.countedQty ?? '',
      localize(entry.countedBy, lang),
      entry.timestamp,
      entry.notes ?? '',
    ]);
    downloadCsv(
      `mandab-${selectedCampaign.id.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows,
    );
    notify(isRtl ? 'تم تصدير تقرير الجرد السنوي CSV.' : 'Annual inventory report exported as CSV.');
  };

  // Interactive breadcrumb trail
  const breadcrumbs = useMemo(() => {
    if (step === 'campaigns') return [];
    const items: { label: string; onClick: () => void }[] = [
      {
        label: isRtl ? 'الجرد السنوي' : 'Annual Lists',
        onClick: () => setStep('campaigns'),
      },
    ];
    if (selectedCampaign) {
      items.push({
        label: localize(selectedCampaign.title, lang),
        onClick: () => setStep('buildings'),
      });
    }
    if (
      (step === 'floors' ||
        step === 'floor_scope' ||
        step === 'department_scope' ||
        step === 'scan') &&
      selectedBuilding
    ) {
      items.push({
        label: localize(selectedBuilding.name, lang),
        onClick: () => setStep('floors'),
      });
    }
    if (
      (step === 'floor_scope' || step === 'department_scope' || step === 'scan') &&
      selectedFloor
    ) {
      items.push({
        label: localize(selectedFloor.name, lang),
        onClick: () => setStep('floor_scope'),
      });
    }
    if ((step === 'department_scope' || step === 'scan') && selectedDepartment) {
      items.push({
        label: localize(selectedDepartment.name, lang),
        onClick: () => setStep('department_scope'),
      });
    }
    if (step === 'scan' && scanScope.level === 'room') {
      items.push({
        label: scanScope.roomCode,
        onClick: () => {},
      });
    } else if (step === 'scan' && scanScope.level === 'facility') {
      items.push({
        label: isRtl ? 'كامل المنشأة' : 'Full Facility',
        onClick: () => {},
      });
    } else if (step === 'scan' && scanScope.level === 'warehouses') {
      items.push({
        label: isRtl ? 'المستودعات' : 'Warehouses',
        onClick: () => {},
      });
    }
    return items;
  }, [
    step,
    selectedCampaign,
    selectedBuilding,
    selectedFloor,
    selectedDepartment,
    scanScope,
    isRtl,
    lang,
  ]);

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* Top Header on Campaigns List, or Guided Mobile-First Step Header inside a Campaign */}
      {step === 'campaigns' ? (
        <FluentPageHeader
          title={isRtl ? 'الجرد السنوي' : 'Annual Inventory'}
          subtitle={
            isRtl
              ? 'مسار جرد ميداني ذكي خطوة بخطوة: الحملة ← المبنى ← الطابق ← القسم أو الغرفة ← المسح الفوري بالباركود.'
              : 'Mobile-first guided workflow: Campaign -> Building -> Floor -> Department or Room -> Instant Barcode Verification.'
          }
          actions={
            can('audit:create') ? (
              <button
                type="button"
                onClick={() => setCreateOpen((v) => !v)}
                className={fluentBtnPrimary}
              >
                <Plus className="w-4 h-4" />
                <span>{isRtl ? 'حملة جرد سنوي جديدة' : 'New Annual Campaign'}</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="fluent-card p-3 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (step === 'buildings') setStep('campaigns');
                else if (step === 'floors') setStep('buildings');
                else if (step === 'floor_scope') setStep('floors');
                else if (step === 'department_scope') setStep('floor_scope');
                else if (step === 'scan') {
                  if (scanScope.level === 'room') {
                    if (scanScope.departmentId) setStep('department_scope');
                    else setStep('floor_scope');
                  } else if (scanScope.level === 'department') {
                    setStep('department_scope');
                  } else if (scanScope.level === 'floor') {
                    setStep('floor_scope');
                  } else if (scanScope.level === 'building') {
                    setStep('floors');
                  } else {
                    setStep('buildings');
                  }
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--foreground)] cursor-pointer shrink-0"
            >
              <BackArrow className="w-4 h-4" />
              <span>{isRtl ? 'رجوع' : 'Back'}</span>
            </button>

            <div className="flex items-center gap-2">
              {can('export:csv') && selectedCampaign && (
                <button
                  type="button"
                  onClick={handleExportCampaignCsv}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--foreground)] cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span className="hidden sm:inline">{t.common.exportCsv}</span>
                </button>
              )}
              {selectedCampaign && (
                <div className="text-end px-2">
                  <div className="font-mono text-xs font-bold text-[var(--primary)] tabular-nums">
                    {formatNumber(selectedCampaign.entries.length, lang)} /{' '}
                    {formatNumber(activeAssets.length, lang)}
                  </div>
                  <div className="text-[10px] text-[var(--muted)]">
                    {isRtl ? 'تقدم الحملة' : 'Campaign'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 5-Stage Visual Hierarchy Stepper (Building -> Floor -> Dept -> Room -> Scan) */}
          <div
            aria-label={isRtl ? 'مراحل سير الجرد' : 'Workflow stages'}
            className="grid grid-cols-5 gap-1 pt-0.5"
          >
            {(
              [
                {
                  id: 'campaigns',
                  num: 1,
                  label: isRtl ? 'الحملة' : 'Campaign',
                  active: false,
                  done: true,
                  onClick: () => setStep('campaigns'),
                },
                {
                  id: 'buildings',
                  num: 2,
                  label: isRtl ? 'المبنى' : 'Building',
                  active: step === 'buildings',
                  done: step !== 'buildings',
                  onClick: () => setStep('buildings'),
                },
                {
                  id: 'floors',
                  num: 3,
                  label: isRtl ? 'الطابق' : 'Floor',
                  active: step === 'floors' || step === 'floor_scope',
                  done: step === 'department_scope' || (step === 'scan' && Boolean(selectedFloor)),
                  onClick: () => {
                    if (selectedBuilding) setStep('floors');
                  },
                },
                {
                  id: 'dept_room',
                  num: 4,
                  label: isRtl ? 'القسم / الغرفة' : 'Dept / Room',
                  active: step === 'department_scope',
                  done:
                    step === 'scan' &&
                    (scanScope.level === 'department' || scanScope.level === 'room'),
                  onClick: () => {
                    if (selectedDepartment) setStep('department_scope');
                    else if (selectedFloor) setStep('floor_scope');
                  },
                },
                {
                  id: 'scan',
                  num: 5,
                  label: isRtl ? 'المسح' : 'Scan',
                  active: step === 'scan',
                  done: false,
                  onClick: undefined,
                },
              ] as const
            ).map((stage) => {
              const clickable = Boolean(stage.onClick && (stage.done || stage.active));
              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={!clickable}
                  onClick={stage.onClick}
                  className={cn(
                    'flex flex-col items-center gap-1 py-1 px-1 rounded-md text-center transition-colors',
                    clickable
                      ? 'cursor-pointer hover:bg-[var(--surface-subtle)]'
                      : 'cursor-default',
                  )}
                >
                  <div className="flex items-center w-full gap-1">
                    <span
                      className={cn(
                        'h-1.5 flex-1 rounded-full transition-colors',
                        stage.active
                          ? 'bg-[var(--primary)]'
                          : stage.done
                            ? 'bg-[var(--status-ok)]'
                            : 'bg-[var(--border)]',
                      )}
                    />
                  </div>
                  <span
                    className={cn(
                      'text-[10px] font-medium truncate max-w-full',
                      stage.active
                        ? 'text-[var(--primary)] font-semibold'
                        : stage.done
                          ? 'text-[var(--foreground)]'
                          : 'text-[var(--muted)]',
                    )}
                  >
                    {stage.num}. {stage.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Interactive Breadcrumb Trail */}
          <nav
            aria-label={isRtl ? 'مسار الجرد' : 'Audit path'}
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs"
          >
            {breadcrumbs.map((bc, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${bc.label}-${idx}`}>
                  {idx > 0 && <ForwardArrow className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />}
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={bc.onClick}
                    className={cn(
                      'min-h-[32px] px-2 rounded whitespace-nowrap shrink-0 transition-colors',
                      isLast
                        ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer',
                    )}
                  >
                    {bc.label}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        </div>
      )}

      {/* Main Step Transitions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${step}-${buildingId}-${floorId}-${departmentId}-${scanScope.level}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-4"
        >
          {/* STEP 0: ANNUAL CAMPAIGNS LIST */}
          {step === 'campaigns' && (
            <>
              {createOpen && (
                <form onSubmit={handleCreateCampaign} className="fluent-card p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <h2 className="text-sm font-semibold text-[var(--foreground)]">
                      {isRtl ? 'إنشاء حملة جرد سنوي جديدة' : 'Create New Annual Inventory Campaign'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        {isRtl ? 'السنة المالية' : 'Fiscal Year'}
                      </label>
                      <input
                        type="number"
                        min={2020}
                        max={2099}
                        value={newYear}
                        onChange={(e) => setNewYear(Number(e.target.value))}
                        className="fluent-input w-full min-h-[44px] px-3 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        {isRtl ? 'الاسم بالعربية' : 'Title (AR)'}
                      </label>
                      <input
                        type="text"
                        value={newTitleAr}
                        onChange={(e) => setNewTitleAr(e.target.value)}
                        placeholder={`الجرد السنوي ${newYear} — رقم ${
                          campaigns.filter((c) => c.fiscalYear === newYear).length + 1
                        }`}
                        className="fluent-input w-full min-h-[44px] px-3"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        {isRtl ? 'الاسم بالإنجليزية' : 'Title (EN)'}
                      </label>
                      <input
                        type="text"
                        value={newTitleEn}
                        onChange={(e) => setNewTitleEn(e.target.value)}
                        placeholder={`Annual Inventory ${newYear} — #${
                          campaigns.filter((c) => c.fiscalYear === newYear).length + 1
                        }`}
                        className="fluent-input w-full min-h-[44px] px-3"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAssets}
                        onChange={(e) => setIncludeAssets(e.target.checked)}
                        className="accent-[var(--primary)] w-4 h-4"
                      />
                      <span className="font-medium text-[var(--foreground)]">
                        {isRtl ? 'شامل جميع الأصول والأجهزة' : 'Include all Assets & Devices'}
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeSupplies}
                        onChange={(e) => setIncludeSupplies(e.target.checked)}
                        className="accent-[var(--primary)] w-4 h-4"
                      />
                      <span className="font-medium text-[var(--foreground)]">
                        {isRtl ? 'شامل أصناف المستودعات والمستهلكات' : 'Include Warehouse Supplies'}
                      </span>
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className={fluentBtnSecondary}
                    >
                      {t.common.cancel}
                    </button>
                    <button type="submit" disabled={creating} className={fluentBtnPrimary}>
                      <Plus className="w-4 h-4" />
                      <span>{isRtl ? 'بدء الحملة' : 'Start Campaign'}</span>
                    </button>
                  </div>
                </form>
              )}

              {campaigns.length === 0 ? (
                <div className="fluent-card">
                  <EmptyState
                    title={
                      isRtl ? 'لا توجد حملات جرد سنوي بعد' : 'No annual inventory campaigns yet'
                    }
                    actionLabel={
                      can('audit:create')
                        ? isRtl
                          ? 'حملة جرد سنوي جديدة'
                          : 'New Campaign'
                        : undefined
                    }
                    onAction={can('audit:create') ? () => setCreateOpen(true) : undefined}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {campaigns.map((camp) => {
                    const totalTargets =
                      activeAssets.length + (camp.includeSupplies ? state.supplies.length : 0);
                    const verifiedCount = camp.entries.length;
                    const pct =
                      totalTargets > 0
                        ? Math.min(100, Math.round((verifiedCount / totalTargets) * 100))
                        : 0;
                    const issueCount = camp.entries.filter((e) => e.finding !== 'matched').length;
                    const isOpen = camp.status === 'in_progress';

                    return (
                      <button
                        key={camp.id}
                        type="button"
                        onClick={() => {
                          setCampaignId(camp.id);
                          setBuildingId('');
                          setFloorId('');
                          setDepartmentId('');
                          setStep('buildings');
                        }}
                        className="fluent-card p-4 sm:p-5 text-start flex items-center justify-between gap-4 hover:border-[var(--primary)] active:scale-[0.99] transition-all cursor-pointer"
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                            <span className="font-mono font-semibold text-[var(--primary)]">
                              {camp.id}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={cn(
                                'font-semibold',
                                isOpen ? 'text-[var(--status-ok)]' : 'text-[var(--muted)]',
                              )}
                            >
                              {isOpen
                                ? isRtl
                                  ? 'مفتوح للجرد'
                                  : 'Active'
                                : isRtl
                                  ? 'معتمد / مغلق'
                                  : 'Completed'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{camp.fiscalYear}</span>
                          </div>

                          <h3 className="text-base font-semibold text-[var(--foreground)] leading-snug">
                            {localize(camp.title, lang)}
                          </h3>

                          <p className="text-xs text-[var(--muted)] truncate">
                            {camp.includeAssets && camp.includeSupplies
                              ? isRtl
                                ? 'شامل كافة الأصول وأصناف المستودعات'
                                : 'All Facility Assets + Warehouse Stock'
                              : camp.includeAssets
                                ? isRtl
                                  ? 'كافة أصول المنشأة'
                                  : 'All Facility Assets'
                                : isRtl
                                  ? 'أصناف المستودعات'
                                  : 'Warehouse Supplies'}
                            {' · '}
                            {formatDate(camp.startedAt, lang)}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs font-mono tabular-nums">
                            <span className="text-[var(--foreground)] font-semibold">
                              {formatNumber(verifiedCount, lang)} /{' '}
                              {formatNumber(totalTargets, lang)}{' '}
                              <span className="font-sans font-normal text-[var(--muted)]">
                                {isRtl ? 'تم جرده' : 'counted'}
                              </span>
                            </span>
                            {issueCount > 0 && (
                              <span className="text-[var(--status-warn)] font-semibold">
                                {formatNumber(issueCount, lang)} {isRtl ? 'ملاحظات' : 'variances'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <ProgressRing percent={pct} size={56} stroke={5} />
                          <ForwardArrow className="w-5 h-5 text-[var(--muted)]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* STEP 1: SELECT BUILDING */}
          {step === 'buildings' && selectedCampaign && (
            <>
              <div className="fluent-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--primary)]">
                      {isRtl ? 'الخطوة 1 · تحديد المبنى' : 'Step 1 · Choose Building'}
                    </p>
                    <h2 className="text-lg font-semibold text-[var(--foreground)] mt-0.5">
                      {isRtl
                        ? 'أي مبنى تريد جرده الآن؟'
                        : 'Which building would you like to audit?'}
                    </h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      {isRtl
                        ? 'اختر مبنىً لتحديد نطاقه (كامل أو طابق بطابق)، أو ابدأ جرد المنشأة بالكامل.'
                        : 'Select a building to choose full or floor-by-floor scope, or audit the entire facility.'}
                    </p>
                  </div>

                  {selectedCampaign.status === 'in_progress' && can('audit:approve') && (
                    <button
                      type="button"
                      onClick={() => updateAnnualCampaignStatus(selectedCampaign.id, 'completed')}
                      className={fluentBtnSecondary}
                    >
                      <CheckCircle2 className="w-4 h-4 text-[var(--status-ok)]" />
                      <span>{isRtl ? 'إنهاء واعتماد الحملة' : 'Complete Campaign'}</span>
                    </button>
                  )}
                  {selectedCampaign.status !== 'in_progress' && can('audit:approve') && (
                    <button
                      type="button"
                      onClick={() => updateAnnualCampaignStatus(selectedCampaign.id, 'in_progress')}
                      className={fluentBtnSecondary}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{isRtl ? 'إعادة فتح الحملة' : 'Reopen Campaign'}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => launchScan({ level: 'facility' })}
                    className="min-h-[56px] px-4 py-3 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] hover:brightness-95 text-start flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--primary)]">
                        {isRtl ? 'جرد المنشأة بالكامل' : 'Audit Entire Facility'}
                      </div>
                      <div className="text-xs text-[var(--muted)] font-mono tabular-nums mt-0.5">
                        {formatNumber(activeAssets.length, lang)}{' '}
                        {isRtl ? 'أصل مسجل' : 'registered assets'}
                      </div>
                    </div>
                    <QrCode className="w-5 h-5 text-[var(--primary)] shrink-0" />
                  </button>

                  {selectedCampaign.includeSupplies && (
                    <button
                      type="button"
                      onClick={() =>
                        launchScan({ level: 'warehouses', warehouseId: selectedWarehouseId })
                      }
                      className="min-h-[56px] px-4 py-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--primary)]/50 text-start flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--foreground)]">
                          {isRtl ? 'جرد المستودعات والمستهلكات' : 'Audit Warehouses & Supplies'}
                        </div>
                        <div className="text-xs text-[var(--muted)] font-mono tabular-nums mt-0.5">
                          {formatNumber(state.warehouses.length, lang)}{' '}
                          {isRtl ? 'مستودعات' : 'warehouses'} ·{' '}
                          {formatNumber(state.supplies.length, lang)} {isRtl ? 'صنف' : 'SKUs'}
                        </div>
                      </div>
                      <WarehouseIcon className="w-5 h-5 text-[var(--primary)] shrink-0" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {state.buildings.map((bld) => {
                  const flrs = state.floors.filter((f) => f.buildingId === bld.id);
                  const assetsInBld = activeAssets.filter((a) => getAssetBuildingId(a) === bld.id);
                  const prog = computeProgress(assetsInBld);
                  const roomsCount = state.locations.filter((l) => l.buildingId === bld.id).length;

                  return (
                    <button
                      key={bld.id}
                      type="button"
                      onClick={() => {
                        setBuildingId(bld.id);
                        setFloorId('');
                        setDepartmentId('');
                        setStep('floors');
                      }}
                      className="fluent-card p-4 text-start flex items-center justify-between gap-3 min-h-[88px] hover:border-[var(--primary)] active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                          <Building2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                          <span className="font-mono font-semibold text-[var(--primary)]">
                            {bld.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatNumber(flrs.length, lang)} {isRtl ? 'طوابق' : 'floors'}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[var(--foreground)] truncate">
                          {localize(bld.name, lang)}
                        </h3>
                        <div className="text-xs text-[var(--muted)] font-mono tabular-nums">
                          {formatNumber(prog.counted, lang)}/{formatNumber(prog.total, lang)}{' '}
                          <span className="font-sans">
                            {isRtl ? 'أصل' : 'assets'} · {formatNumber(roomsCount, lang)}{' '}
                            {isRtl ? 'موقع' : 'rooms'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[var(--surface-muted)] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[var(--primary)] transition-all"
                            style={{ width: `${prog.percent}%` }}
                          />
                        </div>
                      </div>
                      <ForwardArrow className="w-5 h-5 text-[var(--muted)] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* STEP 2: BUILDING SCOPE DECISION + FLOOR LIST */}
          {step === 'floors' && selectedBuilding && (
            <>
              <div className="fluent-card p-4 sm:p-5 space-y-3">
                <p className="text-xs font-semibold text-[var(--primary)]">
                  {isRtl ? 'الخطوة 2 · نطاق المبنى' : 'Step 2 · Building Scope'}
                </p>
                <h2 className="text-lg font-semibold text-[var(--foreground)]">
                  {isRtl
                    ? `هل تجرد «${localize(selectedBuilding.name, lang)}» بالكامل أم طابق بطابق؟`
                    : `Audit all of "${localize(selectedBuilding.name, lang)}" or floor by floor?`}
                </h2>
                <button
                  type="button"
                  onClick={() => launchScan({ level: 'building', buildingId: selectedBuilding.id })}
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="text-start">
                    <div className="text-sm font-semibold">
                      {isRtl
                        ? `جرد ${localize(selectedBuilding.name, lang)} بالكامل الآن`
                        : `Audit Entire ${localize(selectedBuilding.name, lang)} Now`}
                    </div>
                    <div className="text-xs opacity-90 font-mono tabular-nums mt-0.5">
                      {formatNumber(
                        activeAssets.filter((a) => getAssetBuildingId(a) === selectedBuilding.id)
                          .length,
                        lang,
                      )}{' '}
                      {isRtl ? 'أصل متوقع' : 'expected assets'}
                    </div>
                  </div>
                  <QrCode className="w-5 h-5 shrink-0" />
                </button>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--muted)] px-1">
                  {isRtl ? 'أو اختر الطابق (طابق بطابق)' : 'Or Choose Floor (Floor by Floor)'}
                </h3>
                {buildingFloors.length === 0 ? (
                  <div className="fluent-card">
                    <EmptyState
                      title={
                        isRtl
                          ? 'لا توجد طوابق مسجلة لهذا المبنى'
                          : 'No floors registered in this building'
                      }
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {buildingFloors.map((flr) => {
                      const assetsInFloor = activeAssets.filter(
                        (a) =>
                          getAssetBuildingId(a) === selectedBuilding.id &&
                          getAssetFloorId(a) === flr.id,
                      );
                      const prog = computeProgress(assetsInFloor);
                      const deptsHere = state.departments.filter(
                        (d) =>
                          d.buildingId === selectedBuilding.id &&
                          (d.floorId === flr.id ||
                            d.floor.toLowerCase() === flr.code.toLowerCase()),
                      );
                      const roomsHere = state.locations.filter(
                        (l) => l.buildingId === selectedBuilding.id && l.floorId === flr.id,
                      );

                      return (
                        <button
                          key={flr.id}
                          type="button"
                          onClick={() => {
                            setFloorId(flr.id);
                            setDepartmentId('');
                            setRoomSearch('');
                            setStep('floor_scope');
                          }}
                          className="fluent-card p-4 text-start flex items-center justify-between gap-3 min-h-[80px] hover:border-[var(--primary)] active:scale-[0.99] transition-all cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                              <Layers className="w-4 h-4 text-[var(--primary)] shrink-0" />
                              <span className="font-mono font-semibold text-[var(--primary)]">
                                {isRtl ? `ط${flr.code}` : `F${flr.code}`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">
                                {formatNumber(deptsHere.length, lang)} {isRtl ? 'أقسام' : 'depts'} ·{' '}
                                {formatNumber(roomsHere.length, lang)} {isRtl ? 'غرف' : 'rooms'}
                              </span>
                            </div>
                            <h4 className="text-base font-semibold text-[var(--foreground)]">
                              {localize(flr.name, lang)}
                            </h4>
                            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--muted)]">
                              <span>
                                {formatNumber(prog.counted, lang)} /{' '}
                                {formatNumber(prog.total, lang)}{' '}
                                <span className="font-sans">{isRtl ? 'أصل' : 'assets'}</span>
                              </span>
                              <span>{prog.percent}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-[var(--surface-muted)] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[var(--primary)]"
                                style={{ width: `${prog.percent}%` }}
                              />
                            </div>
                          </div>
                          <ForwardArrow className="w-5 h-5 text-[var(--muted)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* STEP 3: FLOOR SCOPE (WHOLE FLOOR vs BY DEPT vs ROOM BY ROOM) */}
          {step === 'floor_scope' && selectedBuilding && selectedFloor && (
            <>
              <div className="fluent-card p-4 sm:p-5 space-y-3">
                <p className="text-xs font-semibold text-[var(--primary)]">
                  {isRtl ? 'الخطوة 3 · أسلوب جرد الطابق' : 'Step 3 · Floor Audit Mode'}
                </p>
                <h2 className="text-lg font-semibold text-[var(--foreground)]">
                  {isRtl
                    ? `كيف تريد جرد «${localize(selectedFloor.name, lang)}»؟`
                    : `How would you like to audit ${localize(selectedFloor.name, lang)}?`}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    launchScan({
                      level: 'floor',
                      buildingId: selectedBuilding.id,
                      floorId: selectedFloor.id,
                    })
                  }
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="text-start">
                    <div className="text-sm font-semibold">
                      {isRtl
                        ? `جرد ${localize(selectedFloor.name, lang)} بالكامل`
                        : `Audit Entire ${localize(selectedFloor.name, lang)}`}
                    </div>
                    <div className="text-xs opacity-90 font-mono tabular-nums mt-0.5">
                      {formatNumber(
                        activeAssets.filter(
                          (a) =>
                            getAssetBuildingId(a) === selectedBuilding.id &&
                            getAssetFloorId(a) === selectedFloor.id,
                        ).length,
                        lang,
                      )}{' '}
                      {isRtl ? 'أصل في هذا الطابق' : 'assets on this floor'}
                    </div>
                  </div>
                  <QrCode className="w-5 h-5 shrink-0" />
                </button>

                {/* Switch between Department-by-Department and Room-by-Room */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFloorBrowseMode('department')}
                    className={cn(
                      'min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                      floorBrowseMode === 'department'
                        ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-2)]'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]',
                    )}
                  >
                    {isRtl
                      ? `قسم بقسم (${formatNumber(floorDepartments.length, lang)})`
                      : `By Department (${floorDepartments.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFloorBrowseMode('room')}
                    className={cn(
                      'min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                      floorBrowseMode === 'room'
                        ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-2)]'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]',
                    )}
                  >
                    {isRtl
                      ? `غرفة بغرفة (${formatNumber(floorRooms.length, lang)})`
                      : `Room by Room (${floorRooms.length})`}
                  </button>
                </div>
              </div>

              {floorBrowseMode === 'department' ? (
                floorDepartments.length === 0 ? (
                  <div className="fluent-card">
                    <EmptyState
                      title={
                        isRtl
                          ? 'لا توجد أقسام مخصصة لهذا الطابق — اختر «غرفة بغرفة» أو جرد الطابق بالكامل'
                          : 'No departments assigned to this floor — switch to Room by Room or audit the entire floor.'
                      }
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {floorDepartments.map((dept) => {
                      const assetsInDept = activeAssets.filter(
                        (a) =>
                          a.departmentId === dept.id &&
                          getAssetBuildingId(a) === selectedBuilding.id &&
                          getAssetFloorId(a) === selectedFloor.id,
                      );
                      const prog = computeProgress(assetsInDept);
                      const roomsInDept = buildRoomsList(
                        selectedBuilding.id,
                        selectedFloor.id,
                        dept.id,
                      );
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => {
                            setDepartmentId(dept.id);
                            setRoomSearch('');
                            setStep('department_scope');
                          }}
                          className="fluent-card p-4 text-start flex items-center justify-between gap-3 min-h-[82px] hover:border-[var(--primary)] active:scale-[0.99] transition-all cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                              <span className="font-mono font-semibold text-[var(--primary)]">
                                {dept.code}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {formatNumber(roomsInDept.length, lang)} {isRtl ? 'غرف' : 'rooms'}
                              </span>
                            </div>
                            <h4 className="text-base font-semibold text-[var(--foreground)] truncate">
                              {localize(dept.name, lang)}
                            </h4>
                            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--muted)]">
                              <span>
                                {formatNumber(prog.counted, lang)} /{' '}
                                {formatNumber(prog.total, lang)}{' '}
                                <span className="font-sans">{isRtl ? 'أصل' : 'assets'}</span>
                              </span>
                              <span>{prog.percent}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-[var(--surface-muted)] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[var(--primary)]"
                                style={{ width: `${prog.percent}%` }}
                              />
                            </div>
                          </div>
                          <ForwardArrow className="w-5 h-5 text-[var(--muted)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder={
                        isRtl ? 'ابحث عن رقم أو اسم الغرفة...' : 'Search room code or name...'
                      }
                      className="fluent-input w-full min-h-[44px] ps-9 pe-3 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredRoomsList.map((room) => {
                      const prog = computeProgress(room.assets);
                      return (
                        <button
                          key={room.key}
                          type="button"
                          onClick={() =>
                            launchScan({
                              level: 'room',
                              buildingId: selectedBuilding.id,
                              floorId: selectedFloor.id,
                              departmentId: room.departmentId,
                              locationId: room.locationId,
                              roomCode: room.code,
                              roomLabel: room.name,
                            })
                          }
                          className="fluent-card p-4 text-start flex items-center justify-between gap-3 min-h-[80px] hover:border-[var(--primary)] active:scale-[0.99] transition-all cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs text-[var(--primary)] font-mono font-semibold">
                              <DoorOpen className="w-4 h-4 shrink-0" />
                              <span>{room.code}</span>
                            </div>
                            <div className="text-sm font-semibold text-[var(--foreground)] truncate">
                              {localize(room.name, lang)}
                            </div>
                            <div className="text-xs font-mono tabular-nums text-[var(--muted)]">
                              {formatNumber(prog.counted, lang)} / {formatNumber(prog.total, lang)}{' '}
                              <span className="font-sans">{isRtl ? 'أصل' : 'assets'}</span>
                            </div>
                          </div>
                          <QrCode className="w-5 h-5 text-[var(--primary)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* STEP 4: DEPARTMENT SCOPE (WHOLE DEPT vs SPECIFIC ROOM) */}
          {step === 'department_scope' &&
            selectedBuilding &&
            selectedFloor &&
            selectedDepartment && (
              <>
                <div className="fluent-card p-4 sm:p-5 space-y-3">
                  <p className="text-xs font-semibold text-[var(--primary)]">
                    {isRtl ? 'الخطوة 4 · نطاق القسم والغرف' : 'Step 4 · Department or Room'}
                  </p>
                  <h2 className="text-lg font-semibold text-[var(--foreground)]">
                    {isRtl
                      ? `هل تجرد قسم «${localize(selectedDepartment.name, lang)}» بالكامل أم غرفة محددة؟`
                      : `Audit all of "${localize(selectedDepartment.name, lang)}" or pick a room?`}
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      launchScan({
                        level: 'department',
                        buildingId: selectedBuilding.id,
                        floorId: selectedFloor.id,
                        departmentId: selectedDepartment.id,
                      })
                    }
                    className="w-full min-h-[56px] px-4 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="text-start">
                      <div className="text-sm font-semibold">
                        {isRtl
                          ? `جرد قسم ${localize(selectedDepartment.name, lang)} بالكامل الآن`
                          : `Audit Entire ${localize(selectedDepartment.name, lang)}`}
                      </div>
                      <div className="text-xs opacity-90 font-mono tabular-nums mt-0.5">
                        {formatNumber(
                          activeAssets.filter(
                            (a) =>
                              a.departmentId === selectedDepartment.id &&
                              getAssetBuildingId(a) === selectedBuilding.id &&
                              getAssetFloorId(a) === selectedFloor.id,
                          ).length,
                          lang,
                        )}{' '}
                        {isRtl ? 'أصل في القسم' : 'assets in department'}
                      </div>
                    </div>
                    <QrCode className="w-5 h-5 shrink-0" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <h3 className="text-xs font-semibold text-[var(--muted)]">
                      {isRtl
                        ? 'أو حدد الغرفة ليبدأ المسح بالباركود فوراً'
                        : 'Or tap a Room to launch instant barcode scanning'}
                    </h3>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder={
                        isRtl ? 'ابحث عن رقم أو اسم الغرفة...' : 'Search room code or name...'
                      }
                      className="fluent-input w-full min-h-[44px] ps-9 pe-3 text-sm"
                    />
                  </div>

                  {filteredRoomsList.length === 0 ? (
                    <div className="fluent-card">
                      <EmptyState
                        title={
                          isRtl
                            ? 'لا توجد غرف مطابقة — يمكنك جرد القسم بالكامل مباشرة من الأعلى'
                            : 'No matching rooms — use Audit Entire Department above.'
                        }
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredRoomsList.map((room) => {
                        const prog = computeProgress(room.assets);
                        return (
                          <button
                            key={room.key}
                            type="button"
                            onClick={() =>
                              launchScan({
                                level: 'room',
                                buildingId: selectedBuilding.id,
                                floorId: selectedFloor.id,
                                departmentId: selectedDepartment.id,
                                locationId: room.locationId,
                                roomCode: room.code,
                                roomLabel: room.name,
                              })
                            }
                            className="fluent-card p-4 text-start flex items-center justify-between gap-3 min-h-[82px] hover:border-[var(--primary)] active:scale-[0.99] transition-all cursor-pointer"
                          >
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-center gap-1.5 text-xs text-[var(--primary)] font-mono font-semibold">
                                <DoorOpen className="w-4 h-4 shrink-0" />
                                <span>{room.code}</span>
                              </div>
                              <h4 className="text-base font-semibold text-[var(--foreground)] truncate">
                                {localize(room.name, lang)}
                              </h4>
                              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--muted)]">
                                <span>
                                  {formatNumber(prog.counted, lang)} /{' '}
                                  {formatNumber(prog.total, lang)}{' '}
                                  <span className="font-sans">{isRtl ? 'أصل' : 'assets'}</span>
                                </span>
                                <span>{prog.percent}%</span>
                              </div>
                            </div>
                            <div className="w-11 h-11 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                              <QrCode className="w-5 h-5" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

          {/* STEP 5: ACTIVE FIELD SCAN & COUNT WORKSPACE */}
          {step === 'scan' && selectedCampaign && (
            <>
              {/* Active Scope Progress Header */}
              <div className="fluent-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <ProgressRing percent={scopeProgress.percent} size={58} stroke={5} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--muted)]">
                      {isRtl ? 'نطاق الجرد النشط' : 'Active Audit Scope'}
                    </p>
                    <h2 className="text-base sm:text-lg font-semibold text-[var(--foreground)] truncate">
                      {localize(getScopeLabels(scanScope), lang)}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono tabular-nums mt-0.5">
                      <span className="text-[var(--foreground)] font-semibold">
                        {formatNumber(scopeProgress.counted, lang)}/
                        {formatNumber(scopeProgress.total, lang)}
                      </span>
                      <span className="text-[var(--status-ok)]">
                        ✓ {formatNumber(scopeProgress.matched, lang)}
                      </span>
                      {scopeProgress.variances > 0 && (
                        <span className="text-[var(--status-warn)]">
                          ⚠ {formatNumber(scopeProgress.variances, lang)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {nextRoom && scanScope.level === 'room' && (
                  <button
                    type="button"
                    onClick={() =>
                      launchScan({
                        level: 'room',
                        buildingId: scanScope.buildingId,
                        floorId: scanScope.floorId,
                        departmentId: scanScope.departmentId,
                        locationId: nextRoom.locationId,
                        roomCode: nextRoom.code,
                        roomLabel: nextRoom.name,
                      })
                    }
                    className={fluentBtnSecondary}
                  >
                    <DoorOpen className="w-4 h-4 text-[var(--primary)]" />
                    <span>
                      {isRtl ? `الغرفة التالية: ${nextRoom.code}` : `Next: ${nextRoom.code}`}
                    </span>
                    <ForwardArrow className="w-4 h-4" />
                  </button>
                )}

                {scanScope.level === 'warehouses' && (
                  <select
                    value={scanScope.warehouseId || selectedWarehouseId}
                    onChange={(e) => {
                      setSelectedWarehouseId(e.target.value);
                      setScanScope({ level: 'warehouses', warehouseId: e.target.value });
                    }}
                    className="fluent-input min-h-[44px] px-3 text-xs font-medium"
                  >
                    {state.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localize(w.name, lang)} ({w.code})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {selectedCampaign.status !== 'in_progress' && (
                <FluentMessageBar intent="info" icon={ClipboardCheck}>
                  {isRtl
                    ? 'هذه الحملة مغلقة ومعتمدة للعرض فقط.'
                    : 'This annual campaign is completed and read-only.'}
                </FluentMessageBar>
              )}

              {/* Primary Hero Anchor: Instant Barcode Scanner & Asset Code Entry */}
              {selectedCampaign.status === 'in_progress' && can('audit:count') && (
                <div className="relative fluent-card p-4 sm:p-5 space-y-4">
                  {scanPulse && (
                    <div
                      key={`pulse-card-${scanPulse.id}`}
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent z-10',
                        scanPulse.tone === 'success'
                          ? 'animate-scan-pulse-ok'
                          : 'animate-scan-pulse-warn',
                      )}
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-5 h-5 text-[var(--primary)]" />
                      <h3 className="text-sm sm:text-base font-semibold text-[var(--foreground)]">
                        {isRtl
                          ? 'امسح الباركود أو أدخل رقم الأصل'
                          : 'Scan Barcode or Enter Asset ID'}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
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
                        title={
                          soundMuted
                            ? isRtl
                              ? 'الصوت مكتوم — اضغط للتفعيل'
                              : 'Sound muted — tap to enable'
                            : isRtl
                              ? 'صوت المسح مفعّل'
                              : 'Scan sound enabled'
                        }
                        className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                      >
                        {soundMuted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-[var(--primary)]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (cameraOpen) {
                            stopCamera();
                            setCameraOpen(false);
                          } else {
                            setCameraOpen(true);
                            void startCamera();
                          }
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0',
                          cameraOpen
                            ? 'bg-[var(--status-err)]/10 text-[var(--status-err)] border-[var(--status-err)]/30'
                            : 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/25',
                        )}
                      >
                        {cameraOpen ? (
                          <>
                            <CameraOff className="w-4 h-4" />
                            <span>{isRtl ? 'إيقاف الكاميرا' : 'Close Camera'}</span>
                          </>
                        ) : (
                          <>
                            <Camera className="w-4 h-4" />
                            <span>{isRtl ? 'فتح الكاميرا للمسح' : 'Open Camera Scan'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Inline Live Camera Viewport */}
                  {cameraOpen && (
                    <div className="relative aspect-[16/9] max-h-[260px] w-full rounded-xl bg-[#111] overflow-hidden border border-[var(--border)] flex items-center justify-center">
                      <video
                        ref={videoRef}
                        muted
                        playsInline
                        className={cameraActive ? 'w-full h-full object-cover' : 'hidden'}
                      />
                      {cameraActive ? (
                        <>
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <div
                              className={cn(
                                'relative w-52 h-32 border-2 rounded-lg transition-colors duration-200',
                                scanPulse?.tone === 'success'
                                  ? 'border-[var(--status-ok)]'
                                  : scanPulse?.tone === 'warning'
                                    ? 'border-[var(--status-warn)]'
                                    : 'border-[var(--primary)]',
                              )}
                            >
                              {scanPulse && (
                                <motion.div
                                  key={`reticle-${scanPulse.id}`}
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
                          <p className="absolute bottom-2.5 inset-x-4 text-center text-xs text-white bg-black/75 rounded py-1 px-2">
                            {detectorSupported ? t.scanner.scanning : t.scanner.detectorUnsupported}
                          </p>
                        </>
                      ) : (
                        <div className="p-4 text-center space-y-2">
                          <Camera className="w-7 h-7 text-neutral-400 mx-auto" />
                          <p className="text-xs text-neutral-300 max-w-sm">
                            {cameraError ??
                              (isRtl ? 'جارٍ تشغيل الكاميرا...' : 'Starting camera...')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Barcode / Asset ID Input Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitVerification(scanInput);
                    }}
                    className="space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                        <input
                          ref={scanInputRef}
                          type="text"
                          value={scanInput}
                          onChange={(e) => setScanInput(e.target.value)}
                          placeholder={
                            scanScope.level === 'warehouses'
                              ? isRtl
                                ? 'امسح رمز الصنف (مثال: MND-SKU-2001)...'
                                : 'Scan SKU or Supply ID (e.g. MND-SKU-2001)...'
                              : isRtl
                                ? 'امسح أو أدخل رقم الأصل أو التسلسلي (مثال: MND-AST-1001)...'
                                : 'Scan or type Asset ID / Serial (e.g. MND-AST-1001)...'
                          }
                          className="fluent-input w-full min-h-[48px] ps-10 pe-11 text-sm font-mono"
                        />
                        {scanInput && (
                          <button
                            type="button"
                            onClick={() => {
                              setScanInput('');
                              scanInputRef.current?.focus();
                            }}
                            aria-label={isRtl ? 'مسح الحقل' : 'Clear input'}
                            className="absolute top-1/2 -translate-y-1/2 end-1.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--foreground)] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {scanScope.level === 'warehouses' && (
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          value={scanQty}
                          onChange={(e) => setScanQty(e.target.value)}
                          placeholder={isRtl ? 'الكمية' : 'Qty'}
                          className="fluent-input sm:w-28 min-h-[48px] px-3 font-mono tabular-nums text-sm"
                        />
                      )}

                      <button
                        type="submit"
                        disabled={submittingCode || !scanInput.trim()}
                        className="min-h-[48px] px-6 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-4 h-4" />
                        <span>{isRtl ? 'تسجيل وفحص' : 'Verify'}</span>
                      </button>
                    </div>

                    {/* One-Tap Finding Mode Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[var(--muted)] me-1">
                        {isRtl ? 'النتيجة:' : 'Finding:'}
                      </span>
                      {(['matched', 'misplaced', 'damaged', 'missing'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setScanFinding(f)}
                          className={cn(
                            'min-h-[38px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0',
                            scanFinding === f
                              ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)] font-semibold'
                              : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]',
                          )}
                        >
                          {t.auditFindings[f]}
                        </button>
                      ))}
                    </div>
                  </form>

                  {/* Instant Scan Feedback with Visual Pulse Animation */}
                  {lastFeedback && (
                    <motion.div
                      key={`fb-${lastFeedback.id}`}
                      initial={{ opacity: 0, scale: 0.97, y: 4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className={cn(
                        'rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2.5 transition-colors',
                        lastFeedback.finding !== 'matched' || lastFeedback.crossLocationWarning
                          ? 'border-[var(--status-warn)]/45 bg-[var(--status-warn-bg)]'
                          : 'border-[var(--status-ok)]/40 bg-[var(--status-ok-bg)]',
                      )}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="relative mt-0.5 shrink-0">
                          <motion.span
                            key={`halo-${lastFeedback.id}`}
                            initial={{ opacity: 0.75, scale: 0.8 }}
                            animate={{ opacity: 0, scale: 1.9 }}
                            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                            className={cn(
                              'absolute inset-0 rounded-full',
                              lastFeedback.finding !== 'matched' ||
                                lastFeedback.crossLocationWarning
                                ? 'bg-[var(--status-warn)]'
                                : 'bg-[var(--status-ok)]',
                            )}
                          />
                          {lastFeedback.finding !== 'matched' ||
                          lastFeedback.crossLocationWarning ? (
                            <AlertTriangle className="relative w-5 h-5 text-[var(--status-warn)]" />
                          ) : (
                            <CheckCircle2 className="relative w-5 h-5 text-[var(--status-ok)]" />
                          )}
                        </div>
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[var(--foreground)]">
                              {lastFeedback.code}
                            </span>
                            <span aria-hidden="true" className="text-[var(--muted)]">
                              ·
                            </span>
                            <span
                              className={cn(
                                'font-semibold',
                                findingTextClass[lastFeedback.finding],
                              )}
                            >
                              {t.auditFindings[lastFeedback.finding]}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[var(--foreground)] truncate">
                            {lastFeedback.name}
                          </p>
                          {lastFeedback.crossLocationWarning && (
                            <p className="text-xs text-[var(--status-warn)] font-medium">
                              {lastFeedback.crossLocationWarning}
                            </p>
                          )}
                        </div>
                      </div>
                      {lastFeedback.crossLocationWarning &&
                        lastFeedback.finding !== 'misplaced' && (
                          <button
                            type="button"
                            onClick={() => void submitVerification(lastFeedback.code, 'misplaced')}
                            className="min-h-[38px] px-3 rounded-lg border border-[var(--status-warn)]/40 bg-[var(--surface)] text-xs font-semibold text-[var(--status-warn)] cursor-pointer shrink-0"
                          >
                            {isRtl ? 'تحديث كـ منقول' : 'Mark Misplaced'}
                          </button>
                        )}
                    </motion.div>
                  )}

                  {/* Quick tap unscanned samples from current scope */}
                  {scanScope.level !== 'warehouses' &&
                    scopedAssets.some((a) => !entriesByCode.has(a.id.toUpperCase())) && (
                      <div className="pt-2 border-t border-[var(--border)]">
                        <p className="text-[11px] text-[var(--muted)] mb-2">
                          <Sparkles className="w-3 h-3 inline me-1 text-[var(--primary)]" />
                          {isRtl ? 'مسح سريع لأصول هذا النطاق:' : 'Quick scan codes in this scope:'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {scopedAssets
                            .filter((a) => !entriesByCode.has(a.id.toUpperCase()))
                            .slice(0, 5)
                            .map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => void submitVerification(a.id, 'matched')}
                                className="min-h-[36px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] text-xs font-mono text-[var(--foreground)] cursor-pointer"
                              >
                                {a.id}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* Expected Assets or Supplies Interactive Checklist */}
              {scanScope.level !== 'warehouses' ? (
                <div className="fluent-card overflow-hidden">
                  <div className="p-3.5 sm:p-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1 p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg overflow-x-auto">
                      {(
                        [
                          ['uncounted', isRtl ? 'المتبقية' : 'Remaining'],
                          ['all', t.common.all],
                          ['counted', isRtl ? 'تم جردها' : 'Counted'],
                          ['variances', isRtl ? 'الفروقات' : 'Variances'],
                        ] as const
                      ).map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setChecklistTab(k)}
                          className={cn(
                            'min-h-[38px] px-3 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                            checklistTab === k
                              ? 'bg-[var(--surface)] text-[var(--primary)] font-semibold shadow-[var(--shadow-2)]'
                              : 'text-[var(--muted)] hover:text-[var(--foreground)]',
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[var(--muted)]">
                      {formatNumber(filteredChecklistAssets.length, lang)} {isRtl ? 'أصل' : 'items'}
                    </span>
                  </div>

                  {filteredChecklistAssets.length === 0 ? (
                    <EmptyState
                      title={
                        checklistTab === 'uncounted' && scopedAssets.length > 0
                          ? isRtl
                            ? 'ممتاز — تم جرد جميع أصول هذا النطاق بالكامل!'
                            : 'All assets in this scope have been verified!'
                          : t.common.noResults
                      }
                      actionLabel={
                        checklistTab !== 'all' ? (isRtl ? 'عرض الكل' : 'Show All') : undefined
                      }
                      onAction={checklistTab !== 'all' ? () => setChecklistTab('all') : undefined}
                    />
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {filteredChecklistAssets.map((asset) => {
                        const entry = entriesByCode.get(asset.id.toUpperCase());
                        const isExpanded = expandedRowCode === asset.id;

                        return (
                          <div key={asset.id} className="p-3.5 sm:p-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => openCrudPage('asset', 'view', asset.id)}
                                    className="font-mono font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                                  >
                                    {asset.id}
                                  </button>
                                  <span aria-hidden="true" className="text-[var(--muted)]">
                                    ·
                                  </span>
                                  <span className="font-mono text-[var(--muted)]">
                                    {asset.serialNumber}
                                  </span>
                                  {entry && (
                                    <>
                                      <span aria-hidden="true" className="text-[var(--muted)]">
                                        ·
                                      </span>
                                      <span
                                        className={cn(
                                          'font-semibold',
                                          findingTextClass[entry.finding],
                                        )}
                                      >
                                        {t.auditFindings[entry.finding]}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <h4 className="text-sm font-semibold text-[var(--foreground)]">
                                  {localize(asset.name, lang)}
                                </h4>
                                <p className="text-xs text-[var(--muted)]">
                                  <MapPin className="w-3 h-3 inline me-1" />
                                  {localize(asset.building, lang)} ·{' '}
                                  {isRtl ? `ط${asset.floor}` : `F${asset.floor}`} · {asset.room}
                                  {asset.custodianName
                                    ? ` · ${localize(asset.custodianName, lang)}`
                                    : ''}
                                </p>
                              </div>

                              {/* Touch-Friendly Action Buttons (>= 44px) */}
                              {selectedCampaign.status === 'in_progress' && can('audit:count') && (
                                <div className="flex items-center gap-2 shrink-0">
                                  {!entry ? (
                                    <button
                                      type="button"
                                      onClick={() => void submitVerification(asset.id, 'matched')}
                                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[var(--primary-soft)] hover:brightness-95 text-[var(--primary)] border border-[var(--primary)]/25 text-xs font-semibold cursor-pointer"
                                    >
                                      <Check className="w-4 h-4" />
                                      <span>{isRtl ? 'مطابق' : 'Match'}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void removeAnnualItem(selectedCampaign.id, entry.id)
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--muted)] cursor-pointer"
                                    >
                                      <Undo2 className="w-4 h-4" />
                                      <span>{isRtl ? 'تراجع' : 'Undo'}</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setExpandedRowCode(isExpanded ? null : asset.id)}
                                    aria-expanded={isExpanded}
                                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--foreground)] cursor-pointer"
                                  >
                                    {isExpanded ? <X className="w-4 h-4" /> : '···'}
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Expanded Exception Options */}
                            {isExpanded && selectedCampaign.status === 'in_progress' && (
                              <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void submitVerification(asset.id, 'misplaced')}
                                  className="min-h-[40px] px-3 rounded-lg border border-[var(--status-warn)]/40 text-xs font-semibold text-[var(--status-warn)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  {t.auditFindings.misplaced}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void submitVerification(asset.id, 'damaged')}
                                  className="min-h-[40px] px-3 rounded-lg border border-[var(--status-err)]/40 text-xs font-semibold text-[var(--status-err)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  {t.auditFindings.damaged}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void submitVerification(asset.id, 'missing')}
                                  className="min-h-[40px] px-3 rounded-lg border border-[var(--status-err)]/40 text-xs font-semibold text-[var(--status-err)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5 inline me-1" />
                                  {t.auditFindings.missing}
                                </button>
                                <span className="text-[11px] text-[var(--muted)] ms-auto font-mono">
                                  {entry ? formatDateTime(entry.timestamp, lang) : ''}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Warehouse Supplies Quick Count List */
                <div className="fluent-card overflow-hidden">
                  <div className="p-3.5 sm:p-4 border-b border-[var(--border)] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-[var(--primary)]" />
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">
                        {isRtl ? 'أصناف المستودع' : 'Warehouse Supplies'}
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
                      {formatNumber(
                        state.supplies.filter((item) => {
                          const q = scanInput.trim().toLowerCase();
                          if (!q) return true;
                          return `${item.sku} ${item.name.en} ${item.name.ar}`
                            .toLowerCase()
                            .includes(q);
                        }).length,
                        lang,
                      )}{' '}
                      {isRtl ? 'صنف' : 'SKUs'}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {state.supplies
                      .filter((item) => {
                        const q = scanInput.trim().toLowerCase();
                        if (!q) return true;
                        return `${item.sku} ${item.name.en} ${item.name.ar}`
                          .toLowerCase()
                          .includes(q);
                      })
                      .map((item) => {
                        const whId = scanScope.warehouseId || selectedWarehouseId;
                        const sysQty = item.stockByWarehouse[whId] ?? 0;
                        const entry = entriesByCode.get(item.sku.toUpperCase());
                        return (
                          <div
                            key={item.id}
                            className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-semibold text-[var(--primary)]">
                                  {item.sku}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[var(--muted)] tabular-nums">
                                  {isRtl ? 'رصيد النظام:' : 'System:'} {formatNumber(sysQty, lang)}
                                </span>
                                {entry && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={cn(
                                        'font-semibold',
                                        findingTextClass[entry.finding],
                                      )}
                                    >
                                      {t.auditFindings[entry.finding]}
                                      {entry.countedQty !== undefined
                                        ? ` (${entry.countedQty})`
                                        : ''}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h4 className="text-sm font-semibold text-[var(--foreground)]">
                                {localize(item.name, lang)}
                              </h4>
                            </div>
                            {selectedCampaign.status === 'in_progress' && can('audit:count') && (
                              <div className="flex items-center gap-2 shrink-0">
                                {!entry ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void submitVerification(item.sku, 'matched', sysQty)
                                    }
                                    className="min-h-[44px] px-3.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/25 text-xs font-semibold cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5 inline me-1" />
                                    {isRtl ? `مطابق (${sysQty})` : `Match (${sysQty})`}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void removeAnnualItem(selectedCampaign.id, entry.id)
                                    }
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--muted)] cursor-pointer"
                                  >
                                    <Undo2 className="w-4 h-4" />
                                    <span>{isRtl ? 'تراجع' : 'Undo'}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
