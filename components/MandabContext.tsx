"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getDict, Dictionary } from "@/lib/i18n";
import { getRoleDefinition, hasPermission } from "@/lib/rbac";
import { createSeedState } from "@/lib/seed";
import {
  Asset,
  AssetCondition,
  AuditItemFinding,
  Department,
  Language,
  LocalizedText,
  MandabState,
  NavSection,
  Permission,
  StockMovementType,
  SupplyItem,
  UserRole,
  Warehouse,
} from "@/lib/types";
import { generateId } from "@/lib/utils";

const PREFS_KEY = "mandab_pro_prefs_v1";

export interface ToastMessage {
  id: string;
  text: string;
  tone: "success" | "error" | "info";
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

interface MandabContextValue {
  state: MandabState;
  hydrated: boolean;
  dbError: string | null;
  lang: Language;
  setLang: (lang: Language) => void;
  t: Dictionary;
  role: UserRole;
  setRole: (role: UserRole) => void;
  can: (permission: Permission) => boolean;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  focusedAssetId: string | null;
  setFocusedAssetId: (id: string | null) => void;
  focusedSupplyId: string | null;
  setFocusedSupplyId: (id: string | null) => void;
  scannerOpen: boolean;
  setScannerOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, tone?: ToastMessage["tone"]) => void;

  // Domain actions backed by SQLite API
  createAsset: (
    input: Omit<Asset, "id" | "status" | "custodianId" | "custodianName">
  ) => Promise<ActionResult>;
  updateAsset: (id: string, patch: Partial<Asset>) => Promise<ActionResult>;
  toggleAssetDeactivation: (id: string) => Promise<ActionResult>;
  assignCustody: (input: {
    assetId: string;
    assigneeType: "employee" | "department";
    assigneeId: string;
    dueAckDate: string;
    conditionAtHandover: AssetCondition;
    notes?: string;
  }) => Promise<ActionResult>;
  acknowledgeCustody: (custodyId: string) => Promise<ActionResult>;
  returnCustody: (
    custodyId: string,
    conditionAtReturn: AssetCondition,
    notes?: string
  ) => Promise<ActionResult>;
  createSupplyItem: (input: {
    sku: string;
    name: LocalizedText;
    category: SupplyItem["category"];
    unit: LocalizedText;
    minStock: number;
    batchNumber: string;
    expiryDate?: string;
    unitCost: number;
    initialWarehouseId: string;
    initialQty: number;
  }) => Promise<ActionResult>;
  recordStockMovement: (input: {
    itemId: string;
    type: StockMovementType;
    quantity: number;
    delta?: number;
    fromWarehouseId?: string;
    toWarehouseId?: string;
    departmentId?: string;
    reference: string;
    notes?: string;
  }) => Promise<ActionResult>;
  createAuditSession: (input: {
    title: LocalizedText;
    scopeType: "department" | "warehouse";
    scopeId: string;
  }) => Promise<ActionResult>;
  recordAuditItem: (input: {
    sessionId: string;
    code: string;
    finding: AuditItemFinding;
    actualLocation: string;
    notes?: string;
  }) => Promise<ActionResult>;
  submitAuditSession: (sessionId: string) => Promise<ActionResult>;
  reviewAuditSession: (
    sessionId: string,
    decision: "approved" | "rejected",
    note: string
  ) => Promise<ActionResult>;
  addDepartment: (dept: Omit<Department, "id">) => Promise<ActionResult>;
  addWarehouse: (wh: Omit<Warehouse, "id">) => Promise<ActionResult>;
  lookupByCode: (rawCode: string) => { type: "asset" | "supply"; id: string } | null;
  resetDemoData: () => Promise<void>;
}

const MandabContext = createContext<MandabContextValue | null>(null);

