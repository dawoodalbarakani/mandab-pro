'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { BulkAssetRow, useMandab } from './MandabContext';
import {
  Asset,
  AssetCategory,
  AssetCondition,
  AssetStatus,
  MaintenanceStatus,
  MaintenanceType,
} from '@mandab/domain/legacy';
import {
  downloadCsv,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  getDaysUntil,
  localize,
} from '@mandab/domain/legacy';
import {
  BulkLabelSheetModal,
  LinearBarcode,
  PrintableLabelModal,
  QrCodeGraphic,
} from './BarcodeQr';
import BatchAssetQrLabelModal from './BatchAssetQrLabelModal';
import { DataTableToolbar, EmptyState, SkeletonTable, getDensityClasses } from './ui/primitives';
import {
  FluentMessageBar,
  FluentPageHeader,
  ViewLayoutToggle,
  fluentBtnPrimary,
  fluentBtnSecondary,
  fluentBtnSubtleAccent,
} from './ui/CrudPageLayout';

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseAssetCsv(rawText: string): BulkAssetRow[] {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idxOf = (...names: string[]) => headers.findIndex((h) => names.includes(h));

  const iNameEn = idxOf('nameen', 'name', 'assetname', 'assetnameen');
  const iNameAr = idxOf('namear', 'assetnamear');
  const iCat = idxOf('category', 'cat');
  const iMfg = idxOf('manufacturer', 'make', 'mfg');
  const iModel = idxOf('model');
  const iSerial = idxOf('serialnumber', 'serial', 'sn');
  const iAcqDate = idxOf('acquisitiondate', 'purchasedate');
  const iCost = idxOf('acquisitioncost', 'cost', 'price');
  const iWarranty = idxOf('warrantyuntil', 'warranty');
  const iCond = idxOf('condition');
  const iDept = idxOf('departmentcode', 'department', 'dept', 'deptcode');
  const iBld = idxOf('building');
  const iFloor = idxOf('floor');
  const iRoom = idxOf('room', 'location');
  const iNotes = idxOf('notes', 'note');

  const rows: BulkAssetRow[] = [];
  for (let i = 1; i < lines.length && rows.length < 200; i++) {
    const cols = splitCsvLine(lines[i]);
    const nameEn = iNameEn >= 0 ? (cols[iNameEn] ?? '') : (cols[0] ?? '');
    const serialNumber = iSerial >= 0 ? (cols[iSerial] ?? '') : (cols[3] ?? '');
    if (!nameEn || !serialNumber) continue;
    rows.push({
      nameEn,
      nameAr: iNameAr >= 0 ? cols[iNameAr] || undefined : undefined,
      category: iCat >= 0 ? cols[iCat] || undefined : undefined,
      manufacturer: iMfg >= 0 ? cols[iMfg] || undefined : undefined,
      model: iModel >= 0 ? cols[iModel] || undefined : undefined,
      serialNumber,
      acquisitionDate: iAcqDate >= 0 ? cols[iAcqDate] || undefined : undefined,
      acquisitionCost: iCost >= 0 ? Number(cols[iCost]) || 0 : 0,
      warrantyUntil: iWarranty >= 0 ? cols[iWarranty] || undefined : undefined,
      condition: iCond >= 0 ? cols[iCond] || undefined : undefined,
      departmentCode: iDept >= 0 ? cols[iDept] || undefined : undefined,
      building: iBld >= 0 ? cols[iBld] || undefined : undefined,
      floor: iFloor >= 0 ? cols[iFloor] || undefined : undefined,
      room: iRoom >= 0 ? cols[iRoom] || undefined : undefined,
      notes: iNotes >= 0 ? cols[iNotes] || undefined : undefined,
    });
  }
  return rows;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const maintStatusStyle: Record<MaintenanceStatus, string> = {
  scheduled: 'text-sky-700',
  in_progress: 'text-amber-700',
  completed: 'text-emerald-700',
  overdue: 'text-red-700',
};

interface AssetFormState {
  category: AssetCategory;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  acquisitionDate: string;
  acquisitionCost: string;
  warrantyUntil: string;
  condition: AssetCondition;
  buildingId: string;
  floorId: string;
  departmentId: string;
  locationId: string;
  buildingEn: string;
  buildingAr: string;
  floor: string;
  room: string;
  notes: string;
}

const emptyForm = (defaultDeptId: string): AssetFormState => ({
  category: 'medical',
  nameEn: '',
  nameAr: '',
  descEn: '',
  descAr: '',
  manufacturer: '',
  model: '',
  serialNumber: '',
  acquisitionDate: new Date().toISOString().slice(0, 10),
  acquisitionCost: '0',
  warrantyUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000 * 3).toISOString().slice(0, 10),
  condition: 'excellent',
  buildingId: '',
  floorId: '',
  departmentId: defaultDeptId,
  locationId: '',
  buildingEn: 'Tower A',
  buildingAr: 'البرج أ',
  floor: '1',
  room: '',
  notes: '',
});

const statusColor: Record<AssetStatus, string> = {
  active: 'text-emerald-700',
  in_maintenance: 'text-amber-700',
  retired: 'text-slate-500',
  deactivated: 'text-red-700',
};

