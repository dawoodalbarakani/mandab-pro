'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Loader2,
  Power,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { Language } from '@mandab/domain/legacy';
import { cn } from '@mandab/domain/legacy';
import { ViewLayoutMode } from '../MandabContext';
import { InlineFieldError, StatusText, StatusTone } from './primitives';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface CommandBarAction {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  tone?: 'default' | 'primary' | 'danger' | 'warning';
  disabled?: boolean;
  hideOnMobileLabel?: boolean;
}

/**
 * Microsoft Fluent 2 horizontal Command Bar — mobile-first scrollable toolbar
 * with >= 44px touch targets on phones and crisp single-line icon+label controls.
 */
export function FluentCommandBar({
  actions,
  rightSlot,
  className,
}: {
  actions: CommandBarAction[];
  rightSlot?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="toolbar"
      className={cn(
        'flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-2)] overflow-x-auto no-print',
        className,
      )}
    >
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        {actions.map((action) => {
          const Icon = action.icon;
          const toneClass =
            action.tone === 'primary'
              ? 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white'
              : action.tone === 'danger'
                ? 'text-[#c50f1f] dark:text-[#f3707c] hover:bg-[#fdf3f4] dark:hover:bg-[#f3707c]/15'
                : action.tone === 'warning'
                  ? 'text-[#bc4b09] dark:text-[#f7b552] hover:bg-[#fff9f5] dark:hover:bg-[#f7b552]/15'
                  : 'text-[var(--foreground)] hover:bg-[var(--surface-subtle)]';

          return (
            <button
              key={action.id}
              type="button"
              disabled={action.disabled}
              onClick={action.onClick}
              className={cn(
                'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:pointer-events-none active:scale-[0.98]',
                toneClass,
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className={action.hideOnMobileLabel ? 'hidden sm:inline' : ''}>
                {action.label}
              </span>
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0 ps-2">{rightSlot}</div>}
    </div>
  );
}

/**
 * Fluent 2 segmented Grid / List view switcher with 40px+ mobile touch hitboxes.
 */
export function ViewLayoutToggle({
  value,
  onChange,
  lang,
}: {
  value: ViewLayoutMode;
  onChange: (next: ViewLayoutMode) => void;
  lang: Language;
}) {
  const isRtl = lang === 'ar';
  return (
    <div
      role="group"
      aria-label={isRtl ? 'طريقة العرض' : 'View layout'}
      className="inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 shrink-0"
    >
      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-pressed={value === 'grid'}
        title={isRtl ? 'عرض شبكي' : 'Grid view'}
        className={cn(
          'inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
          value === 'grid'
            ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-2)]'
            : 'text-[var(--muted)] hover:text-[var(--foreground)]',
        )}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{isRtl ? 'شبكة' : 'Grid'}</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('list')}
        aria-pressed={value === 'list'}
        title={isRtl ? 'عرض قائمة' : 'List view'}
        className={cn(
          'inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
          value === 'list'
            ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-2)]'
            : 'text-[var(--muted)] hover:text-[var(--foreground)]',
        )}
      >
        <List className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{isRtl ? 'قائمة' : 'List'}</span>
      </button>
    </div>
  );
}

export interface FluentPivotItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  count?: number;
  countTone?: 'default' | 'warn' | 'err' | 'info';
}

/**
 * Microsoft Fluent 2 Pivot / TabList control with active brand underline indicator
 * and mobile-first >=44px touch targets.
 */
