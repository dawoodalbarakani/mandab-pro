import { LocalizedText } from '@mandab/domain/legacy';

export type WidgetId =
  | 'kpi_strip'
  | 'attention_queue'
  | 'dept_distribution'
  | 'category_distribution'
  | 'recent_activity'
  | 'quick_actions';

export type WidgetWidth = 'full' | 'split';

export interface WidgetItemConfig {
  id: WidgetId;
  visible: boolean;
  width: WidgetWidth;
}

export interface WidgetMeta {
  id: WidgetId;
  title: LocalizedText;
  description: LocalizedText;
  defaultWidth: WidgetWidth;
  allowedWidths: WidgetWidth[];
}

export const WIDGET_METAS: Record<WidgetId, WidgetMeta> = {
  kpi_strip: {
    id: 'kpi_strip',
    title: {
      en: 'Key Performance Indicators (KPIs)',
      ar: 'مؤشرات الأداء الرئيسية (KPIs)',
    },
    description: {
      en: 'Summary metrics for total assets, active custody, overdue handovers, and low-stock supplies.',
      ar: 'ملخص لإجمالي الأصول، العهد النشطة، التسليمات المتأخرة، والأصناف منخفضة المخزون.',
    },
    defaultWidth: 'full',
    allowedWidths: ['full'],
  },
  attention_queue: {
    id: 'attention_queue',
    title: {
      en: 'Operational Attention Queue',
      ar: 'قائمة المتابعة والتنبيهات التشغيلية',
    },
    description: {
      en: 'High-priority items requiring action: overdue maintenance, expiring warranties, pending requisitions, and audits.',
      ar: 'تنبيهات ذات أولوية عالية: الصيانة المتأخرة، انتهاء الضمان، طلبات الصرف المعلقة، والتسويات.',
    },
    defaultWidth: 'split',
    allowedWidths: ['split', 'full'],
  },
  dept_distribution: {
    id: 'dept_distribution',
    title: {
      en: 'Asset Distribution by Department',
      ar: 'توزيع الأصول حسب القسم الطبي',
    },
    description: {
      en: 'Inventory volume across hospital departments with proportional capacity bars.',
      ar: 'حجم وتوزيع الأجهزة والمعدات على أقسام المستشفى مع مؤشرات النسبة.',
    },
    defaultWidth: 'split',
    allowedWidths: ['split', 'full'],
  },
  category_distribution: {
    id: 'category_distribution',
    title: {
      en: 'Asset Breakdown by Category',
      ar: 'تصنيف الأصول حسب النوع',
    },
    description: {
      en: 'Share of medical equipment, biomedical engineering devices, IT, and facility furniture.',
      ar: 'نسبة الأجهزة الطبية، أجهزة الهندسة الحيوية، تقنية المعلومات، والأثاث الطبي.',
    },
    defaultWidth: 'split',
    allowedWidths: ['split', 'full'],
  },
  recent_activity: {
    id: 'recent_activity',
    title: {
      en: 'Recent Audit & Activity Log',
      ar: 'سجل العمليات والجرد الأخير',
    },
    description: {
      en: 'Chronological feed of physical audit scans, custody handovers, and stock movements.',
      ar: 'سجل زمني لعمليات المسح الميداني، تسليم العهد، وتحديثات الأرصدة المخزنية.',
    },
    defaultWidth: 'split',
    allowedWidths: ['split', 'full'],
  },
  quick_actions: {
    id: 'quick_actions',
    title: {
      en: 'Operational Quick Shortcuts',
      ar: 'لوحة العمليات والإجراءات السريعة',
    },
    description: {
      en: 'Fast-path buttons for scanning labels, registering assets, moving stock, or replenishing supplies.',
      ar: 'روابط سريعة لمسح الملصقات، تسجيل الأصول، التحويل المخزني، والطلب التلقائي للمخزون.',
    },
    defaultWidth: 'full',
    allowedWidths: ['full', 'split'],
  },
};

export const DEFAULT_WIDGET_CONFIGS: WidgetItemConfig[] = [
  { id: 'kpi_strip', visible: true, width: 'full' },
  { id: 'attention_queue', visible: true, width: 'split' },
  { id: 'recent_activity', visible: true, width: 'split' },
  { id: 'dept_distribution', visible: true, width: 'split' },
  { id: 'category_distribution', visible: true, width: 'split' },
  { id: 'quick_actions', visible: true, width: 'full' },
];

export const DASHBOARD_LAYOUT_STORAGE_KEY = 'mandab_dashboard_widget_layout_v1';

export function sanitizeWidgetConfigs(raw: unknown): WidgetItemConfig[] {
  if (!Array.isArray(raw)) return DEFAULT_WIDGET_CONFIGS;

  const validIds = new Set<WidgetId>([
    'kpi_strip',
    'attention_queue',
    'dept_distribution',
    'category_distribution',
    'recent_activity',
    'quick_actions',
  ]);

  const seen = new Set<WidgetId>();
  const sanitized: WidgetItemConfig[] = [];

  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      validIds.has(item.id as WidgetId) &&
      !seen.has(item.id as WidgetId)
    ) {
      const id = item.id as WidgetId;
      seen.add(id);
      const meta = WIDGET_METAS[id];
      const width: WidgetWidth =
        item.width === 'full' || item.width === 'split'
          ? meta.allowedWidths.includes(item.width)
            ? item.width
            : meta.defaultWidth
          : meta.defaultWidth;

      sanitized.push({
        id,
        visible: typeof item.visible === 'boolean' ? item.visible : true,
        width,
      });
    }
  }

  // Ensure any missing widgets are appended with their defaults
  for (const def of DEFAULT_WIDGET_CONFIGS) {
    if (!seen.has(def.id)) {
      sanitized.push({ ...def });
    }
  }

  return sanitized;
}
