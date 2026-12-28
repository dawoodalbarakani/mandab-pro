import type { Language, LocalizedText } from './types';

export function localize(text: LocalizedText | null | undefined, lang: Language): string {
  if (!text) return '—';
  return text[lang] || text.en || text.ar || '—';
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function formatDate(iso: string | undefined, lang: Language): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'Asia/Riyadh',
  }).format(date);
}

export function formatDateTime(iso: string | undefined, lang: Language): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Riyadh',
  }).format(date);
}

export function formatCurrency(amount: number, lang: Language): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', {
    style: 'currency',
    currency: 'SAR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(n: number, lang: Language): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US').format(n);
}

export function getDaysUntil(
  isoDate: string | undefined,
  referenceDate?: string | Date,
): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const now = referenceDate ? new Date(referenceDate) : new Date();
  const diffMs = target.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function generateId(prefix: string): string {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const tsPart = Date.now().toString(36).slice(-3).toUpperCase();
  return `${prefix}-${tsPart}${randomPart}`;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const escapeCell = (value: string | number) => {
    const s = String(value ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  // UTF-8 BOM ensures Arabic text opens accurately in Microsoft Excel
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates deterministic linear barcode bar widths (start guard, encoded ASCII bars, stop guard)
 * suitable for crisp high-contrast printable SVG barcode labels.
 */
export function generateBarcodeBars(value: string): { x: number; width: number }[] {
  const bars: { x: number; width: number }[] = [];
  let cursor = 0;

  const pushBar = (w: number, draw: boolean) => {
    if (draw) {
      bars.push({ x: cursor, width: w });
    }
    cursor += w;
  };

  // Start guard
  pushBar(2, true);
  pushBar(1, false);
  pushBar(2, true);
  pushBar(2, false);

  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const pattern = ((code * 17 + i * 31) % 256).toString(2).padStart(8, '0');
    for (let bit = 0; bit < 8; bit++) {
      const width = pattern[bit] === '1' ? 2 : 1;
      pushBar(width, bit % 2 === 0);
    }
    pushBar(1, false);
  }

  // Stop guard
  pushBar(2, true);
  pushBar(1, false);
  pushBar(1, true);
  pushBar(1, false);
  pushBar(2, true);

  return bars;
}

export function getTotalBarcodeWidth(bars: { x: number; width: number }[]): number {
  if (bars.length === 0) return 100;
  const last = bars[bars.length - 1];
  return last.x + last.width;
}