export default function AssetsView() {
  const {
    state,
    t,
    lang,
    can,
    createAsset,
    updateAsset,
    bulkImportAssets,
    uploadAssetDocument,
    deleteAssetDocument,
    createMaintenanceOrder,
    updateMaintenanceStatus,
    consumeMaintenancePart,
    focusedAssetId,
    setFocusedAssetId,
    setScannerOpen,
    setLabelStudioOpen,
    setLabelStudioAssetId,
    setActiveNav,
    hydrated,
    tableDensity,
    setTableDensity,
    savedViews,
    saveTableView,
    deleteTableView,
    openCrudPage,
    viewLayout,
    setViewLayout,
  } = useMandab();
  const assetDc = getDensityClasses(tableDensity);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AssetStatus>('all');
  const [warrantyFilter, setWarrantyFilter] = useState<'all' | 'expiring_60' | 'expired'>('all');

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [labelAsset, setLabelAsset] = useState<Asset | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [bulkSheetOpen, setBulkSheetOpen] = useState(false);
  const [batchQrModalOpen, setBatchQrModalOpen] = useState(false);
  const [rosterReportOpen, setRosterReportOpen] = useState(false);

  // CSV bulk import state
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importSummary, setImportSummary] = useState<{ imported: number; skipped: number } | null>(
    null,
  );
  const [importing, setImporting] = useState(false);
  const csvFileRef = useRef<HTMLInputElement | null>(null);

  // Document upload state (inside drawer)
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const docFileRef = useRef<HTMLInputElement | null>(null);

  // Maintenance order inline form (inside drawer)
  const [maintFormOpen, setMaintFormOpen] = useState(false);
  const [maintType, setMaintType] = useState<MaintenanceType>('preventive');
  const [maintTitleEn, setMaintTitleEn] = useState('');
  const [maintTitleAr, setMaintTitleAr] = useState('');
  const [maintDate, setMaintDate] = useState(() =>
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [maintCost, setMaintCost] = useState('0');
  const [maintNotes, setMaintNotes] = useState('');

  // Spare parts inline form per maintenance work order
  const [partOrderId, setPartOrderId] = useState<string | null>(null);
  const [partItemId, setPartItemId] = useState<string>(
    () =>
      state.supplies.find((s) => s.category === 'biomedical_parts')?.id ??
      state.supplies[0]?.id ??
      '',
  );
  const [partWhId, setPartWhId] = useState<string>(() => state.warehouses[0]?.id ?? '');
  const [partQty, setPartQty] = useState('1');
  const [partNotes, setPartNotes] = useState('');
  const [partBusy, setPartBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [form, setForm] = useState<AssetFormState>(() =>
    emptyForm(state.departments[0]?.id ?? 'dept-icu'),
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (focusedAssetId) {
      setSelectedAssetId(focusedAssetId);
      setFocusedAssetId(null);
    }
  }, [focusedAssetId, setFocusedAssetId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.assets.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (buildingFilter !== 'all') {
        const bld = state.buildings.find((b) => b.id === buildingFilter);
        const dept = state.departments.find((d) => d.id === a.departmentId);
        const loc = a.locationId ? state.locations.find((l) => l.id === a.locationId) : undefined;
        const matchesBld =
          loc?.buildingId === buildingFilter ||
          dept?.buildingId === buildingFilter ||
          (bld && a.building.en.toLowerCase() === bld.name.en.toLowerCase());
        if (!matchesBld) return false;
      }
      if (floorFilter !== 'all') {
        const flr = state.floors.find((f) => f.id === floorFilter);
        const dept = state.departments.find((d) => d.id === a.departmentId);
        const loc = a.locationId ? state.locations.find((l) => l.id === a.locationId) : undefined;
        const matchesFlr =
          loc?.floorId === floorFilter ||
          dept?.floorId === floorFilter ||
          (flr && a.floor.toUpperCase() === flr.code.toUpperCase());
        if (!matchesFlr) return false;
      }
      if (deptFilter !== 'all' && a.departmentId !== deptFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (warrantyFilter !== 'all') {
        if (a.status === 'deactivated') return false;
        const wDays = getDaysUntil(a.warrantyUntil);
        if (warrantyFilter === 'expired' && (wDays === null || wDays > 0)) return false;
        if (warrantyFilter === 'expiring_60' && (wDays === null || wDays > 60)) return false;
      }
      if (!q) return true;
      const dept = state.departments.find((d) => d.id === a.departmentId);
      const loc = a.locationId ? state.locations.find((l) => l.id === a.locationId) : undefined;
      const haystack = [
        a.id,
        a.name.en,
        a.name.ar,
        a.manufacturer,
        a.model,
        a.serialNumber,
        a.room,
        loc?.code ?? '',
        loc?.name.en ?? '',
        loc?.name.ar ?? '',
        a.building.en,
        a.building.ar,
        dept?.name.en ?? '',
        dept?.name.ar ?? '',
        a.custodianName?.en ?? '',
        a.custodianName?.ar ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    state.assets,
    state.departments,
    state.buildings,
    state.floors,
    state.locations,
    query,
    categoryFilter,
    buildingFilter,
    floorFilter,
    deptFilter,
    statusFilter,
    warrantyFilter,
  ]);

  const filterFloors = useMemo(
    () =>
      buildingFilter === 'all' ? [] : state.floors.filter((f) => f.buildingId === buildingFilter),
    [state.floors, buildingFilter],
  );

  const formFloors = useMemo(
    () =>
      form.buildingId ? state.floors.filter((f) => f.buildingId === form.buildingId) : state.floors,
    [state.floors, form.buildingId],
  );

  const formDepartments = useMemo(() => {
    if (form.floorId) {
      const exact = state.departments.filter((d) => d.floorId === form.floorId);
      if (exact.length > 0) return exact;
    }
    if (form.buildingId) {
      const inBld = state.departments.filter((d) => d.buildingId === form.buildingId);
      if (inBld.length > 0) return inBld;
    }
    return state.departments;
  }, [state.departments, form.buildingId, form.floorId]);

  const formLocations = useMemo(() => {
    if (form.departmentId) {
      return state.locations.filter((l) => l.departmentId === form.departmentId);
    }
    if (form.floorId) {
      return state.locations.filter((l) => l.floorId === form.floorId);
    }
    return state.locations;
  }, [state.locations, form.departmentId, form.floorId]);

  const totalBookValue = useMemo(
    () =>
      filtered
        .filter((a) => a.status !== 'deactivated')
        .reduce((sum, a) => sum + a.acquisitionCost, 0),
    [filtered],
  );

  const selectedAsset = useMemo(
    () => state.assets.find((a) => a.id === selectedAssetId) ?? null,
    [state.assets, selectedAssetId],
  );

  const selectedCustodyHistory = useMemo(
    () => (selectedAsset ? state.custodyRecords.filter((c) => c.assetId === selectedAsset.id) : []),
    [state.custodyRecords, selectedAsset],
  );

  const selectedDocuments = useMemo(
    () => (selectedAsset ? state.assetDocuments.filter((d) => d.assetId === selectedAsset.id) : []),
    [state.assetDocuments, selectedAsset],
  );

  const selectedMaintenance = useMemo(
    () =>
      selectedAsset ? state.maintenanceOrders.filter((m) => m.assetId === selectedAsset.id) : [],
    [state.maintenanceOrders, selectedAsset],
  );

  const overdueMaintenanceCount = useMemo(
    () => state.maintenanceOrders.filter((m) => m.status === 'overdue').length,
    [state.maintenanceOrders],
  );

  const warrantyAlertStats = useMemo(() => {
    const active = state.assets.filter((a) => a.status !== 'deactivated');
    const expired = active.filter((a) => {
      const d = getDaysUntil(a.warrantyUntil);
      return d !== null && d <= 0;
    });
    const expiringSoon = active.filter((a) => {
      const d = getDaysUntil(a.warrantyUntil);
      return d !== null && d > 0 && d <= 60;
    });
    return {
      expiredCount: expired.length,
      expiringSoonCount: expiringSoon.length,
      totalAlerts: expired.length + expiringSoon.length,
    };
  }, [state.assets]);

  const parsedImportRows = useMemo(() => parseAssetCsv(importText), [importText]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((a) => checkedIds.includes(a.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const visible = new Set(filtered.map((a) => a.id));
      setCheckedIds((prev) => prev.filter((id) => !visible.has(id)));
    } else {
      const merged = new Set([...checkedIds, ...filtered.map((a) => a.id)]);
      setCheckedIds(Array.from(merged));
    }
  };

  const toggleRowCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const bulkLabelItems = useMemo(() => {
    const source =
      checkedIds.length > 0 ? state.assets.filter((a) => checkedIds.includes(a.id)) : filtered;
    return source.map((a) => ({
      code: a.id,
      titleEn: a.name.en,
      titleAr: a.name.ar,
      metaLine: `${a.manufacturer} ${a.model} · ${a.room}`,
    }));
  }, [checkedIds, state.assets, filtered]);

  const handleCsvFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportSummary(null);
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    downloadCsv(
      'mandab-assets-template.csv',
      [
        'nameEn',
        'nameAr',
        'category',
        'manufacturer',
        'model',
        'serialNumber',
        'departmentCode',
        'building',
        'floor',
        'room',
        'condition',
        'acquisitionCost',
        'acquisitionDate',
        'warrantyUntil',
        'notes',
      ],
      [
        [
          'Patient Vital Monitor',
          'جهاز مراقبة العلامات الحيوية',
          'medical',
          'Mindray',
          'BeneVision N15',
          'SN-DEMO-9001',
          'ICU',
          'Tower A',
          '3',
          'ICU-308',
          'excellent',
          '42000',
          '2026-01-15',
          '2029-01-15',
          'Imported from hospital register',
        ],
      ],
    );
  };

  const handleRunImport = async () => {
    if (parsedImportRows.length === 0) return;
    setImporting(true);
    const res = await bulkImportAssets(parsedImportRows);
    setImporting(false);
    if (res.ok) {
      setImportSummary({
        imported: res.importedCount ?? 0,
        skipped: res.skippedCount ?? 0,
      });
    }
  };

  const handleDocumentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedAsset) return;
    setUploadingDoc(true);
    await uploadAssetDocument(selectedAsset.id, file);
    setUploadingDoc(false);
  };

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !maintTitleEn.trim()) return;
    const res = await createMaintenanceOrder({
      assetId: selectedAsset.id,
      type: maintType,
      title: {
        en: maintTitleEn.trim(),
        ar: maintTitleAr.trim() || maintTitleEn.trim(),
      },
      scheduledDate: maintDate,
      cost: Math.max(0, Number(maintCost) || 0),
      notes: maintNotes.trim() || undefined,
    });
    if (res.ok) {
      setMaintFormOpen(false);
      setMaintTitleEn('');
      setMaintTitleAr('');
      setMaintCost('0');
      setMaintNotes('');
    }
  };

  const openPartDeductionForm = (orderId: string) => {
    const defaultSupply =
      state.supplies.find((s) => s.category === 'biomedical_parts') ?? state.supplies[0];
    let bestWh = state.warehouses[0]?.id ?? '';
    if (defaultSupply) {
      let maxQ = -1;
      for (const w of state.warehouses) {
        const q = defaultSupply.stockByWarehouse[w.id] ?? 0;
        if (q > maxQ) {
          maxQ = q;
          bestWh = w.id;
        }
      }
    }
    setPartOrderId(orderId);
    setPartItemId(defaultSupply?.id ?? '');
    setPartWhId(bestWh);
    setPartQty('1');
    setPartNotes('');
  };

  const handleConsumeSparePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partOrderId || !partItemId || !partWhId || partBusy) return;
    setPartBusy(true);
    try {
      const res = await consumeMaintenancePart({
        orderId: partOrderId,
        itemId: partItemId,
        warehouseId: partWhId,
        quantity: Math.max(1, Number(partQty) || 1),
        notes: partNotes.trim() || undefined,
      });
      if (res.ok) {
        setPartOrderId(null);
        setPartNotes('');
      }
    } finally {
      setPartBusy(false);
    }
  };

  const openEditModal = (asset: Asset) => {
    setEditingAsset(asset);
    const loc = asset.locationId
      ? state.locations.find((l) => l.id === asset.locationId)
      : undefined;
    const dept = state.departments.find((d) => d.id === asset.departmentId);
    const bldId =
      loc?.buildingId ??
      dept?.buildingId ??
      state.buildings.find((b) => b.name.en === asset.building.en)?.id ??
      '';
    const flrId =
      loc?.floorId ??
      dept?.floorId ??
      state.floors.find((f) => f.buildingId === bldId && f.code === asset.floor)?.id ??
      '';
    setForm({
      category: asset.category,
      nameEn: asset.name.en,
      nameAr: asset.name.ar,
      descEn: asset.description.en,
      descAr: asset.description.ar,
      manufacturer: asset.manufacturer,
      model: asset.model,
      serialNumber: asset.serialNumber,
      acquisitionDate: asset.acquisitionDate,
      acquisitionCost: String(asset.acquisitionCost),
      warrantyUntil: asset.warrantyUntil,
      condition: asset.condition,
      buildingId: bldId,
      floorId: flrId,
      departmentId: asset.departmentId,
      locationId: asset.locationId ?? '',
      buildingEn: asset.building.en,
      buildingAr: asset.building.ar,
      floor: asset.floor,
      room: asset.room,
      notes: asset.notes ?? '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedLoc = state.locations.find((l) => l.id === form.locationId);
    const resolvedRoom = form.room.trim() || selectedLoc?.code || '';
    if (!form.nameEn.trim() || !form.serialNumber.trim() || !resolvedRoom) {
      setFormError(
        lang === 'ar'
          ? 'يرجى تعبئة اسم الأصل والرقم التسلسلي وتحديد الموقع أو رقم الغرفة.'
          : 'Please fill asset name, serial number, and location/room.',
      );
      return;
    }
    setFormError(null);
    const selectedBld = state.buildings.find((b) => b.id === form.buildingId);
    const selectedFlr = state.floors.find((f) => f.id === form.floorId);
    const payload = {
      category: form.category,
      name: {
        en: form.nameEn.trim(),
        ar: form.nameAr.trim() || form.nameEn.trim(),
      },
      description: {
        en: form.descEn.trim(),
        ar: form.descAr.trim() || form.descEn.trim(),
      },
      manufacturer: form.manufacturer.trim() || '—',
      model: form.model.trim() || '—',
      serialNumber: form.serialNumber.trim(),
      acquisitionDate: form.acquisitionDate,
      acquisitionCost: Math.max(0, Number(form.acquisitionCost) || 0),
      warrantyUntil: form.warrantyUntil,
      condition: form.condition,
      departmentId: form.departmentId,
      locationId: form.locationId || undefined,
      building: {
        en: selectedBld?.name.en ?? (form.buildingEn.trim() || 'Tower A'),
        ar: selectedBld?.name.ar ?? (form.buildingAr.trim() || form.buildingEn.trim() || 'البرج أ'),
      },
      floor: selectedFlr?.code ?? (form.floor.trim() || '1'),
      room: resolvedRoom,
      lastMaintenanceDate: editingAsset?.lastMaintenanceDate ?? form.acquisitionDate,
      notes: form.notes.trim() || undefined,
    };

    const res = editingAsset
      ? await updateAsset(editingAsset.id, payload)
      : await createAsset(payload);
    if (res.ok) {
      setFormOpen(false);
    } else if (res.error) {
      setFormError(res.error);
    }
  };

  const handleExport = () => {
    const headers = [
      'Asset ID',
      'Category',
      'Name (EN)',
      'Name (AR)',
      'Manufacturer',
      'Model',
      'Serial',
      'Status',
      'Condition',
      'Department',
      'Room',
      'Custodian',
      'Cost (SAR)',
    ];
    const rows = filtered.map((a) => {
      const dept = state.departments.find((d) => d.id === a.departmentId);
      return [
        a.id,
        t.categories[a.category],
        a.name.en,
        a.name.ar,
        a.manufacturer,
        a.model,
        a.serialNumber,
        t.assetStatuses[a.status],
        t.conditions[a.condition],
        dept ? localize(dept.name, lang) : a.departmentId,
        `${localize(a.building, lang)} / F${a.floor} / ${a.room}`,
        a.custodianName ? localize(a.custodianName, lang) : t.assets.unassigned,
        a.acquisitionCost,
      ];
    });
    downloadCsv(`mandab-assets-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <FluentPageHeader
        title={t.assets.title}
        subtitle={t.assets.subtitle}
        actions={
          <>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className={fluentBtnSecondary}
            >
              <QrCode className="w-4 h-4 text-[var(--primary)]" />
              {t.common.scanLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setLabelStudioAssetId(null);
                setLabelStudioOpen(true);
              }}
              className={fluentBtnSecondary}
              title={
                lang === 'ar'
                  ? 'استوديو طباعة الباركود والملصقات الحرارية'
                  : 'Label Print Studio (Barcodes & QR)'
              }
            >
              <Printer className="w-4 h-4 text-[var(--primary)]" />
              <span>{lang === 'ar' ? 'استوديو الملصقات' : 'Label Studio'}</span>
            </button>
            <button
              type="button"
              onClick={() => setBatchQrModalOpen(true)}
              disabled={filtered.length === 0}
              className={fluentBtnSubtleAccent}
              title={
                lang === 'ar'
                  ? 'طباعة ملصقات QR المجمعة للأصول المفلترة'
                  : 'Print batch QR code labels for filtered assets'
              }
            >
              <QrCode className="w-4 h-4" />
              {checkedIds.length > 0
                ? lang === 'ar'
                  ? `طباعة ملصقات QR (${checkedIds.length})`
                  : `Batch QR Labels (${checkedIds.length})`
                : lang === 'ar'
                  ? `طباعة ملصقات QR (${filtered.length})`
                  : `Batch QR Labels (${filtered.length})`}
            </button>
            <button
              type="button"
              onClick={() => setRosterReportOpen(true)}
              disabled={filtered.length === 0}
              className={fluentBtnSecondary}
            >
              <ClipboardCheck className="w-4 h-4 text-[var(--primary)]" />
              {lang === 'ar' ? 'تقرير الأصول' : 'Roster Report'}
            </button>
            {can('asset:create') && (
              <button
                type="button"
                onClick={() => {
                  setImportSummary(null);
                  setImportOpen(true);
                }}
                className={fluentBtnSecondary}
              >
                <Upload className="w-4 h-4 text-[var(--muted)]" />
                {lang === 'ar' ? 'استيراد CSV' : 'Import CSV'}
              </button>
            )}
            {can('export:csv') && (
              <button type="button" onClick={handleExport} className={fluentBtnSecondary}>
                <Download className="w-4 h-4 text-[var(--muted)]" />
                {t.common.exportCsv}
              </button>
            )}
            {can('asset:create') && (
              <button
                type="button"
                onClick={() => openCrudPage('asset', 'create')}
                className={fluentBtnPrimary}
              >
                <Plus className="w-4 h-4" />
                {t.assets.addAsset}
              </button>
            )}
          </>
        }
      />

      {/* Overdue maintenance & Warranty expiry notices */}
      {(overdueMaintenanceCount > 0 || warrantyAlertStats.totalAlerts > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {overdueMaintenanceCount > 0 && (
            <FluentMessageBar
              intent="warning"
              icon={AlertTriangle}
              action={
                <button
                  type="button"
                  onClick={() => {
                    const firstOverdue = state.maintenanceOrders.find(
                      (m) => m.status === 'overdue',
                    );
                    if (firstOverdue) setSelectedAssetId(firstOverdue.assetId);
                  }}
                  className="font-semibold text-[var(--status-warn)] underline whitespace-nowrap cursor-pointer"
                >
                  {lang === 'ar' ? 'عرض الأصل' : 'Inspect'}
                </button>
              }
            >
              {lang === 'ar'
                ? `${overdueMaintenanceCount} أمر صيانة متأخر عن موعده المجدول.`
                : `${overdueMaintenanceCount} scheduled maintenance work order(s) overdue.`}
            </FluentMessageBar>
          )}
          {warrantyAlertStats.totalAlerts > 0 && (
            <FluentMessageBar
              intent="error"
              icon={ShieldAlert}
              action={
                <button
                  type="button"
                  onClick={() =>
                    setWarrantyFilter((prev) => (prev === 'expiring_60' ? 'all' : 'expiring_60'))
                  }
                  className="font-semibold text-[var(--status-err)] underline whitespace-nowrap cursor-pointer"
                >
                  {warrantyFilter === 'expiring_60'
                    ? lang === 'ar'
                      ? 'إظهار الكل'
                      : 'Show All'
                    : lang === 'ar'
                      ? 'تصفية الضمانات'
                      : 'Filter Alerts'}
                </button>
              }
            >
              {lang === 'ar'
                ? `تنبيهات الضمان: ${warrantyAlertStats.expiredCount} منتهٍ · ${warrantyAlertStats.expiringSoonCount} ينتهي خلال 60 يوماً.`
                : `Warranty alerts: ${warrantyAlertStats.expiredCount} expired · ${warrantyAlertStats.expiringSoonCount} expiring within 60 days.`}
            </FluentMessageBar>
          )}
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="fluent-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="fluent-input w-full min-h-[40px] sm:min-h-[36px] ps-9 pe-3 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | AssetCategory)}
            aria-label={t.common.category}
            className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
          >
            <option value="all">
              {t.common.category}: {t.common.all}
            </option>
            <option value="medical">{t.categories.medical}</option>
            <option value="non_medical">{t.categories.non_medical}</option>
            <option value="it_equipment">{t.categories.it_equipment}</option>
            <option value="furniture">{t.categories.furniture}</option>
          </select>

          <select
            value={buildingFilter}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              setFloorFilter('all');
            }}
            aria-label={t.common.building}
            className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
          >
            <option value="all">
              {t.common.building}: {t.common.all}
            </option>
            {state.buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {localize(b.name, lang)}
              </option>
            ))}
          </select>

          {filterFloors.length > 0 && (
            <select
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
              aria-label={t.common.floor}
              className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
            >
              <option value="all">
                {t.common.floor}: {t.common.all}
              </option>
              {filterFloors.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {localize(f.name, lang)}
                </option>
              ))}
            </select>
          )}

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label={t.common.department}
            className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
          >
            <option value="all">
              {t.common.department}: {t.common.all}
            </option>
            {state.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {localize(d.name, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AssetStatus)}
            aria-label={t.common.status}
            className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
          >
            <option value="all">
              {t.common.status}: {t.common.all}
            </option>
            <option value="active">{t.assetStatuses.active}</option>
            <option value="in_maintenance">{t.assetStatuses.in_maintenance}</option>
            <option value="retired">{t.assetStatuses.retired}</option>
            <option value="deactivated">{t.assetStatuses.deactivated}</option>
          </select>

          <select
            value={warrantyFilter}
            onChange={(e) => setWarrantyFilter(e.target.value as 'all' | 'expiring_60' | 'expired')}
            aria-label={t.assets.warrantyUntil}
            className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
          >
            <option value="all">
              {t.assets.warrantyUntil}: {t.common.all}
            </option>
            <option value="expiring_60">
              {lang === 'ar' ? 'ينتهي ≤ 60 يوم / منتهي' : 'Expiring ≤ 60d / Expired'}
            </option>
            <option value="expired">{lang === 'ar' ? 'الضمان منتهٍ' : 'Warranty Expired'}</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      {!hydrated ? (
        <SkeletonTable rows={8} cols={7} />
      ) : (
        <div className="fluent-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-[var(--border)] flex flex-col gap-3 text-xs text-[var(--muted)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {t.assets.showing}{' '}
                <strong className="font-mono text-[var(--foreground)]">{filtered.length}</strong>{' '}
                {t.assets.of}{' '}
                <strong className="font-mono text-[var(--foreground)]">
                  {state.assets.length}
                </strong>
              </span>
              <span>
                {t.assets.totalValue}:{' '}
                <strong className="font-mono text-[var(--foreground)] tabular-nums">
                  {formatCurrency(totalBookValue, lang)}
                </strong>
              </span>
            </div>
            <DataTableToolbar
              lang={lang}
              tableKey="assets_register"
              density={tableDensity}
              onDensityChange={setTableDensity}
              savedViews={savedViews}
              currentFilters={{
                query,
                category: categoryFilter,
                building: buildingFilter,
                dept: deptFilter,
                status: statusFilter,
                warranty: warrantyFilter,
              }}
              onApplyView={(v) => {
                setTableDensity(v.density);
                if (typeof v.filters.query === 'string') setQuery(v.filters.query);
                if (typeof v.filters.category === 'string')
                  setCategoryFilter(v.filters.category as 'all' | AssetCategory);
                if (typeof v.filters.building === 'string') setBuildingFilter(v.filters.building);
                if (typeof v.filters.dept === 'string') setDeptFilter(v.filters.dept);
                if (typeof v.filters.status === 'string')
                  setStatusFilter(v.filters.status as 'all' | AssetStatus);
                if (typeof v.filters.warranty === 'string')
                  setWarrantyFilter(v.filters.warranty as 'all' | 'expiring_60' | 'expired');
              }}
              onSaveView={saveTableView}
              onDeleteView={deleteTableView}
              rightSlot={
                <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              }
            />
          </div>

          {/* Selected Rows Quick-Action Banner */}
          {checkedIds.length > 0 && (
            <div className="px-5 py-2.5 bg-[var(--primary-soft)] border-b border-[var(--primary)]/20 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground)]">
              <span className="font-semibold">
                {lang === 'ar'
                  ? `تم تحديد ${checkedIds.length} أصل من الأصول المفلترة`
                  : `${checkedIds.length} asset(s) selected from filtered list`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBatchQrModalOpen(true)}
                  className={fluentBtnPrimary}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  {lang === 'ar'
                    ? `طباعة ملصقات QR للمحدد (${checkedIds.length})`
                    : `Print QR Labels (${checkedIds.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setCheckedIds([])}
                  className={fluentBtnSecondary}
                >
                  {lang === 'ar' ? 'إلغاء التحديد' : 'Clear selection'}
                </button>
              </div>
            </div>
          )}

          {viewLayout === 'grid' ? (
            <div className="p-3.5 sm:p-4 bg-[var(--background)]/40">
              {filtered.length === 0 ? (
                <EmptyState
                  title={t.common.noResults}
                  description={
                    lang === 'ar'
                      ? 'جرّب تعديل معايير البحث أو إعادة ضبط الفلاتر لعرض جميع الأصول.'
                      : 'Adjust your search terms or reset active filters to inspect all assets.'
                  }
                  actionLabel={t.common.resetFilters}
                  onAction={() => {
                    setQuery('');
                    setCategoryFilter('all');
                    setBuildingFilter('all');
                    setFloorFilter('all');
                    setDeptFilter('all');
                    setStatusFilter('all');
                    setWarrantyFilter('all');
                  }}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {filtered.map((asset) => {
                    const dept = state.departments.find((d) => d.id === asset.departmentId);
                    const isChecked = checkedIds.includes(asset.id);
                    const hasOverdueMaint = state.maintenanceOrders.some(
                      (m) => m.assetId === asset.id && m.status === 'overdue',
                    );
                    const warrantyDays = getDaysUntil(asset.warrantyUntil);
                    const warrantyWarning =
                      asset.status !== 'deactivated' && warrantyDays !== null && warrantyDays <= 60;
                    return (
                      <article
                        key={asset.id}
                        onClick={() => openCrudPage('asset', 'view', asset.id)}
                        className={`fluent-card p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all hover:border-[var(--primary)]/50 ${
                          isChecked ? 'ring-2 ring-[var(--primary)]/40 border-[var(--primary)]' : ''
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => toggleRowCheck(asset.id)}
                                aria-label={`Select ${asset.id}`}
                                className="w-4 h-4 rounded border-slate-300 text-[var(--primary)] cursor-pointer shrink-0"
                              />
                              <span className="font-mono text-xs font-semibold text-[var(--primary)] truncate">
                                {asset.id}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${statusColor[asset.status]}`}
                            >
                              {t.assetStatuses[asset.status]}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-sm font-semibold text-[var(--foreground)] leading-snug line-clamp-2">
                              {localize(asset.name, lang)}
                            </h3>
                            <p className="text-xs text-[var(--muted)] mt-0.5 truncate">
                              {t.categories[asset.category]} · {asset.manufacturer} ·{' '}
                              <span className="font-mono">{asset.serialNumber}</span>
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-[var(--border)] text-[11px]">
                            <div className="min-w-0">
                              <div className="text-[var(--muted)]">{t.common.location}</div>
                              <div className="font-medium text-[var(--foreground)] truncate">
                                {dept ? localize(dept.name, lang) : '—'} · {asset.room}
                              </div>
                            </div>
                            <div className="min-w-0 text-end">
                              <div className="text-[var(--muted)]">{t.assets.acquisitionCost}</div>
                              <div className="font-mono font-semibold text-[var(--foreground)] tabular-nums truncate">
                                {formatCurrency(asset.acquisitionCost, lang)}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-[var(--muted)]">{t.assets.custodian}</div>
                              <div className="font-medium text-[var(--foreground)] truncate">
                                {asset.custodianName
                                  ? localize(asset.custodianName, lang)
                                  : t.assets.unassigned}
                              </div>
                            </div>
                            <div className="min-w-0 text-end">
                              <div className="text-[var(--muted)]">{t.common.condition}</div>
                              <div className="font-medium text-[var(--foreground)] truncate">
                                {t.conditions[asset.condition]}
                              </div>
                            </div>
                          </div>

                          {(hasOverdueMaint || (warrantyWarning && warrantyDays !== null)) && (
                            <div className="flex flex-wrap gap-2 text-[11px] font-medium">
                              {hasOverdueMaint && (
                                <span className="text-red-700 dark:text-red-400">
                                  {lang === 'ar' ? 'صيانة متأخرة' : 'Maint. Overdue'}
                                </span>
                              )}
                              {warrantyWarning && warrantyDays !== null && (
                                <span
                                  className={
                                    warrantyDays <= 0
                                      ? 'text-red-700 dark:text-red-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }
                                >
                                  {warrantyDays <= 0
                                    ? lang === 'ar'
                                      ? 'ضمان منتهي'
                                      : 'Warranty Expired'
                                    : lang === 'ar'
                                      ? `ضمان ${warrantyDays}ي`
                                      : `Warranty ${warrantyDays}d`}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div
                          className="flex items-center justify-between gap-1 pt-2.5 border-t border-[var(--border)]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openCrudPage('asset', 'view', asset.id)}
                            className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded text-xs font-medium text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer flex-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'عرض' : 'View'}</span>
                          </button>
                          {can('asset:edit') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('asset', 'edit', asset.id)}
                              aria-label={t.common.edit}
                              title={t.common.edit}
                              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openCrudPage('asset', 'print', asset.id)}
                            aria-label={lang === 'ar' ? 'طباعة' : 'Print'}
                            title={lang === 'ar' ? 'طباعة' : 'Print'}
                            className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {can('asset:deactivate') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('asset', 'disable', asset.id)}
                              aria-label={
                                asset.status === 'deactivated'
                                  ? t.assets.reactivate
                                  : t.assets.deactivate
                              }
                              title={
                                asset.status === 'deactivated'
                                  ? t.assets.reactivate
                                  : t.assets.deactivate
                              }
                              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded text-[var(--muted)] hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                            >
                              {asset.status === 'deactivated' ? (
                                <RotateCcw className="w-4 h-4" />
                              ) : (
                                <Ban className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          {can('asset:deactivate') && (
                            <button
                              type="button"
                              onClick={() => openCrudPage('asset', 'delete', asset.id)}
                              aria-label={lang === 'ar' ? 'حذف' : 'Delete'}
                              title={lang === 'ar' ? 'حذف' : 'Delete'}
                              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded text-[var(--muted)] hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-3 py-3 text-center w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                        aria-label={lang === 'ar' ? 'تحديد الكل' : 'Select all'}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.assetId}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.specs}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.location}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.assets.custodian}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState
                          title={t.common.noResults}
                          description={
                            lang === 'ar'
                              ? 'جرّب تعديل معايير البحث أو إعادة ضبط الفلاتر لعرض جميع الأصول.'
                              : 'Adjust your search terms or reset active filters to inspect all assets.'
                          }
                          actionLabel={t.common.resetFilters}
                          onAction={() => {
                            setQuery('');
                            setCategoryFilter('all');
                            setBuildingFilter('all');
                            setFloorFilter('all');
                            setDeptFilter('all');
                            setStatusFilter('all');
                            setWarrantyFilter('all');
                          }}
                        />
                      </td>
                    </tr>
                  ) : (
                    filtered.map((asset) => {
                      const dept = state.departments.find((d) => d.id === asset.departmentId);
                      const isChecked = checkedIds.includes(asset.id);
                      const hasOverdueMaint = state.maintenanceOrders.some(
                        (m) => m.assetId === asset.id && m.status === 'overdue',
                      );
                      const warrantyDays = getDaysUntil(asset.warrantyUntil);
                      const warrantyWarning =
                        asset.status !== 'deactivated' &&
                        warrantyDays !== null &&
                        warrantyDays <= 60;
                      return (
                        <tr
                          key={asset.id}
                          onClick={() => setSelectedAssetId(asset.id)}
                          className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${assetDc.row} ${
                            isChecked ? 'bg-teal-50/40' : ''
                          }`}
                        >
                          <td
                            className="px-3 py-2.5 text-center align-middle whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowCheck(asset.id)}
                              aria-label={`Select ${asset.id}`}
                              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                            <span className="font-mono text-xs font-medium text-teal-800 tabular-nums">
                              {asset.id}
                            </span>
                            <span className="text-[11px] text-slate-500 ms-1.5">
                              · {t.categories[asset.category]}
                              {hasOverdueMaint ? (
                                <span className="text-red-700 font-medium">
                                  {' '}
                                  · {lang === 'ar' ? 'صيانة متأخرة' : 'Maint. Overdue'}
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                            <div className="flex items-center gap-1.5 max-w-[340px] truncate">
                              <span className="font-medium text-slate-900 truncate">
                                {localize(asset.name, lang)}
                              </span>
                              <span className="text-xs text-slate-500 shrink-0">
                                · {asset.manufacturer} ·{' '}
                                <span className="font-mono">{asset.serialNumber}</span>
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                            <span className="text-slate-800">
                              {dept ? localize(dept.name, lang) : '—'}
                            </span>
                            <span className="text-xs text-slate-500 ms-1.5">
                              · {localize(asset.building, lang)} · F{asset.floor} · {asset.room}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                            <span
                              className={asset.custodianName ? 'text-slate-800' : 'text-slate-400'}
                            >
                              {asset.custodianName
                                ? localize(asset.custodianName, lang)
                                : t.assets.unassigned}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                            <span className={`text-xs font-medium ${statusColor[asset.status]}`}>
                              {t.assetStatuses[asset.status]}
                            </span>
                            <span className="text-[11px] text-slate-500 ms-1.5">
                              · {t.conditions[asset.condition]}
                            </span>
                            {warrantyWarning && warrantyDays !== null && (
                              <span
                                className={`text-[11px] font-medium ms-1.5 ${
                                  warrantyDays <= 0 ? 'text-red-700' : 'text-amber-700'
                                }`}
                              >
                                ·{' '}
                                {warrantyDays <= 0
                                  ? lang === 'ar'
                                    ? 'ضمان منتهي'
                                    : 'Warranty Expired'
                                  : lang === 'ar'
                                    ? `ضمان ${warrantyDays}ي`
                                    : `Warranty ${warrantyDays}d`}
                              </span>
                            )}
                          </td>
                          <td
                            className="px-4 py-2.5 text-end whitespace-nowrap align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openCrudPage('asset', 'print', asset.id)}
                                title={lang === 'ar' ? 'صفحة الطباعة' : 'Print Sheet'}
                                className="p-1.5 rounded text-slate-500 hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openCrudPage('asset', 'view', asset.id)}
                                title={lang === 'ar' ? 'عرض صفحة كاملة' : 'View Full Page'}
                                className="p-1.5 rounded text-slate-500 hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {can('asset:edit') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('asset', 'edit', asset.id)}
                                  title={t.common.edit}
                                  className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}
                              {can('asset:deactivate') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('asset', 'disable', asset.id)}
                                  title={
                                    asset.status === 'deactivated'
                                      ? t.assets.reactivate
                                      : t.assets.deactivate
                                  }
                                  className="p-1.5 rounded text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                                >
                                  {asset.status === 'deactivated' ? (
                                    <RotateCcw className="w-4 h-4" />
                                  ) : (
                                    <Ban className="w-4 h-4" />
                                  )}
                                </button>
                              )}
                              {can('asset:deactivate') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('asset', 'delete', asset.id)}
                                  title={lang === 'ar' ? 'حذف الأصل' : 'Delete Asset'}
                                  className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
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
      )}

      {/* Asset Detail Drawer */}
      {selectedAsset && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end"
          onClick={() => setSelectedAssetId(null)}
        >
          <aside
            className="w-full max-w-lg h-full bg-white border-s border-slate-200 shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            aria-label={t.assets.detailTitle}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium text-teal-800">{selectedAsset.id}</p>
                <h2 className="text-lg font-semibold text-slate-900 mt-0.5 leading-snug">
                  {localize(selectedAsset.name, lang)}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {t.categories[selectedAsset.category]} ·{' '}
                  <span className={statusColor[selectedAsset.status]}>
                    {t.assetStatuses[selectedAsset.status]}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssetId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* QR + Barcode block */}
              <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/70 flex flex-col sm:flex-row items-center gap-4">
                <QrCodeGraphic value={selectedAsset.id} size={96} />
                <div className="flex-1 min-w-0 w-full">
                  <LinearBarcode value={selectedAsset.id} height={34} />
                  <div className="flex gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setLabelStudioAssetId(selectedAsset.id);
                        setLabelStudioOpen(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-900 bg-white border border-teal-300 hover:bg-teal-50 rounded-md cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-teal-700" />
                      <span>
                        {lang === 'ar' ? 'استوديو الطباعة والباركود' : 'Thermal / A4 Studio'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabelAsset(selectedAsset)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                      title={t.common.printLabel}
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-500" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Shelf.nu Inspired Last Seen Presence Breadcrumb */}
              {selectedAsset.lastSeenAt && (
                <div className="p-2.5 rounded-lg border border-teal-200 bg-teal-50/70 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2 text-teal-900">
                    <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
                    <span>
                      {lang === 'ar' ? 'آخر رصد بالميدان:' : 'Last Seen Presence:'}{' '}
                      <strong>{formatDateTime(selectedAsset.lastSeenAt, lang)}</strong>
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-teal-800">
                    {typeof selectedAsset.lastSeenLocation === 'object' &&
                    selectedAsset.lastSeenLocation !== null
                      ? localize(selectedAsset.lastSeenLocation, lang)
                      : selectedAsset.lastSeenLocation ||
                        selectedAsset.room ||
                        selectedAsset.departmentId}
                  </span>
                </div>
              )}

              {/* Shelf.nu Inspired Composite Kit Bundle Components */}
              {selectedAsset.isKit &&
                selectedAsset.kitComponents &&
                selectedAsset.kitComponents.length > 0 && (
                  <div className="p-3 rounded-lg border border-purple-200 bg-purple-50/70 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-purple-900">
                      <span>
                        {lang === 'ar'
                          ? `مكونات الطاقم المركّب (${selectedAsset.kitComponents.length})`
                          : `Kit Components (${selectedAsset.kitComponents.length})`}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-800 font-semibold">
                        Composite Kit
                      </span>
                    </div>
                    <div className="divide-y divide-purple-200/80 text-xs">
                      {selectedAsset.kitComponents.map((c) => (
                        <div key={c.id} className="py-1.5 flex items-center justify-between">
                          <span className="font-medium text-slate-800">
                            {localize(c.name, lang)}
                          </span>
                          <span className="font-mono text-[11px] text-slate-600">
                            {c.serialNumber || c.model || 'Verified'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Description */}
              <p className="text-sm text-slate-600 leading-relaxed">
                {localize(selectedAsset.description, lang)}
              </p>

              {/* Specifications */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-t border-slate-200 pt-4">
                <div>
                  <dt className="text-slate-500">{t.assets.manufacturer}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {selectedAsset.manufacturer}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.model}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{selectedAsset.model}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.serialNumber}</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">
                    {selectedAsset.serialNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.common.condition}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {t.conditions[selectedAsset.condition]}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.acquisitionDate}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">
                    {formatDate(selectedAsset.acquisitionDate, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.acquisitionCost}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">
                    {formatCurrency(selectedAsset.acquisitionCost, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.warrantyUntil}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">
                    {formatDate(selectedAsset.warrantyUntil, lang)}
                    {(() => {
                      const d = getDaysUntil(selectedAsset.warrantyUntil);
                      if (d === null || d > 60) return null;
                      return (
                        <span
                          className={`ms-1.5 font-sans font-semibold ${d <= 0 ? 'text-red-700' : 'text-amber-700'}`}
                        >
                          {d <= 0
                            ? lang === 'ar'
                              ? '(منتهي)'
                              : '(Expired)'
                            : lang === 'ar'
                              ? `(${d} يوم)`
                              : `(${d}d left)`}
                        </span>
                      );
                    })()}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.custodian}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {selectedAsset.custodianName
                      ? localize(selectedAsset.custodianName, lang)
                      : t.assets.unassigned}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">{t.common.location}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {localize(selectedAsset.building, lang)} · {t.common.floor}{' '}
                    {selectedAsset.floor} ·{' '}
                    {localize(
                      state.departments.find((d) => d.id === selectedAsset.departmentId)?.name,
                      lang,
                    )}{' '}
                    · <span className="font-mono">{selectedAsset.room}</span>
                  </dd>
                </div>
                {selectedAsset.notes && (
                  <div className="col-span-2">
                    <dt className="text-slate-500">{t.common.notes}</dt>
                    <dd className="text-slate-700 mt-0.5">{selectedAsset.notes}</dd>
                  </div>
                )}
              </dl>

              {/* Custody History */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t.assets.custodyHistory}
                  </h3>
                  {can('custody:assign') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAssetId(null);
                        setActiveNav('custody');
                      }}
                      className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                    >
                      {t.assets.assignCustody}
                    </button>
                  )}
                </div>
                {selectedCustodyHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">{t.assets.noCustodyHistory}</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedCustodyHistory.map((rec) => (
                      <div key={rec.id} className="p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900">
                            {localize(rec.assigneeName, lang)}
                          </span>
                          <span
                            className={`font-medium ${
                              rec.status === 'overdue'
                                ? 'text-red-700'
                                : rec.status === 'pending_ack'
                                  ? 'text-amber-700'
                                  : rec.status === 'acknowledged'
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                            }`}
                          >
                            {t.custodyStatuses[rec.status]}
                          </span>
                        </div>
                        <p className="text-slate-500 mt-1 font-mono tabular-nums">
                          {rec.id} · {formatDate(rec.handoverDate, lang)}
                          {rec.returnDate ? ` → ${formatDate(rec.returnDate, lang)}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Maintenance Work Orders */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-teal-700" />
                    {lang === 'ar' ? 'الصيانة وأوامر العمل' : 'Maintenance & Work Orders'}
                  </h3>
                  {can('maintenance:manage') && (
                    <button
                      type="button"
                      onClick={() => setMaintFormOpen((v) => !v)}
                      className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                    >
                      {maintFormOpen
                        ? t.common.cancel
                        : lang === 'ar'
                          ? '+ جدولة أمر صيانة'
                          : '+ Schedule Order'}
                    </button>
                  )}
                </div>

                {maintFormOpen && (
                  <form
                    onSubmit={handleCreateMaintenance}
                    className="mb-3 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={maintType}
                        onChange={(e) => setMaintType(e.target.value as MaintenanceType)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                      >
                        <option value="preventive">
                          {lang === 'ar' ? 'صيانة وقائية' : 'Preventive'}
                        </option>
                        <option value="corrective">
                          {lang === 'ar' ? 'صيانة تصحيحية' : 'Corrective'}
                        </option>
                        <option value="calibration">
                          {lang === 'ar' ? 'معايرة' : 'Calibration'}
                        </option>
                      </select>
                      <input
                        type="date"
                        required
                        value={maintDate}
                        onChange={(e) => setMaintDate(e.target.value)}
                        className="px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <input
                      required
                      value={maintTitleEn}
                      onChange={(e) => setMaintTitleEn(e.target.value)}
                      placeholder={
                        lang === 'ar' ? 'عنوان أمر الصيانة (EN) *' : 'Work order title (EN) *'
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                    />
                    <input
                      dir="rtl"
                      value={maintTitleAr}
                      onChange={(e) => setMaintTitleAr(e.target.value)}
                      placeholder={lang === 'ar' ? 'العنوان بالعربية' : 'Arabic title (optional)'}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={0}
                        value={maintCost}
                        onChange={(e) => setMaintCost(e.target.value)}
                        placeholder={lang === 'ar' ? 'التكلفة (ر.س)' : 'Est. cost (SAR)'}
                        className="px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-md"
                      />
                      <input
                        value={maintNotes}
                        onChange={(e) => setMaintNotes(e.target.value)}
                        placeholder={t.common.notes}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                    </div>
                  </form>
                )}

                {selectedMaintenance.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {lang === 'ar'
                      ? 'لا توجد أوامر صيانة مسجلة لهذا الأصل.'
                      : 'No maintenance work orders logged for this asset.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedMaintenance.map((order) => {
                      const partsForOrder = state.maintenanceParts.filter(
                        (mp) => mp.orderId === order.id,
                      );
                      return (
                        <div key={order.id} className="p-3 text-xs space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-slate-900">
                                {localize(order.title, lang)}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5 tabular-nums">
                                {order.id} · {order.type} · {formatDate(order.scheduledDate, lang)}
                                {order.cost > 0 ? ` · ${formatCurrency(order.cost, lang)}` : ''}
                              </p>
                            </div>
                            <span
                              className={`font-medium shrink-0 ${maintStatusStyle[order.status]}`}
                            >
                              {order.status.replace('_', ' ')}
                            </span>
                          </div>

                          {/* Spare Parts Linked to Order */}
                          {partsForOrder.length > 0 && (
                            <div className="bg-slate-50 border border-slate-200 rounded p-2 space-y-1">
                              <p className="text-[11px] font-semibold text-slate-700">
                                {lang === 'ar' ? 'قطع الغيار المصروفة:' : 'Spare Parts Consumed:'}
                              </p>
                              {partsForOrder.map((mp) => {
                                const supply = state.supplies.find((s) => s.id === mp.itemId);
                                const wh = state.warehouses.find((w) => w.id === mp.warehouseId);
                                return (
                                  <div
                                    key={mp.id}
                                    className="flex items-center justify-between gap-2 text-[11px] text-slate-700"
                                  >
                                    <span className="truncate">
                                      {supply ? localize(supply.name, lang) : mp.itemId} ·{' '}
                                      <span className="font-mono text-slate-500">
                                        {wh?.code ?? mp.warehouseId} · {mp.deductedMovementId}
                                      </span>
                                    </span>
                                    <span className="font-mono font-semibold tabular-nums shrink-0 text-slate-900">
                                      ×{mp.quantity} ·{' '}
                                      {formatCurrency(mp.quantity * mp.unitCost, lang)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {order.status !== 'completed' && can('maintenance:manage') && (
                            <div className="space-y-2 pt-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {order.status !== 'in_progress' && (
                                  <button
                                    type="button"
                                    onClick={() => updateMaintenanceStatus(order.id, 'in_progress')}
                                    className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'بدء التنفيذ' : 'Start'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    partOrderId === order.id
                                      ? setPartOrderId(null)
                                      : openPartDeductionForm(order.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded cursor-pointer"
                                >
                                  <PackagePlus className="w-3 h-3" />
                                  {partOrderId === order.id
                                    ? t.common.cancel
                                    : lang === 'ar'
                                      ? 'صرف قطعة غيار'
                                      : 'Deduct Spare Part'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateMaintenanceStatus(order.id, 'completed')}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  {lang === 'ar' ? 'إكمال' : 'Complete'}
                                </button>
                              </div>

                              {partOrderId === order.id && (
                                <form
                                  onSubmit={handleConsumeSparePart}
                                  className="p-2.5 bg-teal-50/50 border border-teal-200 rounded-lg space-y-2"
                                >
                                  <p className="text-[11px] font-semibold text-teal-900">
                                    {lang === 'ar'
                                      ? 'خصم تلقائي من المستودع (FEFO) وإضافة التكلفة للأمر'
                                      : 'Auto-deduct from warehouse stock (FEFO) & append cost'}
                                  </p>
                                  <select
                                    value={partItemId}
                                    onChange={(e) => setPartItemId(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                                  >
                                    {state.supplies.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.sku} — {localize(s.name, lang)} (
                                        {formatCurrency(s.unitCost, lang)})
                                      </option>
                                    ))}
                                  </select>
                                  <div className="grid grid-cols-3 gap-2">
                                    <select
                                      value={partWhId}
                                      onChange={(e) => setPartWhId(e.target.value)}
                                      className="col-span-2 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                                    >
                                      {state.warehouses.map((w) => {
                                        const item = state.supplies.find(
                                          (s) => s.id === partItemId,
                                        );
                                        const avail = item?.stockByWarehouse[w.id] ?? 0;
                                        return (
                                          <option key={w.id} value={w.id}>
                                            {localize(w.name, lang)} ({avail})
                                          </option>
                                        );
                                      })}
                                    </select>
                                    <input
                                      type="number"
                                      min={1}
                                      max={500}
                                      required
                                      value={partQty}
                                      onChange={(e) => setPartQty(e.target.value)}
                                      className="px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <input
                                      value={partNotes}
                                      onChange={(e) => setPartNotes(e.target.value)}
                                      placeholder={
                                        lang === 'ar' ? 'ملاحظة فنية...' : 'Technician note...'
                                      }
                                      className="flex-1 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                                    />
                                    <button
                                      type="submit"
                                      disabled={partBusy}
                                      className="px-3 py-1.5 text-[11px] font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded cursor-pointer shrink-0"
                                    >
                                      {lang === 'ar' ? 'تأكيد الصرف' : 'Deduct Part'}
                                    </button>
                                  </div>
                                </form>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Supporting Documents */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-teal-700" />
                    {lang === 'ar' ? 'المستندات والمرفقات' : 'Supporting Documents'}
                  </h3>
                  {can('asset:edit') && (
                    <div>
                      <input
                        ref={docFileRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                        onChange={handleDocumentPick}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingDoc}
                        onClick={() => docFileRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingDoc
                          ? lang === 'ar'
                            ? 'جارٍ الرفع...'
                            : 'Uploading...'
                          : lang === 'ar'
                            ? 'رفع ملف'
                            : 'Upload File'}
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mb-2">
                  {lang === 'ar'
                    ? 'PDF / PNG / JPEG / WEBP / TXT · الحد الأقصى 2 ميجابايت'
                    : 'PDF, PNG, JPEG, WEBP, or TXT · Max 2 MB'}
                </p>
                {selectedDocuments.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {lang === 'ar'
                      ? 'لا توجد مستندات مرفقة بهذا الأصل.'
                      : 'No supporting documents attached yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">{doc.fileName}</p>
                          <p className="text-[11px] text-slate-500 font-mono mt-0.5 tabular-nums">
                            {formatBytes(doc.sizeBytes)} · {formatDate(doc.uploadedAt, lang)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={`/api/documents/${encodeURIComponent(doc.id)}`}
                            className="p-1.5 rounded text-slate-600 hover:text-teal-800 hover:bg-teal-50"
                            title={lang === 'ar' ? 'تنزيل' : 'Download'}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          {can('asset:edit') && (
                            <button
                              type="button"
                              onClick={() => deleteAssetDocument(doc.id)}
                              className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                              title={lang === 'ar' ? 'حذف' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              {can('asset:edit') ? (
                <button
                  type="button"
                  onClick={() => openEditModal(selectedAsset)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t.assets.editAsset}
                </button>
              ) : (
                <span className="text-xs text-slate-500">{t.common.readOnlyNotice}</span>
              )}
              <button
                type="button"
                onClick={() => setSelectedAssetId(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Create / Edit Asset Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingAsset ? `${t.assets.editAsset} · ${editingAsset.id}` : t.assets.addAsset}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {formError && (
                <p className="sm:col-span-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.assetNameEn} *
                </label>
                <input
                  required
                  value={form.nameEn}
                  onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.assetNameAr}
                </label>
                <input
                  dir="rtl"
                  value={form.nameAr}
                  onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.category}
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as AssetCategory })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                >
                  <option value="medical">{t.categories.medical}</option>
                  <option value="non_medical">{t.categories.non_medical}</option>
                  <option value="it_equipment">{t.categories.it_equipment}</option>
                  <option value="furniture">{t.categories.furniture}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.condition}
                </label>
                <select
                  value={form.condition}
                  onChange={(e) =>
                    setForm({ ...form, condition: e.target.value as AssetCondition })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                >
                  <option value="excellent">{t.conditions.excellent}</option>
                  <option value="good">{t.conditions.good}</option>
                  <option value="fair">{t.conditions.fair}</option>
                  <option value="poor">{t.conditions.poor}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.manufacturer}
                </label>
                <input
                  value={form.manufacturer}
                  onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.model}
                </label>
                <input
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.serialNumber} *
                </label>
                <input
                  required
                  value={form.serialNumber}
                  onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="sm:col-span-2 border border-slate-200 rounded-lg bg-slate-50/60 p-3.5 space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  {lang === 'ar'
                    ? 'التسلسل الهرمي للموقع (مبنى ← دور ← قسم ← موقع)'
                    : 'Facility Hierarchy (Building → Floor → Department → Location)'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.common.building}
                    </label>
                    <select
                      value={form.buildingId}
                      onChange={(e) => {
                        const nextBldId = e.target.value;
                        const bld = state.buildings.find((b) => b.id === nextBldId);
                        const nextFlr = nextBldId
                          ? state.floors.find((f) => f.buildingId === nextBldId)
                          : undefined;
                        const nextDept = nextFlr
                          ? state.departments.find((d) => d.floorId === nextFlr.id)
                          : nextBldId
                            ? state.departments.find((d) => d.buildingId === nextBldId)
                            : undefined;
                        setForm({
                          ...form,
                          buildingId: nextBldId,
                          floorId: nextFlr?.id ?? '',
                          departmentId: nextDept?.id ?? form.departmentId,
                          locationId: '',
                          buildingEn: bld?.name.en ?? form.buildingEn,
                          buildingAr: bld?.name.ar ?? form.buildingAr,
                          floor: nextFlr?.code ?? form.floor,
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    >
                      <option value="">
                        {lang === 'ar' ? 'اختر مبنى...' : 'Select building...'}
                      </option>
                      {state.buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {localize(b.name, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.common.floor}
                    </label>
                    <select
                      value={form.floorId}
                      onChange={(e) => {
                        const nextFlrId = e.target.value;
                        const flr = state.floors.find((f) => f.id === nextFlrId);
                        const nextDept = nextFlrId
                          ? state.departments.find((d) => d.floorId === nextFlrId)
                          : undefined;
                        setForm({
                          ...form,
                          floorId: nextFlrId,
                          departmentId: nextDept?.id ?? form.departmentId,
                          locationId: '',
                          floor: flr?.code ?? form.floor,
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    >
                      <option value="">{lang === 'ar' ? 'اختر دوراً...' : 'Select floor...'}</option>
                      {formFloors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.code} — {localize(f.name, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.common.department} *
                    </label>
                    <select
                      required
                      value={form.departmentId}
                      onChange={(e) => {
                        const nextDeptId = e.target.value;
                        const dept = state.departments.find((d) => d.id === nextDeptId);
                        setForm({
                          ...form,
                          departmentId: nextDeptId,
                          buildingId: dept?.buildingId ?? form.buildingId,
                          floorId: dept?.floorId ?? form.floorId,
                          locationId: '',
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    >
                      {formDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {localize(d.name, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'ar' ? 'الموقع المحدد' : 'Registered Location'}
                    </label>
                    <select
                      value={form.locationId}
                      onChange={(e) => {
                        const nextLocId = e.target.value;
                        const loc = state.locations.find((l) => l.id === nextLocId);
                        if (loc) {
                          const bld = state.buildings.find((b) => b.id === loc.buildingId);
                          const flr = state.floors.find((f) => f.id === loc.floorId);
                          setForm({
                            ...form,
                            locationId: loc.id,
                            buildingId: loc.buildingId,
                            floorId: loc.floorId,
                            departmentId: loc.departmentId,
                            buildingEn: bld?.name.en ?? form.buildingEn,
                            buildingAr: bld?.name.ar ?? form.buildingAr,
                            floor: flr?.code ?? form.floor,
                            room: loc.code,
                          });
                        } else {
                          setForm({ ...form, locationId: '' });
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    >
                      <option value="">
                        {lang === 'ar' ? 'إدخال غرفة مخصصة...' : 'Custom room entry...'}
                      </option>
                      {formLocations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.code} — {localize(l.name, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.common.room} *
                    </label>
                    <input
                      required
                      value={form.room}
                      onChange={(e) => setForm({ ...form, room: e.target.value })}
                      placeholder="ICU-304"
                      className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.acquisitionDate}
                </label>
                <input
                  type="date"
                  value={form.acquisitionDate}
                  onChange={(e) => setForm({ ...form, acquisitionDate: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.acquisitionCost}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.acquisitionCost}
                  onChange={(e) => setForm({ ...form, acquisitionCost: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.assets.descEn}
                </label>
                <textarea
                  rows={2}
                  value={form.descEn}
                  onChange={(e) => setForm({ ...form, descEn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.notes}
                </label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Label Modal */}
      {labelAsset && (
        <PrintableLabelModal
          open={Boolean(labelAsset)}
          onClose={() => setLabelAsset(null)}
          code={labelAsset.id}
          titleEn={labelAsset.name.en}
          titleAr={labelAsset.name.ar}
          metaLine={`${labelAsset.manufacturer} ${labelAsset.model} · ${labelAsset.room}`}
        />
      )}

      {/* Dedicated Batch QR Code Label Printing Modal */}
      <BatchAssetQrLabelModal
        open={batchQrModalOpen}
        onClose={() => setBatchQrModalOpen(false)}
        filteredAssets={filtered}
        selectedAssetIds={checkedIds}
        filterSummary={{
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          building: buildingFilter !== 'all' ? buildingFilter : undefined,
          department: deptFilter !== 'all' ? deptFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          query: query.trim() || undefined,
        }}
      />

      {/* Bulk Printable Label Sheet (Fallback) */}
      <BulkLabelSheetModal
        open={bulkSheetOpen}
        onClose={() => setBulkSheetOpen(false)}
        items={bulkLabelItems}
      />

      {/* CSV Bulk Import Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'استيراد الأصول عبر CSV' : 'CSV Bulk Import'}
        >
          <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {lang === 'ar' ? 'استيراد الأصول من ملف CSV' : 'Bulk Import Assets from CSV'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'ar'
                    ? 'حد أقصى 200 سجل في الدفعة. يتم تخطي الأرقام التسلسلية المكررة تلقائياً.'
                    : 'Up to 200 rows per batch. Duplicate serial numbers are skipped safely.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={csvFileRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFilePick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => csvFileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'اختيار ملف CSV' : 'Choose CSV File'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'تنزيل قالب جاهز' : 'Download Template'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'أو الصق محتوى CSV مباشرة:' : 'Or paste CSV text directly:'}
                </label>
                <textarea
                  rows={5}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setImportSummary(null);
                  }}
                  placeholder="nameEn,nameAr,category,manufacturer,model,serialNumber,departmentCode,room,condition,acquisitionCost"
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              {importSummary && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  {lang === 'ar'
                    ? `تم استيراد ${importSummary.imported} أصل بنجاح (تم تخطي ${importSummary.skipped}).`
                    : `Imported ${importSummary.imported} asset(s) successfully (${importSummary.skipped} skipped).`}
                </div>
              )}

              {parsedImportRows.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-700">
                    {lang === 'ar'
                      ? `معاينة (${parsedImportRows.length} صف صالح)`
                      : `Preview (${parsedImportRows.length} valid row(s))`}
                  </div>
                  <div className="max-h-40 overflow-y-auto overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="bg-white border-b border-slate-100 text-slate-500">
                          <th className="px-3 py-1.5 text-start whitespace-nowrap">Name</th>
                          <th className="px-3 py-1.5 text-start whitespace-nowrap">Serial</th>
                          <th className="px-3 py-1.5 text-start whitespace-nowrap">Dept</th>
                          <th className="px-3 py-1.5 text-start whitespace-nowrap">Room</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedImportRows.slice(0, 15).map((r, idx) => (
                          <tr key={`${r.serialNumber}-${idx}`}>
                            <td className="px-3 py-1.5 font-medium text-slate-800 whitespace-nowrap max-w-[200px] truncate">
                              {r.nameEn}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                              {r.serialNumber}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                              {r.departmentCode || '—'}
                            </td>
                            <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                              {r.room || 'General'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.close}
              </button>
              <button
                type="button"
                disabled={parsedImportRows.length === 0 || importing}
                onClick={handleRunImport}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {importing
                  ? lang === 'ar'
                    ? 'جارٍ الاستيراد...'
                    : 'Importing...'
                  : lang === 'ar'
                    ? `استيراد (${parsedImportRows.length})`
                    : `Import (${parsedImportRows.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Executive Asset Roster Report Modal */}
      {rosterReportOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between no-print">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ar'
                  ? 'معاينة تقرير جرد وقيمة الأصول التنفيذي'
                  : 'Executive Asset Roster & Valuation Report'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'طباعة التقرير' : 'Print Report'}
                </button>
                <button
                  type="button"
                  onClick={() => setRosterReportOpen(false)}
                  className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
              <div
                id="printable-asset-report"
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-slate-900"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="font-mono text-xs font-semibold text-teal-800 uppercase tracking-wider">
                      MANDAB PRO · HOSPITAL ASSET GOVERNANCE
                    </p>
                    <h3 className="text-xl font-semibold text-slate-900 mt-1">
                      {lang === 'ar'
                        ? 'تقرير سجل الأصول والقيمة الدفترية'
                        : 'Official Asset Roster & Valuation Report'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {lang === 'ar' ? 'تاريخ الإصدار:' : 'Generated:'}{' '}
                      <span className="font-mono">
                        {formatDateTime(new Date().toISOString(), lang)}
                      </span>
                    </p>
                  </div>
                  <div className="text-end text-xs">
                    <p className="font-medium text-slate-700">
                      {lang === 'ar' ? 'إجمالي القيمة الدفترية (المرشح)' : 'Filtered Book Value'}
                    </p>
                    <p className="text-xl font-semibold font-mono tabular-nums text-teal-800 mt-0.5">
                      {formatCurrency(totalBookValue, lang)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">
                      {lang === 'ar' ? 'عدد الأصول بالتقرير' : 'Reported Assets'}
                    </span>
                    <span className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                      {formatNumber(filtered.length, lang)}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">
                      {lang === 'ar' ? 'أصول عاملة' : 'Operational Active'}
                    </span>
                    <span className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
                      {formatNumber(filtered.filter((a) => a.status === 'active').length, lang)}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">
                      {lang === 'ar' ? 'تنبيهات الضمان (≤60ي)' : 'Warranty Alerts (≤60d)'}
                    </span>
                    <span className="text-lg font-semibold font-mono tabular-nums text-amber-700">
                      {formatNumber(warrantyAlertStats.totalAlerts, lang)}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">
                      {lang === 'ar' ? 'صيانة متأخرة' : 'Overdue Maintenance'}
                    </span>
                    <span className="text-lg font-semibold font-mono tabular-nums text-red-700">
                      {formatNumber(overdueMaintenanceCount, lang)}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-start border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                        <th className="px-3 py-2 text-start whitespace-nowrap">
                          {t.assets.assetId}
                        </th>
                        <th className="px-3 py-2 text-start whitespace-nowrap">
                          {t.assets.assetNameEn}
                        </th>
                        <th className="px-3 py-2 text-start whitespace-nowrap">
                          {t.common.department}
                        </th>
                        <th className="px-3 py-2 text-start whitespace-nowrap">
                          {t.assets.custodian}
                        </th>
                        <th className="px-3 py-2 text-start whitespace-nowrap">
                          {t.assets.warrantyUntil}
                        </th>
                        <th className="px-3 py-2 text-start whitespace-nowrap">
                          {t.common.status}
                        </th>
                        <th className="px-3 py-2 text-end whitespace-nowrap">
                          {t.assets.acquisitionCost}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((a) => {
                        const dept = state.departments.find((d) => d.id === a.departmentId);
                        const wDays = getDaysUntil(a.warrantyUntil);
                        return (
                          <tr key={a.id}>
                            <td className="px-3 py-2 font-mono font-medium text-teal-800 whitespace-nowrap align-middle">
                              {a.id}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap align-middle">
                              {localize(a.name, lang)}
                            </td>
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap align-middle">
                              {dept ? localize(dept.name, lang) : a.departmentId} · {a.room}
                            </td>
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap align-middle">
                              {a.custodianName
                                ? localize(a.custodianName, lang)
                                : t.assets.unassigned}
                            </td>
                            <td
                              className={`px-3 py-2 font-mono whitespace-nowrap align-middle ${
                                wDays !== null && wDays <= 0
                                  ? 'text-red-700 font-semibold'
                                  : wDays !== null && wDays <= 60
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-slate-600'
                              }`}
                            >
                              {a.warrantyUntil}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap align-middle">
                              {t.assetStatuses[a.status]}
                            </td>
                            <td className="px-3 py-2 text-end font-mono tabular-nums whitespace-nowrap align-middle">
                              {formatCurrency(a.acquisitionCost, lang)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-6 text-xs text-slate-600">
                  <div className="border-t border-slate-300 pt-2">
                    <p className="font-semibold text-slate-800">
                      {lang === 'ar'
                        ? 'مسؤول الأصول والهندسة الطبية'
                        : 'Asset & Biomedical Officer'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-4">
                      {lang === 'ar' ? 'التوقيع والتاريخ' : 'Signature & Date'}
                    </p>
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    <p className="font-semibold text-slate-800">
                      {lang === 'ar' ? 'المراجعة المالية والرقابة' : 'Finance & Internal Audit'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-4">
                      {lang === 'ar' ? 'التوقيع والتاريخ' : 'Signature & Date'}
                    </p>
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    <p className="font-semibold text-slate-800">
                      {lang === 'ar' ? 'اعتماد مدير المستشفى' : 'Hospital Director Approval'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-4">
                      {lang === 'ar' ? 'التوقيع والختم' : 'Signature & Official Stamp'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
