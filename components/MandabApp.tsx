"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Boxes,
  ClipboardCheck,
  Globe,
  HandCoins,
  LayoutDashboard,
  Menu,
  Package,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import { MandabProvider, useMandab } from "./MandabContext";
import { getRoleDefinition, ROLES } from "@/lib/rbac";
import { NavSection, UserRole } from "@/lib/types";
import { localize } from "@/lib/utils";
import DashboardView from "./DashboardView";
import AssetsView from "./AssetsView";
import CustodyView from "./CustodyView";
import InventoryView from "./InventoryView";
import AuditView from "./AuditView";
import AdminView from "./AdminView";
import ScannerModal from "./ScannerModal";

function WorkspaceShell() {
  const {
    t,
    lang,
    setLang,
    role,
    setRole,
    activeNav,
    setActiveNav,
    setScannerOpen,
    toasts,
    dismissToast,
  } = useMandab();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { id: "assets", label: t.nav.assets, icon: Boxes },
    { id: "custody", label: t.nav.custody, icon: HandCoins },
    { id: "inventory", label: t.nav.inventory, icon: Package },
    { id: "audit", label: t.nav.audit, icon: ClipboardCheck },
    { id: "admin", label: t.nav.admin, icon: ShieldCheck },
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
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? "bg-teal-50 text-teal-900"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-teal-700" : "text-slate-400"}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Role switcher (RBAC demo) & local storage note */}
      <div className="p-4 border-t border-slate-200 space-y-3 shrink-0 bg-slate-50/60">
        <div>
          <label
            htmlFor="role-switcher"
            className="block text-[11px] font-medium text-slate-500 mb-1"
          >
            {t.common.activeRole}
          </label>
          <select
            id="role-switcher"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {localize(r.label, lang)}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
            {localize(activeRoleDef.sampleUser, lang)} · {t.common.localMode}
          </p>
        </div>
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
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "ar" : "en")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              {t.common.switchLanguage}
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              {t.common.scanLabel}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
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
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Global QR / Barcode Scanner */}
      <ScannerModal />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 end-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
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
