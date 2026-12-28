'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Layers,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useMandab } from './MandabContext';
import { ALL_PERMISSIONS, getRoleDefinition, ROLES } from '@mandab/domain/legacy';
import { LocationType, UserRole, Warehouse } from '@mandab/domain/legacy';
import { downloadCsv, formatDateTime, formatNumber, localize } from '@mandab/domain/legacy';
import {
  FluentPageHeader,
  FluentPivot,
  ViewLayoutToggle,
  fluentBtnPrimary,
  fluentBtnSecondary,
  fluentBtnSubtleAccent,
} from './ui/CrudPageLayout';

type AdminTab = 'locations' | 'departments' | 'warehouses' | 'users' | 'audit_log' | 'roles';

const LOCATION_TYPE_LABELS: Record<LocationType, { en: string; ar: string }> = {
  room: { en: 'Room', ar: 'غرفة' },
  bay: { en: 'Bay', ar: 'مقصورة / سرير' },
  zone: { en: 'Zone', ar: 'منطقة' },
  storage: { en: 'Storage', ar: 'مخزن' },
  office: { en: 'Office', ar: 'مكتب' },
};

export default function AdminView() {
  const {
    state,
    t,
    lang,
    can,
    addBuilding,
    addFloor,
    addLocation,
    assignAssetsToLocation,
    unassignAssetFromLocation,
    assignSupplyToLocation,
    removeSupplyFromLocation,
    addDepartment,
    addWarehouse,
    createUserAccount,
    toggleUserActive,
    downloadBackup,
    resetDemoData,
    setActiveNav,
    viewLayout,
    setViewLayout,
  } = useMandab();
  const [tab, setTab] = useState<AdminTab>('locations');
  const [logQuery, setLogQuery] = useState('');
  const [expandedBuildings, setExpandedBuildings] = useState<Record<string, boolean>>({});
  const [locQuery, setLocQuery] = useState('');

  // Room Assignment Modal state
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<'assets' | 'supplies'>('assets');
  const [assignBldId, setAssignBldId] = useState(state.buildings[0]?.id ?? '');
  const [assignFlrId, setAssignFlrId] = useState('');
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignLocId, setAssignLocId] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [assetFilterScope, setAssetFilterScope] = useState<'available' | 'all'>('available');
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [supItemId, setSupItemId] = useState(state.supplies[0]?.id ?? '');
  const [supQty, setSupQty] = useState('10');
  const [supPar, setSupPar] = useState('15');
  const [supMode, setSupMode] = useState<'set' | 'issue'>('set');
  const [supWhId, setSupWhId] = useState(state.warehouses[0]?.id ?? '');
  const [supNotes, setSupNotes] = useState('');

  // Building modal
  const [bldOpen, setBldOpen] = useState(false);
  const [bldCode, setBldCode] = useState('');
  const [bldNameEn, setBldNameEn] = useState('');
  const [bldNameAr, setBldNameAr] = useState('');

  // Floor modal
  const [flrOpen, setFlrOpen] = useState(false);
  const [flrBuildingId, setFlrBuildingId] = useState(state.buildings[0]?.id ?? '');
  const [flrCode, setFlrCode] = useState('');
  const [flrNameEn, setFlrNameEn] = useState('');
  const [flrNameAr, setFlrNameAr] = useState('');
  const [flrSortOrder, setFlrSortOrder] = useState('1');

  // Location modal
  const [locOpen, setLocOpen] = useState(false);
  const [locBuildingId, setLocBuildingId] = useState(state.buildings[0]?.id ?? '');
  const [locFloorId, setLocFloorId] = useState('');
  const [locDeptId, setLocDeptId] = useState('');
  const [locCode, setLocCode] = useState('');
  const [locNameEn, setLocNameEn] = useState('');
  const [locNameAr, setLocNameAr] = useState('');
  const [locType, setLocType] = useState<LocationType>('room');

  // User modal
  const [userOpen, setUserOpen] = useState(false);
  const [uUsername, setUUsername] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uNameEn, setUNameEn] = useState('');
  const [uNameAr, setUNameAr] = useState('');
  const [uRole, setURole] = useState<UserRole>('department_custodian');
  const [uDept, setUDept] = useState<string>(state.departments[0]?.id ?? '');
  const [uError, setUError] = useState<string | null>(null);

  // Department modal
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptCode, setDeptCode] = useState('');
  const [deptNameEn, setDeptNameEn] = useState('');
  const [deptNameAr, setDeptNameAr] = useState('');
  const [deptBuildingId, setDeptBuildingId] = useState(state.buildings[0]?.id ?? '');
  const [deptFloorId, setDeptFloorId] = useState('');
  const [deptBuildingEn, setDeptBuildingEn] = useState('Tower A');
  const [deptBuildingAr, setDeptBuildingAr] = useState('البرج أ');
  const [deptFloor, setDeptFloor] = useState('1');
  const [deptRooms, setDeptRooms] = useState('10');
  const [deptHeadEn, setDeptHeadEn] = useState('');

  // Warehouse modal
  const [whOpen, setWhOpen] = useState(false);
  const [whCode, setWhCode] = useState('');
  const [whNameEn, setWhNameEn] = useState('');
  const [whNameAr, setWhNameAr] = useState('');
  const [whBuildingEn, setWhBuildingEn] = useState('Logistics Center');
  const [whType, setWhType] = useState<Warehouse['type']>('consumables');
  const [whManagerEn, setWhManagerEn] = useState('');

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    if (!q) return state.auditLogs;
    return state.auditLogs.filter((entry) =>
      [
        entry.id,
        entry.action,
        entry.entityId,
        entry.actorName.en,
        entry.actorName.ar,
        entry.summary.en,
        entry.summary.ar,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [state.auditLogs, logQuery]);

  const deptFloors = useMemo(
    () => state.floors.filter((f) => f.buildingId === deptBuildingId),
    [state.floors, deptBuildingId],
  );

  const locFloors = useMemo(
    () => state.floors.filter((f) => f.buildingId === locBuildingId),
    [state.floors, locBuildingId],
  );

  const locDepts = useMemo(() => {
    if (locFloorId) {
      const exact = state.departments.filter((d) => d.floorId === locFloorId);
      if (exact.length > 0) return exact;
    }
    if (locBuildingId) {
      const inBld = state.departments.filter((d) => d.buildingId === locBuildingId);
      if (inBld.length > 0) return inBld;
    }
    return state.departments;
  }, [state.departments, locBuildingId, locFloorId]);

  const toggleBuildingExpand = (id: string) => {
    setExpandedBuildings((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const openAddFloorModal = (buildingId?: string) => {
    setFlrBuildingId(buildingId || state.buildings[0]?.id || '');
    setFlrCode('');
    setFlrNameEn('');
    setFlrNameAr('');
    setFlrSortOrder('1');
    setFlrOpen(true);
  };

  const openAddDeptModal = (buildingId?: string, floorId?: string) => {
    const bId = buildingId || state.buildings[0]?.id || '';
    const bld = state.buildings.find((b) => b.id === bId);
    const flrs = state.floors.filter((f) => f.buildingId === bId);
    const fId = floorId || flrs[0]?.id || '';
    const flr = flrs.find((f) => f.id === fId);
    setDeptBuildingId(bId);
    setDeptFloorId(fId);
    setDeptBuildingEn(bld?.name.en ?? 'Tower A');
    setDeptBuildingAr(bld?.name.ar ?? 'البرج أ');
    setDeptFloor(flr?.code ?? '1');
    setDeptCode('');
    setDeptNameEn('');
    setDeptNameAr('');
    setDeptHeadEn('');
    setDeptOpen(true);
  };

  const openAddLocationModal = (buildingId?: string, floorId?: string, deptId?: string) => {
    const bId = buildingId || state.buildings[0]?.id || '';
    const flrs = state.floors.filter((f) => f.buildingId === bId);
    const fId = floorId || flrs[0]?.id || '';
    const dMatch =
      deptId ||
      state.departments.find((d) => d.floorId === fId)?.id ||
      state.departments.find((d) => d.buildingId === bId)?.id ||
      state.departments[0]?.id ||
      '';
    setLocBuildingId(bId);
    setLocFloorId(fId);
    setLocDeptId(dMatch);
    setLocCode('');
    setLocNameEn('');
    setLocNameAr('');
    setLocType('room');
    setLocOpen(true);
  };

  const openRoomAssignmentModal = (opts?: {
    buildingId?: string;
    floorId?: string;
    departmentId?: string;
    locationId?: string;
    initialTab?: 'assets' | 'supplies';
  }) => {
    const explicitLoc = opts?.locationId
      ? state.locations.find((l) => l.id === opts.locationId)
      : undefined;
    const bId =
      explicitLoc?.buildingId ||
      opts?.buildingId ||
      state.locations[0]?.buildingId ||
      state.buildings[0]?.id ||
      '';
    const flrs = state.floors.filter((f) => f.buildingId === bId);
    const fId =
      explicitLoc?.floorId ||
      opts?.floorId ||
      state.departments.find((d) => d.id === opts?.departmentId)?.floorId ||
      flrs[0]?.id ||
      '';
    const dId =
      explicitLoc?.departmentId ||
      opts?.departmentId ||
      state.departments.find((d) => d.floorId === fId)?.id ||
      state.departments.find((d) => d.buildingId === bId)?.id ||
      state.departments[0]?.id ||
      '';
    const matchingLocs = state.locations.filter((l) => l.departmentId === dId);
    const lId = explicitLoc?.id || matchingLocs[0]?.id || '';

    setAssignBldId(bId);
    setAssignFlrId(fId);
    setAssignDeptId(dId);
    setAssignLocId(lId);
    setRoomModalTab(opts?.initialTab ?? 'assets');
    setAssetSearch('');
    setSelectedAssetIds([]);
    setSupItemId(state.supplies[0]?.id ?? '');
    setSupQty('10');
    setSupPar('15');
    setSupMode('set');
    setSupWhId(state.warehouses[0]?.id ?? '');
    setSupNotes('');
    setRoomModalOpen(true);
  };

  const handleAddBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bldCode.trim() || !bldNameEn.trim()) return;
    const res = await addBuilding({
      code: bldCode.trim().toUpperCase(),
      name: { en: bldNameEn.trim(), ar: bldNameAr.trim() || bldNameEn.trim() },
    });
    if (res.ok) {
      setBldOpen(false);
      setBldCode('');
      setBldNameEn('');
      setBldNameAr('');
    }
  };

  const handleAddFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flrBuildingId || !flrCode.trim() || !flrNameEn.trim()) return;
    const res = await addFloor({
      buildingId: flrBuildingId,
      code: flrCode.trim().toUpperCase(),
      name: { en: flrNameEn.trim(), ar: flrNameAr.trim() || flrNameEn.trim() },
      sortOrder: Math.floor(Number(flrSortOrder) || 0),
    });
    if (res.ok) {
      setFlrOpen(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locBuildingId || !locFloorId || !locDeptId || !locCode.trim() || !locNameEn.trim()) return;
    const res = await addLocation({
      buildingId: locBuildingId,
      floorId: locFloorId,
      departmentId: locDeptId,
      code: locCode.trim().toUpperCase(),
      name: { en: locNameEn.trim(), ar: locNameAr.trim() || locNameEn.trim() },
      type: locType,
    });
    if (res.ok) {
      setLocOpen(false);
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptCode.trim() || !deptNameEn.trim()) return;
    const selectedBld = state.buildings.find((b) => b.id === deptBuildingId);
    const selectedFlr = state.floors.find((f) => f.id === deptFloorId);
    const res = await addDepartment({
      code: deptCode.trim().toUpperCase(),
      name: { en: deptNameEn.trim(), ar: deptNameAr.trim() || deptNameEn.trim() },
      building: {
        en: selectedBld?.name.en ?? deptBuildingEn.trim(),
        ar: selectedBld?.name.ar ?? (deptBuildingAr.trim() || deptBuildingEn.trim()),
      },
      floor: selectedFlr?.code ?? (deptFloor.trim() || '1'),
      buildingId: deptBuildingId || undefined,
      floorId: deptFloorId || undefined,
      roomCount: Math.max(1, Number(deptRooms) || 1),
      headName: { en: deptHeadEn.trim() || '—', ar: deptHeadEn.trim() || '—' },
    });
    if (res.ok) {
      setDeptOpen(false);
      setDeptCode('');
      setDeptNameEn('');
      setDeptNameAr('');
      setDeptHeadEn('');
    }
  };

  const handleAddWh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whCode.trim() || !whNameEn.trim()) return;
    const res = await addWarehouse({
      code: whCode.trim().toUpperCase(),
      name: { en: whNameEn.trim(), ar: whNameAr.trim() || whNameEn.trim() },
      building: { en: whBuildingEn.trim(), ar: whBuildingEn.trim() },
      type: whType,
      managerName: { en: whManagerEn.trim() || '—', ar: whManagerEn.trim() || '—' },
    });
    if (res.ok) {
      setWhOpen(false);
      setWhCode('');
      setWhNameEn('');
      setWhNameAr('');
      setWhManagerEn('');
    }
  };

  const handleExportLogs = () => {
    downloadCsv(
      `mandab-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Log ID', 'Timestamp', 'Actor', 'Role', 'Action', 'Entity Type', 'Entity ID', 'Summary'],
      filteredLogs.map((entry) => [
        entry.id,
        entry.timestamp,
        localize(entry.actorName, lang),
        localize(getRoleDefinition(entry.actorRole).label, lang),
        entry.action,
        entry.entityType,
        entry.entityId,
        localize(entry.summary, lang),
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <FluentPageHeader
        title={t.admin.title}
        subtitle={t.admin.subtitle}
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className={fluentBtnSecondary}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {lang === 'ar' ? 'الإعدادات والتكوين' : 'Settings & Config'}
            </button>
            {can('admin:manage') && (
              <>
                <button type="button" onClick={downloadBackup} className={fluentBtnSubtleAccent}>
                  <Download className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'تنزيل نسخة احتياطية' : 'Download Backup'}
                </button>
                <button type="button" onClick={resetDemoData} className={fluentBtnSecondary}>
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.admin.resetData}
                </button>
              </>
            )}
          </>
        }
      />

      {/* Fluent 2 Pivot Tabs */}
      <FluentPivot
        ariaLabel={t.admin.title}
        value={tab}
        onChange={setTab}
        items={[
          { id: 'locations', label: lang === 'ar' ? 'هيكل المواقع' : 'Locations Hierarchy' },
          { id: 'departments', label: t.admin.tabDepartments },
          { id: 'warehouses', label: t.admin.tabWarehouses },
          { id: 'users', label: lang === 'ar' ? 'حسابات المستخدمين' : 'User Accounts' },
          { id: 'audit_log', label: t.admin.tabAuditLog },
          { id: 'roles', label: t.admin.tabRoles },
        ]}
      />

      {/* Tab: Locations Hierarchy (Building → Floor → Department → Location) */}
      {tab === 'locations' && (
        <div className="space-y-4">
          <div className="fluent-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  type="text"
                  value={locQuery}
                  onChange={(e) => setLocQuery(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'ابحث في المباني أو الأدوار أو الأقسام أو الغرف...'
                      : 'Filter buildings, floors, departments, rooms...'
                  }
                  className="fluent-input w-full min-h-[40px] sm:min-h-[36px] ps-9 pe-3 text-sm"
                />
              </div>
              <p className="text-xs text-[var(--muted)] font-mono tabular-nums whitespace-nowrap">
                {formatNumber(state.buildings.length, lang)} {lang === 'ar' ? 'مبنى' : 'Buildings'}{' '}
                · {formatNumber(state.floors.length, lang)} {lang === 'ar' ? 'دور' : 'Floors'} ·{' '}
                {formatNumber(state.departments.length, lang)} {lang === 'ar' ? 'قسم' : 'Depts'} ·{' '}
                {formatNumber(state.locations.length, lang)} {lang === 'ar' ? 'موقع' : 'Locations'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openRoomAssignmentModal()}
                className={fluentBtnSubtleAccent}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'تعيين أصول ومستلزمات الغرف' : 'Assign Assets & Stock'}
              </button>
              {can('admin:manage') && (
                <>
                  <button
                    type="button"
                    onClick={() => setBldOpen(true)}
                    className={fluentBtnSecondary}
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
                    {lang === 'ar' ? 'مبنى' : 'Building'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddFloorModal()}
                    className={fluentBtnSecondary}
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
                    {lang === 'ar' ? 'دور' : 'Floor'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddDeptModal()}
                    className={fluentBtnSecondary}
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
                    {lang === 'ar' ? 'قسم' : 'Department'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddLocationModal()}
                    className={fluentBtnPrimary}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {lang === 'ar' ? 'موقع' : 'Location'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {state.buildings
              .filter((bld) => {
                const q = locQuery.trim().toLowerCase();
                if (!q) return true;
                const bMatch = `${bld.code} ${bld.name.en} ${bld.name.ar}`
                  .toLowerCase()
                  .includes(q);
                const fMatch = state.floors
                  .filter((f) => f.buildingId === bld.id)
                  .some((f) => `${f.code} ${f.name.en} ${f.name.ar}`.toLowerCase().includes(q));
                const dMatch = state.departments
                  .filter((d) => d.buildingId === bld.id)
                  .some((d) => `${d.code} ${d.name.en} ${d.name.ar}`.toLowerCase().includes(q));
                const lMatch = state.locations
                  .filter((l) => l.buildingId === bld.id)
                  .some((l) =>
                    `${l.code} ${l.name.en} ${l.name.ar} ${l.type}`.toLowerCase().includes(q),
                  );
                return bMatch || fMatch || dMatch || lMatch;
              })
              .map((bld) => {
                const floors = state.floors
                  .filter((f) => f.buildingId === bld.id)
                  .sort((a, b) => a.sortOrder - b.sortOrder);
                const bldDepts = state.departments.filter((d) => d.buildingId === bld.id);
                const bldLocs = state.locations.filter((l) => l.buildingId === bld.id);
                const bldLocIds = new Set(bldLocs.map((l) => l.id));
                const bldDeptIds = new Set(bldDepts.map((d) => d.id));
                const bldAssetsCount = state.assets.filter(
                  (a) =>
                    a.status !== 'deactivated' &&
                    ((a.locationId && bldLocIds.has(a.locationId)) ||
                      bldDeptIds.has(a.departmentId)),
                ).length;
                const isExpanded = expandedBuildings[bld.id] ?? true;

                return (
                  <div key={bld.id} className="fluent-card overflow-hidden">
                    <div className="px-5 py-3.5 bg-[var(--surface-muted)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleBuildingExpand(bld.id)}
                        className="flex items-center gap-2.5 text-start cursor-pointer min-w-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
                        <span className="font-mono text-xs font-semibold text-teal-800">
                          {bld.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {localize(bld.name, lang)}
                        </span>
                      </button>
                      <div className="flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
                        <span>
                          {floors.length} {lang === 'ar' ? 'أدوار' : 'flr'} · {bldDepts.length}{' '}
                          {lang === 'ar' ? 'أقسام' : 'dept'} · {bldLocs.length}{' '}
                          {lang === 'ar' ? 'مواقع' : 'loc'} ·{' '}
                          <strong className="text-slate-800">{bldAssetsCount}</strong>{' '}
                          {lang === 'ar' ? 'أصول' : 'assets'}
                        </span>
                        {can('admin:manage') && (
                          <button
                            type="button"
                            onClick={() => openAddFloorModal(bld.id)}
                            className="font-sans font-medium text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            + {lang === 'ar' ? 'دور' : 'Floor'}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="divide-y divide-slate-100">
                        {floors.length === 0 ? (
                          <div className="px-6 py-5 text-xs text-slate-500">
                            {lang === 'ar'
                              ? 'لا توجد أدوار مضافة في هذا المبنى بعد.'
                              : 'No floors registered in this building yet.'}
                          </div>
                        ) : (
                          floors.map((flr) => {
                            const deptsOnFloor = state.departments.filter(
                              (d) => d.floorId === flr.id,
                            );
                            const unlinkedLocsOnFloor = state.locations.filter(
                              (l) =>
                                l.floorId === flr.id &&
                                !deptsOnFloor.some((d) => d.id === l.departmentId),
                            );

                            return (
                              <div key={flr.id} className="px-5 py-3.5 ps-8 sm:ps-10 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="font-mono text-xs font-medium text-slate-700">
                                      {flr.code}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-800">
                                      {localize(flr.name, lang)}
                                    </span>
                                  </div>
                                  {can('admin:manage') && (
                                    <button
                                      type="button"
                                      onClick={() => openAddDeptModal(bld.id, flr.id)}
                                      className="text-[11px] font-medium text-teal-700 hover:underline cursor-pointer"
                                    >
                                      + {lang === 'ar' ? 'قسم بهذا الدور' : 'Add Department'}
                                    </button>
                                  )}
                                </div>

                                {deptsOnFloor.length === 0 && unlinkedLocsOnFloor.length === 0 ? (
                                  <p className="text-xs text-slate-400 ps-5">
                                    {lang === 'ar'
                                      ? 'لا توجد أقسام مسجلة في هذا الدور.'
                                      : 'No departments assigned to this floor yet.'}
                                  </p>
                                ) : (
                                  <div className="space-y-2.5 ps-4 sm:ps-6 border-s border-slate-200">
                                    {deptsOnFloor.map((dept) => {
                                      const deptLocs = state.locations.filter(
                                        (l) => l.departmentId === dept.id && l.floorId === flr.id,
                                      );
                                      const deptAssetsCount = state.assets.filter(
                                        (a) =>
                                          a.departmentId === dept.id && a.status !== 'deactivated',
                                      ).length;
                                      return (
                                        <div key={dept.id} className="space-y-1.5">
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                              <span className="font-mono font-semibold text-teal-800">
                                                {dept.code}
                                              </span>
                                              <span className="font-medium text-slate-900">
                                                {localize(dept.name, lang)}
                                              </span>
                                              <span className="text-slate-400">·</span>
                                              <span className="text-slate-500">
                                                {localize(dept.headName, lang)}
                                              </span>
                                              <span className="text-slate-400">·</span>
                                              <span className="font-mono tabular-nums text-slate-600">
                                                {deptAssetsCount} {lang === 'ar' ? 'أصل' : 'assets'}
                                              </span>
                                            </div>
                                            <div className="flex items-center gap-3">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openRoomAssignmentModal({
                                                    buildingId: bld.id,
                                                    floorId: flr.id,
                                                    departmentId: dept.id,
                                                    locationId: deptLocs[0]?.id,
                                                  })
                                                }
                                                className="text-[11px] font-medium text-slate-600 hover:text-teal-800 hover:underline cursor-pointer"
                                              >
                                                {lang === 'ar' ? 'تعيين للغرف' : 'Assign Rooms'}
                                              </button>
                                              {can('admin:manage') && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    openAddLocationModal(bld.id, flr.id, dept.id)
                                                  }
                                                  className="text-[11px] font-medium text-teal-700 hover:underline cursor-pointer"
                                                >
                                                  + {lang === 'ar' ? 'موقع' : 'Location'}
                                                </button>
                                              )}
                                            </div>
                                          </div>

                                          {deptLocs.length > 0 && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                                              {deptLocs.map((loc) => {
                                                const locAssets = state.assets.filter(
                                                  (a) =>
                                                    a.locationId === loc.id &&
                                                    a.status !== 'deactivated',
                                                ).length;
                                                const locSupCount = state.locationSupplies.filter(
                                                  (ls) => ls.locationId === loc.id,
                                                ).length;
                                                return (
                                                  <button
                                                    key={loc.id}
                                                    type="button"
                                                    onClick={() =>
                                                      openRoomAssignmentModal({
                                                        buildingId: loc.buildingId,
                                                        floorId: loc.floorId,
                                                        departmentId: loc.departmentId,
                                                        locationId: loc.id,
                                                      })
                                                    }
                                                    className="flex items-start justify-between gap-2 px-3 py-2 border border-slate-200 hover:border-teal-600 rounded-lg bg-slate-50/50 hover:bg-teal-50/30 text-xs text-start transition-colors cursor-pointer"
                                                  >
                                                    <div className="min-w-0">
                                                      <div className="flex items-center gap-1.5">
                                                        <MapPin className="w-3 h-3 text-teal-700 shrink-0" />
                                                        <span className="font-mono font-medium text-slate-900">
                                                          {loc.code}
                                                        </span>
                                                      </div>
                                                      <p className="text-slate-600 truncate mt-0.5">
                                                        {localize(loc.name, lang)}
                                                      </p>
                                                      <p className="text-[11px] text-slate-400 mt-0.5">
                                                        {localize(
                                                          LOCATION_TYPE_LABELS[loc.type],
                                                          lang,
                                                        )}
                                                      </p>
                                                    </div>
                                                    <div className="text-end font-mono tabular-nums text-[11px] text-slate-600 shrink-0">
                                                      <p className="font-semibold text-slate-800">
                                                        {locAssets}{' '}
                                                        <span className="font-sans font-normal text-slate-500">
                                                          {lang === 'ar' ? 'أصل' : 'ast'}
                                                        </span>
                                                      </p>
                                                      <p className="text-slate-500 mt-0.5">
                                                        {locSupCount}{' '}
                                                        <span className="font-sans">
                                                          {lang === 'ar' ? 'صنف' : 'itm'}
                                                        </span>
                                                      </p>
                                                    </div>
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}

                                    {unlinkedLocsOnFloor.length > 0 && (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                                        {unlinkedLocsOnFloor.map((loc) => {
                                          const locAssets = state.assets.filter(
                                            (a) =>
                                              a.locationId === loc.id && a.status !== 'deactivated',
                                          ).length;
                                          const locSupCount = state.locationSupplies.filter(
                                            (ls) => ls.locationId === loc.id,
                                          ).length;
                                          return (
                                            <button
                                              key={loc.id}
                                              type="button"
                                              onClick={() =>
                                                openRoomAssignmentModal({
                                                  buildingId: loc.buildingId,
                                                  floorId: loc.floorId,
                                                  departmentId: loc.departmentId,
                                                  locationId: loc.id,
                                                })
                                              }
                                              className="flex items-start justify-between gap-2 px-3 py-2 border border-slate-200 hover:border-teal-600 rounded-lg bg-slate-50/50 hover:bg-teal-50/30 text-xs text-start transition-colors cursor-pointer"
                                            >
                                              <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                  <MapPin className="w-3 h-3 text-teal-700 shrink-0" />
                                                  <span className="font-mono font-medium text-slate-900">
                                                    {loc.code}
                                                  </span>
                                                </div>
                                                <p className="text-slate-600 truncate mt-0.5">
                                                  {localize(loc.name, lang)}
                                                </p>
                                                <p className="text-[11px] text-slate-400 mt-0.5">
                                                  {localize(LOCATION_TYPE_LABELS[loc.type], lang)}
                                                </p>
                                              </div>
                                              <div className="text-end font-mono tabular-nums text-[11px] text-slate-600 shrink-0">
                                                <p className="font-semibold text-slate-800">
                                                  {locAssets}{' '}
                                                  <span className="font-sans font-normal text-slate-500">
                                                    {lang === 'ar' ? 'أصل' : 'ast'}
                                                  </span>
                                                </p>
                                                <p className="text-slate-500 mt-0.5">
                                                  {locSupCount}{' '}
                                                  <span className="font-sans">
                                                    {lang === 'ar' ? 'صنف' : 'itm'}
                                                  </span>
                                                </p>
                                              </div>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Tab: Audit Log */}
      {tab === 'audit_log' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder={t.common.searchPlaceholder}
                className="w-full ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              {can('export:csv') && (
                <button
                  type="button"
                  onClick={handleExportLogs}
                  className="inline-flex items-center gap-2 h-9 sm:h-9 px-3.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-slate-500" />
                  {t.common.exportCsv}
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {viewLayout === 'grid' ? (
              filteredLogs.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  {t.common.noResults}
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredLogs.map((entry) => (
                    <article key={entry.id} className="fluent-card p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-semibold text-teal-800 block truncate">
                            {entry.action}
                          </span>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                            {formatDateTime(entry.timestamp, lang)}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-slate-600 shrink-0">
                          {entry.entityId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed line-clamp-2 pt-2 border-t border-slate-100">
                        {localize(entry.summary, lang)}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                        <span className="font-medium text-slate-800 truncate">
                          {localize(entry.actorName, lang)}
                        </span>
                        <span className="shrink-0">
                          {localize(getRoleDefinition(entry.actorRole).label, lang)}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-start border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.date}</th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.actor}</th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.action}</th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.entity}</th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.details}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums align-middle">
                          {formatDateTime(entry.timestamp, lang)}
                        </td>
                        <td className="px-4 py-2.5 text-xs whitespace-nowrap align-middle">
                          <span className="font-medium text-slate-900">
                            {localize(entry.actorName, lang)}
                          </span>
                          <span className="text-slate-500 ms-1.5">
                            · {localize(getRoleDefinition(entry.actorRole).label, lang)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-teal-800 whitespace-nowrap align-middle">
                          {entry.action}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap align-middle">
                          {entry.entityId}
                        </td>
                        <td
                          className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap max-w-[380px] truncate align-middle"
                          title={localize(entry.summary, lang)}
                        >
                          {localize(entry.summary, lang)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: User Accounts */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === 'ar' ? 'حسابات المستخدمين (SQLite)' : 'User Accounts (SQLite)'}
            </h2>
            <div className="flex items-center gap-2">
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              {can('admin:manage') && (
                <button
                  type="button"
                  onClick={() => {
                    setUError(null);
                    setUserOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 text-xs font-medium text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'إضافة مستخدم' : 'Add User'}
                </button>
              )}
            </div>
          </div>
          {viewLayout === 'grid' ? (
            <div className="p-3.5 sm:p-4 bg-[var(--background)]/40">
              {state.users.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  {lang === 'ar'
                    ? 'لا توجد حسابات بعد. أنشئ أول حساب لتفعيل تسجيل الدخول بكلمة المرور.'
                    : 'No user accounts yet. Add an account to enable username/password sign-in.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {state.users.map((u) => (
                    <article
                      key={u.id}
                      className="fluent-card p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[var(--primary)]">
                            @{u.username}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${u.active ? 'text-emerald-700' : 'text-red-700'}`}
                          >
                            {u.active
                              ? lang === 'ar'
                                ? 'نشط'
                                : 'Active'
                              : lang === 'ar'
                                ? 'معطل'
                                : 'Disabled'}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--foreground)]">
                          {localize(u.displayName, lang)}
                        </h3>
                        <p className="text-xs text-[var(--muted)]">
                          {localize(getRoleDefinition(u.role).label, lang)}
                        </p>
                      </div>
                      {can('admin:manage') && (
                        <div className="pt-2 border-t border-[var(--border)] flex justify-end">
                          <button
                            type="button"
                            onClick={() => toggleUserActive(u.id)}
                            className="min-h-[36px] px-3 text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-subtle)] rounded cursor-pointer"
                          >
                            {u.active
                              ? lang === 'ar'
                                ? 'تعطيل'
                                : 'Disable'
                              : lang === 'ar'
                                ? 'تفعيل'
                                : 'Enable'}
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {lang === 'ar' ? 'اسم المستخدم' : 'Username'}
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {lang === 'ar' ? 'الاسم' : 'Display Name'}
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {t.common.activeRole}
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-xs text-slate-500">
                        {lang === 'ar'
                          ? 'لا توجد حسابات بعد. أنشئ أول حساب لتفعيل تسجيل الدخول بكلمة المرور.'
                          : 'No user accounts yet. Add an account to enable username/password sign-in.'}
                      </td>
                    </tr>
                  ) : (
                    state.users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-teal-800 whitespace-nowrap align-middle">
                          @{u.username}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap align-middle">
                          {localize(u.displayName, lang)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap align-middle">
                          {localize(getRoleDefinition(u.role).label, lang)}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-medium whitespace-nowrap align-middle">
                          <span className={u.active ? 'text-emerald-700' : 'text-red-700'}>
                            {u.active
                              ? lang === 'ar'
                                ? 'نشط'
                                : 'Active'
                              : lang === 'ar'
                                ? 'معطل'
                                : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-end whitespace-nowrap align-middle">
                          {can('admin:manage') && (
                            <button
                              type="button"
                              onClick={() => toggleUserActive(u.id)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              {u.active
                                ? lang === 'ar'
                                  ? 'تعطيل'
                                  : 'Disable'
                                : lang === 'ar'
                                  ? 'تفعيل'
                                  : 'Enable'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Departments */}
      {tab === 'departments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.tabDepartments}</h2>
            <div className="flex items-center gap-2">
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              {can('admin:manage') && (
                <button
                  type="button"
                  onClick={() => openAddDeptModal()}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 text-xs font-medium text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.admin.addDepartment}
                </button>
              )}
            </div>
          </div>
          {viewLayout === 'grid' ? (
            <div className="p-3.5 sm:p-4 bg-[var(--background)]/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.departments.map((d) => {
                const assetCount = state.assets.filter(
                  (a) => a.departmentId === d.id && a.status !== 'deactivated',
                ).length;
                return (
                  <article key={d.id} className="fluent-card p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-semibold text-[var(--primary)]">{d.code}</span>
                      <span className="text-[var(--muted)]">
                        {localize(d.building, lang)} · F{d.floor}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">
                      {localize(d.name, lang)}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">{localize(d.headName, lang)}</p>
                    <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[var(--muted)]">
                        {t.admin.roomCount}:{' '}
                        <strong className="text-[var(--foreground)]">
                          {formatNumber(d.roomCount, lang)}
                        </strong>
                      </span>
                      <span className="text-[var(--muted)]">
                        {t.nav.assets}:{' '}
                        <strong className="text-[var(--primary)]">
                          {formatNumber(assetCount, lang)}
                        </strong>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.deptCode}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {t.common.department}
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.location}</th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">{t.admin.roomCount}</th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">{t.nav.assets}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.departments.map((d) => {
                    const assetCount = state.assets.filter(
                      (a) => a.departmentId === d.id && a.status !== 'deactivated',
                    ).length;
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-teal-800 whitespace-nowrap align-middle">
                          {d.code}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                          <span className="font-medium text-slate-900">
                            {localize(d.name, lang)}
                          </span>
                          <span className="text-xs text-slate-500 ms-1.5">
                            · {localize(d.headName, lang)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap align-middle">
                          {localize(d.building, lang)} · {t.common.floor} {d.floor}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap align-middle">
                          {formatNumber(d.roomCount, lang)}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap align-middle">
                          {formatNumber(assetCount, lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Warehouses */}
      {tab === 'warehouses' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.tabWarehouses}</h2>
            <div className="flex items-center gap-2">
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              {can('admin:manage') && (
                <button
                  type="button"
                  onClick={() => setWhOpen(true)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 text-xs font-medium text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.admin.addWarehouse}
                </button>
              )}
            </div>
          </div>
          {viewLayout === 'grid' ? (
            <div className="p-3.5 sm:p-4 bg-[var(--background)]/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.warehouses.map((w) => {
                const skuCount = state.supplies.filter(
                  (s) => (s.stockByWarehouse[w.id] ?? 0) > 0,
                ).length;
                const totalUnits = state.supplies.reduce(
                  (sum, s) => sum + (s.stockByWarehouse[w.id] ?? 0),
                  0,
                );
                return (
                  <article key={w.id} className="fluent-card p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-semibold text-[var(--primary)]">{w.code}</span>
                      <span className="text-[var(--muted)]">{localize(w.building, lang)}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">
                      {localize(w.name, lang)}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">{localize(w.managerName, lang)}</p>
                    <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[var(--muted)]">
                        SKUs:{' '}
                        <strong className="text-[var(--foreground)]">
                          {formatNumber(skuCount, lang)}
                        </strong>
                      </span>
                      <span className="text-[var(--muted)]">
                        {t.inventory.totalOnHand}:{' '}
                        <strong className="text-[var(--primary)]">
                          {formatNumber(totalUnits, lang)}
                        </strong>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.admin.deptCode}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.warehouse}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.building}</th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">SKUs</th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">
                      {t.inventory.totalOnHand}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.warehouses.map((w) => {
                    const skuCount = state.supplies.filter(
                      (s) => (s.stockByWarehouse[w.id] ?? 0) > 0,
                    ).length;
                    const totalUnits = state.supplies.reduce(
                      (sum, s) => sum + (s.stockByWarehouse[w.id] ?? 0),
                      0,
                    );
                    return (
                      <tr key={w.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-teal-800 whitespace-nowrap align-middle">
                          {w.code}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                          <span className="font-medium text-slate-900">
                            {localize(w.name, lang)}
                          </span>
                          <span className="text-xs text-slate-500 ms-1.5">
                            · {localize(w.managerName, lang)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap align-middle">
                          {localize(w.building, lang)}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap align-middle">
                          {formatNumber(skuCount, lang)}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap align-middle">
                          {formatNumber(totalUnits, lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Roles & Permissions Matrix */}
      {tab === 'roles' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">{t.admin.permissionMatrix}</h2>
            <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
          </div>
          {viewLayout === 'grid' ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {ROLES.map((r) => {
                const granted = ALL_PERMISSIONS.filter((p) => r.permissions.includes(p.id));
                return (
                  <article key={r.id} className="fluent-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {localize(r.label, lang)}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">{r.id}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-teal-800 shrink-0">
                        {formatNumber(granted.length, lang)}/
                        {formatNumber(ALL_PERMISSIONS.length, lang)}
                      </span>
                    </div>
                    <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                      {granted.map((perm) => (
                        <li key={`${r.id}-${perm.id}`} className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span className="truncate">{localize(perm.label, lang)}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <th className="px-4 py-3 text-start min-w-[200px] sticky start-0 bg-slate-50 z-10">
                      {t.admin.permission}
                    </th>
                    {ROLES.map((r) => (
                      <th
                        key={r.id}
                        className="px-3 py-3 text-center whitespace-nowrap font-medium"
                      >
                        {localize(r.label, lang)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ALL_PERMISSIONS.map((perm) => (
                    <tr key={perm.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-800 sticky start-0 bg-white whitespace-nowrap">
                        {localize(perm.label, lang)}
                      </td>
                      {ROLES.map((r) => {
                        const allowed = r.permissions.includes(perm.id);
                        return (
                          <td key={`${perm.id}-${r.id}`} className="px-3 py-2.5 text-center">
                            {allowed ? (
                              <Check className="w-4 h-4 text-teal-700 mx-auto" />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Building Modal */}
      {bldOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddBuilding}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ar' ? 'إضافة مبنى' : 'Add Building'}
              </h2>
              <button
                type="button"
                onClick={() => setBldOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'رمز المبنى' : 'Building Code'} *
                </label>
                <input
                  required
                  value={bldCode}
                  onChange={(e) => setBldCode(e.target.value)}
                  placeholder="TWD"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم المبنى (EN)' : 'Building Name (EN)'} *
                </label>
                <input
                  required
                  value={bldNameEn}
                  onChange={(e) => setBldNameEn(e.target.value)}
                  placeholder="Tower D — Outpatient"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم المبنى (AR)' : 'Building Name (AR)'}
                </label>
                <input
                  dir="rtl"
                  value={bldNameAr}
                  onChange={(e) => setBldNameAr(e.target.value)}
                  placeholder="البرج د — العيادات الخارجية"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBldOpen(false)}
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

      {/* Add Floor Modal */}
      {flrOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddFloor}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ar' ? 'إضافة دور' : 'Add Floor'}
              </h2>
              <button
                type="button"
                onClick={() => setFlrOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.building} *
                </label>
                <select
                  required
                  value={flrBuildingId}
                  onChange={(e) => setFlrBuildingId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {localize(b.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'رمز الدور' : 'Floor Code'} *
                </label>
                <input
                  required
                  value={flrCode}
                  onChange={(e) => setFlrCode(e.target.value)}
                  placeholder="4"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'ترتيب الفرز' : 'Sort Order'}
                </label>
                <input
                  type="number"
                  value={flrSortOrder}
                  onChange={(e) => setFlrSortOrder(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم الدور (EN)' : 'Floor Name (EN)'} *
                </label>
                <input
                  required
                  value={flrNameEn}
                  onChange={(e) => setFlrNameEn(e.target.value)}
                  placeholder="4th Floor"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم الدور (AR)' : 'Floor Name (AR)'}
                </label>
                <input
                  dir="rtl"
                  value={flrNameAr}
                  onChange={(e) => setFlrNameAr(e.target.value)}
                  placeholder="الدور الرابع"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFlrOpen(false)}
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

      {/* Add Location Modal */}
      {locOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddLocation}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ar' ? 'إضافة موقع / غرفة' : 'Add Facility Location'}
              </h2>
              <button
                type="button"
                onClick={() => setLocOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.building} *
                </label>
                <select
                  required
                  value={locBuildingId}
                  onChange={(e) => {
                    const nextBld = e.target.value;
                    setLocBuildingId(nextBld);
                    const nextFlr = state.floors.find((f) => f.buildingId === nextBld)?.id ?? '';
                    setLocFloorId(nextFlr);
                    const nextDept =
                      state.departments.find((d) => d.floorId === nextFlr)?.id ??
                      state.departments.find((d) => d.buildingId === nextBld)?.id ??
                      state.departments[0]?.id ??
                      '';
                    setLocDeptId(nextDept);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {localize(b.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.floor} *
                </label>
                <select
                  required
                  value={locFloorId}
                  onChange={(e) => {
                    const nextFlr = e.target.value;
                    setLocFloorId(nextFlr);
                    const matchDept = state.departments.find((d) => d.floorId === nextFlr);
                    if (matchDept) setLocDeptId(matchDept.id);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {locFloors.length === 0 ? (
                    <option value="">
                      {lang === 'ar' ? 'أضف دوراً أولاً' : 'Add a floor first'}
                    </option>
                  ) : (
                    locFloors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} — {localize(f.name, lang)}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.department} *
                </label>
                <select
                  required
                  value={locDeptId}
                  onChange={(e) => setLocDeptId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {locDepts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {localize(d.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'رمز الموقع' : 'Location Code'} *
                </label>
                <input
                  required
                  value={locCode}
                  onChange={(e) => setLocCode(e.target.value)}
                  placeholder="ICU-310"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'النوع' : 'Type'}
                </label>
                <select
                  value={locType}
                  onChange={(e) => setLocType(e.target.value as LocationType)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {(Object.keys(LOCATION_TYPE_LABELS) as LocationType[]).map((lt) => (
                    <option key={lt} value={lt}>
                      {localize(LOCATION_TYPE_LABELS[lt], lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم الموقع (EN)' : 'Location Name (EN)'} *
                </label>
                <input
                  required
                  value={locNameEn}
                  onChange={(e) => setLocNameEn(e.target.value)}
                  placeholder="Isolation Room 310"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم الموقع (AR)' : 'Location Name (AR)'}
                </label>
                <input
                  dir="rtl"
                  value={locNameAr}
                  onChange={(e) => setLocNameAr(e.target.value)}
                  placeholder="غرفة عزل 310"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={!locFloorId || !locDeptId}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Department Modal */}
      {deptOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddDept}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.admin.addDepartment}</h2>
              <button
                type="button"
                onClick={() => setDeptOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.deptCode} *
                </label>
                <input
                  required
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="CARD"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.roomCount}
                </label>
                <input
                  type="number"
                  min={1}
                  value={deptRooms}
                  onChange={(e) => setDeptRooms(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.deptNameEn} *
                </label>
                <input
                  required
                  value={deptNameEn}
                  onChange={(e) => setDeptNameEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.deptNameAr}
                </label>
                <input
                  dir="rtl"
                  value={deptNameAr}
                  onChange={(e) => setDeptNameAr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              {state.buildings.length > 0 ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.common.building}
                    </label>
                    <select
                      value={deptBuildingId}
                      onChange={(e) => {
                        const nextBldId = e.target.value;
                        const bld = state.buildings.find((b) => b.id === nextBldId);
                        const flrs = state.floors.filter((f) => f.buildingId === nextBldId);
                        setDeptBuildingId(nextBldId);
                        setDeptFloorId(flrs[0]?.id ?? '');
                        if (bld) {
                          setDeptBuildingEn(bld.name.en);
                          setDeptBuildingAr(bld.name.ar);
                        }
                        if (flrs[0]) setDeptFloor(flrs[0].code);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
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
                      value={deptFloorId}
                      onChange={(e) => {
                        const nextFlrId = e.target.value;
                        setDeptFloorId(nextFlrId);
                        const flr = state.floors.find((f) => f.id === nextFlrId);
                        if (flr) setDeptFloor(flr.code);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {deptFloors.length === 0 ? (
                        <option value="">{lang === 'ar' ? 'بدون دور محدد' : 'Unassigned'}</option>
                      ) : (
                        deptFloors.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.code} — {localize(f.name, lang)}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.admin.buildingEn}
                    </label>
                    <input
                      value={deptBuildingEn}
                      onChange={(e) => setDeptBuildingEn(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.admin.buildingAr}
                    </label>
                    <input
                      dir="rtl"
                      value={deptBuildingAr}
                      onChange={(e) => setDeptBuildingAr(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.common.floor}
                    </label>
                    <input
                      value={deptFloor}
                      onChange={(e) => setDeptFloor(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.headEn}
                </label>
                <input
                  value={deptHeadEn}
                  onChange={(e) => setDeptHeadEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeptOpen(false)}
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

      {/* Add Warehouse Modal */}
      {whOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddWh}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.admin.addWarehouse}</h2>
              <button
                type="button"
                onClick={() => setWhOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.deptCode} *
                </label>
                <input
                  required
                  value={whCode}
                  onChange={(e) => setWhCode(e.target.value)}
                  placeholder="WH-ORTH"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.warehouseType}
                </label>
                <select
                  value={whType}
                  onChange={(e) => setWhType(e.target.value as Warehouse['type'])}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="medical">Medical</option>
                  <option value="consumables">Consumables</option>
                  <option value="surgical">Surgical</option>
                  <option value="pharmacy">Pharmacy</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.warehouse} (EN) *
                </label>
                <input
                  required
                  value={whNameEn}
                  onChange={(e) => setWhNameEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.warehouse} (AR)
                </label>
                <input
                  dir="rtl"
                  value={whNameAr}
                  onChange={(e) => setWhNameAr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.buildingEn}
                </label>
                <input
                  value={whBuildingEn}
                  onChange={(e) => setWhBuildingEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.admin.managerEn}
                </label>
                <input
                  value={whManagerEn}
                  onChange={(e) => setWhManagerEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWhOpen(false)}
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
      {/* Add User Modal */}
      {userOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setUError(null);
              if (uUsername.trim().length < 3) {
                setUError(
                  lang === 'ar'
                    ? 'اسم المستخدم 3 أحرف على الأقل.'
                    : 'Username must be at least 3 characters.',
                );
                return;
              }
              if (uPassword.length <= 3) {
                setUError(
                  lang === 'ar'
                    ? 'كلمة المرور يجب أن تكون أطول من 3 أحرف.'
                    : 'Password must be longer than 3 characters.',
                );
                return;
              }
              const res = await createUserAccount({
                username: uUsername.trim(),
                password: uPassword,
                displayNameEn: uNameEn.trim() || uUsername.trim(),
                displayNameAr: uNameAr.trim() || uNameEn.trim() || uUsername.trim(),
                role: uRole,
                departmentId: uDept || null,
              });
              if (res.ok) {
                setUserOpen(false);
                setUUsername('');
                setUPassword('');
                setUNameEn('');
                setUNameAr('');
              } else if (res.error) {
                setUError(res.error);
              }
            }}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ar' ? 'إضافة مستخدم جديد' : 'Create User Account'}
              </h2>
              <button
                type="button"
                onClick={() => setUserOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              {uError && (
                <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {uError}
                </p>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم المستخدم (3+ أحرف)' : 'Username (3+ chars)'} *
                </label>
                <input
                  required
                  value={uUsername}
                  onChange={(e) => setUUsername(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'كلمة المرور (أكثر من 3 أحرف)' : 'Password (> 3 chars)'} *
                </label>
                <input
                  required
                  type="password"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === 'ar' ? 'الاسم (EN)' : 'Name (EN)'}
                  </label>
                  <input
                    value={uNameEn}
                    onChange={(e) => setUNameEn(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === 'ar' ? 'الاسم (AR)' : 'Name (AR)'}
                  </label>
                  <input
                    dir="rtl"
                    value={uNameAr}
                    onChange={(e) => setUNameAr(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.activeRole}
                </label>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {localize(r.label, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.department}
                </label>
                <select
                  value={uDept}
                  onChange={(e) => setUDept(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">—</option>
                  {state.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {localize(d.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUserOpen(false)}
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

      {/* Room Assignment Modal (Building -> Floor -> Department -> Room -> Assets & Inventory) */}
      {roomModalOpen && (
        <RoomAssignmentModal
          assignBldId={assignBldId}
          setAssignBldId={setAssignBldId}
          assignFlrId={assignFlrId}
          setAssignFlrId={setAssignFlrId}
          assignDeptId={assignDeptId}
          setAssignDeptId={setAssignDeptId}
          assignLocId={assignLocId}
          setAssignLocId={setAssignLocId}
          roomModalTab={roomModalTab}
          setRoomModalTab={setRoomModalTab}
          assetSearch={assetSearch}
          setAssetSearch={setAssetSearch}
          assetFilterScope={assetFilterScope}
          setAssetFilterScope={setAssetFilterScope}
          selectedAssetIds={selectedAssetIds}
          setSelectedAssetIds={setSelectedAssetIds}
          supItemId={supItemId}
          setSupItemId={setSupItemId}
          supQty={supQty}
          setSupQty={setSupQty}
          supPar={supPar}
          setSupPar={setSupPar}
          supMode={supMode}
          setSupMode={setSupMode}
          supWhId={supWhId}
          setSupWhId={setSupWhId}
          supNotes={supNotes}
          setSupNotes={setSupNotes}
          onAddLocationForDept={() => {
            setRoomModalOpen(false);
            openAddLocationModal(assignBldId, assignFlrId, assignDeptId);
          }}
          onClose={() => setRoomModalOpen(false)}
          onAssignAssets={async () => {
            if (!assignLocId || selectedAssetIds.length === 0) return;
            const res = await assignAssetsToLocation(assignLocId, selectedAssetIds);
            if (res.ok) setSelectedAssetIds([]);
          }}
          onUnassignAsset={(assetId) => unassignAssetFromLocation(assetId)}
          onAssignSupply={async (e) => {
            e.preventDefault();
            if (!assignLocId || !supItemId) return;
            const res = await assignSupplyToLocation({
              locationId: assignLocId,
              itemId: supItemId,
              quantity: Math.max(0, Math.floor(Number(supQty) || 0)),
              parLevel: Math.max(0, Math.floor(Number(supPar) || 0)),
              mode: supMode,
              sourceWarehouseId: supMode === 'issue' ? supWhId : undefined,
              notes: supNotes.trim() || undefined,
            });
            if (res.ok) setSupNotes('');
          }}
          onRemoveSupply={(allocationId) => removeSupplyFromLocation(allocationId)}
        />
      )}
    </div>
  );
}

function RoomAssignmentModal({
  assignBldId,
  setAssignBldId,
  assignFlrId,
  setAssignFlrId,
  assignDeptId,
  setAssignDeptId,
  assignLocId,
  setAssignLocId,
  roomModalTab,
  setRoomModalTab,
  assetSearch,
  setAssetSearch,
  assetFilterScope,
  setAssetFilterScope,
  selectedAssetIds,
  setSelectedAssetIds,
  supItemId,
  setSupItemId,
  supQty,
  setSupQty,
  supPar,
  setSupPar,
  supMode,
  setSupMode,
  supWhId,
  setSupWhId,
  supNotes,
  setSupNotes,
  onAddLocationForDept,
  onClose,
  onAssignAssets,
  onUnassignAsset,
  onAssignSupply,
  onRemoveSupply,
}: {
  assignBldId: string;
  setAssignBldId: (id: string) => void;
  assignFlrId: string;
  setAssignFlrId: (id: string) => void;
  assignDeptId: string;
  setAssignDeptId: (id: string) => void;
  assignLocId: string;
  setAssignLocId: (id: string) => void;
  roomModalTab: 'assets' | 'supplies';
  setRoomModalTab: (t: 'assets' | 'supplies') => void;
  assetSearch: string;
  setAssetSearch: (q: string) => void;
  assetFilterScope: 'available' | 'all';
  setAssetFilterScope: (s: 'available' | 'all') => void;
  selectedAssetIds: string[];
  setSelectedAssetIds: React.Dispatch<React.SetStateAction<string[]>>;
  supItemId: string;
  setSupItemId: (id: string) => void;
  supQty: string;
  setSupQty: (q: string) => void;
  supPar: string;
  setSupPar: (p: string) => void;
  supMode: 'set' | 'issue';
  setSupMode: (m: 'set' | 'issue') => void;
  supWhId: string;
  setSupWhId: (id: string) => void;
  supNotes: string;
  setSupNotes: (n: string) => void;
  onAddLocationForDept: () => void;
  onClose: () => void;
  onAssignAssets: () => void;
  onUnassignAsset: (assetId: string) => void;
  onAssignSupply: (e: React.FormEvent) => void;
  onRemoveSupply: (allocationId: string) => void;
}) {
  const { state, lang, t, can } = useMandab();
  const canManage = can('admin:manage');

  const floorsInBld = useMemo(
    () =>
      state.floors
        .filter((f) => f.buildingId === assignBldId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [state.floors, assignBldId],
  );

  const deptsForSelection = useMemo(() => {
    const onFloor = state.departments.filter((d) => d.floorId === assignFlrId);
    if (onFloor.length > 0) return onFloor;
    const inBld = state.departments.filter((d) => d.buildingId === assignBldId);
    if (inBld.length > 0) return inBld;
    return state.departments;
  }, [state.departments, assignBldId, assignFlrId]);

  const roomsInDept = useMemo(() => {
    const byDept = state.locations.filter((l) => l.departmentId === assignDeptId);
    if (byDept.length > 0) return byDept;
    return state.locations.filter((l) => l.floorId === assignFlrId);
  }, [state.locations, assignDeptId, assignFlrId]);

  const activeRoom = useMemo(
    () => state.locations.find((l) => l.id === assignLocId) ?? roomsInDept[0],
    [state.locations, assignLocId, roomsInDept],
  );

  const roomAssets = useMemo(
    () =>
      activeRoom
        ? state.assets.filter((a) => a.locationId === activeRoom.id && a.status !== 'deactivated')
        : [],
    [state.assets, activeRoom],
  );

  const candidateAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return state.assets.filter((a) => {
      if (a.status === 'deactivated') return false;
      if (activeRoom && a.locationId === activeRoom.id) return false;
      if (assetFilterScope === 'available' && a.locationId && a.departmentId !== assignDeptId) {
        return false;
      }
      if (!q) return true;
      return [a.id, a.name.en, a.name.ar, a.serialNumber, a.room]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [state.assets, activeRoom, assetFilterScope, assignDeptId, assetSearch]);

  const roomSupplies = useMemo(
    () =>
      activeRoom ? state.locationSupplies.filter((ls) => ls.locationId === activeRoom.id) : [],
    [state.locationSupplies, activeRoom],
  );

  const selectedSupply = state.supplies.find((s) => s.id === supItemId);

  const toggleAssetChoice = (id: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'ar' ? 'تخصيص أصول ومستلزمات الغرف' : 'Room Asset & Inventory Assignment'
      }
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {lang === 'ar'
                ? 'إدارة وتعيين أصول ومستلزمات الغرف'
                : 'Room Assets & Inventory Assignment'}
            </h2>
            {activeRoom && (
              <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                {activeRoom.code} · {localize(activeRoom.name, lang)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cascading Hierarchy Filter Bar */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">{t.common.building}</label>
            <select
              value={assignBldId}
              onChange={(e) => {
                const nextBld = e.target.value;
                const nextFlrs = state.floors
                  .filter((f) => f.buildingId === nextBld)
                  .sort((a, b) => a.sortOrder - b.sortOrder);
                const nextFlr = nextFlrs[0]?.id ?? '';
                const nextDept =
                  state.departments.find((d) => d.floorId === nextFlr)?.id ??
                  state.departments.find((d) => d.buildingId === nextBld)?.id ??
                  state.departments[0]?.id ??
                  '';
                const nextLoc = state.locations.find((l) => l.departmentId === nextDept)?.id ?? '';
                setAssignBldId(nextBld);
                setAssignFlrId(nextFlr);
                setAssignDeptId(nextDept);
                setAssignLocId(nextLoc);
                setSelectedAssetIds([]);
              }}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {state.buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {localize(b.name, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">{t.common.floor}</label>
            <select
              value={assignFlrId}
              onChange={(e) => {
                const nextFlr = e.target.value;
                const nextDept =
                  state.departments.find((d) => d.floorId === nextFlr)?.id ?? assignDeptId;
                const nextLoc = state.locations.find((l) => l.departmentId === nextDept)?.id ?? '';
                setAssignFlrId(nextFlr);
                setAssignDeptId(nextDept);
                setAssignLocId(nextLoc);
                setSelectedAssetIds([]);
              }}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {floorsInBld.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {localize(f.name, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">{t.common.department}</label>
            <select
              value={assignDeptId}
              onChange={(e) => {
                const nextDept = e.target.value;
                const nextLoc = state.locations.find((l) => l.departmentId === nextDept)?.id ?? '';
                setAssignDeptId(nextDept);
                setAssignLocId(nextLoc);
                setSelectedAssetIds([]);
              }}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {deptsForSelection.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {localize(d.name, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">
              {lang === 'ar' ? 'الغرفة / الموقع' : 'Room / Location'}
            </label>
            <select
              value={activeRoom?.id ?? ''}
              onChange={(e) => {
                setAssignLocId(e.target.value);
                setSelectedAssetIds([]);
              }}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-slate-900"
            >
              {roomsInDept.length === 0 ? (
                <option value="">{lang === 'ar' ? 'لا توجد غرف' : 'No rooms yet'}</option>
              ) : (
                roomsInDept.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {localize(r.name, lang)}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-3">
            <button
              type="button"
              onClick={() => setRoomModalTab('assets')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                roomModalTab === 'assets'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang === 'ar' ? 'الأصول في الغرفة' : 'Assets in Room'}{' '}
              <span className="font-mono tabular-nums text-slate-500 ms-1">
                ({roomAssets.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setRoomModalTab('supplies')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                roomModalTab === 'supplies'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang === 'ar' ? 'المستلزمات المخزنية' : 'Inventory Items'}{' '}
              <span className="font-mono tabular-nums text-slate-500 ms-1">
                ({roomSupplies.length})
              </span>
            </button>
          </div>
          {canManage && activeRoom && (
            <button
              type="button"
              onClick={onAddLocationForDept}
              className="mb-3 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
            >
              + {lang === 'ar' ? 'غرفة جديدة في القسم' : 'New Room in Dept'}
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {!activeRoom ? (
            <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                {lang === 'ar'
                  ? 'لا توجد غرف أو مواقع مسجلة في هذا القسم حتى الآن.'
                  : 'This department has no rooms or locations registered yet.'}
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={onAddLocationForDept}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'إضافة غرفة للقسم' : 'Add Room to Department'}
                </button>
              )}
            </div>
          ) : roomModalTab === 'assets' ? (
            <>
              {/* Assigned Assets List */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  {lang === 'ar' ? 'الأصول المعينة حالياً' : 'Currently Assigned Assets'}
                </h3>
                {roomAssets.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-lg px-4 py-4">
                    {lang === 'ar'
                      ? 'لا توجد أصول معينة لهذه الغرفة.'
                      : 'No assets assigned to this room yet.'}
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {roomAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-teal-800">
                              {asset.id}
                            </span>
                            <span className="font-medium text-slate-900 truncate">
                              {localize(asset.name, lang)}
                            </span>
                          </div>
                          <p className="text-slate-500 mt-0.5 font-mono truncate">
                            S/N: {asset.serialNumber}
                            {asset.custodianName ? ` · ${localize(asset.custodianName, lang)}` : ''}
                          </p>
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => onUnassignAsset(asset.id)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 hover:border-red-200 rounded-md shrink-0 cursor-pointer"
                          >
                            {lang === 'ar' ? 'إلغاء الربط' : 'Unassign'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Assign More Assets */}
              {canManage && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      {lang === 'ar' ? 'تعيين أصول إلى الغرفة' : 'Assign Assets to Room'}
                    </h3>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAssetFilterScope('available')}
                        className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                          assetFilterScope === 'available'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {lang === 'ar' ? 'القسم / غير المربوط' : 'Dept & Unassigned'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssetFilterScope('all')}
                        className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                          assetFilterScope === 'all'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {lang === 'ar' ? 'كل الأصول' : 'All Hospital Assets'}
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'بحث بالرمز، الاسم، الرقم التسلسلي...'
                          : 'Filter by asset ID, name, serial, current room...'
                      }
                      className="w-full ps-8 pe-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>

                  <div className="border border-slate-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                    {candidateAssets.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-slate-500 text-center">
                        {lang === 'ar'
                          ? 'لا توجد أصول مطابقة للتعيين.'
                          : 'No matching assets available to assign.'}
                      </p>
                    ) : (
                      candidateAssets.map((a) => {
                        const checked = selectedAssetIds.includes(a.id);
                        return (
                          <label
                            key={a.id}
                            className={`px-3.5 py-2 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-slate-50 ${
                              checked ? 'bg-teal-50/50' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAssetChoice(a.id)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                              />
                              <div className="min-w-0">
                                <span className="font-mono font-semibold text-slate-800 me-2">
                                  {a.id}
                                </span>
                                <span className="text-slate-900">{localize(a.name, lang)}</span>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  {a.room} · S/N {a.serialNumber}
                                </p>
                              </div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {selectedAssetIds.length} {lang === 'ar' ? 'أصل محدد' : 'selected'}
                    </span>
                    <button
                      type="button"
                      disabled={selectedAssetIds.length === 0}
                      onClick={onAssignAssets}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-45 rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {lang === 'ar'
                        ? `نقل وتعيين إلى ${activeRoom.code}`
                        : `Assign Selected to ${activeRoom.code}`}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Allocated Inventory Items */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  {lang === 'ar' ? 'المستلزمات المخصصة للغرفة' : 'Allocated Room Supplies'}
                </h3>
                {roomSupplies.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-lg px-4 py-4">
                    {lang === 'ar'
                      ? 'لا توجد مستلزمات مخزنية مخصصة لهذه الغرفة.'
                      : 'No inventory items allocated to this room yet.'}
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {roomSupplies.map((alloc) => {
                      const item = state.supplies.find((s) => s.id === alloc.itemId);
                      const belowPar = alloc.parLevel > 0 && alloc.quantity < alloc.parLevel;
                      return (
                        <div
                          key={alloc.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Package className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                              <span className="font-mono font-semibold text-teal-800">
                                {item?.sku ?? alloc.itemId}
                              </span>
                              <span className="font-medium text-slate-900 truncate">
                                {item ? localize(item.name, lang) : alloc.itemId}
                              </span>
                            </div>
                            {alloc.notes && (
                              <p className="text-[11px] text-slate-500 mt-0.5 ps-5">
                                {alloc.notes}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-end font-mono tabular-nums">
                              <span
                                className={`font-semibold ${
                                  belowPar ? 'text-amber-700' : 'text-slate-900'
                                }`}
                              >
                                {formatNumber(alloc.quantity, lang)}
                              </span>
                              <span className="text-slate-400">
                                {' '}
                                / {formatNumber(alloc.parLevel, lang)} par
                              </span>
                              <span className="font-sans text-slate-500 ms-1">
                                {item ? localize(item.unit, lang) : ''}
                              </span>
                            </div>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => onRemoveSupply(alloc.id)}
                                title={lang === 'ar' ? 'إزالة' : 'Remove'}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add / Update Supply Allocation Form */}
              {canManage && (
                <form
                  onSubmit={onAssignSupply}
                  className="border-t border-slate-200 pt-4 space-y-3 text-xs"
                >
                  <h3 className="font-semibold text-slate-700 uppercase tracking-wider">
                    {lang === 'ar'
                      ? 'تخصيص أو صرف مستلزمات للغرفة'
                      : 'Assign or Issue Inventory Item to Room'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'الصنف المخزني' : 'Supply Item'} *
                      </label>
                      <select
                        required
                        value={supItemId}
                        onChange={(e) => setSupItemId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                      >
                        {state.supplies.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.sku} — {localize(s.name, lang)} ({localize(s.unit, lang)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'طريقة التخصيص' : 'Allocation Mode'}
                      </label>
                      <select
                        value={supMode}
                        onChange={(e) => setSupMode(e.target.value as 'set' | 'issue')}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="set">
                          {lang === 'ar'
                            ? 'تعيين الرصيد والحد الأدنى للغرفة'
                            : 'Set Room Allocation & Par Level'}
                        </option>
                        <option value="issue">
                          {lang === 'ar'
                            ? 'صرف فعلي من رصيد مستودع'
                            : 'Issue & Deduct from Warehouse Stock'}
                        </option>
                      </select>
                    </div>

                    {supMode === 'issue' ? (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">
                          {lang === 'ar' ? 'المستودع المصدر' : 'Source Warehouse'} *
                        </label>
                        <select
                          required
                          value={supWhId}
                          onChange={(e) => setSupWhId(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {state.warehouses.map((w) => {
                            const onHand = selectedSupply?.stockByWarehouse[w.id] ?? 0;
                            return (
                              <option key={w.id} value={w.id}>
                                {w.code} — {localize(w.name, lang)} ({onHand})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">
                          {lang === 'ar' ? 'ملاحظات التخصيص' : 'Placement Notes'}
                        </label>
                        <input
                          value={supNotes}
                          onChange={(e) => setSupNotes(e.target.value)}
                          placeholder={
                            lang === 'ar' ? 'مثال: خزانة الطوارئ' : 'e.g. Crash cart drawer B'
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {supMode === 'issue'
                          ? lang === 'ar'
                            ? 'الكمية المصروفة'
                            : 'Quantity to Issue'
                          : lang === 'ar'
                            ? 'الكمية المخصصة'
                            : 'Room Quantity'}{' '}
                        *
                      </label>
                      <input
                        type="number"
                        min={supMode === 'issue' ? 1 : 0}
                        required
                        value={supQty}
                        onChange={(e) => setSupQty(e.target.value)}
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'الحد القياسي (Par Level)' : 'Target Par Level'} *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={supPar}
                        onChange={(e) => setSupPar(e.target.value)}
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {supMode === 'issue'
                        ? lang === 'ar'
                          ? `صرف وتخصيص إلى ${activeRoom.code}`
                          : `Issue & Assign to ${activeRoom.code}`
                        : lang === 'ar'
                          ? `حفظ في ${activeRoom.code}`
                          : `Save Room Allocation`}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
}
