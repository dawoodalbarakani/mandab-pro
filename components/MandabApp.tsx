"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  Boxes,
  ClipboardCheck,
  Globe,
  HandCoins,
  Keyboard,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Package,
  QrCode,
  ScanLine,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Wrench,
  X,
} from "lucide-react";
import { MandabProvider, SSR_SEED_ANCHOR_ISO, useMandab } from "./MandabContext";
import { getRoleDefinition, ROLES } from "@/lib/rbac";
import { NavSection, UserRole } from "@/lib/types";
import { formatNumber, getDaysUntil, localize } from "@/lib/utils";
import type { EnterpriseCrudEntity } from "./pages/EnterpriseCrudPage";

function PageChunkFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="min-h-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6"
    >
      <div className="h-5 w-40 rounded bg-[var(--surface-muted)] animate-pulse" />
      <div className="mt-5 h-3 w-full max-w-xl rounded bg-[var(--surface-muted)] animate-pulse" />
      <div className="mt-3 h-3 w-4/5 max-w-lg rounded bg-[var(--surface-muted)] animate-pulse" />
      <span className="sr-only">Loading workspace view</span>
    </div>
  );
}

const DashboardView = dynamic(() => import("./DashboardView"), { loading: PageChunkFallback });
const AssetsView = dynamic(() => import("./AssetsView"), { loading: PageChunkFallback });
const CustodyView = dynamic(() => import("./CustodyView"), { loading: PageChunkFallback });
const InventoryView = dynamic(() => import("./InventoryView"), { loading: PageChunkFallback });
const AuditView = dynamic(() => import("./AuditView"), { loading: PageChunkFallback });
const AnnualAuditView = dynamic(() => import("./AnnualAuditView"), { loading: PageChunkFallback });
const AdminView = dynamic(() => import("./AdminView"), { loading: PageChunkFallback });
const EnterpriseView = dynamic(() => import("./EnterpriseView"), { loading: PageChunkFallback });
const SettingsView = dynamic(() => import("./SettingsView"), { loading: PageChunkFallback });

const ScannerModal = dynamic(() => import("./ScannerModal"));
const LabelPrintStudioModal = dynamic(() => import("./LabelPrintStudioModal"));
const AuthModal = dynamic(() => import("./AuthModal"));
const CommandPalette = dynamic(() => import("./ui/CommandPalette").then((m) => m.CommandPalette));
const ShortcutsModal = dynamic(() => import("./ui/ShortcutsModal").then((m) => m.ShortcutsModal));
const RecordDetailDrawer = dynamic(() => import("./ui/RecordDetailDrawer").then((m) => m.RecordDetailDrawer));

const AssetCrudPage = dynamic(() => import("./pages/AssetCrudPage").then((m) => m.AssetCrudPage), { loading: PageChunkFallback });
const AuditCrudPage = dynamic(() => import("./pages/AuditCrudPage").then((m) => m.AuditCrudPage), { loading: PageChunkFallback });
const CustodyCrudPage = dynamic(() => import("./pages/CustodyCrudPage").then((m) => m.CustodyCrudPage), { loading: PageChunkFallback });
const SupplyCrudPage = dynamic(() => import("./pages/SupplyCrudPage").then((m) => m.SupplyCrudPage), { loading: PageChunkFallback });
const EnterpriseCrudPage = dynamic(() => import("./pages/EnterpriseCrudPage").then((m) => m.EnterpriseCrudPage), { loading: PageChunkFallback });

