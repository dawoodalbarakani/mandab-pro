'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Keyboard, X } from 'lucide-react';
import { useMandab } from '../MandabContext';

export function ShortcutsModal() {
  const { lang, shortcutsOpen, setShortcutsOpen } = useMandab();
  const isRtl = lang === 'ar';

  useEffect(() => {
    if (!shortcutsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShortcutsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcutsOpen, setShortcutsOpen]);

  const groups = [
    {
      title: isRtl ? 'الأوامر العامة' : 'Global Controls',
      items: [
        {
          keys: ['Ctrl / ⌘', 'K'],
          label: isRtl ? 'فتح البحث ولوحة الأوامر' : 'Open Command Palette',
        },
        { keys: ['?'], label: isRtl ? 'عرض دليل الاختصارات' : 'Toggle Keyboard Shortcuts' },
        {
          keys: ['Esc'],
          label: isRtl ? 'إغلاق النوافذ أو اللوحات الجانبية' : 'Dismiss active drawer or modal',
        },
      ],
    },
    {
      title: isRtl ? 'التنقل السريع (اضغط G ثم الحرف)' : 'Quick Navigation (G then key)',
      items: [
        { keys: ['G', 'D'], label: isRtl ? 'لوحة التحكم' : 'Dashboard' },
        { keys: ['G', 'A'], label: isRtl ? 'سجل الأصول' : 'Asset Register' },
        { keys: ['G', 'C'], label: isRtl ? 'العهد والتسليم' : 'Custody & Handover' },
        { keys: ['G', 'I'], label: isRtl ? 'المخزون والمستودعات' : 'Inventory & Supply Chain' },
        { keys: ['G', 'N'], label: isRtl ? 'الجرد السنوي الموجه' : 'Annual Inventory Workflow' },
        { keys: ['G', 'U'], label: isRtl ? 'الجرد والمطابقة' : 'Audit & Reconciliation' },
        {
          keys: ['G', 'E'],
          label: isRtl ? 'الأبعاد المؤسسية ودفتر الأستاذ' : 'Enterprise ERP & GL',
        },
        { keys: ['G', 'M'], label: isRtl ? 'الإدارة والهيكل التنظيمي' : 'Admin & Facility Setup' },
        { keys: ['G', 'S'], label: isRtl ? 'الإعدادات والتكوين' : 'Settings & Configurations' },
      ],
    },
  ];

  return (
    <AnimatePresence>
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label={isRtl ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShortcutsOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-16)] pb-safe"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[var(--primary)]" />
                <h2 className="text-sm font-semibold text-[var(--foreground)]">
                  {isRtl ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-5">
              {groups.map((group) => (
                <div key={group.title} className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {group.title}
                  </h3>
                  <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg overflow-hidden">
                    {group.items.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-[var(--surface)]"
                      >
                        <span className="text-xs text-[var(--foreground)]">{item.label}</span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {item.keys.map((k) => (
                            <kbd
                              key={k}
                              className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--foreground)]"
                            >
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
