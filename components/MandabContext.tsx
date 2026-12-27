"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getDict, Dictionary } from "@/lib/i18n";
import { getRoleDefinition, hasPermission } from "@/lib/rbac";
import { createSeedState } from "@/lib/seed";
import {
  Asset,
  AssetCondition,
  AuditItemFinding,
  Building,
  CustodyReceiptChecklist,
  Department,
  FacilityLocation,
  Floor,
  Language,
  LocalizedText,
  MaintenanceStatus,
  MaintenanceType,
  MandabState,
  NavSection,
  Permission,
  PurchaseOrderStatus,
  ReceiptSignoffRole,
  RequisitionPriority,
  StockMovementType,
  SupplyItem,
  UserAccount,
  UserRole,
  Warehouse,
} from "@/lib/types";
import { generateId } from "@/lib/utils";

const PREFS_KEY = "mandab_pro_prefs_v1";
export const SSR_SEED_ANCHOR_ISO = "2026-04-01T12:00:00.000Z";

export interface ToastMessage {
  id: string;
  text: string;
  tone: "success" | "error" | "info";
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  importedCount?: number;
  skippedCount?: number;
  createdCount?: number;
  quarantinedCount?: number;
}

export interface BulkAssetRow {
  nameEn: string;
  nameAr?: string;
  category?: string;
  manufacturer?: string;
  model?: string;
  serialNumber: string;
  acquisitionDate?: string;
  acquisitionCost?: number;
  warrantyUntil?: string;
  condition?: string;
  departmentCode?: string;
  building?: string;
  floor?: string;
  room?: string;
  notes?: string;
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
  focusedInventoryTab: "catalogue" | "lots" | "requisitions" | "purchase_orders" | "ledger" | null;
  setFocusedInventoryTab: (
    tab: "catalogue" | "lots" | "requisitions" | "purchase_orders" | "ledger" | null
  ) => void;
  scannerOpen: boolean;
  setScannerOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, tone?: ToastMessage["tone"]) => void;

  // Authentication (session token held strictly in React memory)
  currentUser: UserAccount | null;
  hasUsers: boolean;
  demoModeEnabled: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  login: (username: string, password: string) => Promise<ActionResult>;
  setupInitialAdmin: (input: {
    username: string;
    password: string;
    displayNameEn: string;
    displayNameAr: string;
  }) => Promise<ActionResult>;
  logout: () => Promise<void>;
  createUserAccount: (input: {
    username: string;
    password: string;
    displayNameEn: string;
    displayNameAr: string;
    role: UserRole;
    departmentId: string | null;
  }) => Promise<ActionResult>;
  toggleUserActive: (userId: string) => Promise<ActionResult>;

  // Domain actions backed by SQLite API
  createAsset: (
    input: Omit<Asset, "id" | "status" | "custodianId" | "custodianName">
  ) => Promise<ActionResult>;
  updateAsset: (id: string, patch: Partial<Asset>) => Promise<ActionResult>;
  toggleAssetDeactivation: (id: string) => Promise<ActionResult>;
  bulkImportAssets: (rows: BulkAssetRow[]) => Promise<ActionResult>;
  uploadAssetDocument: (assetId: string, file: File) => Promise<ActionResult>;
  deleteAssetDocument: (docId: string) => Promise<ActionResult>;
  createMaintenanceOrder: (input: {
    assetId: string;
    type: MaintenanceType;
    title: LocalizedText;
    scheduledDate: string;
    cost: number;
    notes?: string;
  }) => Promise<ActionResult>;
  updateMaintenanceStatus: (id: string, status: MaintenanceStatus) => Promise<ActionResult>;
  consumeMaintenancePart: (input: {
    orderId: string;
    itemId: string;
    warehouseId: string;
    quantity: number;
    lotId?: string;
    notes?: string;
  }) => Promise<ActionResult>;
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
  signCustodyReceipt: (input: {
    custodyId: string;
    signoffRole: ReceiptSignoffRole;
    signoffName: string;
    signoffBadge?: string;
    recipientSignature?: string;
    signoffSignature?: string;
    inspectionChecklist: CustodyReceiptChecklist;
    markAcknowledged?: boolean;
  }) => Promise<ActionResult>;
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
    lotId?: string;
    reference: string;
    notes?: string;
  }) => Promise<ActionResult>;
  addSupplyLot: (input: {
    itemId: string;
    warehouseId: string;
    batchNumber: string;
    expiryDate?: string;
    quantity: number;
  }) => Promise<ActionResult>;
  toggleLotQuarantine: (
    lotId: string,
    quarantined: boolean,
    reason?: string
  ) => Promise<ActionResult>;
  quarantineExpiredLots: () => Promise<ActionResult>;
  createPurchaseOrder: (input: {
    supplierName: string | LocalizedText;
    itemId: string;
    warehouseId: string;
    quantity: number;
    unitCost: number;
    expectedDate?: string;
    requisitionId?: string;
    notes?: string;
    initialStatus?: "draft" | "ordered";
  }) => Promise<ActionResult>;
  updatePurchaseOrderStatus: (poId: string, status: PurchaseOrderStatus) => Promise<ActionResult>;
  receivePurchaseOrder: (input: {
    poId: string;
    batchNumber: string;
    expiryDate?: string;
    receivedQty?: number;
    notes?: string;
  }) => Promise<ActionResult>;
  createRequisition: (input: {
    departmentId: string;
    locationId?: string;
    itemId: string;
    warehouseId: string;
    quantity: number;
    priority?: RequisitionPriority;
    requesterTitle?: LocalizedText;
    reason?: string;
  }) => Promise<ActionResult>;
  autoGenerateLowStockRequisition: (input?: {
    itemId?: string;
    departmentId?: string;
    warehouseId?: string;
  }) => Promise<ActionResult>;
  reviewRequisition: (
    id: string,
    decision: "approved" | "rejected" | "fulfilled",
    note?: string
  ) => Promise<ActionResult>;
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
    countedQty?: number;
    notes?: string;
  }) => Promise<ActionResult>;
  removeAuditItem: (sessionId: string, itemId: string) => Promise<ActionResult>;
  submitAuditSession: (sessionId: string) => Promise<ActionResult>;
  reviewAuditSession: (
    sessionId: string,
    decision: "approved" | "rejected",
    note: string
  ) => Promise<ActionResult>;
  addBuilding: (bld: Omit<Building, "id">) => Promise<ActionResult>;
  addFloor: (flr: Omit<Floor, "id">) => Promise<ActionResult>;
  addLocation: (loc: Omit<FacilityLocation, "id">) => Promise<ActionResult>;
  assignAssetsToLocation: (locationId: string, assetIds: string[]) => Promise<ActionResult>;
  unassignAssetFromLocation: (assetId: string) => Promise<ActionResult>;
  assignSupplyToLocation: (input: {
    locationId: string;
    itemId: string;
    quantity: number;
    parLevel: number;
    mode: "set" | "issue";
    sourceWarehouseId?: string;
    notes?: string;
  }) => Promise<ActionResult>;
  removeSupplyFromLocation: (allocationId: string) => Promise<ActionResult>;
  addDepartment: (dept: Omit<Department, "id">) => Promise<ActionResult>;
  addWarehouse: (wh: Omit<Warehouse, "id">) => Promise<ActionResult>;
  createBranch: (input: {
    branchCode: string;
    name: LocalizedText;
    address?: LocalizedText;
    countryCode?: string;
    cityId?: string;
    isHeadquarters?: boolean;
  }) => Promise<ActionResult>;
  addExchangeRate: (input: {
    fromCurrency: string;
    toCurrency?: string;
    rate: number;
    source?: string;
  }) => Promise<ActionResult>;
  createPerson: (input: {
    employeeCode: string;
    name: LocalizedText;
    title?: LocalizedText;
    email?: string;
    phone?: string;
    branchId?: string;
    departmentId?: string;
  }) => Promise<ActionResult>;
  createCompany: (input: {
    code: string;
    name: LocalizedText;
    taxReference: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    city?: LocalizedText;
    countryCode?: string;
  }) => Promise<ActionResult>;
  runDepreciation: (input: {
    bookId: string;
    periodCode: string;
  }) => Promise<ActionResult>;
  createJournalEntry: (input: {
    bookId: string;
    entryNumber: string;
    accountingDate: string;
    description: LocalizedText;
    lines: {
      accountId: string;
      debit: number;
      credit: number;
      currencyCode?: string;
      functionalAmount?: number;
      branchId?: string;
      assetId?: string;
    }[];
  }) => Promise<ActionResult>;
  lookupByCode: (rawCode: string) => { type: "asset" | "supply"; id: string } | null;
  downloadBackup: () => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const MandabContext = createContext<MandabContextValue | null>(null);

