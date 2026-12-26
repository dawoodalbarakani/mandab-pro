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
  | "export:csv";

export type AssetCategory = "medical" | "non_medical" | "it_equipment" | "furniture";
export type AssetCondition = "excellent" | "good" | "fair" | "poor";
export type AssetStatus = "active" | "in_maintenance" | "retired" | "deactivated";

export type CustodyStatus = "pending_ack" | "acknowledged" | "returned" | "overdue";

export type StockMovementType = "receipt" | "issue" | "return" | "transfer" | "adjustment";

export type AuditSessionStatus = "in_progress" | "pending_approval" | "approved" | "rejected";
export type AuditItemFinding = "matched" | "misplaced" | "damaged" | "missing" | "unregistered";

export interface LocalizedText {
  en: string;
  ar: string;
}

export interface Department {
  id: string;
  code: string;
  name: LocalizedText;
  building: LocalizedText;
  floor: string;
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
  building: LocalizedText;
  floor: string;
  room: string;
  custodianId: string | null;
  custodianName: LocalizedText | null;
  lastMaintenanceDate: string;
  notes?: string;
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

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: LocalizedText;
  actorRole: UserRole;
  action:
    | "asset.create"
    | "asset.update"
    | "asset.deactivate"
    | "custody.assign"
    | "custody.acknowledge"
    | "custody.return"
    | "inventory.create"
    | "inventory.receipt"
    | "inventory.issue"
    | "inventory.return"
    | "inventory.transfer"
    | "inventory.adjustment"
    | "audit.create"
    | "audit.scan"
    | "audit.submit"
    | "audit.approve"
    | "audit.reject"
    | "admin.department_add"
    | "admin.warehouse_add"
    | "system.reset";
  entityType: "asset" | "custody" | "supply" | "audit" | "department" | "warehouse" | "system";
  entityId: string;
  summary: LocalizedText;
}

export interface MandabState {
  departments: Department[];
  warehouses: Warehouse[];
  staff: StaffMember[];
  assets: Asset[];
  custodyRecords: CustodyRecord[];
  supplies: SupplyItem[];
  movements: StockMovement[];
  auditSessions: AuditSession[];
  auditLogs: AuditLogEntry[];
}

export type NavSection =
  | "dashboard"
  | "assets"
  | "custody"
  | "inventory"
  | "audit"
  | "admin";