export function FluentPivot<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  items: readonly FluentPivotItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] no-print',
        className,
      )}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = value === item.id;
        const countToneClass =
          item.countTone === 'err'
            ? 'text-[var(--status-err)]'
            : item.countTone === 'warn'
              ? 'text-[var(--status-warn)]'
              : item.countTone === 'info'
                ? 'text-[var(--primary)]'
                : 'text-[var(--muted)]';

        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative inline-flex items-center gap-2 min-h-[44px] sm:min-h-[38px] px-3.5 text-xs sm:text-[13px] whitespace-nowrap shrink-0 transition-colors cursor-pointer',
              active
                ? "font-semibold text-[var(--primary)] after:content-[''] after:absolute after:inset-x-2 after:bottom-0 after:h-[2.5px] after:rounded-t-full after:bg-[var(--primary)]"
                : 'font-medium text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)]/60 rounded-t',
            )}
          >
            {Icon && (
              <Icon
                className={cn('w-4 h-4 shrink-0', active ? 'text-[var(--primary)]' : 'opacity-80')}
              />
            )}
            <span>{item.label}</span>
            {typeof item.count === 'number' && item.count > 0 && (
              <span
                className={cn('font-mono text-[11px] font-semibold tabular-nums', countToneClass)}
              >
                ({item.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Microsoft Fluent 2 MessageBar for inline contextual notices (no thick left borders).
 */
export function FluentMessageBar({
  intent = 'info',
  icon: Icon = AlertTriangle,
  children,
  action,
  className,
}: {
  intent?: 'info' | 'warning' | 'error' | 'success';
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const styles =
    intent === 'error'
      ? 'bg-[var(--status-err-bg)] border-[var(--status-err)]/30 text-[var(--foreground)]'
      : intent === 'warning'
        ? 'bg-[var(--status-warn-bg)] border-[var(--status-warn)]/30 text-[var(--foreground)]'
        : intent === 'success'
          ? 'bg-[var(--status-ok-bg)] border-[var(--status-ok)]/30 text-[var(--foreground)]'
          : 'bg-[var(--primary-soft)] border-[var(--primary)]/25 text-[var(--foreground)]';

  const iconColor =
    intent === 'error'
      ? 'text-[var(--status-err)]'
      : intent === 'warning'
        ? 'text-[var(--status-warn)]'
        : intent === 'success'
          ? 'text-[var(--status-ok)]'
          : 'text-[var(--primary)]';

  return (
    <div
      role="status"
      className={cn(
        'rounded-lg border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs',
        styles,
        className,
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <Icon className={cn('w-4 h-4 shrink-0', iconColor)} />
        <div className="min-w-0 leading-relaxed">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Microsoft Fluent 2 Page Header with Title, Subtitle, and single-line Action Cluster.
 */
export function FluentPageHeader({
  title,
  subtitle,
  kicker,
  actions,
}: {
  title: string;
  subtitle?: string;
  kicker?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 pb-1">
      <div className="min-w-0 space-y-1">
        {kicker && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)]">
            {kicker}
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--foreground)] text-balance">
          {title}
        </h1>
        {subtitle && <p className="text-xs sm:text-sm text-[var(--muted)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export const fluentBtnPrimary =
  'inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 rounded text-xs sm:text-[13px] font-semibold text-white bg-[var(--primary)] hover:bg-[var(--primary-hover)] active:bg-[var(--primary-pressed)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

export const fluentBtnSecondary =
  'inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 rounded text-xs sm:text-[13px] font-medium text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

export const fluentBtnSubtleAccent =
  'inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 rounded text-xs sm:text-[13px] font-semibold text-[var(--primary)] bg-[var(--primary-soft)] border border-[var(--primary)]/25 hover:border-[var(--primary)]/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

export interface CrudPageLayoutProps {
  lang: Language;
  crumbs: BreadcrumbItem[];
  onBack: () => void;
  backLabel?: string;
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusTone?: StatusTone;
  headerActions?: React.ReactNode;
  commandBar?: React.ReactNode;
  sidebar?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Full-screen Fluent 2 CRUD page shell with clickable breadcrumbs, mobile-first
 * 44px Back control, optional Command Bar, two-column desktop grid, and sticky action bar.
 */
export function CrudPageLayout({
  lang,
  crumbs,
  onBack,
  backLabel,
  title,
  subtitle,
  statusLabel,
  statusTone = 'neutral',
  headerActions,
  commandBar,
  sidebar,
  footer,
  children,
  maxWidthClass = 'max-w-7xl',
}: CrudPageLayoutProps) {
  const isRtl = lang === 'ar';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const SepIcon = isRtl ? ChevronLeft : ChevronRight;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={cn('mx-auto w-full pb-28 sm:pb-24 space-y-4', maxWidthClass)}
    >
      {/* Breadcrumb & back row */}
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--foreground)] shadow-[var(--shadow-2)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BackIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span>{backLabel ?? (isRtl ? 'رجوع' : 'Back')}</span>
          </button>

          <nav
            aria-label={isRtl ? 'مسار التنقل' : 'Breadcrumb'}
            className="flex items-center gap-1 text-xs text-[var(--muted)] min-w-0 flex-wrap"
          >
            {crumbs.map((crumb, idx) => {
              const isLast = idx === crumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {idx > 0 && <SepIcon className="w-3.5 h-3.5 opacity-60 shrink-0" />}
                  {crumb.onClick && !isLast ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="hover:text-[var(--primary)] transition-colors cursor-pointer truncate max-w-[160px]"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span
                      className={cn(
                        'truncate max-w-[220px]',
                        isLast && 'text-[var(--foreground)] font-semibold',
                      )}
                    >
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border)] no-print">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--foreground)] text-balance">
              {title}
            </h1>
            {statusLabel && <StatusText tone={statusTone} label={statusLabel} />}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm font-mono text-[var(--muted)] truncate">{subtitle}</p>
          )}
        </div>
        {headerActions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{headerActions}</div>
        )}
      </header>

      {/* Fluent Command Bar */}
      {commandBar}

      {/* Main Content Grid */}
      {sidebar ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 space-y-4 min-w-0">{children}</div>
          <aside className="lg:col-span-4 space-y-4 min-w-0 lg:sticky lg:top-20">{sidebar}</aside>
        </div>
      ) : (
        <div className="space-y-4">{children}</div>
      )}

      {/* Sticky Bottom Action Bar (mobile-first natural thumb zone) */}
      {footer && (
        <div className="fixed bottom-14 md:bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shadow-[var(--shadow-8)] no-print lg:ps-[256px] pb-safe">
          <div
            className={cn(
              'mx-auto w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5',
              maxWidthClass,
            )}
          >
            {footer}
          </div>
        </div>
      )}
    </motion.div>
  );
}

/**
 * Fluent 2 elevation-2 bordered section card inside full-screen CRUD pages.
 */
export function CrudSection({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-2)] overflow-hidden',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)]">
        <div className="flex items-start gap-2.5 min-w-0">
          {Icon && (
            <div className="w-7 h-7 rounded bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
              <Icon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">{title}</h2>
            {description && <p className="text-xs text-[var(--muted)] mt-0.5">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/**
 * Consistent Fluent form field wrapper with label, required marker, helper text, and inline error.
 */
export function CrudField({
  label,
  required,
  error,
  hint,
  htmlFor,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5 min-w-0', className)}>
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]"
      >
        <span>{label}</span>
        {required && <span className="text-[#c50f1f] dark:text-[#f3707c]">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-[11px] text-[var(--muted)]">{hint}</p>}
      <InlineFieldError message={error} />
    </div>
  );
}

export const crudInputClass =
  'w-full min-h-[44px] sm:min-h-[38px] px-3 rounded text-sm bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 transition-colors disabled:opacity-60 disabled:bg-[var(--surface-subtle)]';

export const crudTextareaClass =
  'w-full px-3 py-2.5 rounded text-sm bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 transition-colors disabled:opacity-60 disabled:bg-[var(--surface-subtle)] resize-y';

/**
 * Read-only key/value row for View mode and side rails.
 */
export function CrudDetailRow({
  label,
  value,
  mono = false,
  className,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 py-2.5 border-b border-[var(--border)] last:border-b-0',
        className,
      )}
    >
      <dt className="text-xs text-[var(--muted)] shrink-0">{label}</dt>
      <dd
        className={cn(
          'text-xs sm:text-sm text-[var(--foreground)] text-end min-w-0 break-words',
          mono && 'font-mono tabular-nums',
        )}
      >
        {value ?? '—'}
      </dd>
    </div>
  );
}

/**
 * Dedicated full-page Delete confirmation view (Fluent 2 safety screen).
 */
export function CrudDeleteConfirmPage({
  lang,
  crumbs,
  onBack,
  onConfirm,
  title,
  recordTitle,
  recordCode,
  description,
  impacts,
  loading = false,
  disabled = false,
  confirmLabel,
}: {
  lang: Language;
  crumbs: BreadcrumbItem[];
  onBack: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  recordTitle: string;
  recordCode?: string;
  description: string;
  impacts?: { label: string; value: string | number }[];
  loading?: boolean;
  disabled?: boolean;
  confirmLabel?: string;
}) {
  const isRtl = lang === 'ar';
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <CrudPageLayout
      lang={lang}
      crumbs={crumbs}
      onBack={onBack}
      title={title}
      subtitle={recordCode}
      statusLabel={isRtl ? 'إجراء غير قابل للتراجع' : 'Irreversible Action'}
      statusTone="err"
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <span className="text-xs text-[var(--muted)]">
            {isRtl
              ? 'يتم التحقق من القيود المرجعية قبل الحذف.'
              : 'Referential integrity is verified before deletion.'}
          </span>
          <div className="flex items-center gap-2 ms-auto">
            <button
              type="button"
              disabled={loading}
              onClick={onBack}
              className="min-h-[44px] sm:min-h-[36px] px-4 rounded border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--foreground)] cursor-pointer"
            >
              {isRtl ? 'إلغاء والعودة' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={loading || disabled || !acknowledged}
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-5 rounded bg-[#c50f1f] hover:bg-[#a80000] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              <span>{confirmLabel ?? (isRtl ? 'تأكيد الحذف النهائي' : 'Delete Permanently')}</span>
            </button>
          </div>
        </>
      }
    >
      <div className="rounded-lg border border-[#c50f1f]/35 dark:border-[#f3707c]/40 bg-[#fdf3f4] dark:bg-[#f3707c]/10 p-4 sm:p-5 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#c50f1f] dark:text-[#f3707c] shrink-0 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <h2 className="text-sm font-semibold text-[#c50f1f] dark:text-[#f3707c]">
            {isRtl ? 'تحذير قبل الحذف' : 'Deletion Impact Review'}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--foreground)] leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      <CrudSection title={isRtl ? 'السجل المستهدف' : 'Target Record'} icon={Trash2}>
        <dl>
          <CrudDetailRow label={isRtl ? 'الاسم / العنوان' : 'Record Name'} value={recordTitle} />
          {recordCode && (
            <CrudDetailRow
              label={isRtl ? 'المعرّف / الرمز' : 'Identifier / Code'}
              value={recordCode}
              mono
            />
          )}
          {impacts?.map((item) => (
            <CrudDetailRow key={item.label} label={item.label} value={item.value} mono />
          ))}
        </dl>

        <label className="mt-4 pt-4 border-t border-[var(--border)] flex items-start gap-3 cursor-pointer select-none min-h-[44px]">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-[var(--border-strong)] accent-[#c50f1f]"
          />
          <span className="text-xs sm:text-sm text-[var(--foreground)] leading-relaxed">
            {isRtl
              ? 'أقرّ بمراجعة هذا السجل وأوافق على حذفه نهائياً في حال عدم وجود ارتباطات تمنع ذلك.'
              : 'I have reviewed this record and confirm I want to permanently delete it if no references block removal.'}
          </span>
        </label>
      </CrudSection>
    </CrudPageLayout>
  );
}

/**
 * Dedicated full-page Disable / Enable / Reverse confirmation view.
 */
export function CrudDisableConfirmPage({
  lang,
  crumbs,
  onBack,
  onConfirm,
  title,
  recordTitle,
  recordCode,
  currentStatusLabel,
  nextStatusLabel,
  description,
  confirmLabel,
  loading = false,
  disabled = false,
  isActivating = false,
}: {
  lang: Language;
  crumbs: BreadcrumbItem[];
  onBack: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  recordTitle: string;
  recordCode?: string;
  currentStatusLabel: string;
  nextStatusLabel: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  isActivating?: boolean;
}) {
  const isRtl = lang === 'ar';
  return (
    <CrudPageLayout
      lang={lang}
      crumbs={crumbs}
      onBack={onBack}
      title={title}
      subtitle={recordCode}
      statusLabel={currentStatusLabel}
      statusTone={isActivating ? 'neutral' : 'warn'}
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <span className="text-xs text-[var(--muted)]">
            {isRtl
              ? 'سيُسجَّل هذا التغيير في سجل التدقيق.'
              : 'This status transition will be logged in the audit trail.'}
          </span>
          <div className="flex items-center gap-2 ms-auto">
            <button
              type="button"
              disabled={loading}
              onClick={onBack}
              className="min-h-[44px] sm:min-h-[36px] px-4 rounded border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--foreground)] cursor-pointer"
            >
              {isRtl ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={loading || disabled}
              onClick={onConfirm}
              className={cn(
                'inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-5 rounded text-white text-xs font-semibold cursor-pointer disabled:opacity-45',
                isActivating
                  ? 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]'
                  : 'bg-[#bc4b09] hover:bg-[#9c3e07]',
              )}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Power className="w-4 h-4" />
              )}
              <span>
                {confirmLabel ??
                  (isActivating
                    ? isRtl
                      ? 'إعادة التفعيل'
                      : 'Reactivate Record'
                    : isRtl
                      ? 'تعطيل السجل'
                      : 'Disable Record')}
              </span>
            </button>
          </div>
        </>
      }
    >
      <CrudSection
        title={isRtl ? 'تغيير الحالة التشغيلية' : 'Status Transition Preview'}
        icon={Power}
      >
        <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed mb-4">{description}</p>
        <dl>
          <CrudDetailRow label={isRtl ? 'السجل' : 'Record'} value={recordTitle} />
          {recordCode && <CrudDetailRow label={isRtl ? 'الرمز' : 'Code'} value={recordCode} mono />}
          <CrudDetailRow
            label={isRtl ? 'الحالة الحالية' : 'Current Status'}
            value={currentStatusLabel}
          />
          <CrudDetailRow label={isRtl ? 'الحالة الجديدة' : 'New Status'} value={nextStatusLabel} />
        </dl>
      </CrudSection>
    </CrudPageLayout>
  );
}

/**
 * Dedicated full-page Print Preview screen rendering crisp black-ink-on-white-paper
 * document output even when Dark Mode is active.
 */
export function CrudPrintSheetPage({
  lang,
  crumbs,
  onBack,
  title,
  docCode,
  orgName,
  rows,
  children,
}: {
  lang: Language;
  crumbs: BreadcrumbItem[];
  onBack: () => void;
  title: string;
  docCode?: string;
  orgName: string;
  rows: { label: string; value: React.ReactNode; mono?: boolean }[];
  children?: React.ReactNode;
}) {
  const isRtl = lang === 'ar';
  const printedAt = new Date().toLocaleString(isRtl ? 'ar-YE-u-nu-latn' : 'en-GB');

  return (
    <CrudPageLayout
      lang={lang}
      crumbs={crumbs}
      onBack={onBack}
      title={isRtl ? `معاينة الطباعة: ${title}` : `Print Preview: ${title}`}
      subtitle={docCode}
      commandBar={
        <FluentCommandBar
          actions={[
            {
              id: 'print',
              label: isRtl ? 'طباعة الآن' : 'Print Document',
              icon: Printer,
              tone: 'primary',
              onClick: () => window.print(),
            },
            {
              id: 'close-print',
              label: isRtl ? 'العودة للتفاصيل' : 'Back to Details',
              icon: isRtl ? ArrowRight : ArrowLeft,
              onClick: onBack,
            },
          ]}
        />
      }
      maxWidthClass="max-w-4xl"
    >
      <div
        id="printable-record-sheet"
        className="rounded-lg border border-[#d1d1d1] bg-white text-[#141414] shadow-[var(--shadow-4)] p-6 sm:p-10 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b-2 border-[#141414]">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#525252]">{orgName}</p>
            <h2 className="text-xl font-bold text-[#141414] mt-1">{title}</h2>
            {docCode && <p className="text-xs font-mono text-[#525252] mt-1">{docCode}</p>}
          </div>
          <div className="text-start sm:text-end text-xs text-[#525252] font-mono">
            <div>{isRtl ? 'تاريخ الطباعة' : 'Printed'}</div>
            <div className="font-semibold text-[#141414] mt-0.5">{printedAt}</div>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex items-start justify-between gap-4 py-2 border-b border-[#e5e5e5]"
            >
              <dt className="text-xs text-[#525252] shrink-0">{r.label}</dt>
              <dd
                className={cn(
                  'text-xs font-semibold text-[#141414] text-end break-words',
                  r.mono && 'font-mono tabular-nums',
                )}
              >
                {r.value ?? '—'}
              </dd>
            </div>
          ))}
        </dl>

        {children}

        <div className="pt-8 mt-6 border-t border-[#d1d1d1] grid grid-cols-2 gap-8 text-xs text-[#525252]">
          <div className="space-y-6">
            <div>{isRtl ? 'أعدّه / المسؤول' : 'Prepared By'}</div>
            <div className="border-b border-[#737373] h-5" />
          </div>
          <div className="space-y-6">
            <div>{isRtl ? 'الاعتماد / التوقيع' : 'Approved & Signed'}</div>
            <div className="border-b border-[#737373] h-5" />
          </div>
        </div>
      </div>
    </CrudPageLayout>
  );
}

/**
 * Clean in-page confirmation modal retained for quick inline destructive prompts.
 */
export function ConfirmDeleteModal({
  open,
  onClose,
  onConfirm,
  lang,
  title,
  description,
  recordLabel,
  confirmLabel,
  loading = false,
  tone = 'danger',
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  lang: Language;
  title?: string;
  description?: string;
  recordLabel?: string;
  confirmLabel?: string;
  loading?: boolean;
  tone?: 'danger' | 'warning';
}) {
  const isRtl = lang === 'ar';

  useEffect(() => {
    if (!open || loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onClose]);

  const isWarning = tone === 'warning';

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="alertdialog"
          aria-modal="true"
          aria-label={title ?? (isRtl ? 'تأكيد الحذف' : 'Confirm Delete')}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !loading && onClose()}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-t-2xl sm:rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-16)] overflow-hidden pb-safe"
          >
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    'w-9 h-9 rounded flex items-center justify-center shrink-0',
                    isWarning
                      ? 'bg-[#fff9f5] dark:bg-[#f7b552]/15 text-[#bc4b09] dark:text-[#f7b552]'
                      : 'bg-[#fdf3f4] dark:bg-[#f3707c]/15 text-[#c50f1f] dark:text-[#f3707c]',
                  )}
                >
                  {isWarning ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    {title ?? (isRtl ? 'تأكيد الحذف' : 'Confirm Deletion')}
                  </h3>
                  <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
                    {description ??
                      (isRtl
                        ? 'هل أنت متأكد من حذف هذا السجل؟ لا يمكن التراجع عن هذا الإجراء إذا لم يكن مرتبطاً بسجلات مالية.'
                        : 'Are you sure you want to delete this record? Referenced financial or audit records cannot be deleted.')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={onClose}
                aria-label={isRtl ? 'إغلاق' : 'Close'}
                className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {recordLabel && (
              <div className="mx-5 my-2 px-3 py-2 rounded border border-[var(--border)] bg-[var(--surface-muted)] text-xs font-mono text-[var(--foreground)] break-words">
                {recordLabel}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 mt-2 border-t border-[var(--border)] bg-[var(--surface-muted)]">
              <button
                type="button"
                disabled={loading}
                onClick={onClose}
                className="min-h-[40px] sm:min-h-[34px] px-4 rounded border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--foreground)] cursor-pointer disabled:opacity-50"
              >
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={cn(
                  'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-4 rounded text-xs font-semibold text-white cursor-pointer disabled:opacity-60',
                  isWarning ? 'bg-[#bc4b09] hover:bg-[#9c3e07]' : 'bg-[#c50f1f] hover:bg-[#a80000]',
                )}
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmLabel ?? (isRtl ? 'حذف السجل' : 'Delete Record')}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
