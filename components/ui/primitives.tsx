"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Clock,
  Info,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Language } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SavedTableView, TableDensity } from "../MandabContext";

export interface DensityClasses {
  cell: string;
  headCell: string;
  text: string;
  row: string;
}

export function getDensityClasses(density: TableDensity): DensityClasses {
  switch (density) {
    case "compact":
      return {
        cell: "px-3 py-1.5 text-xs",
        headCell: "px-3 py-2 text-[11px]",
        text: "text-xs",
        row: "h-9",
      };
    case "spacious":
      return {
        cell: "px-4 py-3.5 text-sm",
        headCell: "px-4 py-3 text-xs",
        text: "text-sm",
        row: "h-14",
      };
    case "comfortable":
    default:
      return {
        cell: "px-3.5 py-2.5 text-sm",
        headCell: "px-3.5 py-2.5 text-[11px]",
        text: "text-sm",
        row: "h-11",
      };
  }
}

export type StatusTone = "ok" | "warn" | "err" | "info" | "neutral";

/**
 * Unboxed semantic status indicator: clean inline icon + text without static pill enclosures.
 */
export function StatusText({
  tone = "neutral",
  label,
  className,
  showIcon = true,
}: {
  tone?: StatusTone;
  label: string;
  className?: string;
  showIcon?: boolean;
}) {
  const toneClass =
    tone === "ok"
      ? "text-emerald-700 dark:text-emerald-400"
      : tone === "warn"
      ? "text-amber-700 dark:text-amber-400"
      : tone === "err"
      ? "text-rose-700 dark:text-rose-400"
      : tone === "info"
      ? "text-teal-700 dark:text-teal-400"
      : "text-slate-600 dark:text-slate-400";

  const Icon =
    tone === "ok"
      ? CheckCircle2
      : tone === "warn"
      ? Clock
      : tone === "err"
      ? XCircle
      : Info;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-xs",
        toneClass,
        className
      )}
    >
      {showIcon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </span>
  );
}

/**
 * Actionable empty state with concise explanation and optional recovery CTA.
 */
