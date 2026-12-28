import type { LocalizedText, Permission, UserRole } from './types';

export interface RoleDefinition {
  id: UserRole;
  label: LocalizedText;
  description: LocalizedText;
  sampleUser: LocalizedText;
  permissions: Permission[];
}

export const ALL_PERMISSIONS: { id: Permission; label: LocalizedText }[] = [
  { id: 'asset:create', label: { en: 'Create assets', ar: 'إضافة أصول' } },
  { id: 'asset:edit', label: { en: 'Edit assets', ar: 'تعديل الأصول' } },
  { id: 'asset:deactivate', label: { en: 'Deactivate assets', ar: 'إيقاف تفعيل الأصول' } },
  { id: 'custody:assign', label: { en: 'Assign custody', ar: 'تسليم العهدة' } },
  { id: 'custody:acknowledge', label: { en: 'Acknowledge receipt', ar: 'تأكيد الاستلام' } },
  { id: 'custody:return', label: { en: 'Return custody', ar: 'إرجاع العهدة' } },
  { id: 'inventory:create', label: { en: 'Add catalog items', ar: 'إضافة أصناف مخزنية' } },
  {
    id: 'inventory:move',
    label: { en: 'Stock receipts / issues / transfers', ar: 'حركات استلام وصرف ونقل' },
  },
  { id: 'inventory:adjust', label: { en: 'Stock adjustments', ar: 'تسوية المخزون' } },
  { id: 'audit:create', label: { en: 'Start physical audits', ar: 'إنشاء جلسات جرد' } },
  { id: 'audit:count', label: { en: 'Scan & record counts', ar: 'مسح وتسجيل الجرد' } },
  { id: 'audit:approve', label: { en: 'Approve reconciliations', ar: 'اعتماد تقارير التسوية' } },
  {
    id: 'admin:manage',
    label: { en: 'Manage departments & warehouses', ar: 'إدارة الأقسام والمستودعات' },
  },
  { id: 'export:csv', label: { en: 'Export CSV reports', ar: 'تصدير التقارير CSV' } },
  {
    id: 'maintenance:manage',
    label: { en: 'Manage maintenance orders', ar: 'إدارة أوامر الصيانة' },
  },
  { id: 'requisition:create', label: { en: 'Request supplies', ar: 'طلب مستلزمات' } },
  {
    id: 'requisition:approve',
    label: { en: 'Approve & fulfill requisitions', ar: 'اعتماد وصرف طلبات المستلزمات' },
  },
  {
    id: 'po:manage',
    label: { en: 'Manage purchase orders & receiving', ar: 'إدارة أوامر الشراء والاستلام' },
  },
  {
    id: 'enterprise:manage',
    label: { en: 'Manage enterprise dimensions & books', ar: 'إدارة أبعاد المنشأة والدفاتر' },
  },
];

export const ROLES: RoleDefinition[] = [
  {
    id: 'system_admin',
    label: { en: 'System Administrator', ar: 'مدير النظام' },
    description: {
      en: 'Full operational and administrative privileges across all modules.',
      ar: 'صلاحيات تشغيلية وإدارية كاملة على جميع الوحدات.',
    },
    sampleUser: { en: 'Tariq Al-Mansour', ar: 'طارق المنصور' },
    permissions: [
      'asset:create',
      'asset:edit',
      'asset:deactivate',
      'custody:assign',
      'custody:acknowledge',
      'custody:return',
      'inventory:create',
      'inventory:move',
      'inventory:adjust',
      'audit:create',
      'audit:count',
      'audit:approve',
      'admin:manage',
      'export:csv',
      'maintenance:manage',
      'requisition:create',
      'requisition:approve',
      'po:manage',
      'enterprise:manage',
    ],
  },
  {
    id: 'executive_readonly',
    label: { en: 'Hospital Management', ar: 'الإدارة العليا' },
    description: {
      en: 'Read-only executive oversight across dashboards, registers, and exports.',
      ar: 'صلاحية قراءة ومتابعة فقط على المؤشرات والسجلات والتقارير.',
    },
    sampleUser: { en: 'Dr. Khalid Al-Harbi', ar: 'د. خالد الحربي' },
    permissions: ['export:csv'],
  },
  {
    id: 'asset_manager',
    label: { en: 'Asset Manager', ar: 'مدير الأصول' },
    description: {
      en: 'Manages the asset registry, lifecycle status, labels, and custody handovers.',
      ar: 'إدارة سجل الأصول وحالتها وطباعة الملصقات وتسليم العهد.',
    },
    sampleUser: { en: 'Noura Al-Qahtani', ar: 'نورة القحطاني' },
    permissions: [
      'asset:create',
      'asset:edit',
      'asset:deactivate',
      'custody:assign',
      'custody:acknowledge',
      'custody:return',
      'maintenance:manage',
      'requisition:create',
      'enterprise:manage',
      'export:csv',
    ],
  },
  {
    id: 'warehouse_manager',
    label: { en: 'Warehouse Manager', ar: 'مدير المستودعات' },
    description: {
      en: 'Controls supplies catalogue, receipts, issues, transfers, and stock adjustments.',
      ar: 'إدارة كتالوج المستلزمات وحركات الاستلام والصرف والنقل والتسويات.',
    },
    sampleUser: { en: 'Faisal Al-Otaibi', ar: 'فيصل العتيبي' },
    permissions: [
      'inventory:create',
      'inventory:move',
      'inventory:adjust',
      'requisition:create',
      'requisition:approve',
      'po:manage',
      'export:csv',
    ],
  },
  {
    id: 'department_custodian',
    label: { en: 'Department Custodian', ar: 'أمين العهدة' },
    description: {
      en: 'Acknowledges assigned custody receipts and initiates asset returns.',
      ar: 'تأكيد استلام العهد المسندة وإجراءات إرجاع الأصول.',
    },
    sampleUser: { en: 'Sara Al-Zahrani', ar: 'سارة الزهراني' },
    permissions: ['custody:acknowledge', 'custody:return', 'requisition:create'],
  },
  {
    id: 'biomedical_staff',
    label: { en: 'Biomedical Staff', ar: 'الصيانة الطبية' },
    description: {
      en: 'Updates equipment condition, maintenance status, and handles stock issues for parts.',
      ar: 'تحديث حالة الأجهزة الطبية والصيانة وصرف قطع الغيار.',
    },
    sampleUser: { en: 'Eng. Omar Al-Ghamdi', ar: 'م. عمر الغامدي' },
    permissions: [
      'asset:edit',
      'custody:acknowledge',
      'inventory:move',
      'maintenance:manage',
      'requisition:create',
    ],
  },
  {
    id: 'auditor',
    label: { en: 'Auditor', ar: 'مدقق داخلي' },
    description: {
      en: 'Runs physical inventory audits, records discrepancies, and approves reconciliations.',
      ar: 'تنفيذ الجرد الميداني وتسجيل الفروقات واعتماد تقارير التسوية.',
    },
    sampleUser: { en: 'Maha Al-Sulaiman', ar: 'مها السليمان' },
    permissions: ['audit:create', 'audit:count', 'audit:approve', 'export:csv'],
  },
];

export function getRoleDefinition(role: UserRole): RoleDefinition {
  return ROLES.find((r) => r.id === role) ?? ROLES[0];
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return getRoleDefinition(role).permissions.includes(permission);
}
