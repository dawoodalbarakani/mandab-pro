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
  | "po:manage";

export type AssetCategory = "medical" | "non_medical" | "it_equipment" | "furniture";
export type AssetCondition = "excellent" | "good" | "fair" | "poor";
export type AssetStatus = "active" | "in_maintenance" | "retired" | "deactivated";

export type CustodyStatus = "pending_ack" | "acknowledged" | "returned" | "overdue";

export type StockMovementType = "receipt" | "issue" | "return" | "transfer" | "adjustment";

export type AuditSessionStatus = "in_progress" | "pending_approval" | "approved" | "rejected";
export type AuditItemFinding = "matched" | "misplaced" | "damaged" | "missing" | "unregistered";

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

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: LocalizedText;
  actorRole: UserRole;
  action:
    | "asset.create"
    | "asset.update"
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
    | "audit.scan"
    | "audit.remove"
    | "audit.submit"
    | "audit.approve"
    | "audit.reject"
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
    | "system";
  entityId: string;
  summary: LocalizedText;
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
  auditLogs: AuditLogEntry[];
}

export type NavSection =
  | "dashboard"
  | "assets"
  | "custody"
  | "inventory"
  | "audit"
  | "admin";
