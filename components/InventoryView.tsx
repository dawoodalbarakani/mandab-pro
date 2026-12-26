"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Download, Plus, Printer, Search, X } from "lucide-react";
import { useMandab } from "./MandabContext";
import { StockMovementType, SupplyItem } from "@/lib/types";
import {
  downloadCsv,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getDaysUntil,
  localize,
} from "@/lib/utils";
import { PrintableLabelModal } from "./BarcodeQr";

export default function InventoryView() {
  const {
    state,
    t,
    lang,
    can,
    createSupplyItem,
    recordStockMovement,
    focusedSupplyId,
    setFocusedSupplyId,
  } = useMandab();

  const [tab, setTab] = useState<"catalogue" | "ledger">("catalogue");
  const [query, setQuery] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [labelItem, setLabelItem] = useState<SupplyItem | null>(null);

  // Movement modal
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveItemId, setMoveItemId] = useState(state.supplies[0]?.id ?? "");
  const [moveType, setMoveType] = useState<StockMovementType>("receipt");
  const [moveQty, setMoveQty] = useState("10");
  const [moveDelta, setMoveDelta] = useState("5");
  const [fromWh, setFromWh] = useState(state.warehouses[0]?.id ?? "");
  const [toWh, setToWh] = useState(state.warehouses[1]?.id ?? state.warehouses[0]?.id ?? "");
  const [targetDept, setTargetDept] = useState(state.departments[0]?.id ?? "");
  const [moveRef, setMoveRef] = useState("");
  const [moveNotes, setMoveNotes] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);

  // Add item modal
  const [addOpen, setAddOpen] = useState(false);
  const [newSku, setNewSku] = useState("");
  const [newNameEn, setNewNameEn] = useState("");
  const [newNameAr, setNewNameAr] = useState("");
  const [newCat, setNewCat] = useState<SupplyItem["category"]>("consumables");
  const [newUnitEn, setNewUnitEn] = useState("Box");
  const [newUnitAr, setNewUnitAr] = useState("علبة");
  const [newMin, setNewMin] = useState("50");
  const [newBatch, setNewBatch] = useState("");
  const [newExpiry, setNewExpiry] = useState("");
  const [newCost, setNewCost] = useState("25");
  const [newWh, setNewWh] = useState(state.warehouses[0]?.id ?? "");
  const [newQty, setNewQty] = useState("100");

  useEffect(() => {
    if (focusedSupplyId) {
      setTab("catalogue");
      setQuery(focusedSupplyId);
      setFocusedSupplyId(null);
    }
  }, [focusedSupplyId, setFocusedSupplyId]);

  const filteredSupplies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.supplies.filter((item) => {
      const total =
        warehouseFilter === "all"
          ? Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0)
          : item.stockByWarehouse[warehouseFilter] ?? 0;
      if (lowOnly) {
        const globalTotal = Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0);
        if (globalTotal > item.minStock) return false;
      }
      if (warehouseFilter !== "all" && total === 0 && !q) return false;
      if (!q) return true;
      return [item.sku, item.name.en, item.name.ar, item.batchNumber]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [state.supplies, query, warehouseFilter, lowOnly]);

  const filteredMovements = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return state.movements;
    return state.movements.filter((m) => {
      const item = state.supplies.find((s) => s.id === m.itemId);
      return [m.id, m.itemId, m.reference, item?.name.en ?? "", item?.name.ar ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [state.movements, state.supplies, query]);

  const openMovementModal = (itemId?: string, type: StockMovementType = "receipt") => {
    setMoveItemId(itemId || state.supplies[0]?.id || "");
    setMoveType(type);
    setMoveQty("10");
    setMoveDelta("5");
    setMoveRef("");
    setMoveNotes("");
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
      fromWarehouseId:
        moveType === "issue" || moveType === "transfer" ? fromWh : undefined,
      toWarehouseId:
        moveType === "receipt" ||
        moveType === "return" ||
        moveType === "transfer" ||
        moveType === "adjustment"
          ? toWh
          : undefined,
      departmentId: moveType === "issue" ? targetDept : undefined,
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
      unit: { en: newUnitEn.trim() || "Unit", ar: newUnitAr.trim() || "وحدة" },
      minStock: Number(newMin) || 0,
      batchNumber: newBatch.trim() || "BT-NEW",
      expiryDate: newExpiry || undefined,
      unitCost: Number(newCost) || 0,
      initialWarehouseId: newWh,
      initialQty: Math.max(0, Number(newQty) || 0),
    });
    if (res.ok) {
      setAddOpen(false);
      setNewSku("");
      setNewNameEn("");
      setNewNameAr("");
      setNewBatch("");
      setNewExpiry("");
    }
  };

  const handleExport = () => {
    if (tab === "catalogue") {
      downloadCsv(
        `mandab-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
        ["SKU", "Name (EN)", "Name (AR)", "Category", "Unit", "Total Qty", "Min Stock", "Batch", "Expiry"],
        filteredSupplies.map((item) => [
          item.sku,
          item.name.en,
          item.name.ar,
          t.supplyCategories[item.category],
          localize(item.unit, lang),
          Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0),
          item.minStock,
          item.batchNumber,
          item.expiryDate ?? "",
        ])
      );
    } else {
      downloadCsv(
        `mandab-stock-movements-${new Date().toISOString().slice(0, 10)}.csv`,
        ["Movement ID", "Timestamp", "SKU", "Type", "Quantity", "Reference", "Performed By"],
        filteredMovements.map((m) => [
          m.id,
          m.timestamp,
          m.itemId,
          t.movementTypes[m.type],
          m.type === "adjustment" ? m.delta ?? 0 : m.quantity,
          m.reference,
          localize(m.performedBy, lang),
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {t.inventory.title}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t.inventory.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {can("export:csv") && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-500" />
              {t.common.exportCsv}
            </button>
          )}
          {can("inventory:move") && (
            <button
              type="button"
              onClick={() => openMovementModal()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-teal-700" />
              {t.inventory.recordMovement}
            </button>
          )}
          {can("inventory:create") && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.inventory.addItem}
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 w-fit">
          <button
            type="button"
            onClick={() => setTab("catalogue")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === "catalogue" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            {t.inventory.tabCatalogue}
          </button>
          <button
            type="button"
            onClick={() => setTab("ledger")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === "ledger" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            {t.inventory.tabLedger}
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="w-full ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        {tab === "catalogue" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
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
              className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                lowOnly
                  ? "bg-red-50 border-red-300 text-red-800"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.inventory.filterLowStock}
            </button>
          </div>
        )}
      </div>

      {/* Catalogue Table */}
      {tab === "catalogue" ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.sku}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.itemName}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.batch} / {t.inventory.expiry}</th>
                  <th className="px-4 py-3 text-end whitespace-nowrap">{t.inventory.totalOnHand}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.status}</th>
                  <th className="px-4 py-3 text-end whitespace-nowrap">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSupplies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      {t.common.noResults}
                    </td>
                  </tr>
                ) : (
                  filteredSupplies.map((item) => {
                    const globalTotal = Object.values(item.stockByWarehouse).reduce((a, b) => a + b, 0);
                    const shownTotal =
                      warehouseFilter === "all"
                        ? globalTotal
                        : item.stockByWarehouse[warehouseFilter] ?? 0;
                    const isLow = globalTotal <= item.minStock;
                    const daysLeft = getDaysUntil(item.expiryDate);
                    const whBreakdown = Object.entries(item.stockByWarehouse)
                      .filter(([, q]) => q > 0)
                      .map(([whId, q]) => {
                        const wh = state.warehouses.find((w) => w.id === whId);
                        return `${wh?.code ?? whId}: ${q}`;
                      })
                      .join(" · ");

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <span className="font-mono text-xs font-medium text-teal-800">
                            {item.sku}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {t.supplyCategories[item.category]}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[220px]">
                          <p className="font-medium text-slate-900">{localize(item.name, lang)}</p>
                          <p className="text-xs text-slate-500 mt-0.5 font-mono">
                            {whBreakdown || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap text-xs">
                          <p className="font-mono text-slate-800">{item.batchNumber}</p>
                          <p
                            className={`mt-0.5 font-mono ${
                              daysLeft !== null && daysLeft <= 0
                                ? "text-red-700 font-medium"
                                : daysLeft !== null && daysLeft <= 90
                                ? "text-amber-700 font-medium"
                                : "text-slate-500"
                            }`}
                          >
                            {item.expiryDate ?? "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-end whitespace-nowrap">
                          <p className={`font-mono font-semibold tabular-nums ${isLow ? "text-red-700" : "text-slate-900"}`}>
                            {formatNumber(shownTotal, lang)}{" "}
                            <span className="font-sans text-xs font-normal text-slate-500">
                              {localize(item.unit, lang)}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            {t.inventory.minStock}: {formatNumber(item.minStock, lang)} ·{" "}
                            {formatCurrency(item.unitCost, lang)}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap text-xs font-medium">
                          <div className="space-y-0.5">
                            {isLow ? (
                              <span className="block text-red-700">{t.inventory.lowStockFlag}</span>
                            ) : (
                              <span className="block text-emerald-700">{t.inventory.nominalFlag}</span>
                            )}
                            {daysLeft !== null && daysLeft <= 90 && (
                              <span className={`block ${daysLeft <= 0 ? "text-red-700" : "text-amber-700"}`}>
                                {daysLeft <= 0
                                  ? t.inventory.expiredFlag
                                  : t.inventory.expiringSoonFlag}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setLabelItem(item)}
                              title={t.common.printLabel}
                              className="p-1.5 rounded-md text-slate-500 hover:text-teal-800 hover:bg-teal-50 cursor-pointer"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {can("inventory:move") && (
                              <button
                                type="button"
                                onClick={() => openMovementModal(item.id, "issue")}
                                className="px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md cursor-pointer"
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
        </div>
      ) : (
        /* Movement Ledger */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.common.date}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.itemName}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.movementType}</th>
                  <th className="px-4 py-3 text-end whitespace-nowrap">{t.inventory.quantity}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.reference}</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">{t.inventory.performedBy}</th>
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
                    const routeText = [
                      src?.code,
                      dst?.code ?? (dept ? dept.code : undefined),
                    ]
                      .filter(Boolean)
                      .join(" → ");
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateTime(m.timestamp, lang)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">
                            {item ? localize(item.name, lang) : m.itemId}
                          </p>
                          <p className="text-xs font-mono text-slate-500">{m.itemId}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs">
                          <span className="font-medium text-slate-800">
                            {t.movementTypes[m.type]}
                          </span>
                          {routeText && (
                            <p className="font-mono text-slate-500 mt-0.5">{routeText}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-end font-mono font-semibold tabular-nums whitespace-nowrap">
                          {m.type === "adjustment"
                            ? `${(m.delta ?? 0) > 0 ? "+" : ""}${m.delta ?? 0}`
                            : m.type === "issue"
                            ? `-${m.quantity}`
                            : `+${m.quantity}`}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {m.reference}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {localize(m.performedBy, lang)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Movement Modal */}
      {moveOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleMoveSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {t.inventory.recordMovement}
              </h2>
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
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
                  {can("inventory:adjust") && (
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

              {(moveType === "issue" || moveType === "transfer") && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.inventory.fromWarehouse}
                  </label>
                  <select
                    value={fromWh}
                    onChange={(e) => setFromWh(e.target.value)}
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
              )}

              {(moveType === "receipt" ||
                moveType === "return" ||
                moveType === "transfer" ||
                moveType === "adjustment") && (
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

              {moveType === "issue" && (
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
                {moveType === "adjustment" ? (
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
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleAddItem}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">{t.inventory.addItem}</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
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
                  onChange={(e) => setNewCat(e.target.value as SupplyItem["category"])}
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
          metaLine={`${labelItem.batchNumber}${labelItem.expiryDate ? ` · EXP ${labelItem.expiryDate}` : ""}`}
        />
      )}
    </div>
  );
}
