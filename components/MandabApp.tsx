"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  Boxes,
  ClipboardCheck,
  Globe,
  HandCoins,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Wrench,
  X,
  Landmark,
} from "lucide-react";
import { MandabProvider, SSR_SEED_ANCHOR_ISO, useMandab } from "./MandabContext";
import { getRoleDefinition, ROLES } from "@/lib/rbac";
import { NavSection, UserRole } from "@/lib/types";
import { formatNumber, getDaysUntil, localize } from "@/lib/utils";
import DashboardView from "./DashboardView";
import AssetsView from "./AssetsView";
import CustodyView from "./CustodyView";
import InventoryView from "./InventoryView";
import AuditView from "./AuditView";
import AdminView from "./AdminView";
import EnterpriseView from "./EnterpriseView";
import ScannerModal from "./ScannerModal";
import AuthModal from "./AuthModal";

function WorkspaceShell() {
  const {
    state,
    hydrated,
    t,
    lang,
    setLang,
    role,
    setRole,
    activeNav,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    setFocusedInventoryTab,
    setScannerOpen,
    toasts,
    dismissToast,
    currentUser,
    hasUsers,
    demoModeEnabled,
    setAuthModalOpen,
    logout,
  } = useMandab();

  const pendingReqCount = state.requisitions.filter((r) => r.status === "pending").length;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);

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

    for (const lot of state.supplyLots) {
      if (lot.quantity <= 0) continue;
      const d = getDaysUntil(lot.expiryDate, dateRef);
      if (lot.quarantined || (d !== null && d <= 0)) {
        const item = state.supplies.find((s) => s.id === lot.itemId);
        items.push({
          id: `lot-${lot.id}`,
          severity: "critical",
          category: lang === "ar" ? "صلاحية / حجر" : "Lot Lock",
          title: item ? localize(item.name, lang) : lot.itemId,
          meta: `${lot.batchNumber} · ${lot.quarantined ? (lang === "ar" ? "محجور" : "Quarantined") : (lang === "ar" ? "منتهي الصلاحية" : "Expired")} (${lot.quantity})`,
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
      const asset = state.assets.find((a) => a.id === ord.assetId);
      items.push({
        id: `maint-${ord.id}`,
        severity: "critical",
        category: lang === "ar" ? "صيانة متأخرة" : "Maint. Overdue",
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
      const asset = state.assets.find((a) => a.id === rec.assetId);
      items.push({
        id: `cust-${rec.id}`,
        severity: rec.status === "overdue" ? "critical" : "warning",
        category: lang === "ar" ? "عهدة" : "Custody",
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
          category: lang === "ar" ? "مخزون منخفض" : "Low Stock",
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

    for (const asset of state.assets) {
      if (asset.status === "deactivated") continue;
      const wDays = getDaysUntil(asset.warrantyUntil, dateRef);
      if (wDays !== null && wDays <= 60) {
        items.push({
          id: `war-${asset.id}`,
          severity: wDays <= 0 ? "critical" : "warning",
          category: lang === "ar" ? "الضمان" : "Warranty",
          title: localize(asset.name, lang),
          meta: `${asset.id} · ${
            wDays <= 0
              ? lang === "ar"
                ? "انتهى الضمان"
                : "Expired"
              : lang === "ar"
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
      const supply = state.supplies.find((s) => s.id === req.itemId);
      items.push({
        id: `req-${req.id}`,
        severity: req.priority === "critical" ? "critical" : "warning",
        category: lang === "ar" ? "طلب صرف" : "Requisition",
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
      const supply = state.supplies.find((s) => s.id === po.itemId);
      items.push({
        id: `po-${po.id}`,
        severity: "info",
        category: lang === "ar" ? "أمر شراء" : "Purchase Order",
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
        category: lang === "ar" ? "جرد فعلي" : "Physical Audit",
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
    t.auditStatuses,
    t.custodyStatuses,
  ]);

  const navItems: {
    id: NavSection;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "dashboard", label: t.nav.dashboard, shortLabel: lang === "ar" ? "الرئيسية" : "Home", icon: LayoutDashboard },
    { id: "assets", label: t.nav.assets, shortLabel: lang === "ar" ? "الأصول" : "Assets", icon: Boxes },
    { id: "custody", label: t.nav.custody, shortLabel: lang === "ar" ? "العهد" : "Custody", icon: HandCoins },
    { id: "inventory", label: t.nav.inventory, shortLabel: lang === "ar" ? "المخزون" : "Stock", icon: Package },
    { id: "audit", label: t.nav.audit, shortLabel: lang === "ar" ? "الجرد" : "Audit", icon: ClipboardCheck },
    { id: "admin", label: t.nav.admin, shortLabel: lang === "ar" ? "الإدارة" : "Admin", icon: ShieldCheck },
    { id: "enterprise", label: lang === "ar" ? "أبعاد المؤسسة والدفاتر" : "Enterprise & Books", shortLabel: lang === "ar" ? "المؤسسة" : "Enterprise", icon: Landmark },
  ];

  const activeRoleDef = getRoleDefinition(role);

  const handleNavClick = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      {/* Brand mark */}
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          {t.brand}
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          aria-label={t.common.close}
        >
          <X className="w-4 h-4" />
        </button>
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
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? "bg-teal-50 text-teal-900"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-teal-700" : "text-slate-400"}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === "inventory" && pendingReqCount > 0 && (
                <span className="font-mono text-[11px] font-semibold text-amber-700 shrink-0 tabular-nums">
                  {pendingReqCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Signed-in account + Demo role switcher */}
      <div className="p-4 border-t border-slate-200 space-y-3 shrink-0 bg-slate-50/60">
        {currentUser ? (
          <div className="space-y-2">
            <div className="text-xs">
              <p className="font-semibold text-slate-900 truncate">
                {localize(currentUser.displayName, lang)}
              </p>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                @{currentUser.username} · {localize(activeRoleDef.label, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {lang === "ar" ? "تسجيل الخروج" : "Sign Out"}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              {hasUsers
                ? lang === "ar"
                  ? "تسجيل الدخول"
                  : "Sign In"
                : lang === "ar"
                ? "إنشاء حساب مدير النظام"
                : "Set Up Admin Login"}
            </button>

            {demoModeEnabled && (
              <div>
                <label
                  htmlFor="role-switcher"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  {lang === "ar" ? "دور التجربة السريعة" : "Demo Role Switcher"}
                </label>
                <select
                  id="role-switcher"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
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
        <p className="text-[11px] text-slate-500 leading-snug">{t.common.localMode}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f7f9fa] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-e border-slate-200 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-slate-900/40 flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 max-w-[82vw] h-full border-e border-slate-200 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (compact on mobile to stay well within 15% sticky budget) */}
        <header className="h-14 sm:h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ms-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">{t.brand}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {navItems.find((i) => i.id === activeNav)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => setInboxOpen((v) => !v)}
              aria-label={lang === "ar" ? "صندوق التنبيهات" : "Alert Inbox"}
              aria-expanded={inboxOpen}
              className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className={`w-3.5 h-3.5 ${inboxAlerts.length > 0 ? "text-amber-700" : "text-slate-500"}`} />
              <span className="hidden sm:inline">
                {lang === "ar" ? "التنبيهات" : "Alerts"}
              </span>
              {inboxAlerts.length > 0 && (
                <span className="font-mono text-[11px] font-semibold text-red-700 tabular-nums">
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
                  aria-label={lang === "ar" ? "صندوق التنبيهات" : "Alert Inbox"}
                  className="absolute top-full end-0 mt-2 w-[340px] sm:w-[400px] max-h-[72vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {lang === "ar" ? "صندوق التنبيهات التشغيلية" : "Operational Alert Inbox"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {lang === "ar"
                          ? `${formatNumber(inboxAlerts.length, lang)} إشعار يتطلب المتابعة`
                          : `${formatNumber(inboxAlerts.length, lang)} item(s) requiring attention`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInboxOpen(false)}
                      className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/60 cursor-pointer"
                      aria-label={t.common.close}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                    {inboxAlerts.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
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
                            className="w-full px-4 py-3 text-start flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <Icon
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                alert.severity === "critical"
                                  ? "text-red-700"
                                  : alert.severity === "warning"
                                  ? "text-amber-700"
                                  : "text-teal-700"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-semibold ${
                                    alert.severity === "critical"
                                      ? "text-red-700"
                                      : alert.severity === "warning"
                                      ? "text-amber-700"
                                      : "text-teal-800"
                                  }`}
                                >
                                  {alert.category}
                                </span>
                              </div>
                              <p className="text-xs font-medium text-slate-900 truncate mt-0.5">
                                {alert.title}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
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
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              {t.common.switchLanguage}
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              {t.common.scanLabel}
            </button>
          </div>
        </header>

        {/* Active View — extra bottom padding on mobile for bottom tabs */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-[1440px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeNav}-${lang}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeNav === "dashboard" && <DashboardView />}
              {activeNav === "assets" && <AssetsView />}
              {activeNav === "custody" && <CustodyView />}
              {activeNav === "inventory" && <InventoryView />}
              {activeNav === "audit" && <AuditView />}
              {activeNav === "admin" && <AdminView />}
              {activeNav === "enterprise" && <EnterpriseView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile-First Bottom Tab Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-t border-slate-200 grid grid-cols-5 items-center px-1"
      >
        <button
          type="button"
          onClick={() => handleNavClick("dashboard")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
            activeNav === "dashboard" ? "text-teal-800" : "text-slate-500"
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="truncate">{navItems[0].shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavClick("assets")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
            activeNav === "assets" ? "text-teal-800" : "text-slate-500"
          }`}
        >
          <Boxes className="w-5 h-5" />
          <span className="truncate">{navItems[1].shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          aria-label={t.common.scanLabel}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold text-teal-700 cursor-pointer"
        >
          <span className="w-10 h-10 -mt-3 rounded-xl bg-teal-700 text-white shadow-md flex items-center justify-center">
            <QrCode className="w-5 h-5" />
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleNavClick("custody")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
            activeNav === "custody" ? "text-teal-800" : "text-slate-500"
          }`}
        >
          <HandCoins className="w-5 h-5" />
          <span className="truncate">{navItems[2].shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavClick("inventory")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer ${
            activeNav === "inventory" ? "text-teal-800" : "text-slate-500"
          }`}
        >
          <Package className="w-5 h-5" />
          <span className="truncate">{navItems[3].shortLabel}</span>
        </button>
      </nav>

      {/* Modals */}
      <ScannerModal />
      <AuthModal />

      {/* Toast Notifications */}
      <div className="fixed bottom-20 md:bottom-4 end-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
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
                  ? "bg-red-50 border-red-200 text-red-900"
                  : toast.tone === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-white border-slate-200 text-slate-900"
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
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
