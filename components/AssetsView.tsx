"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus, Printer, QrCode, Search, X, Pencil, Ban, RotateCcw } from "lucide-react";
import { useMandab } from "./MandabContext";
import { Asset, AssetCategory, AssetCondition, AssetStatus } from "@/lib/types";
import { downloadCsv, formatCurrency, formatDate, localize } from "@/lib/utils";
import { LinearBarcode, PrintableLabelModal, QrCodeGraphic } from "./BarcodeQr";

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
  departmentId: string;
  buildingEn: string;
  buildingAr: string;
  floor: string;
  room: string;
  notes: string;
}

const emptyForm = (defaultDeptId: string): AssetFormState => ({
  category: "medical",
  nameEn: "",
  nameAr: "",
  descEn: "",
  descAr: "",
  manufacturer: "",
  model: "",
  serialNumber: "",
  acquisitionDate: new Date().toISOString().slice(0, 10),
  acquisitionCost: "0",
  warrantyUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000 * 3).toISOString().slice(0, 10),
  condition: "excellent",
  departmentId: defaultDeptId,
  buildingEn: "Tower A",
  buildingAr: "البرج أ",
  floor: "1",
  room: "",
  notes: "",
});

const statusColor: Record<AssetStatus, string> = {
  active: "text-emerald-700",
  in_maintenance: "text-amber-700",
  retired: "text-slate-500",
  deactivated: "text-red-700",
};