export function EmptyState({
  icon: Icon = Search,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "py-8 px-4" : "py-14 px-6"
      )}
    >
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-[var(--border)] flex items-center justify-center text-slate-500 dark:text-slate-400 mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--foreground)]">{title}</h3>
      {description && (
        <p className="text-xs text-[var(--muted)] mt-1 max-w-md leading-relaxed">{description}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Inline field-level validation message for forms and modals.
 */
export function InlineFieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
    >
      <AlertCircle className="w-3 h-3 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

/**
 * Shimmer skeleton matching a data table's geometry to prevent layout shift.
 */
export function SkeletonTable({
  rows = 6,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
    >
      <div className="border-b border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 flex items-center gap-4">
        {Array.from({ length: cols }).map((_, idx) => (
          <div
            key={idx}
            className="skeleton-line h-3 rounded"
            style={{ width: `${idx === 0 ? 18 : idx === 1 ? 26 : 14}%` }}
          />
        ))}
      </div>
      <div className="divide-y divide-[var(--border)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-3 flex items-center gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className="skeleton-line h-3.5 rounded"
                style={{
                  width: `${c === 0 ? 18 : c === 1 ? 26 : 14}%`,
                  opacity: Math.max(0.45, 1 - r * 0.08),
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Shimmer skeleton matching a horizontal KPI card strip.
 */
export function SkeletonKpiStrip({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="skeleton-line h-3 w-24 rounded" />
            <div className="skeleton-line h-7 w-7 rounded-lg" />
          </div>
          <div className="skeleton-line h-7 w-32 rounded" />
          <div className="skeleton-line h-2.5 w-40 rounded" />
        </div>
      ))}
    </div>
  );
}

/**
 * Unified RTL-aware slide-over drawer anchored to the logical end edge (right in LTR, left in RTL).
 */
export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  lang,
  footer,
  widthClass = "max-w-xl",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  lang: Language;
  footer?: React.ReactNode;
  widthClass?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const isRtl = lang === "ar";
  const hiddenX = isRtl ? "-100%" : "100%";

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end no-print"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: hiddenX }}
            animate={{ x: 0 }}
            exit={{ x: hiddenX }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "relative z-10 w-full h-full flex flex-col bg-[var(--surface)] border-s border-[var(--border)] shadow-2xl",
              widthClass
            )}
          >
            <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border)] bg-[var(--surface)]">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[var(--foreground)] truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-xs text-[var(--muted)] font-mono mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isRtl ? "إغلاق" : "Close"}
                className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">{children}</div>
            {footer && (
              <div className="shrink-0 px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-muted)]/60 flex items-center justify-end gap-2">
                {footer}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

/**
 * Reusable table toolbar providing search, inline filter slot, density switcher, and saved views.
 */
export function DataTableToolbar({
  lang,
  tableKey,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  density,
  onDensityChange,
  savedViews,
  currentFilters,
  onApplyView,
  onSaveView,
  onDeleteView,
  filtersSlot,
  rightSlot,
  resultCount,
}: {
  lang: Language;
  tableKey: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  density: TableDensity;
  onDensityChange: (density: TableDensity) => void;
  savedViews: SavedTableView[];
  currentFilters: Record<string, string | boolean>;
  onApplyView: (view: SavedTableView) => void;
  onSaveView: (input: {
    tableKey: string;
    name: string;
    filters: Record<string, string | boolean>;
    density: TableDensity;
  }) => void;
  onDeleteView: (id: string) => void;
  filtersSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  resultCount?: number;
}) {
  const isRtl = lang === "ar";
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState("");
  const matchingViews = savedViews.filter((v) => v.tableKey === tableKey);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewName.trim()) return;
    onSaveView({
      tableKey,
      name: viewName.trim(),
      filters: currentFilters,
      density,
    });
    setViewName("");
    setSaving(false);
  };

  const densityOptions: { id: TableDensity; label: string; short: string }[] = [
    { id: "compact", label: isRtl ? "مضغوط" : "Compact", short: isRtl ? "م" : "S" },
    { id: "comfortable", label: isRtl ? "مريح" : "Comfortable", short: isRtl ? "و" : "M" },
    { id: "spacious", label: isRtl ? "واسع" : "Spacious", short: isRtl ? "س" : "L" },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
          {onSearchChange !== undefined && (
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder ?? (isRtl ? "بحث سريع..." : "Quick search...")}
                className="fluent-input w-full min-h-[40px] sm:min-h-[34px] ps-8 pe-3 text-xs"
              />
            </div>
          )}
          {filtersSlot}
          {typeof resultCount === "number" && (
            <span className="text-[11px] font-mono text-[var(--muted)] tabular-nums whitespace-nowrap px-1">
              {resultCount} {isRtl ? "سجل" : resultCount === 1 ? "row" : "rows"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {rightSlot}
          <div
            role="group"
            aria-label={isRtl ? "كثافة الصفوف" : "Row density"}
            className="inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 shrink-0"
          >
            {densityOptions.map((opt) => {
              const active = density === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.label}
                  onClick={() => onDensityChange(opt.id)}
                  className={cn(
                    "min-h-[34px] sm:min-h-[28px] px-2.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap",
                    active
                      ? "bg-[var(--surface)] text-[var(--primary)] font-semibold shadow-[var(--shadow-2)]"
                      : "text-[var(--muted)] hover:text-[var(--foreground)]"
                  )}
                >
                  {opt.short}
                </button>
              );
            })}
          </div>

          {!saving ? (
            <button
              type="button"
              onClick={() => setSaving(true)}
              className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-2.5 rounded border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[11px] font-medium text-[var(--foreground)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bookmark className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>{isRtl ? "حفظ العرض" : "Save view"}</span>
            </button>
          ) : (
            <form onSubmit={handleSave} className="inline-flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={viewName}
                onChange={(e) => setViewName(e.target.value)}
                placeholder={isRtl ? "اسم العرض..." : "View name..."}
                className="fluent-input h-9 sm:h-8 w-36 px-2.5 text-[11px]"
              />
              <button
                type="submit"
                disabled={!viewName.trim()}
                className="h-8 px-2.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
              >
                {isRtl ? "حفظ" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaving(false);
                  setViewName("");
                }}
                className="h-8 px-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>

      {matchingViews.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="text-[11px] text-[var(--muted)] whitespace-nowrap">
            {isRtl ? "عروض محفوظة:" : "Saved views:"}
          </span>
          {matchingViews.map((view) => (
            <span
              key={view.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--foreground)]"
            >
              <button
                type="button"
                onClick={() => onApplyView(view)}
                className="hover:text-[var(--primary)] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {view.name}
              </button>
              <button
                type="button"
                onClick={() => onDeleteView(view.id)}
                title={isRtl ? "حذف العرض" : "Delete view"}
                className="text-[var(--muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