export function MandabProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<MandabState>(() =>
    createSeedState(new Date(SSR_SEED_ANCHOR_ISO))
  );
  const [hydrated, setHydrated] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [lang, setLangState] = useState<Language>("en");
  const [demoRole, setDemoRoleState] = useState<UserRole>("system_admin");
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [hasUsers, setHasUsers] = useState(false);
  const [demoModeEnabled, setDemoModeEnabled] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [focusedAssetId, setFocusedAssetId] = useState<string | null>(null);
  const [focusedSupplyId, setFocusedSupplyId] = useState<string | null>(null);
  const [focusedInventoryTab, setFocusedInventoryTab] = useState<
    "catalogue" | "lots" | "requisitions" | "purchase_orders" | "ledger" | null
  >(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const role: UserRole = currentUser ? currentUser.role : demoRole;

  useEffect(() => {
    let cancelled = false;
    try {
      const savedPrefs = window.localStorage.getItem(PREFS_KEY);
      if (savedPrefs) {
        const prefs = JSON.parse(savedPrefs) as { lang?: Language; role?: UserRole };
        if (prefs.lang === "ar" || prefs.lang === "en") setLangState(prefs.lang);
        if (prefs.role) setDemoRoleState(prefs.role);
      }
    } catch {
      // Ignore preference storage errors
    }

    Promise.all([
      fetch("/api/state", { cache: "no-store" }),
      fetch("/api/auth/me", { cache: "no-store" }),
    ])
      .then(async ([stateRes, authRes]) => {
        if (!stateRes.ok) throw new Error("Failed to load SQLite state.");
        const stateData = (await stateRes.json()) as { state?: MandabState };
        if (!cancelled && stateData.state) {
          setState(stateData.state);
          setDbError(null);
        }
        if (authRes.ok) {
          const authData = (await authRes.json()) as {
            hasUsers?: boolean;
            demoModeEnabled?: boolean;
          };
          if (!cancelled) {
            setHasUsers(Boolean(authData.hasUsers));
            if (typeof authData.demoModeEnabled === "boolean") {
              setDemoModeEnabled(authData.demoModeEnabled);
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) setDbError("Could not reach the local SQLite database API.");
      })
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
    if (!hydrated) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ lang, role: demoRole }));
    } catch {
      // Ignore quota errors
    }
  }, [lang, demoRole, hydrated]);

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
      setDemoRoleState(next);
      const def = getRoleDefinition(next);
      notify(
        lang === "ar"
          ? `تم التبديل إلى دور: ${def.label.ar}`
          : `Switched demo role to ${def.label.en}`,
        "info"
      );
    },
    [lang, notify]
  );

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  }, [authToken]);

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
          headers: authHeaders(),
          body: JSON.stringify({ role, action, payload }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          state?: MandabState;
          importedCount?: number;
          skippedCount?: number;
          createdCount?: number;
          quarantinedCount?: number;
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
        return {
          ok: true,
          importedCount: data.importedCount,
          skippedCount: data.skippedCount,
          createdCount: data.createdCount,
          quarantinedCount: data.quarantinedCount,
        };
      } catch {
        const msg =
          lang === "ar"
            ? "تعذر الاتصال بقاعدة بيانات SQLite."
            : "Could not reach the SQLite API.";
        notify(msg, "error");
        return { ok: false, error: msg };
      }
    },
    [authHeaders, lang, notify, role]
  );

  const login: MandabContextValue["login"] = useCallback(
    async (username, password) => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          user?: UserAccount;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token || !data.user) {
          const msg = data.error || "Sign-in failed.";
          notify(msg, "error");
          return { ok: false, error: msg };
        }
        setAuthToken(data.token);
        setCurrentUser(data.user);
        setHasUsers(true);
        setAuthModalOpen(false);
        notify(
          lang === "ar"
            ? `أهلاً ${data.user.displayName.ar}`
            : `Signed in as ${data.user.displayName.en}`,
          "success"
        );
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not reach authentication endpoint." };
      }
    },
    [lang, notify]
  );

  const setupInitialAdmin: MandabContextValue["setupInitialAdmin"] = useCallback(
    async (input) => {
      try {
        const res = await fetch("/api/auth/setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          user?: UserAccount;
          state?: MandabState;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token || !data.user) {
          const msg = data.error || "Account setup failed.";
          notify(msg, "error");
          return { ok: false, error: msg };
        }
        setAuthToken(data.token);
        setCurrentUser(data.user);
        setHasUsers(true);
        if (data.state) setState(data.state);
        setAuthModalOpen(false);
        notify(
          lang === "ar"
            ? "تم إنشاء حساب مدير النظام وتسجيل الدخول"
            : "Initial admin account created and signed in",
          "success"
        );
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not reach setup endpoint." };
      }
    },
    [lang, notify]
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: authHeaders(),
      });
    } catch {
      // Ignore network error on logout
    }
    setAuthToken(null);
    setCurrentUser(null);
    notify(lang === "ar" ? "تم تسجيل الخروج" : "Signed out", "info");
  }, [authHeaders, lang, notify]);

  const createUserAccount: MandabContextValue["createUserAccount"] = useCallback(
    async (input) => {
      try {
        const res = await fetch("/api/auth/users", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ ...input, demoRole: role }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          state?: MandabState;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          const msg = data.error || "Failed to create user.";
          notify(msg, "error");
          return { ok: false, error: msg };
        }
        if (data.state) setState(data.state);
        setHasUsers(true);
        notify(lang === "ar" ? "تم إنشاء حساب المستخدم" : "User account created", "success");
        return { ok: true };
      } catch {
        return { ok: false, error: "Failed to reach user endpoint." };
      }
    },
    [authHeaders, lang, notify, role]
  );

  const toggleUserActive: MandabContextValue["toggleUserActive"] = useCallback(
    (userId) =>
      postAction(
        "user.toggleActive",
        { userId },
        lang === "ar" ? "تم تحديث حالة الحساب" : "Account status updated",
        "info"
      ),
    [lang, postAction]
  );

  const uploadAssetDocument: MandabContextValue["uploadAssetDocument"] = useCallback(
    async (assetId, file) => {
      try {
        const fd = new FormData();
        fd.append("assetId", assetId);
        fd.append("role", role);
        fd.append("file", file);
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch("/api/documents", { method: "POST", headers, body: fd });
        const data = (await res.json()) as {
          ok?: boolean;
          state?: MandabState;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          const msg = data.error || "Document upload failed.";
          notify(msg, "error");
          return { ok: false, error: msg };
        }
        if (data.state) setState(data.state);
        notify(lang === "ar" ? "تم رفع المستند" : "Document uploaded", "success");
        return { ok: true };
      } catch {
        return { ok: false, error: "Upload request failed." };
      }
    },
    [authToken, lang, notify, role]
  );

  const deleteAssetDocument: MandabContextValue["deleteAssetDocument"] = useCallback(
    async (docId) => {
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch(`/api/documents/${encodeURIComponent(docId)}?role=${encodeURIComponent(role)}`, {
          method: "DELETE",
          headers,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          state?: MandabState;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          const msg = data.error || "Failed to delete document.";
          notify(msg, "error");
          return { ok: false, error: msg };
        }
        if (data.state) setState(data.state);
        notify(lang === "ar" ? "تم حذف المستند" : "Document removed", "info");
        return { ok: true };
      } catch {
        return { ok: false, error: "Delete request failed." };
      }
    },
    [authToken, lang, notify, role]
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

  const bulkImportAssets: MandabContextValue["bulkImportAssets"] = useCallback(
    (rows) =>
      postAction(
        "assets.bulkImport",
        { rows },
        lang === "ar" ? "اكتمل استيراد الأصول" : "CSV import completed"
      ),
    [lang, postAction]
  );

  const createMaintenanceOrder: MandabContextValue["createMaintenanceOrder"] = useCallback(
    (input) =>
      postAction(
        "maintenance.create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت جدولة أمر الصيانة" : "Maintenance order scheduled"
      ),
    [lang, postAction]
  );

  const updateMaintenanceStatus: MandabContextValue["updateMaintenanceStatus"] = useCallback(
    (id, status) =>
      postAction(
        "maintenance.updateStatus",
        { id, status },
        lang === "ar" ? "تم تحديث أمر الصيانة" : "Work order updated"
      ),
    [lang, postAction]
  );

  const consumeMaintenancePart: MandabContextValue["consumeMaintenancePart"] = useCallback(
    (input) =>
      postAction(
        "maintenance.consumePart",
        input as unknown as Record<string, unknown>,
        lang === "ar"
          ? "تم خصم قطعة الغيار وربطها بأمر الصيانة"
          : "Spare part deducted and linked to work order"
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

  const signCustodyReceipt: MandabContextValue["signCustodyReceipt"] = useCallback(
    (input) =>
      postAction(
        "custody.signReceipt",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم حفظ التواقيع في سجل العهدة" : "Digital signatures saved to custody receipt"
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

  const addSupplyLot: MandabContextValue["addSupplyLot"] = useCallback(
    (input) =>
      postAction(
        "lot.add",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل التشغيلة وتحديث الرصيد" : "Lot added and stock updated"
      ),
    [lang, postAction]
  );

  const toggleLotQuarantine: MandabContextValue["toggleLotQuarantine"] = useCallback(
    (lotId, quarantined, reason) =>
      postAction(
        "lot.toggleQuarantine",
        { lotId, quarantined, reason },
        quarantined
          ? lang === "ar"
            ? "تم وضع التشغيلة تحت الحجر المخزني"
            : "Supply lot placed under quarantine"
          : lang === "ar"
          ? "تم رفع الحجر المخزني عن التشغيلة"
          : "Quarantine lock released",
        quarantined ? "info" : "success"
      ),
    [lang, postAction]
  );

  const quarantineExpiredLots: MandabContextValue["quarantineExpiredLots"] = useCallback(
    () =>
      postAction(
        "lot.quarantineExpired",
        {},
        lang === "ar"
          ? "تم فحص وحجر التشغيلات المنتهية الصلاحية"
          : "Expired supply lots quarantined",
        "info"
      ),
    [lang, postAction]
  );

  const createPurchaseOrder: MandabContextValue["createPurchaseOrder"] = useCallback(
    (input) => {
      const supplierName: LocalizedText =
        typeof input.supplierName === "string"
          ? { en: input.supplierName.trim(), ar: input.supplierName.trim() }
          : input.supplierName;
      return postAction(
        "po.create",
        {
          supplierName,
          itemId: input.itemId,
          warehouseId: input.warehouseId,
          quantity: input.quantity,
          unitCost: input.unitCost,
          expectedDate: input.expectedDate,
          requisitionId: input.requisitionId,
          notes: input.notes,
          status: input.initialStatus ?? "ordered",
        },
        lang === "ar" ? "تم إنشاء أمر الشراء" : "Purchase order created"
      );
    },
    [lang, postAction]
  );

  const updatePurchaseOrderStatus: MandabContextValue["updatePurchaseOrderStatus"] = useCallback(
    (poId, status) =>
      postAction(
        "po.updateStatus",
        { id: poId, status },
        lang === "ar" ? "تم تحديث حالة أمر الشراء" : "Purchase order status updated",
        status === "cancelled" ? "info" : "success"
      ),
    [lang, postAction]
  );

  const receivePurchaseOrder: MandabContextValue["receivePurchaseOrder"] = useCallback(
    (input) =>
      postAction(
        "po.receive",
        {
          id: input.poId,
          batchNumber: input.batchNumber,
          expiryDate: input.expiryDate,
          receivedQty: input.receivedQty,
          notes: input.notes,
        },
        lang === "ar"
          ? "تم استلام الشحنة وتحديث المخزون والتشغيلة"
          : "Delivery received — stock and supply lot updated"
      ),
    [lang, postAction]
  );

  const createRequisition: MandabContextValue["createRequisition"] = useCallback(
    (input) =>
      postAction(
        "requisition.create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم إرسال طلب المستلزمات" : "Supply requisition submitted"
      ),
    [lang, postAction]
  );

  const autoGenerateLowStockRequisition: MandabContextValue["autoGenerateLowStockRequisition"] =
    useCallback(
      (input) =>
        postAction(
          "requisition.autoLowStock",
          (input ?? {}) as Record<string, unknown>,
          input?.itemId
            ? lang === "ar"
              ? "تم إنشاء طلب تعويض تلقائي للصنف"
              : "Low-stock replenishment requisition created"
            : lang === "ar"
            ? "تم إنشاء طلبات التعويض التلقائية للأصناف منخفضة المخزون"
            : "Auto-generated requisitions for low-stock items"
        ),
      [lang, postAction]
    );

  const reviewRequisition: MandabContextValue["reviewRequisition"] = useCallback(
    (id, decision, note) =>
      postAction(
        "requisition.review",
        { id, decision, note },
        decision === "approved"
          ? lang === "ar"
            ? "تم اعتماد الطلب وخصم المخزون تلقائياً"
            : "Requisition approved & inventory automatically deducted"
          : decision === "rejected"
          ? lang === "ar"
            ? "تم رفض طلب الصرف"
            : "Requisition rejected"
          : lang === "ar"
          ? "تم صرف الطلب وتحديث المخزون"
          : "Requisition fulfilled",
        decision === "rejected" ? "info" : "success"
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

  const removeAuditItem: MandabContextValue["removeAuditItem"] = useCallback(
    (sessionId, itemId) =>
      postAction(
        "audit.removeItem",
        { sessionId, itemId },
        lang === "ar" ? "تمت إزالة سجل الجرد" : "Audit entry removed",
        "info"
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

  const addBuilding: MandabContextValue["addBuilding"] = useCallback(
    (bld) =>
      postAction(
        "building.add",
        bld as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة المبنى" : "Building added"
      ),
    [lang, postAction]
  );

  const addFloor: MandabContextValue["addFloor"] = useCallback(
    (flr) =>
      postAction(
        "floor.add",
        flr as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة الدور" : "Floor added"
      ),
    [lang, postAction]
  );

  const addLocation: MandabContextValue["addLocation"] = useCallback(
    (loc) =>
      postAction(
        "location.add",
        loc as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة الموقع" : "Location added"
      ),
    [lang, postAction]
  );

  const assignAssetsToLocation: MandabContextValue["assignAssetsToLocation"] = useCallback(
    (locationId, assetIds) =>
      postAction(
        "location.assignAssets",
        { locationId, assetIds },
        lang === "ar" ? "تم تعيين الأصول للغرفة" : "Assets assigned to room"
      ),
    [lang, postAction]
  );

  const unassignAssetFromLocation: MandabContextValue["unassignAssetFromLocation"] = useCallback(
    (assetId) =>
      postAction(
        "location.unassignAsset",
        { assetId },
        lang === "ar" ? "تمت إزالة ربط الأصل" : "Asset unassigned from room",
        "info"
      ),
    [lang, postAction]
  );

  const assignSupplyToLocation: MandabContextValue["assignSupplyToLocation"] = useCallback(
    (input) =>
      postAction(
        "location.assignSupply",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تخصيص المستلزمات للغرفة" : "Supply allocated to room"
      ),
    [lang, postAction]
  );

  const removeSupplyFromLocation: MandabContextValue["removeSupplyFromLocation"] = useCallback(
    (allocationId) =>
      postAction(
        "location.removeSupply",
        { allocationId },
        lang === "ar" ? "تمت إزالة تخصيص الصنف" : "Supply allocation removed",
        "info"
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

  const createBranch: MandabContextValue["createBranch"] = useCallback(
    (input) =>
      postAction(
        "enterprise.branch_create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة الفرع بنجاح" : "Branch created successfully"
      ),
    [lang, postAction]
  );

  const addExchangeRate: MandabContextValue["addExchangeRate"] = useCallback(
    (input) =>
      postAction(
        "enterprise.exchange_rate_add",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل سعر الصرف" : "Exchange rate registered"
      ),
    [lang, postAction]
  );

  const createPerson: MandabContextValue["createPerson"] = useCallback(
    (input) =>
      postAction(
        "enterprise.person_create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تمت إضافة أمين العهدة" : "Personnel profile created"
      ),
    [lang, postAction]
  );

  const createCompany: MandabContextValue["createCompany"] = useCallback(
    (input) =>
      postAction(
        "enterprise.company_create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تسجيل المورد أو الشركة" : "Company/supplier registered"
      ),
    [lang, postAction]
  );

  const runDepreciation: MandabContextValue["runDepreciation"] = useCallback(
    (input) =>
      postAction(
        "enterprise.depreciation_run",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم تنفيذ دورة الإهلاك وترحيل القيود المحاسبية بنجاح" : "Depreciation run posted with balanced GL entries"
      ),
    [lang, postAction]
  );

  const createJournalEntry: MandabContextValue["createJournalEntry"] = useCallback(
    (input) =>
      postAction(
        "enterprise.journal_entry_create",
        input as unknown as Record<string, unknown>,
        lang === "ar" ? "تم ترحيل قيد اليومية المتوازن" : "Balanced journal entry posted"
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

  const downloadBackup = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/backup?role=${encodeURIComponent(role)}`, { headers });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        notify(errData.error || "Backup export failed.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mandab-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify(
        lang === "ar" ? "تم تنزيل نسخة احتياطية من قاعدة البيانات" : "Database backup downloaded",
        "success"
      );
    } catch {
      notify(
        lang === "ar" ? "تعذر تنزيل النسخة الاحتياطية" : "Could not download backup.",
        "error"
      );
    }
  }, [authToken, lang, notify, role]);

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
    focusedInventoryTab,
    setFocusedInventoryTab,
    scannerOpen,
    setScannerOpen,
    toasts,
    dismissToast,
    notify,
    currentUser,
    hasUsers,
    demoModeEnabled,
    authModalOpen,
    setAuthModalOpen,
    login,
    setupInitialAdmin,
    logout,
    createUserAccount,
    toggleUserActive,
    createAsset,
    updateAsset,
    toggleAssetDeactivation,
    bulkImportAssets,
    uploadAssetDocument,
    deleteAssetDocument,
    createMaintenanceOrder,
    updateMaintenanceStatus,
    consumeMaintenancePart,
    assignCustody,
    acknowledgeCustody,
    returnCustody,
    signCustodyReceipt,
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
    createAuditSession,
    recordAuditItem,
    removeAuditItem,
    submitAuditSession,
    reviewAuditSession,
    addBuilding,
    addFloor,
    addLocation,
    assignAssetsToLocation,
    unassignAssetFromLocation,
    assignSupplyToLocation,
    removeSupplyFromLocation,
    addDepartment,
    addWarehouse,
    createBranch,
    addExchangeRate,
    createPerson,
    createCompany,
    runDepreciation,
    createJournalEntry,
    lookupByCode,
    downloadBackup,
    resetDemoData,
  };

  return <MandabContext.Provider value={value}>{children}</MandabContext.Provider>;
}

export function useMandab(): MandabContextValue {
  const ctx = useContext(MandabContext);
  if (!ctx) throw new Error("useMandab must be used within MandabProvider");
  return ctx;
}
