'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ClipboardList,
  Download,
  Eye,
  Lock,
  PackageCheck,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShoppingCart,
  Trash2,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { useMandab } from './MandabContext';
import {
  PurchaseOrder,
  PurchaseOrderStatus,
  Requisition,
  RequisitionPriority,
  RequisitionStatus,
  StockMovementType,
  SupplyItem,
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
import { PrintableLabelModal } from './BarcodeQr';
import { DataTableToolbar, EmptyState, SkeletonTable, getDensityClasses } from './ui/primitives';
import {
  FluentMessageBar,
  FluentPageHeader,
  FluentPivot,
  ViewLayoutToggle,
  fluentBtnPrimary,
  fluentBtnSecondary,
} from './ui/CrudPageLayout';

export default function InventoryView() {
  const {
    state,
    t,
    lang,
    role,
    currentUser,
    can,
    createSupplyItem,
    recordStockMovement,
    addSupplyLot,
    toggleLotQuarantine,
    quarantineExpiredLots,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    receivePurchaseOrder,
    createRequisition,
    autoGenerateLowStockRequisition,
    reviewRequisition,
    focusedSupplyId,
    setFocusedSupplyId,
    focusedInventoryTab,
    setFocusedInventoryTab,
    hydrated,
    tableDensity,
    setTableDensity,
    savedViews,
    saveTableView,
    deleteTableView,
    openDrawer,
    openCrudPage,
    viewLayout,
    setViewLayout,
  } = useMandab();
  const invDc = getDensityClasses(tableDensity);

  const [tab, setTab] = useState<
    'catalogue' | 'lots' | 'requisitions' | 'purchase_orders' | 'ledger'
  >('catalogue');
  const [query, setQuery] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all');
  const [lowOnly, setLowOnly] = useState(false);
  const [labelItem, setLabelItem] = useState<SupplyItem | null>(null);
  const [autoReqBusyId, setAutoReqBusyId] = useState<string | null>(null);
  const [quarantineBusy, setQuarantineBusy] = useState(false);

  // Requisition queue filters & modals
  const [reqStatusFilter, setReqStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [reqPriorityFilter, setReqPriorityFilter] = useState<'all' | RequisitionPriority>('all');
  const [reqDeptFilter, setReqDeptFilter] = useState<string>('all');
  const [reviewTarget, setReviewTarget] = useState<Requisition | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Purchase orders filters & modals
  const [poStatusFilter, setPoStatusFilter] = useState<'all' | PurchaseOrderStatus>('all');
  const [poOpen, setPoOpen] = useState(false);
  const [poSupplier, setPoSupplier] = useState('');
  const [poItemId, setPoItemId] = useState(state.supplies[0]?.id ?? '');
  const [poWhId, setPoWhId] = useState(state.warehouses[0]?.id ?? '');
  const [poQty, setPoQty] = useState('25');
  const [poUnitCost, setPoUnitCost] = useState('50');
  const [poExpectedDate, setPoExpectedDate] = useState('');
  const [poReqId, setPoReqId] = useState('');
  const [poInitialStatus, setPoInitialStatus] = useState<'ordered' | 'draft'>('ordered');
  const [poNotes, setPoNotes] = useState('');

  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [recBatch, setRecBatch] = useState('');
  const [recExpiry, setRecExpiry] = useState('');
  const [recQty, setRecQty] = useState('0');
  const [recNotes, setRecNotes] = useState('');
  const [recBusy, setRecBusy] = useState(false);

  // Add lot modal
  const [lotOpen, setLotOpen] = useState(false);
  const [lotItemId, setLotItemId] = useState(state.supplies[0]?.id ?? '');
  const [lotWhId, setLotWhId] = useState(state.warehouses[0]?.id ?? '');
  const [lotBatch, setLotBatch] = useState('');
  const [lotExpiry, setLotExpiry] = useState('');
  const [lotQty, setLotQty] = useState('20');

  // New requisition modal
  const [reqOpen, setReqOpen] = useState(false);
  const [reqDeptId, setReqDeptId] = useState(state.departments[0]?.id ?? '');
  const [reqLocationId, setReqLocationId] = useState('');
  const [reqItemId, setReqItemId] = useState(state.supplies[0]?.id ?? '');
  const [reqWhId, setReqWhId] = useState(state.warehouses[0]?.id ?? '');
  const [reqQty, setReqQty] = useState('10');
  const [reqPriority, setReqPriority] = useState<RequisitionPriority>('routine');
  const [reqRoleTitle, setReqRoleTitle] = useState('');
  const [reqReason, setReqReason] = useState('');

  // Movement modal
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveItemId, setMoveItemId] = useState(state.supplies[0]?.id ?? '');
  const [moveType, setMoveType] = useState<StockMovementType>('receipt');
  const [moveQty, setMoveQty] = useState('10');
  const [moveDelta, setMoveDelta] = useState('5');
  const [fromWh, setFromWh] = useState(state.warehouses[0]?.id ?? '');
  const [toWh, setToWh] = useState(state.warehouses[1]?.id ?? state.warehouses[0]?.id ?? '');
  const [targetDept, setTargetDept] = useState(state.departments[0]?.id ?? '');
  const [moveLotId, setMoveLotId] = useState('');
  const [moveRef, setMoveRef] = useState('');
  const [moveNotes, setMoveNotes] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);

  // Add item modal
  const [addOpen, setAddOpen] = useState(false);
  const [newSku, setNewSku] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newCat, setNewCat] = useState<SupplyItem['category']>('consumables');
  const [newUnitEn, setNewUnitEn] = useState('Box');
  const [newUnitAr, setNewUnitAr] = useState('علبة');
  const [newMin, setNewMin] = useState('50');
  const [newBatch, setNewBatch] = useState('');
  const [newExpiry, setNewExpiry] = useState('');
  const [newCost, setNewCost] = useState('25');
  const [newWh, setNewWh] = useState(state.warehouses[0]?.id ?? '');
  const [newQty, setNewQty] = useState('100');

  useEffect(() => {
    if (focusedSupplyId) {
      setTab('catalogue');
      setQuery(focusedSupplyId);
      setFocusedSupplyId(null);
    }
  }, [focusedSupplyId, setFocusedSupplyId]);

  useEffect(() => {
    if (focusedInventoryTab) {
      setTab(focusedInventoryTab);
      setFocusedInventoryTab(null);
    }
  }, [focusedInventoryTab, setFocusedInventoryTab]);

  const filteredSupplies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.supplies.filter((item) => {
      const total =
        warehouseFilter === 'all'
          ? Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0)
          : (item.stockByWarehouse[warehouseFilter] ?? 0);
      if (lowOnly) {
        const globalTotal = Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0);
        if (globalTotal > item.minStock) return false;
      }
      if (warehouseFilter !== 'all' && total === 0 && !q) return false;
      if (!q) return true;
      return [item.sku, item.name.en, item.name.ar, item.batchNumber]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [state.supplies, query, warehouseFilter, lowOnly]);

  const filteredMovements = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return state.movements;
    return state.movements.filter((m) => {
      const item = state.supplies.find((s) => s.id === m.itemId);
      return [m.id, m.itemId, m.reference, item?.name.en ?? '', item?.name.ar ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [state.movements, state.supplies, query]);

  const sortedLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.supplyLots]
      .filter((lot) => {
        if (warehouseFilter !== 'all' && lot.warehouseId !== warehouseFilter) return false;
        if (!q) return true;
        const item = state.supplies.find((s) => s.id === lot.itemId);
        return [lot.batchNumber, lot.itemId, item?.name.en ?? '', item?.name.ar ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (!a.expiryDate && !b.expiryDate) return 0;
        if (!a.expiryDate) return 1;
        if (!b.expiryDate) return -1;
        return a.expiryDate.localeCompare(b.expiryDate);
      });
  }, [state.supplyLots, state.supplies, warehouseFilter, query]);

  const filteredRequisitions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const priorityRank: Record<RequisitionPriority, number> = {
      critical: 0,
      urgent: 1,
      routine: 2,
    };
    return [...state.requisitions]
      .filter((r) => {
        if (reqStatusFilter === 'pending' && r.status !== 'pending') return false;
        if (reqStatusFilter === 'approved' && r.status !== 'approved' && r.status !== 'fulfilled')
          return false;
        if (reqStatusFilter === 'rejected' && r.status !== 'rejected') return false;
        if (reqPriorityFilter !== 'all' && (r.priority || 'routine') !== reqPriorityFilter)
          return false;
        if (reqDeptFilter !== 'all' && r.departmentId !== reqDeptFilter) return false;
        if (!q) return true;
        const item = state.supplies.find((s) => s.id === r.itemId);
        const dept = state.departments.find((d) => d.id === r.departmentId);
        const loc = state.locations.find((l) => l.id === r.locationId);
        return [
          r.id,
          r.itemId,
          r.deductedMovementId ?? '',
          r.requestedBy.en,
          r.requestedBy.ar,
          r.requesterTitle?.en ?? '',
          r.requesterTitle?.ar ?? '',
          r.reason ?? '',
          item?.name.en ?? '',
          item?.name.ar ?? '',
          dept?.name.en ?? '',
          dept?.name.ar ?? '',
          loc?.code ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        // Pending critical/urgent items bubble to the top of the queue
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        if (a.status === 'pending' && b.status === 'pending') {
          const rankDiff =
            priorityRank[a.priority || 'routine'] - priorityRank[b.priority || 'routine'];
          if (rankDiff !== 0) return rankDiff;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [
    state.requisitions,
    state.supplies,
    state.departments,
    state.locations,
    query,
    reqStatusFilter,
    reqPriorityFilter,
    reqDeptFilter,
  ]);

  const queueMetrics = useMemo(() => {
    const pending = state.requisitions.filter((r) => r.status === 'pending');
    const urgentPending = pending.filter(
      (r) => r.priority === 'urgent' || r.priority === 'critical',
    ).length;
    const approvedCount = state.requisitions.filter(
      (r) => r.status === 'approved' || r.status === 'fulfilled',
    ).length;
    const shortfallCount = pending.filter((r) => {
      const item = state.supplies.find((s) => s.id === r.itemId);
      const avail = item?.stockByWarehouse[r.warehouseId] ?? 0;
      return avail < r.quantity;
    }).length;
    return {
      pendingCount: pending.length,
      urgentPending,
      approvedCount,
      shortfallCount,
    };
  }, [state.requisitions, state.supplies]);

  const lowStockSummary = useMemo(() => {
    const pendingByItemId = new Map<string, Requisition>();
    for (const r of state.requisitions) {
      if (r.status === 'pending' && !pendingByItemId.has(r.itemId)) {
        pendingByItemId.set(r.itemId, r);
      }
    }
    const lowItems = state.supplies.filter((item) => {
      const globalTotal = Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0);
      return globalTotal <= item.minStock;
    });
    const needingReq = lowItems.filter((item) => !pendingByItemId.has(item.id));
    return { pendingByItemId, lowItems, needingReq };
  }, [state.requisitions, state.supplies]);

  const lotStats = useMemo(() => {
    const unquarantinedExpired = state.supplyLots.filter((lot) => {
      if (lot.quantity <= 0 || lot.quarantined) return false;
      const d = getDaysUntil(lot.expiryDate);
      return d !== null && d <= 0;
    });
    const quarantinedActive = state.supplyLots.filter(
      (lot) => lot.quantity > 0 && Boolean(lot.quarantined),
    );
    return { unquarantinedExpired, quarantinedActive };
  }, [state.supplyLots]);

  const filteredPurchaseOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.purchaseOrders]
      .filter((po) => {
        if (poStatusFilter !== 'all' && po.status !== poStatusFilter) return false;
        if (!q) return true;
        const item = state.supplies.find((s) => s.id === po.itemId);
        const wh = state.warehouses.find((w) => w.id === po.warehouseId);
        return [
          po.id,
          po.supplierName.en,
          po.supplierName.ar,
          po.itemId,
          po.requisitionId ?? '',
          po.batchNumber ?? '',
          item?.name.en ?? '',
          item?.name.ar ?? '',
          wh?.name.en ?? '',
          wh?.name.ar ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.purchaseOrders, state.supplies, state.warehouses, poStatusFilter, query]);

  const poMetrics = useMemo(() => {
    const openOrders = state.purchaseOrders.filter(
      (po) => po.status === 'draft' || po.status === 'ordered',
    );
    const orderedCount = state.purchaseOrders.filter((po) => po.status === 'ordered').length;
    const receivedCount = state.purchaseOrders.filter((po) => po.status === 'received').length;
    const openCommitment = openOrders.reduce((acc, po) => acc + po.quantity * po.unitCost, 0);
    return { openCount: openOrders.length, orderedCount, receivedCount, openCommitment };
  }, [state.purchaseOrders]);

  const openCreatePoModal = (prefill?: {
    itemId?: string;
    warehouseId?: string;
    quantity?: number;
    requisitionId?: string;
    notes?: string;
  }) => {
    const item = state.supplies.find((s) => s.id === prefill?.itemId) ?? state.supplies[0];
    setPoItemId(item?.id ?? '');
    setPoWhId(prefill?.warehouseId || state.warehouses[0]?.id || '');
    setPoQty(String(Math.max(1, prefill?.quantity ?? 25)));
    setPoUnitCost(String(item?.unitCost ?? 50));
    setPoSupplier(
      item?.category === 'biomedical_parts' ? 'MedTech Spare Parts Co.' : 'Gulf Clinical Supplies',
    );
    const expDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    setPoExpectedDate(expDate);
    setPoReqId(prefill?.requisitionId ?? '');
    setPoInitialStatus('ordered');
    setPoNotes(prefill?.notes ?? '');
    setPoOpen(true);
  };

  const openReceivePoModal = (po: PurchaseOrder) => {
    setReceiveTarget(po);
    setRecQty(String(po.quantity));
    setRecBatch(`BT-${po.id.slice(-4)}-${new Date().toISOString().slice(5, 10).replace('-', '')}`);
    const defaultExp = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    setRecExpiry(defaultExp);
    setRecNotes('');
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poSupplier.trim() || !poItemId || !poWhId) return;
    const res = await createPurchaseOrder({
      supplierName: poSupplier.trim(),
      itemId: poItemId,
      warehouseId: poWhId,
      quantity: Math.max(1, Number(poQty) || 1),
      unitCost: Math.max(0, Number(poUnitCost) || 0),
      expectedDate: poExpectedDate || undefined,
      requisitionId: poReqId || undefined,
      notes: poNotes.trim() || undefined,
      initialStatus: poInitialStatus,
    });
    if (res.ok) {
      setPoOpen(false);
      setTab('purchase_orders');
    }
  };

  const handleReceivePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget || !recBatch.trim() || recBusy) return;
    setRecBusy(true);
    try {
      const res = await receivePurchaseOrder({
        poId: receiveTarget.id,
        batchNumber: recBatch.trim().toUpperCase(),
        expiryDate: recExpiry || undefined,
        receivedQty: Math.max(1, Number(recQty) || receiveTarget.quantity),
        notes: recNotes.trim() || undefined,
      });
      if (res.ok) {
        setReceiveTarget(null);
      }
    } finally {
      setRecBusy(false);
    }
  };

  const handleQuarantineAllExpired = async () => {
    if (quarantineBusy) return;
    setQuarantineBusy(true);
    try {
      await quarantineExpiredLots();
    } finally {
      setQuarantineBusy(false);
    }
  };

  const handleAutoLowStock = async (itemId?: string) => {
    const busyKey = itemId ?? '__all__';
    if (autoReqBusyId) return;
    setAutoReqBusyId(busyKey);
    try {
      await autoGenerateLowStockRequisition({
        itemId,
        warehouseId: warehouseFilter !== 'all' ? warehouseFilter : undefined,
      });
    } finally {
      setAutoReqBusyId(null);
    }
  };

  const openRequisitionModal = () => {
    const defaultDeptId =
      currentUser?.departmentId ||
      (role === 'biomedical_staff'
        ? state.departments.find((d) => d.code === 'BME')?.id
        : role === 'department_custodian'
          ? state.departments.find((d) => d.code === 'ICU')?.id
          : undefined) ||
      state.departments[0]?.id ||
      '';
    const defaultItem =
      (role === 'biomedical_staff'
        ? state.supplies.find((s) => s.category === 'biomedical_parts')
        : undefined) || state.supplies[0];
    const defaultItemId = defaultItem?.id ?? '';
    // Pick warehouse with highest available stock for that item
    let bestWhId = state.warehouses[0]?.id ?? '';
    if (defaultItem) {
      let maxQty = -1;
      for (const w of state.warehouses) {
        const q = defaultItem.stockByWarehouse[w.id] ?? 0;
        if (q > maxQty) {
          maxQty = q;
          bestWhId = w.id;
        }
      }
    }
    const defaultRoleTitle =
      role === 'department_custodian'
        ? lang === 'ar'
          ? 'رئيس تمريض القسم'
          : 'Head Nurse'
        : role === 'biomedical_staff'
          ? lang === 'ar'
            ? 'مهندس أجهزة طبية'
            : 'Biomedical Engineer'
          : '';
    setReqDeptId(defaultDeptId);
    setReqLocationId('');
    setReqItemId(defaultItemId);
    setReqWhId(bestWhId);
    setReqQty(role === 'biomedical_staff' ? '2' : '10');
    setReqPriority('routine');
    setReqRoleTitle(defaultRoleTitle);
    setReqReason('');
    setReqOpen(true);
  };

  const handleAddLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lotBatch.trim()) return;
    const res = await addSupplyLot({
      itemId: lotItemId,
      warehouseId: lotWhId,
      batchNumber: lotBatch.trim().toUpperCase(),
      expiryDate: lotExpiry || undefined,
      quantity: Math.max(1, Number(lotQty) || 1),
    });
    if (res.ok) {
      setLotOpen(false);
      setLotBatch('');
      setLotExpiry('');
      setLotQty('20');
    }
  };

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createRequisition({
      departmentId: reqDeptId,
      locationId: reqLocationId || undefined,
      itemId: reqItemId,
      warehouseId: reqWhId,
      quantity: Math.max(1, Number(reqQty) || 1),
      priority: reqPriority,
      requesterTitle: reqRoleTitle.trim()
        ? { en: reqRoleTitle.trim(), ar: reqRoleTitle.trim() }
        : undefined,
      reason: reqReason.trim() || undefined,
    });
    if (res.ok) {
      setReqOpen(false);
      setTab('requisitions');
      setReqQty('10');
      setReqLocationId('');
      setReqReason('');
    }
  };

  const handleReviewDecision = async (decision: 'approved' | 'rejected' | 'fulfilled') => {
    if (!reviewTarget || reviewSubmitting) return;
    setReviewSubmitting(true);
    try {
      const res = await reviewRequisition(
        reviewTarget.id,
        decision,
        reviewNote.trim() || undefined,
      );
      if (res.ok) {
        setReviewTarget(null);
        setReviewNote('');
      }
    } finally {
      setReviewSubmitting(false);
    }
  };

  const reqStatusStyle: Record<RequisitionStatus, string> = {
    pending: 'text-amber-700',
    approved: 'text-emerald-700',
    fulfilled: 'text-emerald-700',
    rejected: 'text-red-700',
  };

  const reqPriorityStyle: Record<RequisitionPriority, string> = {
    critical: 'text-red-700',
    urgent: 'text-amber-700',
    routine: 'text-slate-500',
  };

  const reqPriorityLabel = (p: RequisitionPriority) => {
    if (p === 'critical') return lang === 'ar' ? 'حرج' : 'Critical';
    if (p === 'urgent') return lang === 'ar' ? 'عاجل' : 'Urgent';
    return lang === 'ar' ? 'روتيني' : 'Routine';
  };

  const reqStatusLabel = (req: Requisition) => {
    if (req.status === 'pending') return lang === 'ar' ? 'بانتظار الاعتماد' : 'Pending Approval';
    if (req.status === 'approved') {
      return req.deductedMovementId
        ? lang === 'ar'
          ? 'معتمد · تم الخصم تلقائياً'
          : 'Approved · Auto-Deducted'
        : lang === 'ar'
          ? 'معتمد'
          : 'Approved';
    }
    if (req.status === 'fulfilled') return lang === 'ar' ? 'تم الصرف' : 'Fulfilled';
    return lang === 'ar' ? 'مرفوض' : 'Rejected';
  };

  const openMovementModal = (itemId?: string, type: StockMovementType = 'receipt') => {
    setMoveItemId(itemId || state.supplies[0]?.id || '');
    setMoveType(type);
    setMoveQty('10');
    setMoveDelta('5');
    setMoveLotId('');
    setMoveRef('');
    setMoveNotes('');
    setMoveError(null);
    setMoveOpen(true);
  };

  const handleMoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMoveError(null);
    const res = await recordStockMovement({
      itemId: moveItemId,
      type: moveType,
      quantity: Math.max(1, Number(moveQty) || 0),
      delta: Number(moveDelta) || 0,
      fromWarehouseId: moveType === 'issue' || moveType === 'transfer' ? fromWh : undefined,
      toWarehouseId:
        moveType === 'receipt' ||
        moveType === 'return' ||
        moveType === 'transfer' ||
        moveType === 'adjustment'
          ? toWh
          : undefined,
      departmentId: moveType === 'issue' ? targetDept : undefined,
      lotId: (moveType === 'issue' || moveType === 'transfer') && moveLotId ? moveLotId : undefined,
      reference: moveRef,
      notes: moveNotes.trim() || undefined,
    });
    if (res.ok) {
      setMoveOpen(false);
    } else if (res.error) {
      setMoveError(res.error);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNameEn.trim() || !newSku.trim()) return;
    const res = await createSupplyItem({
      sku: newSku,
      name: { en: newNameEn.trim(), ar: newNameAr.trim() || newNameEn.trim() },
      category: newCat,
      unit: { en: newUnitEn.trim() || 'Unit', ar: newUnitAr.trim() || 'وحدة' },
      minStock: Number(newMin) || 0,
      batchNumber: newBatch.trim() || 'BT-NEW',
      expiryDate: newExpiry || undefined,
      unitCost: Number(newCost) || 0,
      initialWarehouseId: newWh,
      initialQty: Math.max(0, Number(newQty) || 0),
    });
    if (res.ok) {
      setAddOpen(false);
      setNewSku('');
      setNewNameEn('');
      setNewNameAr('');
      setNewBatch('');
      setNewExpiry('');
    }
  };

  const handleExport = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (tab === 'catalogue') {
      downloadCsv(
        `mandab-inventory-${today}.csv`,
        [
          'SKU',
          'Name (EN)',
          'Name (AR)',
          'Category',
          'Unit',
          'Total Qty',
          'Min Stock',
          'Batch',
          'Expiry',
        ],
        filteredSupplies.map((item) => [
          item.sku,
          item.name.en,
          item.name.ar,
          t.supplyCategories[item.category],
          localize(item.unit, lang),
          Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0),
          item.minStock,
          item.batchNumber,
          item.expiryDate ?? '',
        ]),
      );
    } else if (tab === 'lots') {
      downloadCsv(
        `mandab-supply-lots-${today}.csv`,
        ['Lot ID', 'Batch', 'SKU', 'Item', 'Warehouse', 'Expiry Date', 'Quantity', 'Received At'],
        sortedLots.map((lot) => {
          const item = state.supplies.find((s) => s.id === lot.itemId);
          const wh = state.warehouses.find((w) => w.id === lot.warehouseId);
          return [
            lot.id,
            lot.batchNumber,
            lot.itemId,
            item ? localize(item.name, lang) : lot.itemId,
            wh ? localize(wh.name, lang) : lot.warehouseId,
            lot.expiryDate ?? '',
            lot.quantity,
            lot.receivedAt,
          ];
        }),
      );
    } else if (tab === 'requisitions') {
      downloadCsv(
        `mandab-requisitions-${today}.csv`,
        [
          'Request ID',
          'Department',
          'SKU',
          'Item',
          'Warehouse',
          'Quantity',
          'Status',
          'Requested By',
          'Reason',
          'Created At',
        ],
        filteredRequisitions.map((r) => {
          const item = state.supplies.find((s) => s.id === r.itemId);
          const dept = state.departments.find((d) => d.id === r.departmentId);
          const wh = state.warehouses.find((w) => w.id === r.warehouseId);
          return [
            r.id,
            dept ? localize(dept.name, lang) : r.departmentId,
            r.itemId,
            item ? localize(item.name, lang) : r.itemId,
            wh ? localize(wh.name, lang) : r.warehouseId,
            r.quantity,
            r.status,
            localize(r.requestedBy, lang),
            r.reason ?? '',
            r.createdAt,
          ];
        }),
      );
    } else if (tab === 'purchase_orders') {
      downloadCsv(
        `mandab-purchase-orders-${today}.csv`,
        [
          'PO ID',
          'Supplier',
          'SKU',
          'Item',
          'Warehouse',
          'Qty',
          'Total Cost',
          'Status',
          'Expected Date',
          'Batch',
          'Created At',
        ],
        filteredPurchaseOrders.map((po) => {
          const item = state.supplies.find((s) => s.id === po.itemId);
          const wh = state.warehouses.find((w) => w.id === po.warehouseId);
          return [
            po.id,
            localize(po.supplierName, lang),
            po.itemId,
            item ? localize(item.name, lang) : po.itemId,
            wh ? localize(wh.name, lang) : po.warehouseId,
            po.quantity,
            po.quantity * po.unitCost,
            po.status,
            po.expectedDate ?? '',
            po.batchNumber ?? '',
            po.createdAt,
          ];
        }),
      );
    } else {
      downloadCsv(
        `mandab-stock-movements-${today}.csv`,
        ['Movement ID', 'Timestamp', 'SKU', 'Type', 'Quantity', 'Reference', 'Performed By'],
        filteredMovements.map((m) => [
          m.id,
          m.timestamp,
          m.itemId,
          t.movementTypes[m.type],
          m.type === 'adjustment' ? (m.delta ?? 0) : m.quantity,
          m.reference,
          localize(m.performedBy, lang),
        ]),
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <FluentPageHeader
        title={t.inventory.title}
        subtitle={t.inventory.subtitle}
        actions={
          <>
            {can('export:csv') && (
              <button type="button" onClick={handleExport} className={fluentBtnSecondary}>
                <Download className="w-4 h-4 text-[var(--muted)]" />
                {t.common.exportCsv}
              </button>
            )}
            {can('requisition:create') && (
              <button type="button" onClick={openRequisitionModal} className={fluentBtnSecondary}>
                <ClipboardList className="w-4 h-4 text-[var(--primary)]" />
                {lang === 'ar' ? 'تقديم طلب صرف' : 'Request Stock'}
              </button>
            )}
            {can('po:manage') && (
              <button
                type="button"
                onClick={() => openCreatePoModal()}
                className={fluentBtnSecondary}
              >
                <ShoppingCart className="w-4 h-4 text-[var(--primary)]" />
                {lang === 'ar' ? 'أمر شراء جديد' : 'New PO'}
              </button>
            )}
            {can('inventory:move') && (
              <button
                type="button"
                onClick={() => openMovementModal()}
                className={fluentBtnSecondary}
              >
                <ArrowLeftRight className="w-4 h-4 text-[var(--primary)]" />
                {t.inventory.recordMovement}
              </button>
            )}
            {can('inventory:create') && (
              <button
                type="button"
                onClick={() => openCrudPage('supply', 'create')}
                className={fluentBtnPrimary}
              >
                <Plus className="w-4 h-4" />
                {t.inventory.addItem}
              </button>
            )}
          </>
        }
      />

      {/* Fluent 2 Pivot Tabs */}
      <FluentPivot
        ariaLabel={t.inventory.title}
        value={tab}
        onChange={setTab}
        items={[
          { id: 'catalogue', label: t.inventory.tabCatalogue },
          {
            id: 'lots',
            label: lang === 'ar' ? 'التشغيلات والصلاحية' : 'Lots & Expiry',
            count: lotStats.unquarantinedExpired.length + lotStats.quarantinedActive.length,
            countTone: 'err',
          },
          {
            id: 'requisitions',
            label: lang === 'ar' ? 'طلبات الصرف' : 'Requisitions',
            count: state.requisitions.filter((r) => r.status === 'pending').length,
            countTone: 'warn',
          },
          {
            id: 'purchase_orders',
            label: lang === 'ar' ? 'أوامر الشراء' : 'Purchase Orders',
            count: poMetrics.openCount,
            countTone: 'info',
          },
          { id: 'ledger', label: t.inventory.tabLedger },
        ]}
      />

      {/* Search & Contextual Filters */}
      <div className="fluent-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="fluent-input w-full min-h-[40px] sm:min-h-[36px] ps-9 pe-3 text-sm"
          />
        </div>

        {tab === 'catalogue' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
            >
              <option value="all">{t.inventory.allWarehouses}</option>
              {state.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {localize(w.name, lang)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setLowOnly((v) => !v)}
              className={`min-h-[40px] sm:min-h-[36px] px-3 text-xs font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer ${
                lowOnly
                  ? 'bg-[var(--status-err-bg)] border-[var(--status-err)]/40 text-[var(--status-err)]'
                  : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {t.inventory.filterLowStock}
            </button>
          </div>
        )}

        {tab === 'requisitions' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reqPriorityFilter}
              onChange={(e) => setReqPriorityFilter(e.target.value as 'all' | RequisitionPriority)}
              className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
            >
              <option value="all">{lang === 'ar' ? 'كل الأولويات' : 'All Priorities'}</option>
              <option value="critical">{lang === 'ar' ? 'حرج' : 'Critical'}</option>
              <option value="urgent">{lang === 'ar' ? 'عاجل' : 'Urgent'}</option>
              <option value="routine">{lang === 'ar' ? 'روتيني' : 'Routine'}</option>
            </select>
            <select
              value={reqDeptFilter}
              onChange={(e) => setReqDeptFilter(e.target.value)}
              className="fluent-input min-h-[40px] sm:min-h-[36px] px-3 text-xs sm:text-sm"
            >
              <option value="all">{lang === 'ar' ? 'كل الأقسام' : 'All Departments'}</option>
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {localize(d.name, lang)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Catalogue Table */}
      {tab === 'catalogue' ? (
        <div className="space-y-3">
          {lowStockSummary.lowItems.length > 0 && (
            <FluentMessageBar
              intent="warning"
              icon={AlertTriangle}
              action={
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!lowOnly && (
                    <button
                      type="button"
                      onClick={() => setLowOnly(true)}
                      className={fluentBtnSecondary}
                    >
                      {t.inventory.filterLowStock}
                    </button>
                  )}
                  {can('requisition:create') && lowStockSummary.needingReq.length > 0 && (
                    <button
                      type="button"
                      disabled={autoReqBusyId !== null}
                      onClick={() => handleAutoLowStock()}
                      className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 text-xs font-semibold text-white bg-[#bc4b09] hover:bg-[#9c3e07] disabled:opacity-50 rounded whitespace-nowrap cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {lang === 'ar'
                        ? `طلب تعويض تلقائي للكل (${formatNumber(lowStockSummary.needingReq.length, lang)})`
                        : `Auto-Request All (${formatNumber(lowStockSummary.needingReq.length, lang)})`}
                    </button>
                  )}
                </div>
              }
            >
              {lang === 'ar'
                ? `${formatNumber(lowStockSummary.lowItems.length, lang)} أصناف عند الحد الأدنى أو دونه (${formatNumber(lowStockSummary.needingReq.length, lang)} دون طلب صرف مفتوح).`
                : `${formatNumber(lowStockSummary.lowItems.length, lang)} item(s) at or below minimum stock (${formatNumber(lowStockSummary.needingReq.length, lang)} without a pending requisition).`}
            </FluentMessageBar>
          )}

          {!hydrated ? (
            <SkeletonTable rows={6} cols={6} />
          ) : (
            <div className="fluent-card overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border)]">
                <DataTableToolbar
                  lang={lang}
                  tableKey="inventory_catalogue"
                  density={tableDensity}
                  onDensityChange={setTableDensity}
                  savedViews={savedViews}
                  currentFilters={{ query, warehouse: warehouseFilter, lowOnly }}
                  onApplyView={(v) => {
                    setTableDensity(v.density);
                    if (typeof v.filters.query === 'string') setQuery(v.filters.query);
                    if (typeof v.filters.warehouse === 'string')
                      setWarehouseFilter(v.filters.warehouse);
                    if (typeof v.filters.lowOnly === 'boolean') setLowOnly(v.filters.lowOnly);
                  }}
                  onSaveView={saveTableView}
                  onDeleteView={deleteTableView}
                  resultCount={filteredSupplies.length}
                  rightSlot={
                    <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
                  }
                />
              </div>
              {viewLayout === 'grid' ? (
                <div className="p-3.5 sm:p-4 bg-[var(--background)]/40">
                  {filteredSupplies.length === 0 ? (
                    <EmptyState
                      title={t.common.noResults}
                      actionLabel={t.common.resetFilters}
                      onAction={() => {
                        setQuery('');
                        setWarehouseFilter('all');
                        setLowOnly(false);
                      }}
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      {filteredSupplies.map((item) => {
                        const globalTotal = Object.values(item.stockByWarehouse).reduce(
                          (a, b) => a + b,
                          0,
                        );
                        const shownTotal =
                          warehouseFilter === 'all'
                            ? globalTotal
                            : (item.stockByWarehouse[warehouseFilter] ?? 0);
                        const isLow = globalTotal <= item.minStock;
                        const daysLeft = getDaysUntil(item.expiryDate);
                        return (
                          <article
                            key={item.id}
                            onClick={() => openCrudPage('supply', 'view', item.id)}
                            className="fluent-card p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[var(--primary)]/50 transition-all"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-mono text-xs font-semibold text-[var(--primary)] truncate">
                                  {item.sku}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold shrink-0 ${isLow ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}
                                >
                                  {isLow ? t.inventory.lowStockFlag : t.inventory.nominalFlag}
                                </span>
                              </div>
                              <div>
                                <h3 className="text-sm font-semibold text-[var(--foreground)] leading-snug line-clamp-2">
                                  {localize(item.name, lang)}
                                </h3>
                                <p className="text-xs text-[var(--muted)] mt-0.5 truncate">
                                  {t.supplyCategories[item.category]} · {item.batchNumber}
                                </p>
                              </div>
                              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-[var(--border)] text-[11px]">
                                <div>
                                  <div className="text-[var(--muted)]">
                                    {t.inventory.totalOnHand}
                                  </div>
                                  <div
                                    className={`font-mono font-bold tabular-nums ${isLow ? 'text-red-700 dark:text-red-400' : 'text-[var(--foreground)]'}`}
                                  >
                                    {formatNumber(shownTotal, lang)} {localize(item.unit, lang)}
                                  </div>
                                </div>
                                <div className="text-end">
                                  <div className="text-[var(--muted)]">{t.inventory.minStock}</div>
                                  <div className="font-mono font-semibold text-[var(--foreground)] tabular-nums">
                                    {formatNumber(item.minStock, lang)} ·{' '}
                                    {formatCurrency(item.unitCost, lang)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[var(--muted)]">{t.inventory.expiry}</div>
                                  <div
                                    className={`font-mono ${daysLeft !== null && daysLeft <= 0 ? 'text-red-700 font-semibold' : daysLeft !== null && daysLeft <= 90 ? 'text-amber-700 font-semibold' : 'text-[var(--foreground)]'}`}
                                  >
                                    {item.expiryDate ?? '—'}
                                  </div>
                                </div>
                                <div className="text-end">
                                  <div className="text-[var(--muted)]">
                                    {lang === 'ar' ? 'الصلاحية' : 'Status'}
                                  </div>
                                  <div className="font-medium text-[var(--foreground)]">
                                    {daysLeft !== null && daysLeft <= 0
                                      ? t.inventory.expiredFlag
                                      : daysLeft !== null && daysLeft <= 90
                                        ? t.inventory.expiringSoonFlag
                                        : lang === 'ar'
                                          ? 'سارية'
                                          : 'Valid'}
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div
                              className="flex items-center justify-between gap-1 pt-2.5 border-t border-[var(--border)]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => openCrudPage('supply', 'view', item.id)}
                                className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded text-xs font-medium text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer flex-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'عرض' : 'View'}</span>
                              </button>
                              {can('inventory:create') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('supply', 'edit', item.id)}
                                  aria-label={t.common.edit}
                                  title={t.common.edit}
                                  className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCrudPage('supply', 'print', item.id)}
                                aria-label={lang === 'ar' ? 'طباعة' : 'Print'}
                                title={lang === 'ar' ? 'طباعة' : 'Print'}
                                className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              {can('inventory:create') && (
                                <button
                                  type="button"
                                  onClick={() => openCrudPage('supply', 'delete', item.id)}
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
                        <th className="px-4 py-3 text-start whitespace-nowrap">
                          {t.inventory.sku}
                        </th>
                        <th className="px-4 py-3 text-start whitespace-nowrap">
                          {t.inventory.itemName}
                        </th>
                        <th className="px-4 py-3 text-start whitespace-nowrap">
                          {t.inventory.batch} / {t.inventory.expiry}
                        </th>
                        <th className="px-4 py-3 text-end whitespace-nowrap">
                          {t.inventory.totalOnHand}
                        </th>
                        <th className="px-4 py-3 text-start whitespace-nowrap">
                          {t.common.status}
                        </th>
                        <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSupplies.length === 0 ? (
                        <tr>
                          <td colSpan={6}>
                            <EmptyState
                              title={t.common.noResults}
                              actionLabel={t.common.resetFilters}
                              onAction={() => {
                                setQuery('');
                                setWarehouseFilter('all');
                                setLowOnly(false);
                              }}
                            />
                          </td>
                        </tr>
                      ) : (
                        filteredSupplies.map((item) => {
                          const globalTotal = Object.values(item.stockByWarehouse).reduce(
                            (a, b) => a + b,
                            0,
                          );
                          const shownTotal =
                            warehouseFilter === 'all'
                              ? globalTotal
                              : (item.stockByWarehouse[warehouseFilter] ?? 0);
                          const isLow = globalTotal <= item.minStock;
                          const daysLeft = getDaysUntil(item.expiryDate);
                          const whBreakdown = Object.entries(item.stockByWarehouse)
                            .filter(([, q]) => q > 0)
                            .map(([whId, q]) => {
                              const wh = state.warehouses.find((w) => w.id === whId);
                              return `${wh?.code ?? whId}: ${q}`;
                            })
                            .join(' · ');

                          return (
                            <tr
                              key={item.id}
                              onClick={() => openDrawer('supply', item.id)}
                              className={`hover:bg-slate-50/70 transition-colors cursor-pointer ${invDc.row}`}
                            >
                              <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                                <span className="font-mono text-xs font-medium text-teal-800">
                                  {item.sku}
                                </span>
                                <span className="text-[11px] text-slate-500 ms-1.5">
                                  · {t.supplyCategories[item.category]}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                                <div className="flex items-center gap-1.5 max-w-[300px] truncate">
                                  <span className="font-medium text-slate-900 truncate">
                                    {localize(item.name, lang)}
                                  </span>
                                  <span className="text-xs text-slate-500 font-mono shrink-0">
                                    · {whBreakdown || '—'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-2.5 align-middle whitespace-nowrap text-xs">
                                <span className="font-mono text-slate-800">{item.batchNumber}</span>
                                <span
                                  className={`ms-1.5 font-mono ${
                                    daysLeft !== null && daysLeft <= 0
                                      ? 'text-red-700 font-medium'
                                      : daysLeft !== null && daysLeft <= 90
                                        ? 'text-amber-700 font-medium'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  · {item.expiryDate ?? '—'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 align-middle text-end whitespace-nowrap">
                                <span
                                  className={`font-mono font-semibold tabular-nums ${
                                    isLow ? 'text-red-700' : 'text-slate-900'
                                  }`}
                                >
                                  {formatNumber(shownTotal, lang)}{' '}
                                  <span className="font-sans text-xs font-normal text-slate-500">
                                    {localize(item.unit, lang)}
                                  </span>
                                </span>
                                <span className="text-[11px] text-slate-500 font-mono tabular-nums ms-1.5">
                                  · {t.inventory.minStock}: {formatNumber(item.minStock, lang)} ·{' '}
                                  {formatCurrency(item.unitCost, lang)}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 align-middle whitespace-nowrap text-xs font-medium">
                                <div className="inline-flex items-center gap-1.5">
                                  {isLow ? (
                                    <span className="text-red-700">{t.inventory.lowStockFlag}</span>
                                  ) : (
                                    <span className="text-emerald-700">
                                      {t.inventory.nominalFlag}
                                    </span>
                                  )}
                                  {daysLeft !== null && daysLeft <= 90 && (
                                    <span
                                      className={daysLeft <= 0 ? 'text-red-700' : 'text-amber-700'}
                                    >
                                      ·{' '}
                                      {daysLeft <= 0
                                        ? t.inventory.expiredFlag
                                        : t.inventory.expiringSoonFlag}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td
                                className="px-4 py-2.5 align-middle text-end whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1">
                                  {isLow &&
                                    can('requisition:create') &&
                                    (() => {
                                      const pendingReq = lowStockSummary.pendingByItemId.get(
                                        item.id,
                                      );
                                      if (pendingReq) {
                                        return (
                                          <button
                                            type="button"
                                            onClick={() => setTab('requisitions')}
                                            className="px-2 py-1.5 text-xs font-mono font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer"
                                          >
                                            {pendingReq.id}
                                          </button>
                                        );
                                      }
                                      return (
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={autoReqBusyId !== null}
                                            onClick={() => handleAutoLowStock(item.id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 disabled:opacity-50 rounded-md cursor-pointer"
                                          >
                                            <Zap className="w-3.5 h-3.5 text-amber-700" />
                                            {lang === 'ar' ? 'طلب تلقائي' : 'Auto-Request'}
                                          </button>
                                          {can('po:manage') && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const reorderQty = Math.max(
                                                  10,
                                                  item.minStock * 2 - globalTotal,
                                                );
                                                openCreatePoModal({
                                                  itemId: item.id,
                                                  warehouseId:
                                                    warehouseFilter !== 'all'
                                                      ? warehouseFilter
                                                      : state.warehouses[0]?.id,
                                                  quantity: reorderQty,
                                                  notes: `Low-stock replenishment (${globalTotal} / min ${item.minStock})`,
                                                });
                                              }}
                                              title={
                                                lang === 'ar'
                                                  ? 'إنشاء أمر شراء'
                                                  : 'Create Purchase Order'
                                              }
                                              className="p-1.5 rounded-md text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 cursor-pointer"
                                            >
                                              <ShoppingCart className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  <button
                                    type="button"
                                    onClick={() => openCrudPage('supply', 'view', item.id)}
                                    title={lang === 'ar' ? 'عرض صفحة كاملة' : 'View Full Page'}
                                    className="p-1.5 rounded-md text-slate-500 hover:text-teal-800 hover:bg-teal-50 cursor-pointer"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  {can('inventory:create') && (
                                    <button
                                      type="button"
                                      onClick={() => openCrudPage('supply', 'edit', item.id)}
                                      title={t.common.edit}
                                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openCrudPage('supply', 'print', item.id)}
                                    title={lang === 'ar' ? 'صفحة الطباعة' : 'Print Sheet'}
                                    className="p-1.5 rounded text-slate-500 hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] cursor-pointer"
                                  >
                                    <Printer className="w-4 h-4" />
                                  </button>
                                  {can('inventory:create') && (
                                    <button
                                      type="button"
                                      onClick={() => openCrudPage('supply', 'delete', item.id)}
                                      title={lang === 'ar' ? 'حذف الصنف' : 'Delete Item'}
                                      className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                  {can('inventory:move') && (
                                    <button
                                      type="button"
                                      onClick={() => openMovementModal(item.id, 'issue')}
                                      className="px-2.5 py-1.5 text-xs font-medium text-[var(--primary)] bg-[var(--primary-soft)] hover:opacity-90 border border-[var(--primary)]/20 rounded cursor-pointer"
                                    >
                                      {t.inventory.recordMovement}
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
        </div>
      ) : tab === 'lots' ? (
        /* Lots & Expiry (FEFO + Quarantine Lock) */
        <div className="space-y-3">
          {(lotStats.unquarantinedExpired.length > 0 || lotStats.quarantinedActive.length > 0) && (
            <div className="bg-red-50/80 border border-red-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-red-950">
                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `${formatNumber(lotStats.unquarantinedExpired.length, lang)} تشغيلة منتهية الصلاحية غير محجورة · ${formatNumber(lotStats.quarantinedActive.length, lang)} تشغيلة محجورة مخزنياً ومقفلة عن الصرف.`
                    : `${formatNumber(lotStats.unquarantinedExpired.length, lang)} expired lot(s) awaiting formal quarantine · ${formatNumber(lotStats.quarantinedActive.length, lang)} lot(s) actively quarantined & blocked from FEFO issuance.`}
                </span>
              </div>
              {(can('inventory:adjust') || can('inventory:move')) &&
                lotStats.unquarantinedExpired.length > 0 && (
                  <button
                    type="button"
                    disabled={quarantineBusy}
                    onClick={handleQuarantineAllExpired}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-md whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {lang === 'ar'
                      ? `حجر المنتهي تلقائياً (${formatNumber(lotStats.unquarantinedExpired.length, lang)})`
                      : `Auto-Quarantine Expired (${formatNumber(lotStats.unquarantinedExpired.length, lang)})`}
                  </button>
                )}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                {lang === 'ar'
                  ? 'مرتبة حسب الأقرب انتهاءً (FEFO) — التشغيلات المنتهية أو المحجورة مقفلة تلقائياً عن الصرف والتحويل.'
                  : 'Sorted First-Expired, First-Out (FEFO) — expired and quarantined batches are automatically locked against issuance & transfers.'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
                {can('inventory:move') && (
                  <button
                    type="button"
                    onClick={() => {
                      setLotItemId(state.supplies[0]?.id ?? '');
                      setLotWhId(state.warehouses[0]?.id ?? '');
                      setLotOpen(true);
                    }}
                    className="inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {lang === 'ar' ? 'إضافة تشغيلة' : 'Add Lot'}
                  </button>
                )}
              </div>
            </div>
            {viewLayout === 'grid' ? (
              sortedLots.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  {t.common.noResults}
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sortedLots.map((lot) => {
                    const item = state.supplies.find((s) => s.id === lot.itemId);
                    const wh = state.warehouses.find((w) => w.id === lot.warehouseId);
                    const days = getDaysUntil(lot.expiryDate);
                    const isExpired = days !== null && days <= 0;
                    const isLocked = Boolean(lot.quarantined) || isExpired;
                    return (
                      <article
                        key={lot.id}
                        className={`fluent-card p-3.5 flex flex-col justify-between gap-3 ${lot.quarantined ? 'border-red-200 bg-red-50/20' : ''}`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono text-xs font-semibold text-teal-800 block">
                                {lot.batchNumber}
                              </span>
                              <h4 className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                                {item ? localize(item.name, lang) : lot.itemId}
                              </h4>
                              <p className="text-xs text-slate-500 truncate">
                                {wh ? localize(wh.name, lang) : lot.warehouseId}
                              </p>
                            </div>
                            <span className="font-mono text-base font-semibold tabular-nums text-slate-900 shrink-0">
                              {formatNumber(lot.quantity, lang)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                            <span
                              className={`font-mono ${isExpired ? 'text-red-700 font-semibold' : 'text-slate-600'}`}
                            >
                              {t.inventory.expiry}: {lot.expiryDate ?? '—'}
                            </span>
                            {lot.quarantined ? (
                              <span className="text-red-700 font-semibold">
                                {lang === 'ar' ? 'محجور مخزنياً' : 'Quarantined'}
                              </span>
                            ) : lot.quantity === 0 ? (
                              <span className="text-slate-400">
                                {lang === 'ar' ? 'مستنفدة' : 'Depleted'}
                              </span>
                            ) : isExpired ? (
                              <span className="text-red-700 font-semibold">
                                {t.inventory.expiredFlag}
                              </span>
                            ) : days !== null && days <= 90 ? (
                              <span className="text-amber-700">
                                {lang === 'ar' ? `${days} يوم` : `${days}d left`}
                              </span>
                            ) : (
                              <span className="text-emerald-700">{t.inventory.nominalFlag}</span>
                            )}
                          </div>
                        </div>
                        {lot.quantity > 0 && (can('inventory:adjust') || can('inventory:move')) && (
                          <div className="pt-2 border-t border-slate-100 flex justify-end">
                            {lot.quarantined ? (
                              <button
                                type="button"
                                onClick={() => toggleLotQuarantine(lot.id, false)}
                                className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                {lang === 'ar' ? 'رفع الحجر' : 'Release'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleLotQuarantine(
                                    lot.id,
                                    true,
                                    isExpired ? 'Expired batch lock' : 'Manual quality hold',
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-medium rounded-md border cursor-pointer ${
                                  isLocked
                                    ? 'text-white bg-red-700 hover:bg-red-800 border-red-700'
                                    : 'text-red-700 bg-red-50 hover:bg-red-100 border-red-200'
                                }`}
                              >
                                <Lock className="w-3.5 h-3.5" />
                                {lang === 'ar' ? 'حجر' : 'Quarantine'}
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-start border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {t.inventory.batch}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {t.inventory.itemName}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'المستودع' : 'Warehouse'}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {t.inventory.expiry}
                      </th>
                      <th className="px-4 py-3 text-end whitespace-nowrap">
                        {t.inventory.quantity}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                      <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedLots.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                          {t.common.noResults}
                        </td>
                      </tr>
                    ) : (
                      sortedLots.map((lot) => {
                        const item = state.supplies.find((s) => s.id === lot.itemId);
                        const wh = state.warehouses.find((w) => w.id === lot.warehouseId);
                        const days = getDaysUntil(lot.expiryDate);
                        const isExpired = days !== null && days <= 0;
                        const isLocked = Boolean(lot.quarantined) || isExpired;
                        return (
                          <tr
                            key={lot.id}
                            className={`hover:bg-slate-50/70 ${lot.quarantined ? 'bg-red-50/30' : ''}`}
                          >
                            <td className="px-4 py-2.5 font-mono text-xs font-medium text-teal-800 whitespace-nowrap align-middle">
                              {lot.batchNumber}
                              <span className="text-[11px] text-slate-400 font-normal ms-1.5">
                                · {formatDate(lot.receivedAt, lang)}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                              <span className="font-medium text-slate-900">
                                {item ? localize(item.name, lang) : lot.itemId}
                              </span>
                              <span className="text-xs font-mono text-slate-500 ms-1.5">
                                · {lot.itemId}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap align-middle">
                              {wh ? localize(wh.name, lang) : lot.warehouseId}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap align-middle">
                              <span
                                className={
                                  isExpired ? 'text-red-700 font-semibold' : 'text-slate-700'
                                }
                              >
                                {lot.expiryDate ?? '—'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums whitespace-nowrap align-middle">
                              {formatNumber(lot.quantity, lang)}
                            </td>
                            <td
                              className="px-4 py-2.5 text-xs font-medium whitespace-nowrap align-middle"
                              title={lot.quarantineReason || undefined}
                            >
                              {lot.quarantined ? (
                                <span className="text-red-700 font-semibold">
                                  {lang === 'ar' ? 'محجور مخزنياً' : 'Quarantined'}
                                  {isExpired ? (lang === 'ar' ? ' · منتهي' : ' · Expired') : ''}
                                </span>
                              ) : lot.quantity === 0 ? (
                                <span className="text-slate-400">
                                  {lang === 'ar' ? 'مستنفدة' : 'Depleted'}
                                </span>
                              ) : isExpired ? (
                                <span className="text-red-700 font-semibold">
                                  {t.inventory.expiredFlag} · {lang === 'ar' ? 'مقفل' : 'Locked'}
                                </span>
                              ) : days !== null && days <= 90 ? (
                                <span className="text-amber-700">
                                  {lang === 'ar' ? `${days} يوم` : `${days}d left`}
                                </span>
                              ) : (
                                <span className="text-emerald-700">{t.inventory.nominalFlag}</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-end whitespace-nowrap align-middle">
                              {lot.quantity > 0 &&
                              (can('inventory:adjust') || can('inventory:move')) ? (
                                lot.quarantined ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleLotQuarantine(lot.id, false)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
                                  >
                                    <Unlock className="w-3 h-3" />
                                    {lang === 'ar' ? 'رفع الحجر' : 'Release'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleLotQuarantine(
                                        lot.id,
                                        true,
                                        isExpired ? 'Expired batch lock' : 'Manual quality hold',
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                      isLocked
                                        ? 'text-white bg-red-700 hover:bg-red-800 border-red-700'
                                        : 'text-red-700 bg-red-50 hover:bg-red-100 border-red-200'
                                    }`}
                                  >
                                    <Lock className="w-3 h-3" />
                                    {lang === 'ar' ? 'حجر' : 'Quarantine'}
                                  </button>
                                )
                              ) : (
                                <span className="text-xs text-slate-400 font-mono">—</span>
                              )}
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
        </div>
      ) : tab === 'requisitions' ? (
        /* Departmental Supply Requisition & Approval Queue */
        <div className="space-y-4">
          {/* Queue KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'طلبات بانتظار الاعتماد' : 'Pending Approval Queue'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
                {formatNumber(queueMetrics.pendingCount, lang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'طلبات حرجة وعاجلة' : 'Urgent & Critical Pending'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-red-700 mt-1">
                {formatNumber(queueMetrics.urgentPending, lang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'معتمدة (خصم تلقائي)' : 'Approved (Auto-Deducted)'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                {formatNumber(queueMetrics.approvedCount, lang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'تحذيرات عجز المخزون' : 'Stock Shortfall Warnings'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatNumber(queueMetrics.shortfallCount, lang)}
              </p>
            </div>
          </div>

          {/* Queue Status Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
              {(
                [
                  { id: 'all', en: 'All Requests', ar: 'جميع الطلبات' },
                  { id: 'pending', en: 'Pending Approval', ar: 'بانتظار الاعتماد' },
                  { id: 'approved', en: 'Approved & Deducted', ar: 'معتمدة ومخصومة' },
                  { id: 'rejected', en: 'Rejected', ar: 'مرفوضة' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setReqStatusFilter(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    reqStatusFilter === item.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'ar' ? item.ar : item.en}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <p className="hidden xl:block text-xs text-slate-500">
                {lang === 'ar'
                  ? 'اعتماد الطلب يخصم الكمية تلقائياً من المستودع والتشغيلات (FEFO) ويسجل حركة صرف.'
                  : 'Approving a request automatically deducts warehouse stock, consumes FEFO lots, and logs an issue movement.'}
              </p>
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
            </div>
          </div>

          {/* Approval Queue Table / Grid */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {viewLayout === 'grid' ? (
              filteredRequisitions.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  {t.common.noResults}
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredRequisitions.map((req) => {
                    const item = state.supplies.find((s) => s.id === req.itemId);
                    const dept = state.departments.find((d) => d.id === req.departmentId);
                    const wh = state.warehouses.find((w) => w.id === req.warehouseId);
                    const avail = item?.stockByWarehouse[req.warehouseId] ?? 0;
                    const isShort = req.status === 'pending' && avail < req.quantity;
                    const priority = req.priority || 'routine';
                    return (
                      <article
                        key={req.id}
                        className="fluent-card p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span className="font-mono font-semibold text-teal-800">
                                  {req.id}
                                </span>
                                <span
                                  className={`font-semibold uppercase ${reqPriorityStyle[priority]}`}
                                >
                                  · {reqPriorityLabel(priority)}
                                </span>
                              </div>
                              <h4 className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                                {item ? localize(item.name, lang) : req.itemId}
                              </h4>
                              <p className="text-xs text-slate-500 truncate">
                                {dept ? localize(dept.name, lang) : req.departmentId} ·{' '}
                                {localize(req.requestedBy, lang)}
                              </p>
                            </div>
                            <span className="font-mono text-base font-semibold tabular-nums text-slate-900 shrink-0">
                              {formatNumber(req.quantity, lang)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                            <span className="text-slate-600 truncate">
                              {wh ? localize(wh.name, lang) : req.warehouseId}
                            </span>
                            <span className={`font-medium shrink-0 ${reqStatusStyle[req.status]}`}>
                              {reqStatusLabel(req)}
                            </span>
                          </div>
                          {req.status === 'pending' && (
                            <p
                              className={`text-[11px] font-mono tabular-nums font-medium ${isShort ? 'text-red-700' : 'text-emerald-700'}`}
                            >
                              {isShort
                                ? lang === 'ar'
                                  ? `عجز (${avail} متوفر)`
                                  : `Shortfall (${avail} on hand)`
                                : lang === 'ar'
                                  ? `متوفر: ${avail}`
                                  : `On hand: ${avail}`}
                            </p>
                          )}
                        </div>
                        {req.status === 'pending' ? (
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                            {can('po:manage') && (
                              <button
                                type="button"
                                onClick={() =>
                                  openCreatePoModal({
                                    itemId: req.itemId,
                                    warehouseId: req.warehouseId,
                                    quantity: isShort
                                      ? Math.max(10, req.quantity - avail)
                                      : req.quantity,
                                    requisitionId: req.id,
                                    notes: `Linked to ${req.id}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md cursor-pointer"
                              >
                                <ShoppingCart className="w-3.5 h-3.5" />
                                {lang === 'ar' ? 'أمر شراء' : 'Order PO'}
                              </button>
                            )}
                            {can('requisition:approve') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget(req);
                                  setReviewNote('');
                                }}
                                className="inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                {lang === 'ar' ? 'مراجعة واعتماد' : 'Review & Approve'}
                              </button>
                            )}
                          </div>
                        ) : can('requisition:approve') &&
                          req.status === 'approved' &&
                          !req.deductedMovementId ? (
                          <div className="pt-2 border-t border-slate-100 flex justify-end">
                            <button
                              type="button"
                              onClick={() => reviewRequisition(req.id, 'fulfilled')}
                              className="h-9 sm:h-8 px-3 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                            >
                              {lang === 'ar' ? 'خصم المخزون' : 'Deduct Stock'}
                            </button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-start border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'الطلب والأولوية' : 'Request & Priority'}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'القسم ومقدم الطلب' : 'Department & Requester'}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'الصنف وتوافر المخزون' : 'Requested Item & Availability'}
                      </th>
                      <th className="px-4 py-3 text-end whitespace-nowrap">
                        {t.inventory.quantity}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'الحالة والخصم' : 'Status & Deduction'}
                      </th>
                      <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRequisitions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                          {t.common.noResults}
                        </td>
                      </tr>
                    ) : (
                      filteredRequisitions.map((req) => {
                        const item = state.supplies.find((s) => s.id === req.itemId);
                        const dept = state.departments.find((d) => d.id === req.departmentId);
                        const loc = state.locations.find((l) => l.id === req.locationId);
                        const wh = state.warehouses.find((w) => w.id === req.warehouseId);
                        const avail = item?.stockByWarehouse[req.warehouseId] ?? 0;
                        const isShort = req.status === 'pending' && avail < req.quantity;
                        const priority = req.priority || 'routine';

                        return (
                          <tr key={req.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-teal-800">
                                  {req.id}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold uppercase ${reqPriorityStyle[priority]}`}
                                >
                                  · {reqPriorityLabel(priority)}
                                </span>
                                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  · {formatDate(req.createdAt, lang)}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 align-middle whitespace-nowrap">
                              <span className="font-medium text-slate-900">
                                {dept ? localize(dept.name, lang) : req.departmentId}
                                {loc ? (
                                  <span className="ms-1 font-mono text-xs text-teal-700">
                                    · {loc.code}
                                  </span>
                                ) : null}
                              </span>
                              <span className="text-xs text-slate-600 ms-1.5">
                                · {localize(req.requestedBy, lang)}
                                {req.requesterTitle ? (
                                  <span className="text-slate-400">
                                    {' '}
                                    ({localize(req.requesterTitle, lang)})
                                  </span>
                                ) : null}
                              </span>
                            </td>
                            <td
                              className="px-4 py-2.5 align-middle whitespace-nowrap"
                              title={req.reason || undefined}
                            >
                              <div className="flex items-center gap-1.5 max-w-[360px] truncate text-xs">
                                <span className="font-medium text-slate-900 text-sm truncate">
                                  {item ? localize(item.name, lang) : req.itemId}
                                </span>
                                <span className="font-mono text-slate-500 shrink-0">
                                  · {req.itemId}
                                </span>
                                <span className="text-slate-600 shrink-0">
                                  · {wh ? localize(wh.name, lang) : req.warehouseId}
                                </span>
                                {req.status === 'pending' && (
                                  <span
                                    className={`font-mono tabular-nums font-medium shrink-0 ${
                                      isShort ? 'text-red-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    ·{' '}
                                    {isShort
                                      ? lang === 'ar'
                                        ? `عجز (${avail} متوفر)`
                                        : `Shortfall (${avail} on hand)`
                                      : lang === 'ar'
                                        ? `متوفر: ${avail}`
                                        : `On hand: ${avail}`}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 align-middle text-end whitespace-nowrap">
                              <span className="font-mono font-semibold tabular-nums text-slate-900">
                                {formatNumber(req.quantity, lang)}
                              </span>
                              {item && (
                                <span className="text-[11px] text-slate-400 ms-1">
                                  {localize(item.unit, lang)}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 align-middle whitespace-nowrap text-xs">
                              <span className={`font-medium ${reqStatusStyle[req.status]}`}>
                                {reqStatusLabel(req)}
                              </span>
                              {req.reviewedBy && (
                                <span className="text-[11px] text-slate-500 ms-1.5">
                                  · {localize(req.reviewedBy, lang)}
                                </span>
                              )}
                              {req.deductedMovementId && (
                                <span className="text-[11px] font-mono text-teal-700 ms-1.5">
                                  · {req.deductedMovementId}
                                </span>
                              )}
                              {req.reviewNote && req.status !== 'pending' && (
                                <span
                                  className="text-[11px] text-slate-400 ms-1.5 max-w-[160px] truncate inline-block align-middle"
                                  title={req.reviewNote}
                                >
                                  · {req.reviewNote}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 align-middle text-end whitespace-nowrap">
                              {req.status === 'pending' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  {can('po:manage') && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openCreatePoModal({
                                          itemId: req.itemId,
                                          warehouseId: req.warehouseId,
                                          quantity: isShort
                                            ? Math.max(10, req.quantity - avail)
                                            : req.quantity,
                                          requisitionId: req.id,
                                          notes: `Linked to ${req.id}`,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md cursor-pointer"
                                    >
                                      <ShoppingCart className="w-3.5 h-3.5" />
                                      {lang === 'ar' ? 'أمر شراء' : 'Order PO'}
                                    </button>
                                  )}
                                  {can('requisition:approve') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReviewTarget(req);
                                        setReviewNote('');
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      {lang === 'ar' ? 'مراجعة واعتماد' : 'Review & Approve'}
                                    </button>
                                  )}
                                </div>
                              ) : can('requisition:approve') &&
                                req.status === 'approved' &&
                                !req.deductedMovementId ? (
                                <button
                                  type="button"
                                  onClick={() => reviewRequisition(req.id, 'fulfilled')}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                                >
                                  {lang === 'ar' ? 'خصم المخزون' : 'Deduct Stock'}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400 font-mono">—</span>
                              )}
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
        </div>
      ) : tab === 'purchase_orders' ? (
        /* Purchase Orders & Delivery Receiving */
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'أوامر مفتوحة' : 'Open Purchase Orders'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-teal-800 mt-1">
                {formatNumber(poMetrics.openCount, lang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'قيد التوريد' : 'In Transit (Ordered)'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
                {formatNumber(poMetrics.orderedCount, lang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'مستلمة ومضافة للمخزون' : 'Received & Stocked'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                {formatNumber(poMetrics.receivedCount, lang)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'ar' ? 'قيمة الالتزام المفتوح' : 'Open Commitment'}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatCurrency(poMetrics.openCommitment, lang)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
              {(
                [
                  { id: 'all', en: 'All', ar: 'الكل' },
                  { id: 'draft', en: 'Draft', ar: 'مسودة' },
                  { id: 'ordered', en: 'Ordered', ar: 'قيد التوريد' },
                  { id: 'received', en: 'Received', ar: 'مستلم' },
                  { id: 'cancelled', en: 'Cancelled', ar: 'ملغي' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPoStatusFilter(s.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    poStatusFilter === s.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'ar' ? s.ar : s.en}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
              {can('po:manage') && (
                <button
                  type="button"
                  onClick={() => openCreatePoModal()}
                  className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'إنشاء أمر شراء' : 'Create Purchase Order'}
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {viewLayout === 'grid' ? (
              filteredPurchaseOrders.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  {t.common.noResults}
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredPurchaseOrders.map((po) => {
                    const item = state.supplies.find((s) => s.id === po.itemId);
                    const wh = state.warehouses.find((w) => w.id === po.warehouseId);
                    return (
                      <article
                        key={po.id}
                        className="fluent-card p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono text-xs font-semibold text-teal-800 block">
                                {po.id}
                              </span>
                              <h4 className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                                {localize(po.supplierName, lang)}
                              </h4>
                              <p className="text-xs text-slate-500 truncate">
                                {item ? localize(item.name, lang) : po.itemId} ·{' '}
                                {wh ? localize(wh.name, lang) : po.warehouseId}
                              </p>
                            </div>
                            <span className="text-xs font-medium shrink-0">
                              {po.status === 'received' ? (
                                <span className="text-emerald-700">
                                  {lang === 'ar' ? 'مستلم' : 'Received'}
                                </span>
                              ) : po.status === 'ordered' ? (
                                <span className="text-amber-700">
                                  {lang === 'ar' ? 'قيد التوريد' : 'Ordered'}
                                </span>
                              ) : po.status === 'draft' ? (
                                <span className="text-slate-600">
                                  {lang === 'ar' ? 'مسودة' : 'Draft'}
                                </span>
                              ) : (
                                <span className="text-red-700">
                                  {lang === 'ar' ? 'ملغي' : 'Cancelled'}
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-mono tabular-nums text-xs">
                            <span className="text-slate-600">
                              {formatNumber(po.quantity, lang)}{' '}
                              {item ? localize(item.unit, lang) : ''}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(po.quantity * po.unitCost, lang)}
                            </span>
                          </div>
                        </div>
                        {can('po:manage') && po.status === 'draft' ? (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => updatePurchaseOrderStatus(po.id, 'cancelled')}
                              className="h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={() => updatePurchaseOrderStatus(po.id, 'ordered')}
                              className="h-9 sm:h-8 px-3 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                            >
                              {lang === 'ar' ? 'اعتماد وإرسال' : 'Submit Order'}
                            </button>
                          </div>
                        ) : can('po:manage') && po.status === 'ordered' ? (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => updatePurchaseOrderStatus(po.id, 'cancelled')}
                              className="h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openReceivePoModal(po)}
                              className="inline-flex items-center gap-1 h-9 sm:h-8 px-3 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              {lang === 'ar' ? 'استلام شحنة' : 'Receive Delivery'}
                            </button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-start border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'رقم الأمر' : 'PO ID'}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'المورد' : 'Supplier'}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">
                        {lang === 'ar' ? 'الصنف والمستودع' : 'Item & Destination'}
                      </th>
                      <th className="px-4 py-3 text-end whitespace-nowrap">
                        {lang === 'ar' ? 'الكمية والتكلفة' : 'Qty & Total'}
                      </th>
                      <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                      <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPurchaseOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                          {t.common.noResults}
                        </td>
                      </tr>
                    ) : (
                      filteredPurchaseOrders.map((po) => {
                        const item = state.supplies.find((s) => s.id === po.itemId);
                        const wh = state.warehouses.find((w) => w.id === po.warehouseId);
                        return (
                          <tr key={po.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                              <span className="font-mono text-xs font-semibold text-teal-800">
                                {po.id}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 ms-1.5">
                                · {formatDate(po.createdAt, lang)}
                              </span>
                              {po.requisitionId && (
                                <span className="text-[11px] font-mono text-amber-700 ms-1.5">
                                  · {po.requisitionId}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap align-middle font-medium text-slate-900">
                              {localize(po.supplierName, lang)}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap align-middle text-xs">
                              <span className="font-medium text-slate-900 text-sm">
                                {item ? localize(item.name, lang) : po.itemId}
                              </span>
                              <span className="text-slate-500 ms-1.5">
                                · {wh ? localize(wh.name, lang) : po.warehouseId}
                              </span>
                              {po.expectedDate && po.status === 'ordered' && (
                                <span className="font-mono text-slate-400 ms-1.5">
                                  · ETA {po.expectedDate}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-end whitespace-nowrap align-middle font-mono tabular-nums">
                              <span className="font-semibold text-slate-900">
                                {formatNumber(po.quantity, lang)}
                              </span>
                              <span className="text-xs text-slate-500 ms-1.5">
                                · {formatCurrency(po.quantity * po.unitCost, lang)}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap align-middle text-xs font-medium">
                              {po.status === 'received' ? (
                                <span className="text-emerald-700">
                                  {lang === 'ar' ? 'مستلم' : 'Received'}
                                  {po.batchNumber ? ` · ${po.batchNumber}` : ''}
                                </span>
                              ) : po.status === 'ordered' ? (
                                <span className="text-amber-700">
                                  {lang === 'ar' ? 'قيد التوريد' : 'Ordered'}
                                </span>
                              ) : po.status === 'draft' ? (
                                <span className="text-slate-600">
                                  {lang === 'ar' ? 'مسودة' : 'Draft'}
                                </span>
                              ) : (
                                <span className="text-red-700">
                                  {lang === 'ar' ? 'ملغي' : 'Cancelled'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-end whitespace-nowrap align-middle">
                              {can('po:manage') && po.status === 'draft' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => updatePurchaseOrderStatus(po.id, 'ordered')}
                                    className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'اعتماد وإرسال' : 'Submit Order'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updatePurchaseOrderStatus(po.id, 'cancelled')}
                                    className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              ) : can('po:manage') && po.status === 'ordered' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openReceivePoModal(po)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                                  >
                                    <PackageCheck className="w-3.5 h-3.5" />
                                    {lang === 'ar' ? 'استلام شحنة' : 'Receive Delivery'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updatePurchaseOrderStatus(po.id, 'cancelled')}
                                    className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400 font-mono">
                                  {po.receivedDate ? formatDate(po.receivedDate, lang) : '—'}
                                </span>
                              )}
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
        </div>
      ) : (
        /* Movement Ledger */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              {lang === 'ar' ? 'سجل حركات المخزون' : 'Stock Movement Ledger'}
            </span>
            <ViewLayoutToggle value={viewLayout} onChange={setViewLayout} lang={lang} />
          </div>
          {viewLayout === 'grid' ? (
            filteredMovements.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                {t.common.noResults}
              </div>
            ) : (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredMovements.map((m) => {
                  const item = state.supplies.find((s) => s.id === m.itemId);
                  const src = state.warehouses.find((w) => w.id === m.fromWarehouseId);
                  const dst = state.warehouses.find((w) => w.id === m.toWarehouseId);
                  const dept = state.departments.find((d) => d.id === m.departmentId);
                  const routeText = [src?.code, dst?.code ?? (dept ? dept.code : undefined)]
                    .filter(Boolean)
                    .join(' → ');
                  const signedQty =
                    m.type === 'adjustment'
                      ? `${(m.delta ?? 0) > 0 ? '+' : ''}${m.delta ?? 0}`
                      : m.type === 'issue'
                        ? `-${m.quantity}`
                        : `+${m.quantity}`;
                  return (
                    <article key={m.id} className="fluent-card p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-slate-900 truncate">
                            {item ? localize(item.name, lang) : m.itemId}
                          </h4>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {formatDateTime(m.timestamp, lang)}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-base font-semibold tabular-nums shrink-0 ${
                            signedQty.startsWith('-') ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {signedQty}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                        <span className="font-medium text-slate-800 truncate">
                          {t.movementTypes[m.type]}
                          {routeText ? (
                            <span className="font-mono text-slate-500 ms-1">· {routeText}</span>
                          ) : null}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 shrink-0">
                          {m.reference}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {localize(m.performedBy, lang)}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.date}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {t.inventory.itemName}
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {t.inventory.movementType}
                    </th>
                    <th className="px-4 py-3 text-end whitespace-nowrap">{t.inventory.quantity}</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {t.inventory.reference}
                    </th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">
                      {t.inventory.performedBy}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                        {t.common.noResults}
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map((m) => {
                      const item = state.supplies.find((s) => s.id === m.itemId);
                      const src = state.warehouses.find((w) => w.id === m.fromWarehouseId);
                      const dst = state.warehouses.find((w) => w.id === m.toWarehouseId);
                      const dept = state.departments.find((d) => d.id === m.departmentId);
                      const routeText = [src?.code, dst?.code ?? (dept ? dept.code : undefined)]
                        .filter(Boolean)
                        .join(' → ');
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums align-middle">
                            {formatDateTime(m.timestamp, lang)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap align-middle">
                            <span className="font-medium text-slate-900">
                              {item ? localize(item.name, lang) : m.itemId}
                            </span>
                            <span className="text-xs font-mono text-slate-500 ms-1.5">
                              · {m.itemId}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-xs align-middle">
                            <span className="font-medium text-slate-800">
                              {t.movementTypes[m.type]}
                            </span>
                            {routeText && (
                              <span className="font-mono text-slate-500 ms-1.5">· {routeText}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums whitespace-nowrap align-middle">
                            {m.type === 'adjustment'
                              ? `${(m.delta ?? 0) > 0 ? '+' : ''}${m.delta ?? 0}`
                              : m.type === 'issue'
                                ? `-${m.quantity}`
                                : `+${m.quantity}`}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap align-middle">
                            {m.reference}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap align-middle">
                            {localize(m.performedBy, lang)}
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

      {/* Stock Movement Modal */}
      {moveOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleMoveSubmit}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {t.inventory.recordMovement}
              </h2>
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              {moveError && (
                <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {moveError}
                </p>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.movementType}
                </label>
                <select
                  value={moveType}
                  onChange={(e) => {
                    setMoveType(e.target.value as StockMovementType);
                    setMoveError(null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="receipt">{t.movementTypes.receipt}</option>
                  <option value="issue">{t.movementTypes.issue}</option>
                  <option value="return">{t.movementTypes.return}</option>
                  <option value="transfer">{t.movementTypes.transfer}</option>
                  {can('inventory:adjust') && (
                    <option value="adjustment">{t.movementTypes.adjustment}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.itemName}
                </label>
                <select
                  value={moveItemId}
                  onChange={(e) => setMoveItemId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.supplies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sku} — {localize(s.name, lang)}
                    </option>
                  ))}
                </select>
              </div>

              {(moveType === 'issue' || moveType === 'transfer') &&
                (() => {
                  const candidateMoveLots = state.supplyLots
                    .filter(
                      (l) => l.itemId === moveItemId && l.warehouseId === fromWh && l.quantity > 0,
                    )
                    .sort((a, b) => {
                      if (!a.expiryDate && !b.expiryDate) return 0;
                      if (!a.expiryDate) return 1;
                      if (!b.expiryDate) return -1;
                      return a.expiryDate.localeCompare(b.expiryDate);
                    });
                  const lockedMoveQty = candidateMoveLots
                    .filter((l) => {
                      const d = getDaysUntil(l.expiryDate);
                      return Boolean(l.quarantined) || (d !== null && d <= 0);
                    })
                    .reduce((sum, l) => sum + l.quantity, 0);
                  const activeMoveLots = candidateMoveLots.filter((l) => {
                    const d = getDaysUntil(l.expiryDate);
                    return !l.quarantined && !(d !== null && d <= 0);
                  });
                  return (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          {t.inventory.fromWarehouse}
                        </label>
                        <select
                          value={fromWh}
                          onChange={(e) => {
                            setFromWh(e.target.value);
                            setMoveLotId('');
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {state.warehouses.map((w) => {
                            const item = state.supplies.find((s) => s.id === moveItemId);
                            const avail = item?.stockByWarehouse[w.id] ?? 0;
                            return (
                              <option key={w.id} value={w.id}>
                                {localize(w.name, lang)} ({avail})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      {candidateMoveLots.length > 0 && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {lang === 'ar'
                              ? 'التشغيلة (نظام الأقرب انتهاءً FEFO)'
                              : 'Supply Lot (FEFO Enforced)'}
                          </label>
                          <select
                            value={moveLotId}
                            onChange={(e) => setMoveLotId(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-mono"
                          >
                            <option value="">
                              {lang === 'ar'
                                ? 'تلقائي — الأقرب صلاحية غير المحجور (FEFO)'
                                : 'Auto-Select FEFO (Active Lots Only)'}
                            </option>
                            {activeMoveLots.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.batchNumber} · {l.expiryDate ?? 'No EXP'} · {l.quantity} avail
                              </option>
                            ))}
                          </select>
                          {lockedMoveQty > 0 && (
                            <p className="mt-1.5 text-[11px] text-red-700 flex items-center gap-1">
                              <Lock className="w-3 h-3 shrink-0" />
                              {lang === 'ar'
                                ? `${lockedMoveQty} وحدة محجورة أو منتهية الصلاحية ومقفلة عن الصرف.`
                                : `${lockedMoveQty} unit(s) in expired or quarantined lots are locked from issuance.`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {(moveType === 'receipt' ||
                moveType === 'return' ||
                moveType === 'transfer' ||
                moveType === 'adjustment') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.toWarehouse}
                  </label>
                  <select
                    value={toWh}
                    onChange={(e) => setToWh(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {state.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localize(w.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {moveType === 'issue' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.targetDepartment}
                  </label>
                  <select
                    value={targetDept}
                    onChange={(e) => setTargetDept(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {localize(d.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {moveType === 'adjustment' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.inventory.adjustmentDelta}
                    </label>
                    <input
                      type="number"
                      required
                      value={moveDelta}
                      onChange={(e) => setMoveDelta(e.target.value)}
                      className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.inventory.quantity}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={moveQty}
                      onChange={(e) => setMoveQty(e.target.value)}
                      className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.reference}
                  </label>
                  <input
                    value={moveRef}
                    onChange={(e) => setMoveRef(e.target.value)}
                    placeholder="REQ-2026-01"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.movementNote}
                </label>
                <input
                  value={moveNotes}
                  onChange={(e) => setMoveNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Catalogue Item Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddItem}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.inventory.addItem}</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.sku} *
                </label>
                <input
                  required
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  placeholder="MND-SKU-2099"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.category}
                </label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as SupplyItem['category'])}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="consumables">{t.supplyCategories.consumables}</option>
                  <option value="surgical">{t.supplyCategories.surgical}</option>
                  <option value="diagnostic">{t.supplyCategories.diagnostic}</option>
                  <option value="ppe">{t.supplyCategories.ppe}</option>
                  <option value="biomedical_parts">{t.supplyCategories.biomedical_parts}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.itemNameEn} *
                </label>
                <input
                  required
                  value={newNameEn}
                  onChange={(e) => setNewNameEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.itemNameAr}
                </label>
                <input
                  dir="rtl"
                  value={newNameAr}
                  onChange={(e) => setNewNameAr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.unitEn}
                </label>
                <input
                  value={newUnitEn}
                  onChange={(e) => setNewUnitEn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.unitAr}
                </label>
                <input
                  dir="rtl"
                  value={newUnitAr}
                  onChange={(e) => setNewUnitAr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.batch}
                </label>
                <input
                  value={newBatch}
                  onChange={(e) => setNewBatch(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.expiry}
                </label>
                <input
                  type="date"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.minStock}
                </label>
                <input
                  type="number"
                  min={0}
                  value={newMin}
                  onChange={(e) => setNewMin(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.unitCost}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.initialWarehouse}
                </label>
                <select
                  value={newWh}
                  onChange={(e) => setNewWh(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {localize(w.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.initialQty}
                </label>
                <input
                  type="number"
                  min={0}
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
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

      {labelItem && (
        <PrintableLabelModal
          open={Boolean(labelItem)}
          onClose={() => setLabelItem(null)}
          code={labelItem.sku}
          titleEn={labelItem.name.en}
          titleAr={labelItem.name.ar}
          metaLine={`${labelItem.batchNumber}${labelItem.expiryDate ? ` · EXP ${labelItem.expiryDate}` : ''}`}
        />
      )}

      {/* Add Supply Lot Modal */}
      {lotOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddLot}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'ar' ? 'تسجيل تشغيلة جديدة' : 'Receive New Supply Lot'}
              </h2>
              <button
                type="button"
                onClick={() => setLotOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.itemName}
                </label>
                <select
                  value={lotItemId}
                  onChange={(e) => setLotItemId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.supplies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sku} — {localize(s.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.toWarehouse}
                </label>
                <select
                  value={lotWhId}
                  onChange={(e) => setLotWhId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {localize(w.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.batch} *
                  </label>
                  <input
                    required
                    value={lotBatch}
                    onChange={(e) => setLotBatch(e.target.value)}
                    placeholder="BT-2026-09"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.quantity} *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={lotQty}
                    onChange={(e) => setLotQty(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.expiry}
                </label>
                <input
                  type="date"
                  value={lotExpiry}
                  onChange={(e) => setLotExpiry(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLotOpen(false)}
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

      {/* New Requisition Modal (Head Nurse / Biomedical Engineer / Dept Stock Request) */}
      {reqOpen &&
        (() => {
          const selectedItem = state.supplies.find((s) => s.id === reqItemId);
          const deptLocations = state.locations.filter((l) => l.departmentId === reqDeptId);
          const availInSelectedWh = selectedItem?.stockByWarehouse[reqWhId] ?? 0;
          const requestedNum = Math.max(1, Number(reqQty) || 0);
          const exceedsAvail = requestedNum > availInSelectedWh;

          return (
            <div
              className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <form
                onSubmit={handleCreateRequisition}
                className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe"
              >
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {lang === 'ar'
                        ? 'تقديم طلب صرف مستلزمات للقسم'
                        : 'New Departmental Supply Requisition'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lang === 'ar'
                        ? 'يُرسل إلى قائمة اعتماد أمين المستودع مع خصم تلقائي عند الاعتماد.'
                        : 'Routed to the warehouse approval queue with automatic stock deduction upon approval.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReqOpen(false)}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.common.department} *
                      </label>
                      <select
                        value={reqDeptId}
                        onChange={(e) => {
                          setReqDeptId(e.target.value);
                          setReqLocationId('');
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {state.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {localize(d.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'الغرفة / الموقع المستلم' : 'Target Room / Bay'}
                      </label>
                      <select
                        value={reqLocationId}
                        onChange={(e) => setReqLocationId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">
                          {lang === 'ar' ? 'المخزون العام للقسم' : 'Department General Stock'}
                        </option>
                        {deptLocations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.code} — {localize(l.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'صفة مقدم الطلب' : 'Requester Role / Title'}
                      </label>
                      <input
                        value={reqRoleTitle}
                        onChange={(e) => setReqRoleTitle(e.target.value)}
                        placeholder={
                          lang === 'ar'
                            ? 'رئيس تمريض / مهندس طبي'
                            : 'Head Nurse / Biomedical Engineer'
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'درجة الأولوية' : 'Priority'}
                      </label>
                      <select
                        value={reqPriority}
                        onChange={(e) => setReqPriority(e.target.value as RequisitionPriority)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="routine">{lang === 'ar' ? 'روتيني' : 'Routine'}</option>
                        <option value="urgent">
                          {lang === 'ar' ? 'عاجل (خلال نوبة العمل)' : 'Urgent (Same Shift)'}
                        </option>
                        <option value="critical">
                          {lang === 'ar' ? 'حرج (حالة طارئة)' : 'Critical (STAT)'}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.inventory.itemName} *
                    </label>
                    <select
                      value={reqItemId}
                      onChange={(e) => setReqItemId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {state.supplies.map((s) => {
                        const tot = Object.values(s.stockByWarehouse).reduce((a, b) => a + b, 0);
                        return (
                          <option key={s.id} value={s.id}>
                            {s.sku} — {localize(s.name, lang)} ({tot} {localize(s.unit, lang)})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.inventory.fromWarehouse} *
                      </label>
                      <select
                        value={reqWhId}
                        onChange={(e) => setReqWhId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {state.warehouses.map((w) => {
                          const whQty = selectedItem?.stockByWarehouse[w.id] ?? 0;
                          return (
                            <option key={w.id} value={w.id}>
                              {localize(w.name, lang)} ({whQty})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.inventory.quantity} *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        required
                        value={reqQty}
                        onChange={(e) => setReqQty(e.target.value)}
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {exceedsAvail && (
                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        {lang === 'ar'
                          ? `الكمية المطلوبة (${requestedNum}) تتجاوز الرصيد المتاح حالياً في المستودع (${availInSelectedWh}). لن يمكن اعتماد الطلب حتى يتوفر الرصيد.`
                          : `Requested quantity (${requestedNum}) exceeds current warehouse stock (${availInSelectedWh}). Approval will be blocked until stock is replenished.`}
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'ar'
                        ? 'المبرر السريري / الفني'
                        : 'Clinical / Biomedical Justification'}
                    </label>
                    <textarea
                      rows={2}
                      value={reqReason}
                      onChange={(e) => setReqReason(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'مثال: تعويض مخزون غرفة الإنعاش أو قطع غيار لأمر الصيانة...'
                          : 'e.g., Shift par-level restock or replacement parts for work order...'
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReqOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                  >
                    {lang === 'ar' ? 'إرسال الطلب' : 'Submit Requisition'}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}

      {/* Review & Auto-Deduct Approval Modal */}
      {reviewTarget &&
        (() => {
          const item = state.supplies.find((s) => s.id === reviewTarget.itemId);
          const dept = state.departments.find((d) => d.id === reviewTarget.departmentId);
          const loc = state.locations.find((l) => l.id === reviewTarget.locationId);
          const wh = state.warehouses.find((w) => w.id === reviewTarget.warehouseId);
          const onHand = item?.stockByWarehouse[reviewTarget.warehouseId] ?? 0;
          const allWarehouseLots = state.supplyLots
            .filter(
              (lot) =>
                lot.itemId === reviewTarget.itemId &&
                lot.warehouseId === reviewTarget.warehouseId &&
                lot.quantity > 0,
            )
            .sort((a, b) => {
              if (!a.expiryDate && !b.expiryDate) return 0;
              if (!a.expiryDate) return 1;
              if (!b.expiryDate) return -1;
              return a.expiryDate.localeCompare(b.expiryDate);
            });
          const lockedQty = allWarehouseLots
            .filter((lot) => {
              const d = getDaysUntil(lot.expiryDate);
              return Boolean(lot.quarantined) || (d !== null && d <= 0);
            })
            .reduce((sum, l) => sum + l.quantity, 0);
          const candidateLots = allWarehouseLots.filter((lot) => {
            const d = getDaysUntil(lot.expiryDate);
            return !lot.quarantined && !(d !== null && d <= 0);
          });
          const issuableOnHand = Math.max(0, onHand - lockedQty);
          const afterDeduction = issuableOnHand - reviewTarget.quantity;
          const hasEnough = afterDeduction >= 0;

          return (
            <div
              className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {lang === 'ar'
                        ? `مراجعة طلب الصرف ${reviewTarget.id}`
                        : `Review Requisition ${reviewTarget.id}`}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {dept ? localize(dept.name, lang) : reviewTarget.departmentId}
                      {loc ? ` · ${loc.code}` : ''} · {localize(reviewTarget.requestedBy, lang)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewTarget(null)}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 space-y-4 text-sm">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {item ? localize(item.name, lang) : reviewTarget.itemId}
                        </p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {reviewTarget.itemId} ·{' '}
                          {wh ? localize(wh.name, lang) : reviewTarget.warehouseId}
                        </p>
                      </div>
                      <span className="font-mono text-base font-semibold tabular-nums text-slate-900">
                        ×{formatNumber(reviewTarget.quantity, lang)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                      <div>
                        <span className="text-slate-500 block">
                          {lang === 'ar' ? 'الرصيد الحالي' : 'Current Stock'}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatNumber(onHand, lang)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          {lang === 'ar' ? 'الكمية المخصومة' : 'Auto-Deduction'}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-amber-700">
                          -{formatNumber(reviewTarget.quantity, lang)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          {lang === 'ar' ? 'الرصيد بعد الاعتماد' : 'Post-Approval'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            hasEnough ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {formatNumber(afterDeduction, lang)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {candidateLots.length > 0 && (
                    <div className="text-xs">
                      <p className="font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'التشغيلات المرشحة للخصم (FEFO):' : 'FEFO Lots to Deduct:'}
                      </p>
                      <div className="space-y-1">
                        {candidateLots.slice(0, 3).map((lot) => (
                          <div
                            key={lot.id}
                            className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded font-mono"
                          >
                            <span>
                              {lot.batchNumber}
                              {lot.expiryDate ? ` · EXP ${lot.expiryDate}` : ''}
                            </span>
                            <span>{formatNumber(lot.quantity, lang)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {loc && (
                    <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                      {lang === 'ar'
                        ? `سيتم ترحيل الكمية المعتمدة تلقائياً إلى عهدة الغرفة ${loc.code}.`
                        : `Approved units will automatically credit room allocation ${loc.code}.`}
                    </p>
                  )}

                  {!hasEnough && (
                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                      <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <span>
                        {lang === 'ar'
                          ? 'لا يوجد رصيد كافٍ في المستودع المحدد لاعتماد الطلب وخصم المخزون.'
                          : 'Insufficient stock in the selected warehouse to approve and deduct this request.'}
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'ar' ? 'ملاحظة المراجع (اختياري)' : 'Reviewer Note (Optional)'}
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'مثال: معتمد للصرف الفوري أو سبب الرفض...'
                          : 'e.g., Approved for shift dispatch, or reason if rejecting...'
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={reviewSubmitting}
                    onClick={() => handleReviewDecision('rejected')}
                    className="px-3.5 py-2 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {lang === 'ar' ? 'رفض الطلب' : 'Reject'}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReviewTarget(null)}
                      className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={!hasEnough || reviewSubmitting}
                      onClick={() => handleReviewDecision('approved')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Check className="w-4 h-4" />
                      {lang === 'ar' ? 'اعتماد وخصم المخزون' : 'Approve & Deduct Stock'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Create Purchase Order Modal */}
      {poOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreatePo}
            className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {lang === 'ar' ? 'إنشاء أمر شراء جديد' : 'Create Purchase Order'}
                </h2>
                {poReqId && (
                  <p className="text-xs font-mono text-amber-700 mt-0.5">
                    {lang === 'ar'
                      ? `مرتبط بطلب الصرف ${poReqId}`
                      : `Linked to Requisition ${poReqId}`}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPoOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'ar' ? 'اسم المورد *' : 'Supplier Name *'}
                </label>
                <input
                  required
                  value={poSupplier}
                  onChange={(e) => setPoSupplier(e.target.value)}
                  placeholder="Gulf Clinical Supplies"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.inventory.itemName} *
                </label>
                <select
                  value={poItemId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPoItemId(id);
                    const found = state.supplies.find((s) => s.id === id);
                    if (found) setPoUnitCost(String(found.unitCost));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {state.supplies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sku} — {localize(s.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.toWarehouse} *
                  </label>
                  <select
                    value={poWhId}
                    onChange={(e) => setPoWhId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {state.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localize(w.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === 'ar' ? 'تاريخ التسليم المتوقع' : 'Expected Delivery Date'}
                  </label>
                  <input
                    type="date"
                    value={poExpectedDate}
                    onChange={(e) => setPoExpectedDate(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.quantity} *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={poQty}
                    onChange={(e) => setPoQty(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.unitCost}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={poUnitCost}
                    onChange={(e) => setPoUnitCost(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.common.status}
                  </label>
                  <select
                    value={poInitialStatus}
                    onChange={(e) => setPoInitialStatus(e.target.value as 'ordered' | 'draft')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="ordered">{lang === 'ar' ? 'مرسل للمورد' : 'Ordered'}</option>
                    <option value="draft">{lang === 'ar' ? 'مسودة' : 'Draft'}</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <span className="text-slate-600">
                  {lang === 'ar' ? 'إجمالي قيمة أمر الشراء:' : 'Total PO Value:'}
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatCurrency(
                    Math.max(1, Number(poQty) || 0) * Math.max(0, Number(poUnitCost) || 0),
                    lang,
                  )}
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.notes}
                </label>
                <input
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPoOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {lang === 'ar' ? 'حفظ أمر الشراء' : 'Create PO'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Purchase Order Delivery Modal */}
      {receiveTarget &&
        (() => {
          const item = state.supplies.find((s) => s.id === receiveTarget.itemId);
          const wh = state.warehouses.find((w) => w.id === receiveTarget.warehouseId);
          return (
            <div
              className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <form
                onSubmit={handleReceivePo}
                className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-[var(--shadow-16)] pb-safe"
              >
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {lang === 'ar'
                        ? `استلام شحنة ${receiveTarget.id}`
                        : `Receive Delivery · ${receiveTarget.id}`}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {localize(receiveTarget.supplierName, lang)} →{' '}
                      {wh ? localize(wh.name, lang) : receiveTarget.warehouseId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiveTarget(null)}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 space-y-4 text-sm">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <p className="font-semibold text-slate-900">
                      {item ? localize(item.name, lang) : receiveTarget.itemId}
                    </p>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      {receiveTarget.itemId} · Ordered: {formatNumber(receiveTarget.quantity, lang)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'رقم التشغيلة المستلمة *' : 'Batch Number *'}
                      </label>
                      <input
                        required
                        value={recBatch}
                        onChange={(e) => setRecBatch(e.target.value)}
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {lang === 'ar' ? 'الكمية المستلمة *' : 'Received Qty *'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={recQty}
                        onChange={(e) => setRecQty(e.target.value)}
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.inventory.expiry}
                    </label>
                    <input
                      type="date"
                      value={recExpiry}
                      onChange={(e) => setRecExpiry(e.target.value)}
                      className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'ar' ? 'ملاحظات الفحص والاستلام' : 'Receiving Inspection Notes'}
                    </label>
                    <input
                      value={recNotes}
                      onChange={(e) => setRecNotes(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiveTarget(null)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={recBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <PackageCheck className="w-4 h-4" />
                    {lang === 'ar'
                      ? 'تأكيد الاستلام وإضافة التشغيلة'
                      : 'Confirm Receipt & Stock Lot'}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}
    </div>
  );
}