function WorkspaceShell() {
  const {
    state,
    hydrated,
    t,
    lang,
    setLang,
    theme,
    toggleTheme,
    role,
    setRole,
    activeNav,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    setFocusedInventoryTab,
    setScannerOpen,
    commandPaletteOpen,
    setCommandPaletteOpen,
    shortcutsOpen,
    setShortcutsOpen,
    toasts,
    dismissToast,
    currentUser,
    hasUsers,
    demoModeEnabled,
    setAuthModalOpen,
    logout,
    crudPage,
    closeCrudPage,
  } = useMandab();

  const isRtl = lang === "ar";
  const pendingReqCount = state.requisitions.filter((r) => r.status === "pending").length;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const gChordRef = useRef<number>(0);

  // Global keyboard shortcuts (Cmd/Ctrl+K, ?, g+nav)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
        return;
      }

      if (isEditable) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(!shortcutsOpen);
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "g" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gChordRef.current = Date.now();
        return;
      }

      if (gChordRef.current && Date.now() - gChordRef.current < 1200) {
        const navMap: Record<string, NavSection> = {
          d: "dashboard",
          a: "assets",
          c: "custody",
          i: "inventory",
          u: "audit",
          n: "annual_audit",
          e: "enterprise",
          m: "admin",
          s: "settings",
        };
        const dest = navMap[key];
        if (dest) {
          e.preventDefault();
          closeCrudPage();
          setActiveNav(dest);
          gChordRef.current = 0;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeCrudPage, commandPaletteOpen, setActiveNav, setCommandPaletteOpen, setShortcutsOpen, shortcutsOpen]);

  const dateRef = hydrated ? undefined : SSR_SEED_ANCHOR_ISO;

  const inboxAlerts = useMemo(() => {
    const items: {
      id: string;
      severity: "critical" | "warning" | "info";
      category: string;
      title: string;
      meta: string;
      icon: React.ComponentType<{ className?: string }>;
      onSelect: () => void;
    }[] = [];

    const assetsById = new Map(state.assets.map((asset) => [asset.id, asset]));
    const suppliesById = new Map(state.supplies.map((supply) => [supply.id, supply]));

    for (const lot of state.supplyLots) {
      if (lot.quantity <= 0) continue;
      const d = getDaysUntil(lot.expiryDate, dateRef);
      if (lot.quarantined || (d !== null && d <= 0)) {
        const item = suppliesById.get(lot.itemId);
        items.push({
          id: `lot-${lot.id}`,
          severity: "critical",
          category: isRtl ? "صلاحية / حجر" : "Lot Lock",
          title: item ? localize(item.name, lang) : lot.itemId,
          meta: `${lot.batchNumber} · ${
            lot.quarantined
              ? isRtl
                ? "محجور"
                : "Quarantined"
              : isRtl
              ? "منتهي الصلاحية"
              : "Expired"
          } (${lot.quantity})`,
          icon: ShieldAlert,
          onSelect: () => {
            setFocusedInventoryTab("lots");
            setActiveNav("inventory");
          },
        });
      }
    }

    for (const ord of state.maintenanceOrders) {
      if (ord.status !== "overdue") continue;
      const asset = assetsById.get(ord.assetId);
      items.push({
        id: `maint-${ord.id}`,
        severity: "critical",
        category: isRtl ? "صيانة متأخرة" : "Maint. Overdue",
        title: localize(ord.title, lang),
        meta: `${ord.id} · ${asset ? localize(asset.name, lang) : ord.assetId}`,
        icon: Wrench,
        onSelect: () => {
          setActiveNav("assets");
          setFocusedAssetId(ord.assetId);
        },
      });
    }

    for (const rec of state.custodyRecords) {
      if (rec.status !== "overdue" && rec.status !== "pending_ack") continue;
      const asset = assetsById.get(rec.assetId);
      items.push({
        id: `cust-${rec.id}`,
        severity: rec.status === "overdue" ? "critical" : "warning",
        category: isRtl ? "عهدة" : "Custody",
        title: asset ? localize(asset.name, lang) : rec.assetId,
        meta: `${rec.id} · ${localize(rec.assigneeName, lang)} · ${t.custodyStatuses[rec.status]}`,
        icon: HandCoins,
        onSelect: () => {
          setActiveNav("custody");
          if (asset) setFocusedAssetId(asset.id);
        },
      });
    }

    for (const s of state.supplies) {
      const total = Object.values(s.stockByWarehouse).reduce((a, b) => a + b, 0);
      if (total <= s.minStock) {
        items.push({
          id: `low-${s.id}`,
          severity: total === 0 ? "critical" : "warning",
          category: isRtl ? "مخزون منخفض" : "Low Stock",
          title: localize(s.name, lang),
          meta: `${s.sku} · ${formatNumber(total, lang)} / ${formatNumber(s.minStock, lang)} ${localize(s.unit, lang)}`,
          icon: Package,
          onSelect: () => {
            setActiveNav("inventory");
            setFocusedSupplyId(s.id);
          },
        });
      }
    }

    const warrantyWindow = state.systemSettings?.warrantyAlertDays ?? 60;
    for (const asset of state.assets) {
      if (asset.status === "deactivated") continue;
      const wDays = getDaysUntil(asset.warrantyUntil, dateRef);
      if (wDays !== null && wDays <= warrantyWindow) {
        items.push({
          id: `war-${asset.id}`,
          severity: wDays <= 0 ? "critical" : "warning",
          category: isRtl ? "الضمان" : "Warranty",
          title: localize(asset.name, lang),
          meta: `${asset.id} · ${
            wDays <= 0
              ? isRtl
                ? "انتهى الضمان"
                : "Expired"
              : isRtl
              ? `ينتهي خلال ${wDays} يوم`
              : `Expires in ${wDays}d`
          }`,
          icon: ShieldAlert,
          onSelect: () => {
            setActiveNav("assets");
            setFocusedAssetId(asset.id);
          },
        });
      }
    }

    for (const req of state.requisitions) {
      if (req.status !== "pending") continue;
      const supply = suppliesById.get(req.itemId);
      items.push({
        id: `req-${req.id}`,
        severity: req.priority === "critical" ? "critical" : "warning",
        category: isRtl ? "طلب صرف" : "Requisition",
        title: supply ? localize(supply.name, lang) : req.itemId,
        meta: `${req.id} · ×${req.quantity} · ${localize(req.requestedBy, lang)}`,
        icon: ClipboardCheck,
        onSelect: () => {
          setFocusedInventoryTab("requisitions");
          setActiveNav("inventory");
        },
      });
    }

    for (const po of state.purchaseOrders) {
      if (po.status !== "ordered" && po.status !== "draft") continue;
      const supply = suppliesById.get(po.itemId);
      items.push({
        id: `po-${po.id}`,
        severity: "info",
        category: isRtl ? "أمر شراء" : "Purchase Order",
        title: supply ? localize(supply.name, lang) : po.itemId,
        meta: `${po.id} · ${localize(po.supplierName, lang)} · ×${po.quantity}`,
        icon: ShoppingCart,
        onSelect: () => {
          setFocusedInventoryTab("purchase_orders");
          setActiveNav("inventory");
        },
      });
    }

    for (const aud of state.auditSessions) {
      if (aud.status !== "in_progress" && aud.status !== "pending_approval") continue;
      items.push({
        id: `aud-${aud.id}`,
        severity: aud.status === "pending_approval" ? "warning" : "info",
        category: isRtl ? "جرد فعلي" : "Physical Audit",
        title: localize(aud.title, lang),
        meta: `${aud.id} · ${t.auditStatuses[aud.status]}`,
        icon: ClipboardCheck,
        onSelect: () => setActiveNav("audit"),
      });
    }

    const order: Record<"critical" | "warning" | "info", number> = {
      critical: 0,
      warning: 1,
      info: 2,
    };
    return items.sort((a, b) => order[a.severity] - order[b.severity]);
  }, [
    dateRef,
    isRtl,
    lang,
    setActiveNav,
    setFocusedAssetId,
    setFocusedInventoryTab,
    setFocusedSupplyId,
    state.assets,
    state.auditSessions,
    state.custodyRecords,
    state.maintenanceOrders,
    state.purchaseOrders,
    state.requisitions,
    state.supplies,
    state.supplyLots,
    state.systemSettings?.warrantyAlertDays,
    t.auditStatuses,
    t.custodyStatuses,
  ]);

  const navItems: {
    id: NavSection;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "dashboard", label: t.nav.dashboard, shortLabel: isRtl ? "الرئيسية" : "Home", icon: LayoutDashboard },
    { id: "assets", label: t.nav.assets, shortLabel: isRtl ? "الأصول" : "Assets", icon: Boxes },
    { id: "custody", label: t.nav.custody, shortLabel: isRtl ? "العهد" : "Custody", icon: HandCoins },
    { id: "inventory", label: t.nav.inventory, shortLabel: isRtl ? "المخزون" : "Stock", icon: Package },
    { id: "annual_audit", label: t.nav.annualAudit, shortLabel: isRtl ? "السنوي" : "Annual", icon: ScanLine },
    { id: "audit", label: t.nav.audit, shortLabel: isRtl ? "الجرد" : "Audit", icon: ClipboardCheck },
    { id: "enterprise", label: isRtl ? "المؤسسة والدفاتر" : "Enterprise & GL", shortLabel: isRtl ? "المؤسسة" : "ERP", icon: Landmark },
    { id: "admin", label: t.nav.admin, shortLabel: isRtl ? "الإدارة" : "Admin", icon: ShieldCheck },
    { id: "settings", label: t.nav.settings, shortLabel: isRtl ? "الإعدادات" : "Settings", icon: Settings },
  ];

  const activeRoleDef = getRoleDefinition(role);

  const handleNavClick = (id: NavSection) => {
    closeCrudPage();
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[var(--surface)] transition-colors">
      {/* Brand mark */}
      <div className="h-16 px-5 border-b border-[var(--border)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center font-mono text-xs font-bold shrink-0">
            M
          </div>
          <span className="text-base font-bold tracking-tight text-[var(--foreground)] whitespace-nowrap truncate">
            {t.brand}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
          aria-label={t.common.close}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Search Trigger in Sidebar */}
      <div className="px-3 pt-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setCommandPaletteOpen(true);
          }}
          className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] text-[var(--muted)] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isRtl ? "بحث سريع..." : "Quick search..."}</span>
          </span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] shrink-0">
            ⌘K
          </kbd>
        </button>

        {/* Mobile-only quick controls (since top header is hidden on < md) */}
        <div className="md:hidden grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isRtl ? "تبديل المظهر" : "Toggle theme"}
            className="min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] text-[11px] font-medium text-[var(--foreground)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
            )}
            <span className="truncate">
              {theme === "dark" ? (isRtl ? "نهاري" : "Light") : isRtl ? "داكن" : "Dark"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
            className="min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] text-[11px] font-medium text-[var(--foreground)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
            <span className="truncate">{t.common.switchLanguage}</span>
          </button>

          <button
            type="button"
            onClick={() => setInboxOpen((v) => !v)}
            className={`min-h-[38px] px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
              inboxOpen
                ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                : "border-[var(--border)] bg-[var(--surface-muted)]/70 text-[var(--foreground)]"
            }`}
          >
            <Bell
              className={`w-3.5 h-3.5 shrink-0 ${
                inboxAlerts.length > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-[var(--muted)]"
              }`}
            />
            <span className="font-mono tabular-nums">
              {formatNumber(inboxAlerts.length, lang)}
            </span>
          </button>
        </div>

        {inboxOpen && (
          <div className="md:hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 max-h-44 overflow-y-auto divide-y divide-[var(--border)]">
            {inboxAlerts.length === 0 ? (
              <p className="p-3 text-center text-[11px] text-[var(--muted)]">
                {t.dashboard.noAlerts}
              </p>
            ) : (
              inboxAlerts.slice(0, 6).map((alert) => {
                const Icon = alert.icon;
                return (
                  <button
                    key={`mob-${alert.id}`}
                    type="button"
                    onClick={() => {
                      alert.onSelect();
                      setInboxOpen(false);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-2 text-start flex items-start gap-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Icon
                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                        alert.severity === "critical"
                          ? "text-rose-600 dark:text-rose-400"
                          : alert.severity === "warning"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-[var(--primary)]"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-[var(--foreground)] truncate">
                        {alert.title}
                      </p>
                      <p className="text-[10px] text-[var(--muted)] font-mono truncate">
                        {alert.meta}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === "inventory" && pendingReqCount > 0 && activeNav !== "inventory") {
                  setFocusedInventoryTab(null);
                }
                handleNavClick(item.id);
              }}
              className={`relative w-full flex items-center justify-between gap-2 px-3 min-h-[40px] lg:min-h-[36px] rounded text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? "bg-[var(--primary-soft)] text-[var(--primary)] font-semibold before:content-[''] before:absolute before:start-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-[var(--primary)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[var(--primary)]" : "opacity-75"}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === "inventory" && pendingReqCount > 0 && (
                <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0 tabular-nums">
                  {pendingReqCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Signed-in account + Demo role switcher */}
      <div className="p-4 border-t border-[var(--border)] space-y-3 shrink-0 bg-[var(--surface-muted)]/50">
        {currentUser ? (
          <div className="space-y-2">
            <div className="text-xs">
              <p className="font-semibold text-[var(--foreground)] truncate">
                {localize(currentUser.displayName, lang)}
              </p>
              <p className="text-[11px] text-[var(--muted)] font-mono truncate">
                @{currentUser.username} · {localize(activeRoleDef.label, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-muted)] rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {isRtl ? "تسجيل الخروج" : "Sign Out"}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-[var(--primary)] dark:hover:bg-[var(--primary-hover)] rounded-lg cursor-pointer transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              {hasUsers
                ? isRtl
                  ? "تسجيل الدخول"
                  : "Sign In"
                : isRtl
                ? "إنشاء حساب مدير النظام"
                : "Set Up Admin Login"}
            </button>

            {demoModeEnabled && (
              <div>
                <label
                  htmlFor="role-switcher"
                  className="block text-[11px] font-medium text-[var(--muted)] mb-1"
                >
                  {isRtl ? "دور التجربة السريعة" : "Demo Role Switcher"}
                </label>
                <select
                  id="role-switcher"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border)] rounded-lg focus:outline-none focus:border-[var(--primary)]"
                >
                  {ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {localize(r.label, lang)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
        <p className="text-[11px] text-[var(--muted)] leading-snug">{t.common.localMode}</p>
      </div>
    </div>
  );

  return (
    <div className="mandab-shell min-h-screen flex bg-[var(--background)] text-[var(--foreground)] transition-colors duration-150">
      {/* Desktop Sidebar */}
      <aside className="mandab-sidebar hidden lg:block w-64 shrink-0 border-e border-[var(--border)] sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex no-print">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: isRtl ? "100%" : "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? "100%" : "-100%" }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-64 max-w-[82vw] h-full border-e border-[var(--border)] shadow-2xl"
            >
              {renderSidebarContent()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar — Desktop/Tablet Fluent 2 translucent Acrylic header (hidden on mobile-first < md) */}
        <header className="mandab-topbar hidden md:flex h-14 sm:h-15 bg-[var(--surface)]/92 backdrop-blur-md border-b border-[var(--border)] shadow-[var(--shadow-2)] px-3 sm:px-6 items-center justify-between gap-2 sticky top-0 z-30 no-print transition-colors">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center -ms-1.5 rounded text-[var(--muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--muted)] hidden sm:inline whitespace-nowrap">
                {t.brand}
              </span>
              <span className="text-[var(--border)] hidden sm:inline">/</span>
              <span className="font-semibold text-[var(--foreground)] truncate">
                {navItems.find((i) => i.id === activeNav)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title={isRtl ? "البحث ولوحة الأوامر (Ctrl+K)" : "Command Palette (Ctrl+K)"}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[var(--muted)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{isRtl ? "بحث" : "Search"}</span>
              <kbd className="hidden md:inline font-mono text-[10px] px-1 rounded bg-[var(--surface-muted)] border border-[var(--border)]">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title={isRtl ? "اختصارات لوحة المفاتيح (?)" : "Keyboard shortcuts (?)"}
              aria-label={isRtl ? "اختصارات لوحة المفاتيح" : "Keyboard shortcuts"}
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 text-[var(--muted)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? isRtl
                    ? "التبديل إلى الوضع النهاري"
                    : "Switch to Light Mode"
                  : isRtl
                  ? "التبديل إلى الوضع الداكن"
                  : "Switch to Dark Mode"
              }
              aria-label={isRtl ? "تبديل المظهر" : "Toggle theme"}
              className="inline-flex items-center justify-center w-8 h-8 text-[var(--muted)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setInboxOpen((v) => !v)}
              aria-label={isRtl ? "صندوق التنبيهات" : "Alert Inbox"}
              aria-expanded={inboxOpen}
              className="relative inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-muted)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell
                className={`w-3.5 h-3.5 ${
                  inboxAlerts.length > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-[var(--muted)]"
                }`}
              />
              <span className="hidden sm:inline">{isRtl ? "التنبيهات" : "Alerts"}</span>
              {inboxAlerts.length > 0 && (
                <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatNumber(inboxAlerts.length, lang)}
                </span>
              )}
            </button>

            {inboxOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setInboxOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="region"
                  aria-label={isRtl ? "صندوق التنبيهات" : "Alert Inbox"}
                  className="absolute top-full end-0 mt-2 w-[calc(100vw-1.5rem)] max-w-[360px] sm:w-[400px] sm:max-w-none max-h-[72vh] flex flex-col bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-[var(--shadow-16)] z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-muted)]/60">
                    <div>
                      <p className="text-sm font-semibold text-[var(--foreground)]">
                        {isRtl ? "صندوق التنبيهات التشغيلية" : "Operational Alert Inbox"}
                      </p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {isRtl
                          ? `${formatNumber(inboxAlerts.length, lang)} إشعار يتطلب المتابعة`
                          : `${formatNumber(inboxAlerts.length, lang)} item(s) requiring attention`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInboxOpen(false)}
                      className="p-1 rounded-lg text-[var(--muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
                      aria-label={t.common.close}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
                    {inboxAlerts.length === 0 ? (
                      <p className="p-6 text-center text-xs text-[var(--muted)]">
                        {t.dashboard.noAlerts}
                      </p>
                    ) : (
                      inboxAlerts.map((alert) => {
                        const Icon = alert.icon;
                        return (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => {
                              alert.onSelect();
                              setInboxOpen(false);
                            }}
                            className="w-full px-4 py-3 text-start flex items-start gap-3 hover:bg-[var(--surface-muted)]/70 transition-colors cursor-pointer"
                          >
                            <Icon
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                alert.severity === "critical"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : alert.severity === "warning"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-[var(--primary)]"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <span
                                className={`text-[11px] font-semibold ${
                                  alert.severity === "critical"
                                    ? "text-rose-700 dark:text-rose-400"
                                    : alert.severity === "warning"
                                    ? "text-amber-700 dark:text-amber-400"
                                    : "text-[var(--primary)]"
                                }`}
                              >
                                {alert.category}
                              </span>
                              <p className="text-xs font-medium text-[var(--foreground)] truncate mt-0.5">
                                {alert.title}
                              </p>
                              <p className="text-[11px] text-[var(--muted)] font-mono truncate mt-0.5">
                                {alert.meta}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "ar" : "en")}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 text-xs font-medium text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-muted)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--muted)]" />
              {t.common.switchLanguage}
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-medium text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              {t.common.scanLabel}
            </button>
          </div>
        </header>

        {/* Active View or Full-Screen CRUD Page */}
        <main className="mandab-content flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-[1440px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={
                crudPage
                  ? `crud-${crudPage.entity}-${crudPage.mode}-${crudPage.id ?? "new"}-${lang}`
                  : `${activeNav}-${lang}`
              }
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {crudPage ? (
                crudPage.entity === "asset" ? (
                  <AssetCrudPage mode={crudPage.mode} id={crudPage.id} />
                ) : crudPage.entity === "custody" ? (
                  <CustodyCrudPage mode={crudPage.mode} id={crudPage.id} />
                ) : crudPage.entity === "supply" ? (
                  <SupplyCrudPage mode={crudPage.mode} id={crudPage.id} />
                ) : crudPage.entity === "audit_session" ? (
                  <AuditCrudPage mode={crudPage.mode} id={crudPage.id} />
                ) : (
                  <EnterpriseCrudPage
                    entity={crudPage.entity as EnterpriseCrudEntity}
                    mode={crudPage.mode}
                    id={crudPage.id}
                  />
                )
              ) : (
                <>
                  {activeNav === "dashboard" && <DashboardView />}
                  {activeNav === "assets" && <AssetsView />}
                  {activeNav === "custody" && <CustodyView />}
                  {activeNav === "inventory" && <InventoryView />}
                  {activeNav === "annual_audit" && <AnnualAuditView />}
                  {activeNav === "audit" && <AuditView />}
                  {activeNav === "admin" && <AdminView />}
                  {activeNav === "enterprise" && <EnterpriseView />}
                  {activeNav === "settings" && <SettingsView />}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile-First Fluent 2 Bottom Tab Navigation (h-14 + pb-safe) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 min-h-[56px] pb-safe bg-[var(--surface)]/92 backdrop-blur-md border-t border-[var(--border)] shadow-[var(--shadow-4)] grid grid-cols-5 items-stretch px-1 no-print"
      >
        <button
          type="button"
          onClick={() => handleNavClick("dashboard")}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 text-[10px] font-medium cursor-pointer active:scale-95 transition-transform ${
            activeNav === "dashboard"
              ? "text-[var(--primary)] font-semibold before:content-[''] before:absolute before:top-0 before:inset-x-4 before:h-[2.5px] before:rounded-b-full before:bg-[var(--primary)]"
              : "text-[var(--muted)]"
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="truncate max-w-full">{navItems[0].shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavClick("assets")}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 text-[10px] font-medium cursor-pointer active:scale-95 transition-transform ${
            activeNav === "assets"
              ? "text-[var(--primary)] font-semibold before:content-[''] before:absolute before:top-0 before:inset-x-4 before:h-[2.5px] before:rounded-b-full before:bg-[var(--primary)]"
              : "text-[var(--muted)]"
          }`}
        >
          <Boxes className="w-5 h-5" />
          <span className="truncate max-w-full">{navItems[1].shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          aria-label={t.common.scanLabel}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1 text-[10px] font-semibold text-[var(--primary)] cursor-pointer active:scale-95 transition-transform"
        >
          <span className="w-11 h-11 -mt-4 rounded-xl bg-[var(--primary)] text-white shadow-[var(--shadow-8)] flex items-center justify-center">
            <QrCode className="w-5 h-5" />
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleNavClick("custody")}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 text-[10px] font-medium cursor-pointer active:scale-95 transition-transform ${
            activeNav === "custody"
              ? "text-[var(--primary)] font-semibold before:content-[''] before:absolute before:top-0 before:inset-x-4 before:h-[2.5px] before:rounded-b-full before:bg-[var(--primary)]"
              : "text-[var(--muted)]"
          }`}
        >
          <HandCoins className="w-5 h-5" />
          <span className="truncate max-w-full">{navItems[2].shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-label={isRtl ? "فتح القائمة الجانبية" : "Open side navigation"}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 text-[10px] font-medium cursor-pointer active:scale-95 transition-transform ${
            mobileMenuOpen ||
            activeNav === "inventory" ||
            activeNav === "annual_audit" ||
            activeNav === "audit" ||
            activeNav === "enterprise" ||
            activeNav === "admin" ||
            activeNav === "settings"
              ? "text-[var(--primary)] font-semibold before:content-[''] before:absolute before:top-0 before:inset-x-4 before:h-[2.5px] before:rounded-b-full before:bg-[var(--primary)]"
              : "text-[var(--muted)]"
          }`}
        >
          <Menu className="w-5 h-5" />
          <span className="truncate max-w-full">{isRtl ? "القائمة" : "Menu"}</span>
        </button>
      </nav>

      {/* Global Overlays & Modals */}
      <ScannerModal />
      <LabelPrintStudioModal />
      <AuthModal />
      {commandPaletteOpen && <CommandPalette />}
      <ShortcutsModal />
      <RecordDetailDrawer />

      {/* Toast Notifications */}
      <div className="fixed bottom-20 md:bottom-4 end-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.16 }}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-xs font-medium shadow-md ${
                toast.tone === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/90 dark:border-rose-800 dark:text-rose-200"
                  : toast.tone === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/90 dark:border-emerald-800 dark:text-emerald-200"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--foreground)]"
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function MandabApp() {
  return (
    <MandabProvider>
      <WorkspaceShell />
    </MandabProvider>
  );
}
