export type Language = "en" | "ar";

export type UserRole =
  | "system_admin"
  | "executive_readonly"
  | "asset_manager"
  | "warehouse_manager"
  | "department_custodian"
  | "biomedical_staff"
  | "auditor";

export type Permission =
  | "asset:create"
  | "asset:edit"
  | "asset:deactivate"
  | "custody:assign"
  | "custody:acknowledge"
  | "custody:return"
  | "inventory:move"
  | "inventory:adjust"
  | "inventory:create"
  | "audit:create"
  | "audit:count"
  | "audit:approve"
  | "admin:manage"
  | "export:csv"
  | "maintenance:manage"
  | "requisition:create"
  | "requisition:approve"
  | "po:manage"
  | "enterprise:manage";

export type AssetCategory = "medical" | "non_medical" | "it_equipment" | "furniture";
export type AssetCondition = "excellent" | "good" | "fair" | "poor";
export type AssetStatus = "active" | "in_maintenance" | "retired" | "deactivated";

export type CustodyStatus = "pending_ack" | "acknowledged" | "returned" | "overdue";

export type StockMovementType = "receipt" | "issue" | "return" | "transfer" | "adjustment";

export type AuditSessionStatus = "in_progress" | "pending_approval" | "approved" | "rejected";
export type AuditItemFinding = "matched" | "misplaced" | "damaged" | "missing" | "unregistered";
export type AnnualCampaignStatus = "in_progress" | "pending_approval" | "completed" | "archived";

export type MaintenanceType = "preventive" | "corrective" | "calibration";
export type MaintenanceStatus = "scheduled" | "in_progress" | "completed" | "overdue";
export type RequisitionStatus = "pending" | "approved" | "rejected" | "fulfilled";
export type RequisitionPriority = "routine" | "urgent" | "critical";

export interface LocalizedText {
  en: string;
  ar: string;
}

export type LocationType = "room" | "bay" | "zone" | "storage" | "office";

export interface Building {
  id: string;
  code: string;
  name: LocalizedText;
}

export interface Floor {
  id: string;
  buildingId: string;
  code: string;
  name: LocalizedText;
  sortOrder: number;
}

export interface FacilityLocation {
  id: string;
  code: string;
  buildingId: string;
  floorId: string;
  departmentId: string;
  name: LocalizedText;
  type: LocationType;
}

export interface LocationSupplyAllocation {
  id: string;
  locationId: string;
  itemId: string;
  quantity: number;
  parLevel: number;
  notes?: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  code: string;
  name: LocalizedText;
  building: LocalizedText;
  floor: string;
  buildingId?: string;
  floorId?: string;
  roomCount: number;
  headName: LocalizedText;
}

export interface Warehouse {
  id: string;
  code: string;
  name: LocalizedText;
  building: LocalizedText;
  type: "medical" | "consumables" | "surgical" | "pharmacy";
  managerName: LocalizedText;
}

export interface StaffMember {
  id: string;
  name: LocalizedText;
  employeeCode: string;
  departmentId: string;
  role: UserRole;
  title: LocalizedText;
}

export interface UserAccount {
  id: string;
  username: string;
  displayName: LocalizedText;
  role: UserRole;
  departmentId: string | null;
  active: boolean;
  createdAt: string;
}

export interface AssetDocument {
  id: string;
  assetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: LocalizedText;
  uploadedAt: string;
}

export interface MaintenanceOrder {
  id: string;
  assetId: string;
  type: MaintenanceType;
  title: LocalizedText;
  scheduledDate: string;
  completedDate?: string;
  status: MaintenanceStatus;
  technician: LocalizedText;
  cost: number;
  notes?: string;
  createdAt: string;
}

export interface MaintenancePartUsage {
  id: string;
  orderId: string;
  itemId: string;
  warehouseId: string;
  quantity: number;
  unitCost: number;
  deductedMovementId: string;
  addedBy: LocalizedText;
  createdAt: string;
}

