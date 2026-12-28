'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Box,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  Globe,
  Keyboard,
  LayoutDashboard,
  Moon,
  Package,
  Printer,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMandab } from '../MandabContext';
import { cn, localize } from '@mandab/domain/legacy';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  run: () => void;
}

export function CommandPalette() {
  const {
    state,
    lang,
    setLang,
    theme,
    toggleTheme,
    can,
    commandPaletteOpen,
    setCommandPaletteOpen,
    setShortcutsOpen,
    setScannerOpen,
    setLabelStudioOpen,
    setActiveNav,
    setFocusedEnterpriseTab,
    setGlComposerOpen,
    openDrawer,
    openCrudPage,
  } = useMandab();

  const isRtl = lang === 'ar';
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandPaletteOpen]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const close = () => setCommandPaletteOpen(false);
    const items: PaletteItem[] = [
      // Navigation & Quick Actions
      {
        id: 'nav-dashboard',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى لوحة التحكم' : 'Go to Dashboard',
        meta: 'G D',
        icon: LayoutDashboard,
        run: () => {
          setActiveNav('dashboard');
          close();
        },
      },
      {
        id: 'nav-assets',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى سجل الأصول' : 'Go to Asset Register',
        meta: 'G A',
        icon: Box,
        run: () => {
          setActiveNav('assets');
          close();
        },
      },
      {
        id: 'nav-custody',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى العهد والتسليم' : 'Go to Custody & Handover',
        meta: 'G C',
        icon: UserCheck,
        run: () => {
          setActiveNav('custody');
          close();
        },
      },
      {
        id: 'nav-inventory',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى المخزون والمستودعات' : 'Go to Inventory & Supply Chain',
        meta: 'G I',
        icon: Package,
        run: () => {
          setActiveNav('inventory');
          close();
        },
      },
      {
        id: 'nav-annual-audit',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl
          ? 'الانتقال إلى الجرد السنوي الموجه (Mobile-First)'
          : 'Go to Annual Inventory Workflow',
        meta: 'G N',
        icon: ScanLine,
        keywords:
          'annual inventory mobile workflow barcode room floor building جرد سنوي مبنى طابق غرفة',
        run: () => {
          setActiveNav('annual_audit');
          close();
        },
      },
      {
        id: 'nav-audit',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى الجرد والمطابقة' : 'Go to Audit & Reconciliation',
        meta: 'G U',
        icon: ClipboardCheck,
        run: () => {
          setActiveNav('audit');
          close();
        },
      },
      {
        id: 'nav-enterprise',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى الأبعاد المؤسسية ودفتر الأستاذ' : 'Go to Enterprise ERP & GL',
        meta: 'G E',
        icon: Building2,
        run: () => {
          setActiveNav('enterprise');
          close();
        },
      },
      {
        id: 'nav-admin',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى الإدارة والهيكل التنظيمي' : 'Go to Admin & Facility Setup',
        meta: 'G M',
        icon: ShieldCheck,
        run: () => {
          setActiveNav('admin');
          close();
        },
      },
      {
        id: 'nav-settings',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'الانتقال إلى الإعدادات والتكوين' : 'Go to Settings & Configurations',
        meta: 'G S',
        icon: SlidersHorizontal,
        keywords:
          'settings config preferences barcode warranty currency sound الإعدادات التكوين اللغة الثيم',
        run: () => {
          setActiveNav('settings');
          close();
        },
      },
      {
        id: 'act-scan',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'فتح ماسح الباركود و QR' : 'Open QR / Barcode Scanner',
        icon: QrCode,
        run: () => {
          close();
          setScannerOpen(true);
        },
      },
      {
        id: 'act-label-studio',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl
          ? 'استوديو طباعة الملصقات والباركود الحراري'
          : 'Label Print Studio (Barcodes & QR)',
        keywords:
          'label print studio barcode qr thermal a4 blank shelf ملصقات طباعة باركود رول حراري',
        icon: Printer,
        run: () => {
          close();
          setLabelStudioOpen(true);
        },
      },
      {
        id: 'act-theme',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label:
          theme === 'dark'
            ? isRtl
              ? 'التبديل إلى الوضع النهاري'
              : 'Switch to Light Mode'
            : isRtl
              ? 'التبديل إلى الوضع الداكن'
              : 'Switch to Dark Mode',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggleTheme();
          close();
        },
      },
      {
        id: 'act-lang',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'Switch language to English (LTR)' : 'التبديل إلى العربية (RTL)',
        icon: Globe,
        run: () => {
          setLang(lang === 'ar' ? 'en' : 'ar');
          close();
        },
      },
      {
        id: 'act-shortcuts',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'عرض اختصارات لوحة المفاتيح' : 'Show Keyboard Shortcuts',
        meta: '?',
        icon: Keyboard,
        run: () => {
          close();
          setShortcutsOpen(true);
        },
      },
    ];

    if (can('custody:assign')) {
      items.splice(7, 0, {
        id: 'act-new-custody',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'صرف وتعيين عهدة جديدة' : 'Assign New Asset Custody',
        icon: UserCheck,
        keywords: 'custody assign handover receipt عهدة تسليم',
        run: () => {
          close();
          openCrudPage('custody', 'create');
        },
      });
    }

    if (can('audit:create')) {
      items.splice(7, 0, {
        id: 'act-new-audit',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'بدء جلسة جرد ميداني جديدة' : 'Start New Physical Audit Session',
        icon: ClipboardCheck,
        keywords: 'audit stocktaking physical inventory count session جرد',
        run: () => {
          close();
          openCrudPage('audit_session', 'create');
        },
      });
    }

    if (can('enterprise:manage')) {
      items.splice(7, 0, {
        id: 'act-gl-composer',
        group: isRtl ? 'إجراءات وتنقل' : 'Actions & Navigation',
        label: isRtl ? 'إنشاء قيد يومية جديد متوازن (GL)' : 'Compose Balanced GL Journal Entry',
        icon: BookOpen,
        keywords: 'journal gl debit credit ledger entry accounting',
        run: () => {
          close();
          setActiveNav('enterprise');
          setFocusedEnterpriseTab('books');
          setGlComposerOpen(true);
        },
      });
    }

    // Assets
    state.assets.slice(0, 60).forEach((asset) => {
      items.push({
        id: `asset-${asset.id}`,
        group: isRtl ? 'الأصول' : 'Assets',
        label: `${localize(asset.name, lang)}`,
        meta: asset.id,
        keywords: `${asset.id} ${asset.serialNumber} ${asset.manufacturer} ${asset.model} ${asset.name.en} ${asset.name.ar}`,
        icon: Box,
        run: () => {
          close();
          openDrawer('asset', asset.id);
        },
      });
    });

    // Supplies
    state.supplies.slice(0, 40).forEach((item) => {
      items.push({
        id: `supply-${item.id}`,
        group: isRtl ? 'المستلزمات' : 'Supplies',
        label: localize(item.name, lang),
        meta: item.sku,
        keywords: `${item.sku} ${item.id} ${item.name.en} ${item.name.ar} ${item.batchNumber}`,
        icon: Package,
        run: () => {
          close();
          openDrawer('supply', item.id);
        },
      });
    });

    // Branches
    state.branches.forEach((branch) => {
      items.push({
        id: `branch-${branch.id}`,
        group: isRtl ? 'الفروع والمنشآت' : 'Branches & Entities',
        label: localize(branch.name, lang),
        meta: branch.branchCode,
        keywords: `${branch.branchCode} ${branch.name.en} ${branch.name.ar}`,
        icon: Building2,
        run: () => {
          close();
          openDrawer('branch', branch.id);
        },
      });
    });

    // People
    state.people.slice(0, 40).forEach((person) => {
      items.push({
        id: `person-${person.id}`,
        group: isRtl ? 'الأفراد والأمناء' : 'People & Custodians',
        label: localize(person.name, lang),
        meta: person.employeeCode,
        keywords: `${person.employeeCode} ${person.email} ${person.name.en} ${person.name.ar}`,
        icon: Users,
        run: () => {
          close();
          openDrawer('person', person.id);
        },
      });
    });

    // Companies
    state.companies.slice(0, 40).forEach((comp) => {
      items.push({
        id: `company-${comp.id}`,
        group: isRtl ? 'الموردون والشركات' : 'Companies & Suppliers',
        label: localize(comp.name, lang),
        meta: comp.code,
        keywords: `${comp.code} ${comp.taxReference} ${comp.name.en} ${comp.name.ar}`,
        icon: Building2,
        run: () => {
          close();
          openDrawer('company', comp.id);
        },
      });
    });

    // GL Journal Entries
    state.journalEntries.slice(0, 30).forEach((je) => {
      items.push({
        id: `je-${je.id}`,
        group: isRtl ? 'قيود اليومية' : 'GL Journal Entries',
        label: localize(je.description, lang),
        meta: je.entryNumber,
        keywords: `${je.entryNumber} ${je.accountingDate} ${je.description.en} ${je.description.ar}`,
        icon: FileSpreadsheet,
        run: () => {
          close();
          openDrawer('journal_entry', je.id);
        },
      });
    });

    // Custody Records
    state.custodyRecords.slice(0, 30).forEach((rec) => {
      const asset = state.assets.find((a) => a.id === rec.assetId);
      items.push({
        id: `custody-${rec.id}`,
        group: isRtl ? 'العهد والتسليم' : 'Custody & Handover',
        label: `${localize(rec.assigneeName, lang)} — ${asset ? localize(asset.name, lang) : rec.assetId}`,
        meta: `${rec.id} · ${rec.assetId}`,
        keywords: `${rec.id} ${rec.assetId} ${rec.assigneeName.en} ${rec.assigneeName.ar} ${asset?.name.en ?? ''} ${asset?.name.ar ?? ''}`,
        icon: UserCheck,
        run: () => {
          close();
          openDrawer('custody', rec.id);
        },
      });
    });

    // Audit Sessions
    state.auditSessions.slice(0, 30).forEach((aud) => {
      items.push({
        id: `audit-${aud.id}`,
        group: isRtl ? 'جلسات الجرد الميداني' : 'Physical Audit Sessions',
        label: localize(aud.title, lang),
        meta: `${aud.id} · ${localize(aud.scopeName, lang)}`,
        keywords: `${aud.id} ${aud.title.en} ${aud.title.ar} ${aud.scopeName.en} ${aud.scopeName.ar}`,
        icon: ClipboardCheck,
        run: () => {
          close();
          openDrawer('audit_session', aud.id);
        },
      });
    });

    // Annual Inventory Campaigns
    state.annualCampaigns.slice(0, 20).forEach((camp) => {
      items.push({
        id: `annual-${camp.id}`,
        group: isRtl ? 'حملات الجرد السنوي' : 'Annual Inventory Campaigns',
        label: localize(camp.title, lang),
        meta: `${camp.id} · ${camp.fiscalYear}`,
        keywords: `${camp.id} ${camp.fiscalYear} ${camp.title.en} ${camp.title.ar} annual جرد سنوي`,
        icon: ScanLine,
        run: () => {
          close();
          setActiveNav('annual_audit');
        },
      });
    });

    return items;
  }, [
    can,
    isRtl,
    lang,
    openCrudPage,
    openDrawer,
    setActiveNav,
    setCommandPaletteOpen,
    setFocusedEnterpriseTab,
    setGlComposerOpen,
    setLang,
    setScannerOpen,
    setLabelStudioOpen,
    setShortcutsOpen,
    state.annualCampaigns,
    state.assets,
    state.auditSessions,
    state.branches,
    state.companies,
    state.custodyRecords,
    state.journalEntries,
    state.people,
    state.supplies,
    theme,
    toggleTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    return allItems
      .filter((item) => {
        const hay =
          `${item.label} ${item.meta ?? ''} ${item.keywords ?? ''} ${item.group}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 24);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!commandPaletteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCommandPaletteOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, commandPaletteOpen, filtered, setCommandPaletteOpen]);

  const grouped = useMemo(() => {
    const map = new Map<string, { item: PaletteItem; flatIndex: number }[]>();
    filtered.forEach((item, flatIndex) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, flatIndex });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label={isRtl ? 'لوحة الأوامر والبحث السريع' : 'Command Palette'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setCommandPaletteOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-xl rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
              <Search className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isRtl
                    ? 'ابحث في الأصول، المستلزمات، الفروع، الأشخاص، القيود أو الإجراءات...'
                    : 'Search assets, supplies, branches, people, GL entries, or actions...'
                }
                className="flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(false)}
                className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer"
                aria-label={isRtl ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--muted)]">
                  {isRtl
                    ? `لا توجد نتائج مطابقة لـ "${query}"`
                    : `No matching commands or records for "${query}"`}
                </div>
              ) : (
                grouped.map(([group, entries]) => (
                  <div key={group} className="space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      {group}
                    </div>
                    {entries.map(({ item, flatIndex }) => {
                      const Icon = item.icon;
                      const selected = flatIndex === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={item.run}
                          className={cn(
                            'w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-start transition-colors cursor-pointer',
                            selected
                              ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                              : 'text-[var(--foreground)] hover:bg-[var(--surface-muted)]',
                          )}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0 opacity-80" />
                            <span className="text-xs font-medium truncate">{item.label}</span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            {item.meta && (
                              <span className="text-[11px] font-mono text-[var(--muted)]">
                                {item.meta}
                              </span>
                            )}
                            {selected && (
                              <ArrowRight className="w-3.5 h-3.5 opacity-70 rtl:rotate-180" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-muted)]/60 text-[11px] text-[var(--muted)]">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[10px]">
                    ↑↓
                  </kbd>{' '}
                  {isRtl ? 'تنقل' : 'Navigate'}
                </span>
                <span>
                  <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[10px]">
                    ↵
                  </kbd>{' '}
                  {isRtl ? 'فتح' : 'Open'}
                </span>
                <span>
                  <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[10px]">
                    Esc
                  </kbd>{' '}
                  {isRtl ? 'إغلاق' : 'Close'}
                </span>
              </div>
              <span className="font-mono text-[10px]">{filtered.length}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
