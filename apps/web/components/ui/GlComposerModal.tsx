'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Plus, Trash2, X } from 'lucide-react';
import { useMandab } from '../MandabContext';
import { cn, formatNumber, localize } from '@mandab/domain/legacy';
import { InlineFieldError, StatusText } from './primitives';

interface DraftLine {
  key: string;
  accountId: string;
  debit: string;
  credit: string;
  currencyCode: string;
  branchId: string;
  assetId: string;
}

function makeLine(defaultAccount: string, currencyCode: string): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    accountId: defaultAccount,
    debit: '',
    credit: '',
    currencyCode,
    branchId: '',
    assetId: '',
  };
}

export function GlComposerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, lang, createJournalEntry } = useMandab();
  const isRtl = lang === 'ar';
  const defaultBook = state.accountingBooks[0]?.id ?? 'bk-fin';
  const defaultCcy = state.organization?.functionalCurrencyCode ?? 'YER';

  const [bookId, setBookId] = useState(defaultBook);
  const [entryNumber, setEntryNumber] = useState('');
  const [accountingDate, setAccountingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [descEn, setDescEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const firstAcct = state.chartOfAccounts[0]?.id ?? '';
    const secondAcct = state.chartOfAccounts[1]?.id ?? firstAcct;
    setBookId(state.accountingBooks[0]?.id ?? 'bk-fin');
    setEntryNumber(
      `JE-${new Date().getFullYear()}-${String(state.journalEntries.length + 1).padStart(4, '0')}`,
    );
    setAccountingDate(new Date().toISOString().slice(0, 10));
    setDescEn('');
    setDescAr('');
    setSubmitted(false);
    setLines([makeLine(firstAcct, defaultCcy), makeLine(secondAcct, defaultCcy)]);
  }, [open, defaultCcy, state.accountingBooks, state.chartOfAccounts, state.journalEntries.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    lines.forEach((l) => {
      const d = Number.parseFloat(l.debit);
      const c = Number.parseFloat(l.credit);
      if (Number.isFinite(d) && d > 0) debit += d;
      if (Number.isFinite(c) && c > 0) credit += c;
    });
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const totalDebit = round2(debit);
    const totalCredit = round2(credit);
    const variance = round2(totalDebit - totalCredit);
    const balanced = totalDebit > 0 && Math.abs(variance) < 0.01;
    return { totalDebit, totalCredit, variance, balanced };
  }, [lines]);

  const fieldErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (!entryNumber.trim()) {
      errs.entryNumber = isRtl ? 'رقم القيد مطلوب' : 'Entry number is required';
    }
    if (!accountingDate) {
      errs.accountingDate = isRtl ? 'تاريخ القيد مطلوب' : 'Accounting date is required';
    }
    if (!descEn.trim() && !descAr.trim()) {
      errs.description = isRtl ? 'وصف القيد مطلوب' : 'Description is required';
    }
    if (lines.length < 2) {
      errs.lines = isRtl ? 'يتطلب القيد سطرين على الأقل' : 'At least two lines are required';
    }
    const missingAcct = lines.some((l) => !l.accountId);
    if (missingAcct) {
      errs.accounts = isRtl ? 'اختر حساباً لكل سطر' : 'Select an account for every line';
    }
    if (totals.totalDebit <= 0 || totals.totalCredit <= 0) {
      errs.balance = isRtl
        ? 'أدخل مبالغ مدينة ودائنة أكبر من صفر'
        : 'Enter debit and credit amounts greater than 0';
    } else if (!totals.balanced) {
      errs.balance = isRtl
        ? `القيد غير متوازن (الفرق: ${formatNumber(Math.abs(totals.variance), lang)})`
        : `Entry is out of balance by ${formatNumber(Math.abs(totals.variance), lang)}`;
    }
    return errs;
  }, [accountingDate, descAr, descEn, entryNumber, isRtl, lang, lines, totals]);

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const next = { ...l, ...patch };
        if (patch.debit && Number.parseFloat(patch.debit) > 0) next.credit = '';
        if (patch.credit && Number.parseFloat(patch.credit) > 0) next.debit = '';
        return next;
      }),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    const result = await createJournalEntry({
      bookId,
      entryNumber: entryNumber.trim(),
      accountingDate,
      description: {
        en: descEn.trim() || descAr.trim(),
        ar: descAr.trim() || descEn.trim(),
      },
      lines: lines
        .map((l) => {
          const debit = Math.round((Number.parseFloat(l.debit) || 0) * 100) / 100;
          const credit = Math.round((Number.parseFloat(l.credit) || 0) * 100) / 100;
          return {
            accountId: l.accountId,
            debit,
            credit,
            currencyCode: l.currencyCode || defaultCcy,
            functionalAmount: debit > 0 ? debit : credit,
            branchId: l.branchId || undefined,
            assetId: l.assetId || undefined,
          };
        })
        .filter((l) => l.debit > 0 || l.credit > 0),
    });
    setSubmitting(false);
    if (result.ok) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label={isRtl ? 'إنشاء قيد يومية متوازن' : 'Compose Balanced GL Journal Entry'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />
          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.98, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 10 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-4xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-16)] overflow-hidden pb-safe"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--foreground)]">
                    {isRtl ? 'منشئ قيود اليومية (القيد المزدوج)' : 'GL Journal Entry Composer'}
                  </h2>
                  <p className="text-[11px] text-[var(--muted)]">
                    {isRtl
                      ? 'ترحيل قيود متوازنة بدقة عشرية ثابتة (المدين = الدائن)'
                      : 'Post balanced double-entry adjustments with fixed-decimal precision (Dr = Cr)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'الدفتر المحاسبي' : 'Accounting Book'}
                  </label>
                  <select
                    value={bookId}
                    onChange={(e) => setBookId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  >
                    {state.accountingBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {localize(b.name, lang)} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'رقم القيد' : 'Entry Number'}
                  </label>
                  <input
                    type="text"
                    value={entryNumber}
                    onChange={(e) => setEntryNumber(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                  {submitted && <InlineFieldError message={fieldErrors.entryNumber} />}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'تاريخ القيد' : 'Accounting Date'}
                  </label>
                  <input
                    type="date"
                    value={accountingDate}
                    onChange={(e) => setAccountingDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                  {submitted && <InlineFieldError message={fieldErrors.accountingDate} />}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'الوصف (إنجليزي)' : 'Description (English)'}
                  </label>
                  <input
                    type="text"
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    placeholder="e.g. Monthly reclassification of medical equipment"
                    className="w-full h-9 px-3 rounded-lg text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    {isRtl ? 'الوصف (عربي)' : 'Description (Arabic)'}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={descAr}
                    onChange={(e) => setDescAr(e.target.value)}
                    placeholder="مثال: إعادة تصنيف شهرية للأجهزة الطبية"
                    className="w-full h-9 px-3 rounded-lg text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>
              {submitted && <InlineFieldError message={fieldErrors.description} />}

              {/* Lines Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {isRtl ? 'سطور القيد' : 'Journal Lines'}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        makeLine(state.chartOfAccounts[0]?.id ?? '', defaultCcy),
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>{isRtl ? 'إضافة سطر' : 'Add Line'}</span>
                  </button>
                </div>

                <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                      <tr>
                        <th className="px-2.5 py-2 text-[11px] font-semibold text-[var(--muted)] text-start whitespace-nowrap">
                          {isRtl ? 'الحساب' : 'Account'}
                        </th>
                        <th className="px-2.5 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap w-28">
                          {isRtl ? 'مدين' : 'Debit'}
                        </th>
                        <th className="px-2.5 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap w-28">
                          {isRtl ? 'دائن' : 'Credit'}
                        </th>
                        <th className="px-2.5 py-2 text-[11px] font-semibold text-[var(--muted)] text-start whitespace-nowrap w-20">
                          {isRtl ? 'العملة' : 'CCY'}
                        </th>
                        <th className="px-2.5 py-2 text-[11px] font-semibold text-[var(--muted)] text-start whitespace-nowrap w-36">
                          {isRtl ? 'الفرع (اختياري)' : 'Branch'}
                        </th>
                        <th className="px-2.5 py-2 w-9" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {lines.map((line) => (
                        <tr key={line.key} className="bg-[var(--surface)]">
                          <td className="px-2 py-2">
                            <select
                              value={line.accountId}
                              onChange={(e) => updateLine(line.key, { accountId: e.target.value })}
                              className="w-full min-w-[200px] h-8 px-2 rounded-md text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                            >
                              {state.chartOfAccounts.map((acct) => (
                                <option key={acct.id} value={acct.id}>
                                  {acct.code} · {localize(acct.name, lang)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.debit}
                              onChange={(e) => updateLine(line.key, { debit: e.target.value })}
                              placeholder="0.00"
                              className="w-full h-8 px-2 rounded-md text-xs font-mono tabular-nums text-end bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.credit}
                              onChange={(e) => updateLine(line.key, { credit: e.target.value })}
                              placeholder="0.00"
                              className="w-full h-8 px-2 rounded-md text-xs font-mono tabular-nums text-end bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={line.currencyCode}
                              onChange={(e) =>
                                updateLine(line.key, { currencyCode: e.target.value })
                              }
                              className="w-full h-8 px-1.5 rounded-md text-xs font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                            >
                              {state.currencies.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={line.branchId}
                              onChange={(e) => updateLine(line.key, { branchId: e.target.value })}
                              className="w-full h-8 px-1.5 rounded-md text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                            >
                              <option value="">{isRtl ? '—' : '—'}</option>
                              {state.branches.map((br) => (
                                <option key={br.id} value={br.id}>
                                  {br.branchCode}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              disabled={lines.length <= 2}
                              onClick={() =>
                                setLines((prev) => prev.filter((item) => item.key !== line.key))
                              }
                              className="p-1 rounded-md text-[var(--muted)] hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                              aria-label={isRtl ? 'حذف السطر' : 'Remove line'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[var(--surface-muted)] border-t border-[var(--border)]">
                      <tr>
                        <td className="px-3 py-2.5 text-xs font-semibold text-[var(--foreground)]">
                          {isRtl ? 'الإجمالي والتحقق' : 'Totals & Balance Check'}
                        </td>
                        <td className="px-2.5 py-2.5 text-xs font-mono font-semibold tabular-nums text-end text-[var(--foreground)]">
                          {formatNumber(totals.totalDebit, lang)}
                        </td>
                        <td className="px-2.5 py-2.5 text-xs font-mono font-semibold tabular-nums text-end text-[var(--foreground)]">
                          {formatNumber(totals.totalCredit, lang)}
                        </td>
                        <td colSpan={3} className="px-3 py-2.5">
                          <StatusText
                            tone={
                              totals.balanced
                                ? 'ok'
                                : totals.totalDebit === 0 && totals.totalCredit === 0
                                  ? 'neutral'
                                  : 'err'
                            }
                            label={
                              totals.balanced
                                ? isRtl
                                  ? 'متوازن وجاهز للترحيل'
                                  : 'Balanced · Ready to post'
                                : totals.totalDebit === 0 && totals.totalCredit === 0
                                  ? isRtl
                                    ? 'أدخل المبالغ'
                                    : 'Enter amounts'
                                  : isRtl
                                    ? `فرق: ${formatNumber(Math.abs(totals.variance), lang)}`
                                    : `Variance: ${formatNumber(Math.abs(totals.variance), lang)}`
                            }
                          />
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {submitted && (
                  <>
                    <InlineFieldError message={fieldErrors.lines} />
                    <InlineFieldError message={fieldErrors.accounts} />
                    <InlineFieldError message={fieldErrors.balance} />
                  </>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-muted)]/60">
              <span className="text-[11px] font-mono text-[var(--muted)] tabular-nums">
                {defaultCcy} · {lines.length} {isRtl ? 'سطور' : 'lines'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={!totals.balanced || submitting}
                  className={cn(
                    'px-4 py-1.5 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer',
                    totals.balanced && !submitting
                      ? 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]'
                      : 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-70',
                  )}
                >
                  {submitting
                    ? isRtl
                      ? 'جاري الترحيل...'
                      : 'Posting...'
                    : isRtl
                      ? 'ترحيل قيد اليومية'
                      : 'Post Journal Entry'}
                </button>
              </div>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}