export interface SupplyLot {
  id: string;
  itemId: string;
  warehouseId: string;
  batchNumber: string;
  expiryDate?: string;
  quantity: number;
  receivedAt: string;
  quarantined?: boolean;
  quarantineReason?: string;
}

export type PurchaseOrderStatus = "draft" | "ordered" | "received" | "cancelled";

export interface PurchaseOrder {
  id: string;
  supplierName: LocalizedText;
  warehouseId: string;
  itemId: string;
  quantity: number;
  unitCost: number;
  status: PurchaseOrderStatus;
  requisitionId?: string;
  expectedDate?: string;
  receivedDate?: string;
  batchNumber?: string;
  expiryDate?: string;
  createdBy: LocalizedText;
  receivedBy?: LocalizedText;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Requisition {
  id: string;
  departmentId: string;
  locationId?: string;
  itemId: string;
  warehouseId: string;
  quantity: number;
  priority: RequisitionPriority;
  status: RequisitionStatus;
  requestedBy: LocalizedText;
  requesterRole?: UserRole;
  requesterTitle?: LocalizedText;
  reviewedBy?: LocalizedText;
  reason?: string;
  reviewNote?: string;
  deductedMovementId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KitComponent {
  id: string;
  name: LocalizedText;
  serialNumber?: string;
  model?: string;
  category?: string;
}

export interface Asset {
  id: string; // e.g., MND-AST-1001
  category: AssetCategory;
  name: LocalizedText;
  description: LocalizedText;
  manufacturer: string;
  model: string;
  serialNumber: string;
  acquisitionDate: string; // ISO YYYY-MM-DD
  acquisitionCost: number;
  warrantyUntil: string;
  condition: AssetCondition;
  status: AssetStatus;
  departmentId: string;
  locationId?: string;
  building: LocalizedText;
  floor: string;
  room: string;
  custodianId: string | null;
  custodianName: LocalizedText | null;
  lastMaintenanceDate: string;
  notes?: string;

  // Shelf-inspired tracking:
  lastSeenAt?: string;
  lastSeenLocation?: LocalizedText;
  lastSeenBy?: LocalizedText;
  isKit?: boolean;
  kitComponents?: KitComponent[];
  parentKitId?: string;
}

export type ReceiptSignoffRole = "doctor" | "technician" | "officer";

export interface CustodyReceiptChecklist {
  visualOk: boolean;
  functionalOk: boolean;
  accessoriesOk: boolean;
}

export interface CustodyRecord {
  id: string;
  assetId: string;
  assigneeType: "employee" | "department";
  assigneeId: string;
  assigneeName: LocalizedText;
  departmentId: string;
  handedOverBy: LocalizedText;
  handoverDate: string; // ISO
  dueAckDate: string; // ISO
  acknowledgedDate?: string;
  returnDate?: string;
  status: CustodyStatus;
  conditionAtHandover: AssetCondition;
  conditionAtReturn?: AssetCondition;
  notes?: string;
  recipientSignature?: string;
  signoffRole?: ReceiptSignoffRole;
  signoffName?: string;
  signoffBadge?: string;
  signoffSignature?: string;
  signedAt?: string;
  inspectionChecklist?: CustodyReceiptChecklist;
}

export interface SupplyItem {
  id: string; // e.g., MND-SKU-2001
  sku: string;
  name: LocalizedText;
  category: "consumables" | "surgical" | "diagnostic" | "ppe" | "biomedical_parts";
  unit: LocalizedText;
  minStock: number;
  batchNumber: string;
  expiryDate?: string; // ISO YYYY-MM-DD
  stockByWarehouse: Record<string, number>;
  unitCost: number;
}

export interface StockMovement {
  id: string;
  itemId: string;
  type: StockMovementType;
  quantity: number; // positive magnitude; adjustment stores delta sign in delta
  delta?: number;
  fromWarehouseId?: string;
  toWarehouseId?: string;
  departmentId?: string;
  reference: string;
  performedBy: LocalizedText;
  performedRole: UserRole;
  timestamp: string; // ISO
  notes?: string;
}

export interface AuditItemResult {
  id: string;
  code: string; // asset or sku id
  entityType: "asset" | "supply" | "unknown";
  name: LocalizedText;
  expectedLocation: LocalizedText;
  actualLocation: LocalizedText;
  finding: AuditItemFinding;
  expectedQty?: number;
  countedQty?: number;
  countedBy: LocalizedText;
  timestamp: string;
  notes?: string;
}

export interface AuditSession {
  id: string;
  title: LocalizedText;
  scopeType: "department" | "warehouse";
  scopeId: string;
  scopeName: LocalizedText;
  status: AuditSessionStatus;
  startedBy: LocalizedText;
  startedAt: string;
  submittedAt?: string;
  approvedBy?: LocalizedText;
  approvedAt?: string;
  approvalNote?: string;
  items: AuditItemResult[];
}

export interface AnnualCountEntry {
  id: string;
  campaignId: string;
  code: string;
  entityType: "asset" | "supply" | "unknown";
  name: LocalizedText;
  buildingId?: string;
  floorId?: string;
  departmentId?: string;
  locationId?: string;
  expectedLocation: LocalizedText;
  actualLocation: LocalizedText;
  finding: AuditItemFinding;
  expectedQty?: number;
  countedQty?: number;
  countedBy: LocalizedText;
  timestamp: string;
  notes?: string;
}

export interface AnnualCampaign {
  id: string;
  fiscalYear: number;
  sequenceNumber: number;
  title: LocalizedText;
  includeAssets: boolean;
  includeSupplies: boolean;
  status: AnnualCampaignStatus;
  startedBy: LocalizedText;
  startedAt: string;
  completedAt?: string;
  notes?: string;
  entries: AnnualCountEntry[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: LocalizedText;
  actorRole: UserRole;
  action:
    | "asset.create"
    | "asset.update"
    | "asset.delete"
    | "asset.deactivate"
    | "asset.import"
    | "asset.doc_upload"
    | "asset.doc_delete"
    | "maintenance.create"
    | "maintenance.update"
    | "maintenance.part_consume"
    | "custody.assign"
    | "custody.acknowledge"
    | "custody.return"
    | "custody.sign_receipt"
    | "inventory.create"
    | "inventory.update"
    | "inventory.delete"
    | "inventory.receipt"
    | "inventory.issue"
    | "inventory.return"
    | "inventory.transfer"
    | "inventory.adjustment"
    | "inventory.lot_add"
    | "inventory.lot_quarantine"
    | "po.create"
    | "po.update"
    | "po.receive"
    | "requisition.create"
    | "requisition.approve"
    | "requisition.reject"
    | "requisition.fulfill"
    | "audit.create"
    | "audit.update"
    | "audit.delete"
    | "audit.scan"
    | "audit.remove"
    | "audit.submit"
    | "audit.approve"
    | "audit.reject"
    | "annual.create"
    | "annual.record"
    | "annual.remove"
    | "annual.complete"
    | "annual.reopen"
    | "admin.building_add"
    | "admin.floor_add"
    | "admin.department_add"
    | "admin.location_add"
    | "admin.room_assign_assets"
    | "admin.room_assign_supply"
    | "admin.room_remove_supply"
    | "admin.warehouse_add"
    | "admin.user_create"
    | "admin.user_toggle"
    | "enterprise.org_update"
    | "enterprise.branch_create"
    | "enterprise.branch_update"
    | "enterprise.branch_delete"
    | "enterprise.cost_center_create"
    | "enterprise.cost_center_update"
    | "enterprise.cost_center_delete"
    | "enterprise.exchange_rate_add"
    | "enterprise.exchange_rate_update"
    | "enterprise.exchange_rate_delete"
    | "enterprise.category_create"
    | "enterprise.category_update"
    | "enterprise.category_delete"
    | "enterprise.person_create"
    | "enterprise.person_update"
    | "enterprise.person_delete"
    | "enterprise.company_create"
    | "enterprise.company_update"
    | "enterprise.company_delete"
    | "enterprise.depreciation_run"
    | "enterprise.journal_entry_create"
    | "enterprise.journal_entry_reverse"
    | "enterprise.period_close"
    | "enterprise.period_reopen"
    | "settings.update"
    | "asset.link_tag"
    | "asset.quick_onboard"
    | "asset.report_issue"
    | "asset.scan_ping"
    | "system.reset";
  entityType:
    | "asset"
    | "custody"
    | "supply"
    | "audit"
    | "building"
    | "floor"
    | "department"
    | "location"
    | "warehouse"
    | "maintenance"
    | "requisition"
    | "purchase_order"
    | "user"
    | "enterprise"
    | "system";
  entityId: string;
  summary: LocalizedText;
}

export interface Organization {
  id: string;
  code: string;
  legalName: LocalizedText;
  registrationRef: string;
  taxNumber: string;
  functionalCurrencyCode: string;
  fiscalYearStart: string;
  countryCode: string;
  city: LocalizedText;
  timezone: string;
  status: "active" | "suspended";
  createdAt: string;
}

export interface Branch {
  id: string;
  organizationId: string;
  branchCode: string;
  name: LocalizedText;
  countryCode: string;
  cityId?: string;
  address: LocalizedText;
  isHeadquarters: boolean;
  status: "active" | "inactive";
  createdAt: string;
}

export interface Country {
  code: string;
  name: LocalizedText;
  phoneCode: string;
  currencyCode: string;
}

export interface City {
  id: string;
  countryCode: string;
  code: string;
  name: LocalizedText;
}

export interface Currency {
  code: string;
  name: LocalizedText;
  symbol: LocalizedText;
  minorUnit: number;
  isFunctional: boolean;
  active: boolean;
}

export interface ExchangeRate {
  id: string;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  rateDate: string;
  source: string;
  approvalStatus: "approved" | "pending" | "rejected";
}

export interface LanguageEntity {
  code: string;
  name: LocalizedText;
  direction: "rtl" | "ltr";
  isDefault: boolean;
}

export interface TimezoneEntity {
  code: string;
  name: LocalizedText;
  offsetStr: string;
}

export interface AssetCategoryEntity {
  id: string;
  code: string;
  name: LocalizedText;
  parentId?: string | null;
  usefulLifeYears: number;
  depreciationMethod: "straight_line" | "declining_balance";
}

export interface AssetClassEntity {
  id: string;
  categoryId: string;
  code: string;
  name: LocalizedText;
  defaultUsefulLife: number;
}

export interface AssetConditionEntity {
  code: AssetCondition | "scrap";
  name: LocalizedText;
  isOperational: boolean;
}

export interface CostCenter {
  id: string;
  branchId: string;
  code: string;
  name: LocalizedText;
  managerName: string;
}

export interface Person {
  id: string;
  employeeCode: string;
  name: LocalizedText;
  email: string;
  phone: string;
  branchId: string;
  departmentId: string;
  title: LocalizedText;
  status: "active" | "inactive";
}

export interface CompanySupplier {
  id: string;
  code: string;
  name: LocalizedText;
  taxReference: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: LocalizedText;
  countryCode: string;
  status: "active" | "inactive";
}

export interface AccountingBook {
  id: string;
  code: "FINANCIAL" | "TAX";
  name: LocalizedText;
  framework: string;
  functionalCurrency: string;
  active: boolean;
}

export interface DepreciationPolicy {
  id: string;
  bookId: string;
  code: string;
  name: LocalizedText;
  method: "straight_line" | "declining_balance";
  usefulLifeYears: number;
  ratePercent: number;
  effectiveFrom: string;
}

export interface AssetBookSetting {
  id: string;
  assetId: string;
  bookId: string;
  depreciableBasis: number;
  residualValue: number;
  usefulLifeYears: number;
  accumulatedDepreciation: number;
  currentBookValue: number;
  startDate: string;
}

export interface DepreciationRun {
  id: string;
  bookId: string;
  periodCode: string;
  totalDepreciation: number;
  assetsCount: number;
  status: "draft" | "posted" | "reversed";
  runDate: string;
  journalEntryId?: string | null;
}

export interface DepreciationRunLine {
  id: string;
  runId: string;
  assetId: string;
  openingBookValue: number;
  depreciationAmount: number;
  accumulatedDepreciation: number;
  closingBookValue: number;
  methodApplied: string;
}

export interface Account {
  id: string;
  code: string;
  name: LocalizedText;
  type: "asset" | "liability" | "equity" | "revenue" | "expense";
  isActive: boolean;
}

export interface JournalEntry {
  id: string;
  bookId: string;
  entryNumber: string;
  accountingDate: string;
  description: LocalizedText;
  totalDebit: number;
  totalCredit: number;
  status: "posted" | "draft" | "reversed";
  createdAt: string;
  lines?: JournalLine[];
}

export interface JournalLine {
  id: string;
  entryId: string;
  accountId: string;
  debit: number;
  credit: number;
  currencyCode: string;
  functionalAmount: number;
  branchId?: string;
  assetId?: string;
}

export type DateFormatOption = "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";

export interface SystemSettings {
  id: "default";
  defaultLanguage: Language;
  defaultCurrency: string;
  fiscalYearStartMonth: number;
  dateFormat: DateFormatOption;
  assetTagPrefix: string;
  supplySkuPrefix: string;
  autoGenerateTags: boolean;
  warrantyAlertDays: number;
  expiryAlertDays: number;
  lowStockThresholdPercent: number;
  enforceFefoIssue: boolean;
  requirePoApprovalAbove: number;
  requireCustodyChecklist: boolean;
  custodyAckSlaDays: number;
  allowUnregisteredAuditTags: boolean;
  continuousBarcodeScanDefault: boolean;
  annualFiscalYear: number;
  sessionTimeoutMinutes: number;
  auditLogRetentionDays: number;
  updatedAt: string;
}

export interface MandabState {
  buildings: Building[];
  floors: Floor[];
  departments: Department[];
  locations: FacilityLocation[];
  locationSupplies: LocationSupplyAllocation[];
  warehouses: Warehouse[];
  staff: StaffMember[];
  users: UserAccount[];
  assets: Asset[];
  assetDocuments: AssetDocument[];
  maintenanceOrders: MaintenanceOrder[];
  maintenanceParts: MaintenancePartUsage[];
  custodyRecords: CustodyRecord[];
  supplies: SupplyItem[];
  supplyLots: SupplyLot[];
  requisitions: Requisition[];
  purchaseOrders: PurchaseOrder[];
  movements: StockMovement[];
  auditSessions: AuditSession[];
  annualCampaigns: AnnualCampaign[];
  auditLogs: AuditLogEntry[];
  systemSettings: SystemSettings;

  // EFAM Enterprise Dimensions
  organization?: Organization;
  branches: Branch[];
  currencies: Currency[];
  exchangeRates: ExchangeRate[];
  countries: Country[];
  cities: City[];
  languages: LanguageEntity[];
  timezones: TimezoneEntity[];
  assetCategories: AssetCategoryEntity[];
  assetClasses: AssetClassEntity[];
  conditions: AssetConditionEntity[];
  costCenters: CostCenter[];
  people: Person[];
  companies: CompanySupplier[];
  accountingBooks: AccountingBook[];
  depreciationPolicies: DepreciationPolicy[];
  assetBookSettings: AssetBookSetting[];
  depreciationRuns: DepreciationRun[];
  chartOfAccounts: Account[];
  journalEntries: JournalEntry[];
}

export type NavSection =
  | "dashboard"
  | "assets"
  | "custody"
  | "inventory"
  | "annual_audit"
  | "audit"
  | "admin"
  | "enterprise"
  | "settings";