export default function AssetsView() {
  const {
    state,
    t,
    lang,
    can,
    createAsset,
    updateAsset,
    toggleAssetDeactivation,
    focusedAssetId,
    setFocusedAssetId,
    setScannerOpen,
    setActiveNav,
  } = useMandab();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | AssetCategory>("all");
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AssetStatus>("all");

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [labelAsset, setLabelAsset] = useState<Asset | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [form, setForm] = useState<AssetFormState>(() =>
    emptyForm(state.departments[0]?.id ?? "dept-icu")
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
      if (categoryFilter !== "all" && a.category !== categoryFilter) return false;
      if (deptFilter !== "all" && a.departmentId !== deptFilter) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      const dept = state.departments.find((d) => d.id === a.departmentId);
      const haystack = [
        a.id,
        a.name.en,
        a.name.ar,
        a.manufacturer,
        a.model,
        a.serialNumber,
        a.room,
        a.building.en,
        a.building.ar,
        dept?.name.en ?? "",
        dept?.name.ar ?? "",
        a.custodianName?.en ?? "",
        a.custodianName?.ar ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [state.assets, state.departments, query, categoryFilter, deptFilter, statusFilter]);

  const totalBookValue = useMemo(
    () =>
      filtered
        .filter((a) => a.status !== "deactivated")
        .reduce((sum, a) => sum + a.acquisitionCost, 0),
    [filtered]
  );

  const selectedAsset = useMemo(
    () => state.assets.find((a) => a.id === selectedAssetId) ?? null,
    [state.assets, selectedAssetId]
  );

  const selectedCustodyHistory = useMemo(
    () =>
      selectedAsset
        ? state.custodyRecords.filter((c) => c.assetId === selectedAsset.id)
        : [],
    [state.custodyRecords, selectedAsset]
  );

  const openCreateModal = () => {
    setEditingAsset(null);
    setForm(emptyForm(state.departments[0]?.id ?? "dept-icu"));
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (asset: Asset) => {
    setEditingAsset(asset);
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
      departmentId: asset.departmentId,
      buildingEn: asset.building.en,
      buildingAr: asset.building.ar,
      floor: asset.floor,
      room: asset.room,
      notes: asset.notes ?? "",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameEn.trim() || !form.serialNumber.trim() || !form.room.trim()) {
      setFormError(
        lang === "ar"
          ? "يرجى تعبئة اسم الأصل والرقم التسلسلي ورقم الغرفة."
          : "Please fill asset name, serial number, and room."
      );
      return;
    }
    setFormError(null);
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
      manufacturer: form.manufacturer.trim() || "—",
      model: form.model.trim() || "—",
      serialNumber: form.serialNumber.trim(),
      acquisitionDate: form.acquisitionDate,
      acquisitionCost: Math.max(0, Number(form.acquisitionCost) || 0),
      warrantyUntil: form.warrantyUntil,
      condition: form.condition,
      departmentId: form.departmentId,
      building: {
        en: form.buildingEn.trim() || "Tower A",
        ar: form.buildingAr.trim() || form.buildingEn.trim() || "البرج أ",
      },
      floor: form.floor.trim() || "1",
      room: form.room.trim(),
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
      "Asset ID",
      "Category",
      "Name (EN)",
      "Name (AR)",
      "Manufacturer",
      "Model",
      "Serial",
      "Status",
      "Condition",
      "Department",
      "Room",
      "Custodian",
      "Cost (SAR)",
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t.assets.title}</h1>
          <p className="text-sm text-slate-500 mt-1">{t.assets.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-teal-700" />
            {t.common.scanLabel}
          </button>
          {can("export:csv") && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-500" />
              {t.common.exportCsv}
            </button>
          )}
          {can("asset:create") && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.assets.addAsset}
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="w-full ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "all" | AssetCategory)}
            aria-label={t.common.category}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-teal-700"
          >
            <option value="all">{t.common.category}: {t.common.all}</option>
            <option value="medical">{t.categories.medical}</option>
            <option value="non_medical">{t.categories.non_medical}</option>
            <option value="it_equipment">{t.categories.it_equipment}</option>
            <option value="furniture">{t.categories.furniture}</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label={t.common.department}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-teal-700"
          >
            <option value="all">{t.common.department}: {t.common.all}</option>
            {state.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {localize(d.name, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | AssetStatus)}
            aria-label={t.common.status}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-teal-700"
          >
            <option value="all">{t.common.status}: {t.common.all}</option>
            <option value="active">{t.assetStatuses.active}</option>
            <option value="in_maintenance">{t.assetStatuses.in_maintenance}</option>
            <option value="retired">{t.assetStatuses.retired}</option>
            <option value="deactivated">{t.assetStatuses.deactivated}</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {t.assets.showing} <strong className="font-mono text-slate-800">{filtered.length}</strong>{" "}
            {t.assets.of} <strong className="font-mono text-slate-800">{state.assets.length}</strong>
          </span>
          <span>
            {t.assets.totalValue}:{" "}
            <strong className="font-mono text-slate-900 tabular-nums">
              {formatCurrency(totalBookValue, lang)}
            </strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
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
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    <p>{t.common.noResults}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setCategoryFilter("all");
                        setDeptFilter("all");
                        setStatusFilter("all");
                      }}
                      className="mt-2 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                    >
                      {t.common.resetFilters}
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((asset) => {
                  const dept = state.departments.find((d) => d.id === asset.departmentId);
                  return (
                    <tr
                      key={asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <span className="font-mono text-xs font-medium text-teal-800 tabular-nums">
                          {asset.id}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {t.categories[asset.category]}
                        </p>
                      </td>
                      <td className="px-4 py-3 min-w-[220px] align-top">
                        <p className="font-medium text-slate-900 leading-snug">
                          {localize(asset.name, lang)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {asset.manufacturer} · {asset.model} ·{" "}
                          <span className="font-mono">{asset.serialNumber}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <p className="text-slate-800">{dept ? localize(dept.name, lang) : "—"}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {localize(asset.building, lang)} · F{asset.floor} · {asset.room}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <span className={asset.custodianName ? "text-slate-800" : "text-slate-400"}>
                          {asset.custodianName
                            ? localize(asset.custodianName, lang)
                            : t.assets.unassigned}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <span className={`text-xs font-medium ${statusColor[asset.status]}`}>
                          {t.assetStatuses[asset.status]}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {t.conditions[asset.condition]}
                        </p>
                      </td>
                      <td
                        className="px-4 py-3 text-end whitespace-nowrap align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setLabelAsset(asset)}
                            title={t.common.printLabel}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-800 hover:bg-teal-50 transition-colors cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {can("asset:edit") && (
                            <button
                              type="button"
                              onClick={() => openEditModal(asset)}
                              title={t.common.edit}
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {can("asset:deactivate") && (
                            <button
                              type="button"
                              onClick={() => toggleAssetDeactivation(asset.id)}
                              title={
                                asset.status === "deactivated"
                                  ? t.assets.reactivate
                                  : t.assets.deactivate
                              }
                              className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              {asset.status === "deactivated" ? (
                                <RotateCcw className="w-4 h-4" />
                              ) : (
                                <Ban className="w-4 h-4" />
                              )}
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
                  {t.categories[selectedAsset.category]} ·{" "}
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
                  <button
                    type="button"
                    onClick={() => setLabelAsset(selectedAsset)}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-teal-800 bg-white border border-slate-300 hover:bg-teal-50 rounded-md cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {t.common.printLabel}
                  </button>
                </div>
              </div>

              {/* Description */}
              <p className="text-sm text-slate-600 leading-relaxed">
                {localize(selectedAsset.description, lang)}
              </p>

              {/* Specifications */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-t border-slate-200 pt-4">
                <div>
                  <dt className="text-slate-500">{t.assets.manufacturer}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{selectedAsset.manufacturer}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.model}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{selectedAsset.model}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.serialNumber}</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">{selectedAsset.serialNumber}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.common.condition}</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{t.conditions[selectedAsset.condition]}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.acquisitionDate}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">{formatDate(selectedAsset.acquisitionDate, lang)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.acquisitionCost}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">
                    {formatCurrency(selectedAsset.acquisitionCost, lang)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.assets.warrantyUntil}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">{formatDate(selectedAsset.warrantyUntil, lang)}</dd>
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
                    {localize(
                      state.departments.find((d) => d.id === selectedAsset.departmentId)?.name,
                      lang
                    )}{" "}
                    · {localize(selectedAsset.building, lang)} · {t.common.floor}{" "}
                    {selectedAsset.floor} · {selectedAsset.room}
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
                  <h3 className="text-sm font-semibold text-slate-900">{t.assets.custodyHistory}</h3>
                  {can("custody:assign") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAssetId(null);
                        setActiveNav("custody");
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
                              rec.status === "overdue"
                                ? "text-red-700"
                                : rec.status === "pending_ack"
                                ? "text-amber-700"
                                : rec.status === "acknowledged"
                                ? "text-emerald-700"
                                : "text-slate-500"
                            }`}
                          >
                            {t.custodyStatuses[rec.status]}
                          </span>
                        </div>
                        <p className="text-slate-500 mt-1 font-mono tabular-nums">
                          {rec.id} · {formatDate(rec.handoverDate, lang)}
                          {rec.returnDate ? ` → ${formatDate(rec.returnDate, lang)}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              {can("asset:edit") ? (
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
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingAsset ? `${t.assets.editAsset} · ${editingAsset.id}` : t.assets.addAsset}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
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
                  onChange={(e) => setForm({ ...form, condition: e.target.value as AssetCondition })}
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

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.department}
                </label>
                <select
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-700"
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
                  {t.common.building} (EN)
                </label>
                <input
                  value={form.buildingEn}
                  onChange={(e) => setForm({ ...form, buildingEn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.common.floor}
                  </label>
                  <input
                    value={form.floor}
                    onChange={(e) => setForm({ ...form, floor: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.common.room} *
                  </label>
                  <input
                    required
                    value={form.room}
                    onChange={(e) => setForm({ ...form, room: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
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
    </div>
  );
}