export function MandabProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<MandabState>(() => createSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [lang, setLangState] = useState<Language>("en");
  const [role, setRoleState] = useState<UserRole>("system_admin");
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [focusedAssetId, setFocusedAssetId] = useState<string | null>(null);
  const [focusedSupplyId, setFocusedSupplyId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Hydrate state from SQLite backend and preferences from localStorage
  useEffect(() => {
    let cancelled = false;

    try {
      const savedPrefs = window.localStorage.getItem(PREFS_KEY);
      if (savedPrefs) {
        const prefs = JSON.parse(savedPrefs) as { lang?: Language; role?: UserRole };
        if (prefs.lang === "ar" || prefs.lang === "en") setLangState(prefs.lang);
        if (prefs.role) setRoleState(prefs.role);
      }
    } catch {
      // Ignore preference storage errors
    }

    fetch("/api/state", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load state from SQLite.");
        const data = (await res.json()) as { state?: MandabState };
        if (!cancelled && data.state) {
          setState(data.state);
          setDbError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDbError("Could not reach the local SQLite database API.");
        }
      })
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync document dir/lang and preferences
  useEffect(() => {
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
    if (!hydrated) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ lang, role }));
    } catch {
      // Ignore quota errors
    }
  }, [lang, role, hydrated]);

  const t = useMemo(() => getDict(lang), [lang]);
  const can = useCallback((permission: Permission) => hasPermission(role, permission), [role]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage["tone"] = "info") => {
    const id = generateId("toast");
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const setRole = useCallback(
    (next: UserRole) => {
      setRoleState(next);
      const def = getRoleDefinition(next);
      notify(
        lang === "ar"
          ? `تم التبديل إلى دور: ${def.label.ar}`
          : `Switched active role to ${def.label.en}`,
        "info"
      );
    },
    [lang, notify]
  );

  const postAction = useCallback(
    async (
      action: string,
      payload: Record<string, unknown>,
      successMsg?: string,
      tone: ToastMessage["tone"] = "success"
    ): Promise<ActionResult> => {
      try {
        const res = await fetch("/api/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role, action, payload }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          state?: MandabState;
        };
        if (!res.ok || !data.ok) {
          const msg = data.error || (lang === "ar" ? "تعذر حفظ العملية" : "Operation failed.");
          notify(msg, "error");
          return { ok: false, error: msg };
        }
        if (data.state) {
          setState(data.state);
          setDbError(null);
        }
        if (successMsg) notify(successMsg, tone);
        return { ok: true };
      } catch {
        const msg =
          lang === "ar"
            ? "تعذر الاتصال بقاعدة بيانات SQLite."
            : "Could not reach the SQLite API.";
        notify(msg, "error");
        return { ok: false, error: msg };
      }
    },
    [lang, notify, role]
  );

  const createAsset: MandabContextValue["createAsset"] = useCallback(
    (input) =>
      postAction(
        "asset.create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل الأصل في قاعدة البيانات" : "Asset registered in SQLite"
      ),
    [lang, postAction]
  );

  const updateAsset: MandabContextValue["updateAsset"] = useCallback(
    (id, patch) =>
      postAction(
        "asset.update",
        { id, patch },
        lang === "ar" ? `تم تحديث الأصل ${id}` : `Updated asset ${id}`
      ),
    [lang, postAction]
  );

  const toggleAssetDeactivation: MandabContextValue["toggleAssetDeactivation"] = useCallback(
    (id) =>
      postAction(
        "asset.toggleDeactivate",
        { id },
        lang === "ar" ? `تم تحديث حالة الأصل ${id}` : `Updated status for ${id}`,
        "info"
      ),
    [lang, postAction]
  );

  const assignCustody: MandabContextValue["assignCustody"] = useCallback(
    (input) =>
      postAction(
        "custody.assign",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل تسليم العهدة" : "Custody handover recorded"
      ),
    [lang, postAction]
  );

  const acknowledgeCustody: MandabContextValue["acknowledgeCustody"] = useCallback(
    (custodyId) =>
      postAction(
        "custody.acknowledge",
        { custodyId },
        lang === "ar" ? "تم تأكيد استلام العهدة" : "Custody receipt acknowledged"
      ),
    [lang, postAction]
  );

  const returnCustody: MandabContextValue["returnCustody"] = useCallback(
    (custodyId, conditionAtReturn, notes) =>
      postAction(
        "custody.return",
        { custodyId, conditionAtReturn, notes },
        lang === "ar" ? "تم تسجيل إرجاع الأصل" : "Asset return recorded"
      ),
    [lang, postAction]
  );

  const createSupplyItem: MandabContextValue["createSupplyItem"] = useCallback(
    (input) =>
      postAction(
        "supply.create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة الصنف المخزني" : "Supply item added"
      ),
    [lang, postAction]
  );

  const recordStockMovement: MandabContextValue["recordStockMovement"] = useCallback(
    (input) =>
      postAction(
        "inventory.move",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل الحركة المخزنية" : "Stock movement recorded"
      ),
    [lang, postAction]
  );

  const createAuditSession: MandabContextValue["createAuditSession"] = useCallback(
    (input) =>
      postAction(
        "audit.create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم إنشاء جلسة الجرد" : "Audit session created"
      ),
    [lang, postAction]
  );

  const recordAuditItem: MandabContextValue["recordAuditItem"] = useCallback(
    (input) =>
      postAction(
        "audit.recordItem",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل نتيجة الجرد" : "Audit count recorded"
      ),
    [lang, postAction]
  );

  const submitAuditSession: MandabContextValue["submitAuditSession"] = useCallback(
    (sessionId) =>
      postAction(
        "audit.submit",
        { sessionId },
        lang === "ar" ? "تم رفع الجلسة للاعتماد" : "Submitted for approval",
        "info"
      ),
    [lang, postAction]
  );

  const reviewAuditSession: MandabContextValue["reviewAuditSession"] = useCallback(
    (sessionId, decision, note) =>
      postAction(
        "audit.review",
        { sessionId, decision, note },
        decision === "approved"
          ? lang === "ar"
            ? "تم اعتماد تقرير التسوية"
            : "Reconciliation report approved"
          : lang === "ar"
          ? "تمت إعادة فتح الجلسة"
          : "Audit session reopened",
        decision === "approved" ? "success" : "info"
      ),
    [lang, postAction]
  );

  const addDepartment: MandabContextValue["addDepartment"] = useCallback(
    (dept) =>
      postAction(
        "department.add",
        dept as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة القسم" : "Department added"
      ),
    [lang, postAction]
  );

  const addWarehouse: MandabContextValue["addWarehouse"] = useCallback(
    (wh) =>
      postAction(
        "warehouse.add",
        wh as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة المستودع" : "Warehouse added"
      ),
    [lang, postAction]
  );

  const lookupByCode = useCallback(
    (rawCode: string): { type: "asset" | "supply"; id: string } | null => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return null;
      const asset = state.assets.find(
        (a) => a.id.toUpperCase() === code || a.serialNumber.toUpperCase() === code
      );
      if (asset) return { type: "asset", id: asset.id };
      const supply = state.supplies.find(
        (s) => s.sku.toUpperCase() === code || s.id.toUpperCase() === code
      );
      if (supply) return { type: "supply", id: supply.id };
      return null;
    },
    [state.assets, state.supplies]
  );

  const resetDemoData = useCallback(async () => {
    await postAction(
      "system.reset",
      {},
      lang === "ar" ? "تمت استعادة البيانات الافتراضية" : "Demo dataset restored",
      "info"
    );
  }, [lang, postAction]);

  const value: MandabContextValue = {
    state,
    hydrated,
    dbError,
    lang,
    setLang,
    t,
    role,
    setRole,
    can,
    activeNav,
    setActiveNav,
    focusedAssetId,
    setFocusedAssetId,
    focusedSupplyId,
    setFocusedSupplyId,
    scannerOpen,
    setScannerOpen,
    toasts,
    dismissToast,
    notify,
    createAsset,
    updateAsset,
    toggleAssetDeactivation,
    assignCustody,
    acknowledgeCustody,
    returnCustody,
    createSupplyItem,
    recordStockMovement,
    createAuditSession,
    recordAuditItem,
    submitAuditSession,
    reviewAuditSession,
    addDepartment,
    addWarehouse,
    lookupByCode,
    resetDemoData,
  };

  return <MandabContext.Provider value={value}>{children}</MandabContext.Provider>;
}

export function useMandab(): MandabContextValue {
  const ctx = useContext(MandabContext);
  if (!ctx) throw new Error("useMandab must be used within MandabProvider");
  return ctx;
}
