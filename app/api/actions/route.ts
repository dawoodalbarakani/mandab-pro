import { NextRequest, NextResponse } from "next/server";
import { resolveRequestActor } from "@/lib/auth";
import { getDb, insertAuditLog, readFullState, resetSqliteToSeed, runTransaction } from "@/lib/sqlite";
import { scopeStateForActor } from "@/lib/state-scope";
import { getRoleDefinition, hasPermission } from "@/lib/rbac";
import {
  AssetCategory,
  AssetCondition,
  AuditItemFinding,
  DateFormatOption,
  Language,
  LocationType,
  MaintenanceStatus,
  MaintenanceType,
  Permission,
  PurchaseOrderStatus,
  ReceiptSignoffRole,
  RequisitionPriority,
  StockMovementType,
  SupplyItem,
  UserRole,
  Warehouse,
} from "@/lib/types";
import { generateId } from "@/lib/utils";
import { calculateMonthlyDepreciation } from "@mandab/domain";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES = new Set<string>(["medical", "non_medical", "it_equipment", "furniture"]);
const VALID_CONDITIONS = new Set<string>(["excellent", "good", "fair", "poor"]);
const VALID_SUPPLY_CATS = new Set<string>([
  "consumables",
  "surgical",
  "diagnostic",
  "ppe",
  "biomedical_parts",
]);
const VALID_MOVE_TYPES = new Set<string>(["receipt", "issue", "return", "transfer", "adjustment"]);
const VALID_FINDINGS = new Set<string>(["matched", "misplaced", "damaged", "missing", "unregistered"]);
const VALID_WH_TYPES = new Set<string>(["medical", "consumables", "surgical", "pharmacy"]);
const VALID_MAINT_TYPES = new Set<string>(["preventive", "corrective", "calibration"]);
const VALID_MAINT_STATUSES = new Set<string>(["scheduled", "in_progress", "completed", "overdue"]);
const VALID_LOC_TYPES = new Set<string>(["room", "bay", "zone", "storage", "office"]);
const VALID_SIGNOFF_ROLES = new Set<string>(["doctor", "technician", "officer"]);
const VALID_REQ_PRIORITIES = new Set<string>(["routine", "urgent", "critical"]);
const VALID_DATE_FORMATS = new Set<DateFormatOption>(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"]);

function validatePngDataUrl(raw: string, fieldName: string): string | null {
  if (!raw) return null;
  if (!raw.startsWith("data:image/png;base64,") || raw.length > 180000) {
    throw new ApiError(400, `Invalid signature image format for ${fieldName}.`);
  }
  return raw;
}

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function asObj(val: unknown): Record<string, unknown> {
  if (!val || typeof val !== "object" || Array.isArray(val)) {
    throw new ApiError(400, "Invalid request payload.");
  }
  return val as Record<string, unknown>;
}

function reqStr(obj: Record<string, unknown>, key: string, maxLen = 500): string {
  const v = obj[key];
  if (typeof v !== "string" || !v.trim()) {
    throw new ApiError(400, `Missing required field: ${key}`);
  }
  return v.trim().slice(0, maxLen);
}

function optStr(obj: Record<string, unknown>, key: string, maxLen = 500): string {
  const v = obj[key];
  return typeof v === "string" ? v.trim().slice(0, maxLen) : "";
}

function reqNum(obj: Record<string, unknown>, key: string): number {
  const v = Number(obj[key]);
  if (!Number.isFinite(v)) {
    throw new ApiError(400, `Invalid number: ${key}`);
  }
  return v;
}

function assertPerm(role: UserRole, perm: Permission): void {
  if (!hasPermission(role, perm)) {
    throw new ApiError(403, "Your current role does not have permission for this action.");
  }
}

function assertAccountingPeriodOpen(db: ReturnType<typeof getDb>, bookId: string, accountingDate: string): void {
  const periodCode = accountingDate.slice(0, 7);
  const control = db.prepare("SELECT status FROM accounting_period_controls WHERE book_id = ? AND period_code = ?").get(bookId, periodCode) as { status: string } | undefined;
  if (control?.status === "closed") throw new ApiError(409, "Accounting period " + periodCode + " is closed for book " + bookId + "; posting is blocked.");
}
function assertActorDepartmentScope(
  actorUserId: string | null,
  role: UserRole,
  actorDepartmentId: string | null,
  targetDepartmentId: string | null | undefined,
  message: string
): void {
  if (
    actorUserId &&
    (role === "department_custodian" || role === "biomedical_staff") &&
    (!actorDepartmentId || !targetDepartmentId || actorDepartmentId !== targetDepartmentId)
  ) {
    throw new ApiError(403, message);
  }
}

interface DeductedBatch {
  batchNumber: string;
  expiryDate: string | null;
  taken: number;
}

function assertWarehouseLotBalance(
  db: ReturnType<typeof getDb>,
  itemId: string,
  warehouseId: string
): void {
  const stockRow = db
    .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
    .get(itemId, warehouseId) as { quantity: number } | undefined;
  const lotRow = db
    .prepare("SELECT COALESCE(SUM(quantity), 0) AS quantity FROM supply_lots WHERE item_id = ? AND warehouse_id = ?")
    .get(itemId, warehouseId) as { quantity: number };
  const warehouseQty = Number(stockRow?.quantity ?? 0);
  const lotQty = Number(lotRow.quantity);
  if (warehouseQty !== lotQty) {
    throw new ApiError(
      409,
      `Lot reconciliation required for item ${itemId} in warehouse ${warehouseId}: warehouse balance is ${warehouseQty}, but lot balance is ${lotQty}.`
    );
  }
}

function deductStockWithFefo(
  db: ReturnType<typeof getDb>,
  itemId: string,
  whId: string,
  qty: number,
  explicitLotId?: string | null
): { avail: number; deductedBatches: DeductedBatch[] } {
  if (!Number.isSafeInteger(qty) || qty <= 0) {
    throw new ApiError(400, "Stock deduction quantity must be a positive whole number.");
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const stockRow = db
    .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
    .get(itemId, whId) as { quantity: number } | undefined;
  const avail = Number(stockRow?.quantity ?? 0);

  const lots = db
    .prepare(`
      SELECT id, batch_number, expiry_date, quantity, quarantined
      FROM supply_lots
      WHERE item_id = ? AND warehouse_id = ? AND quantity > 0
      ORDER BY CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END, expiry_date ASC, received_at ASC
    `)
    .all(itemId, whId) as {
    id: string;
    batch_number: string;
    expiry_date: string | null;
    quantity: number;
    quarantined: number;
  }[];

  const globalLotCount = db
    .prepare("SELECT COUNT(*) AS count FROM supply_lots WHERE item_id = ?")
    .get(itemId) as { count: number };
  const lotTracked = Number(globalLotCount.count) > 0;
  const totalLotQty = lots.reduce((sum, lot) => sum + Number(lot.quantity), 0);

  if (lotTracked && totalLotQty !== avail) {
    throw new ApiError(
      409,
      `Lot reconciliation required for item ${itemId} in warehouse ${whId}: warehouse balance is ${avail}, but lot balance is ${totalLotQty}. No stock was deducted.`
    );
  }

  const lockedQty = lots
    .filter((lot) => lot.quarantined === 1 || (lot.expiry_date !== null && lot.expiry_date <= todayStr))
    .reduce((sum, lot) => sum + Number(lot.quantity), 0);
  const activeLotQty = lots
    .filter((lot) => lot.quarantined !== 1 && (lot.expiry_date === null || lot.expiry_date > todayStr))
    .reduce((sum, lot) => sum + Number(lot.quantity), 0);
  const issuable = lotTracked ? Math.min(Math.max(0, avail - lockedQty), activeLotQty) : avail;

  if (issuable < qty) {
    if (lockedQty > 0 && avail >= qty) {
      throw new ApiError(
        409,
        `Only ${issuable} unquarantined, non-expired unit(s) available (${lockedQty} unit(s) locked due to expiry or quarantine).`
      );
    }
    throw new ApiError(
      409,
      `Insufficient issuable stock in the selected warehouse (${issuable} available, ${qty} requested).`
    );
  }

  const deductedBatches: DeductedBatch[] = [];
  let remaining = qty;

  if (explicitLotId) {
    const chosen = lots.find((lot) => lot.id === explicitLotId);
    if (!chosen) {
      throw new ApiError(404, "Selected lot was not found in this warehouse.");
    }
    if (chosen.quarantined === 1) {
      throw new ApiError(409, `Lot ${chosen.batch_number} is quarantined and cannot be issued.`);
    }
    if (chosen.expiry_date !== null && chosen.expiry_date <= todayStr) {
      throw new ApiError(409, `Lot ${chosen.batch_number} is expired (${chosen.expiry_date}) and locked from issuance.`);
    }
    if (Number(chosen.quantity) < qty) {
      throw new ApiError(409, `Lot ${chosen.batch_number} only has ${chosen.quantity} unit(s) available.`);
    }
    db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(Number(chosen.quantity) - qty, chosen.id);
    deductedBatches.push({
      batchNumber: chosen.batch_number,
      expiryDate: chosen.expiry_date,
      taken: qty,
    });
    remaining = 0;
  } else if (lotTracked) {
    for (const lot of lots) {
      if (remaining <= 0) break;
      if (lot.quarantined === 1) continue;
      if (lot.expiry_date !== null && lot.expiry_date <= todayStr) continue;
      const take = Math.min(Number(lot.quantity), remaining);
      if (take <= 0) continue;
      db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(Number(lot.quantity) - take, lot.id);
      deductedBatches.push({
        batchNumber: lot.batch_number,
        expiryDate: lot.expiry_date,
        taken: take,
      });
      remaining -= take;
    }
  } else {
    // Non-lot-tracked stock is deducted from the warehouse balance only.
    remaining = 0;
  }

  if (remaining !== 0) {
    throw new ApiError(
      409,
      `Lot deduction could not satisfy the full quantity (${remaining} unit(s) remain). No stock was deducted.`
    );
  }

  db.prepare(`
    INSERT INTO warehouse_stock (item_id, warehouse_id, quantity)
    VALUES (?, ?, ?)
    ON CONFLICT(item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity
  `).run(itemId, whId, avail - qty);

  return { avail, deductedBatches };
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const body = asObj(rawBody);
    const db = getDb();
    const resolved = resolveRequestActor(db, req, body.role);
    if (!resolved) {
      return NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in." },
        { status: 401 }
      );
    }
    const role = resolved.role;
    const actor = resolved.displayName;
    const actorUserId = resolved.userId;
    const actorDepartmentId = resolved.departmentId;
    const action = reqStr(body, "action", 64);
    const payload = asObj(body.payload ?? {});
    let extraResponse: Record<string, unknown> = {};

    switch (action) {
      case "asset.create": {
        assertPerm(role, "asset:create");
        const category = reqStr(payload, "category") as AssetCategory;
        const condition = reqStr(payload, "condition") as AssetCondition;
        if (!VALID_CATEGORIES.has(category)) throw new ApiError(400, "Invalid category.");
        if (!VALID_CONDITIONS.has(condition)) throw new ApiError(400, "Invalid condition.");

        const nameObj = asObj(payload.name);
        const descObj = asObj(payload.description ?? {});
        const bldObj = asObj(payload.building ?? {});
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const descEn = optStr(descObj, "en", 800);
        const descAr = optStr(descObj, "ar", 800) || descEn;
        let buildingEn = optStr(bldObj, "en", 120) || "Tower A";
        let buildingAr = optStr(bldObj, "ar", 120) || buildingEn;
        let floorStr = optStr(payload, "floor", 20) || "1";
        let roomStr = optStr(payload, "room", 60);
        const serialNumber = reqStr(payload, "serialNumber", 100);
        let departmentId = reqStr(payload, "departmentId", 80);
        const locationIdInput = optStr(payload, "locationId", 80) || null;
        const cost = Math.max(0, reqNum(payload, "acquisitionCost"));

        let resolvedLocationId: string | null = null;
        if (locationIdInput) {
          const locRow = db
            .prepare(`
              SELECT l.id, l.code, l.department_id,
                     b.name_en AS bld_en, b.name_ar AS bld_ar,
                     f.code AS flr_code
              FROM facility_locations l
              JOIN buildings b ON b.id = l.building_id
              JOIN floors f ON f.id = l.floor_id
              WHERE l.id = ?
            `)
            .get(locationIdInput) as
            | { id: string; code: string; department_id: string; bld_en: string; bld_ar: string; flr_code: string }
            | undefined;
          if (!locRow) throw new ApiError(400, "Selected location does not exist.");
          resolvedLocationId = locRow.id;
          departmentId = locRow.department_id;
          buildingEn = locRow.bld_en;
          buildingAr = locRow.bld_ar;
          floorStr = locRow.flr_code;
          if (!roomStr) roomStr = locRow.code;
        }
        if (!roomStr) throw new ApiError(400, "Missing required field: room");

        runTransaction(db, () => {
          const countRow = db.prepare("SELECT COUNT(*) as cnt FROM assets").get() as { cnt: number };
          let newId = `MND-AST-${1001 + countRow.cnt + Math.floor(Math.random() * 50)}`;
          while (db.prepare("SELECT 1 FROM assets WHERE id = ?").get(newId)) {
            newId = `MND-AST-${Math.floor(1100 + Math.random() * 8800)}`;
          }
          db.prepare(`
            INSERT INTO assets (
              id, category, name_en, name_ar, description_en, description_ar,
              manufacturer, model, serial_number, acquisition_date, acquisition_cost,
              warranty_until, condition, status, department_id, building_en, building_ar,
              floor, room, location_id, custodian_id, custodian_name_en, custodian_name_ar, last_maintenance_date, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)
          `).run(
            newId,
            category,
            nameEn,
            nameAr,
            descEn,
            descAr,
            optStr(payload, "manufacturer", 120) || "—",
            optStr(payload, "model", 120) || "—",
            serialNumber,
            optStr(payload, "acquisitionDate", 32) || new Date().toISOString().slice(0, 10),
            cost,
            optStr(payload, "warrantyUntil", 32) || new Date().toISOString().slice(0, 10),
            condition,
            departmentId,
            buildingEn,
            buildingAr,
            floorStr,
            roomStr,
            resolvedLocationId,
            optStr(payload, "lastMaintenanceDate", 32) || new Date().toISOString().slice(0, 10),
            optStr(payload, "notes", 600) || null
          );
          insertAuditLog(
            db,
            role,
            "asset.create",
            "asset",
            newId,
            `Registered asset ${newId} (${nameEn}).`,
            `تسجيل الأصل ${newId} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "asset.update": {
        assertPerm(role, "asset:edit");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM assets WHERE id = ?").get(id) as
          | Record<string, unknown>
          | undefined;
        if (!existing) throw new ApiError(404, "Asset not found.");
        assertActorDepartmentScope(
          actorUserId,
          role,
          actorDepartmentId,
          String(existing.department_id),
          "You can only edit assets in your assigned department."
        );
        const patch = asObj(payload.patch ?? {});
        const category = (optStr(patch, "category") || String(existing.category)) as AssetCategory;
        const condition = (optStr(patch, "condition") || String(existing.condition)) as AssetCondition;
        if (!VALID_CATEGORIES.has(category)) throw new ApiError(400, "Invalid category.");
        if (!VALID_CONDITIONS.has(condition)) throw new ApiError(400, "Invalid condition.");

        const nameObj = patch.name ? asObj(patch.name) : null;
        const descObj = patch.description ? asObj(patch.description) : null;
        const bldObj = patch.building ? asObj(patch.building) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const descEn = descObj ? optStr(descObj, "en", 800) : String(existing.description_en);
        const descAr = descObj ? optStr(descObj, "ar", 800) || descEn : String(existing.description_ar);
        let buildingEn = bldObj ? optStr(bldObj, "en", 120) || "Tower A" : String(existing.building_en);
        let buildingAr = bldObj ? optStr(bldObj, "ar", 120) || buildingEn : String(existing.building_ar);
        let deptId = optStr(patch, "departmentId", 80) || String(existing.department_id);
        let floorStr = optStr(patch, "floor", 20) || String(existing.floor);
        let roomStr = optStr(patch, "room", 60) || String(existing.room);
        let locationIdVal: string | null = (existing.location_id as string | null) ?? null;

        if ("locationId" in patch) {
          const nextLocId = optStr(patch, "locationId", 80);
          if (!nextLocId) {
            locationIdVal = null;
          } else {
            const locRow = db
              .prepare(`
                SELECT l.id, l.code, l.department_id,
                       b.name_en AS bld_en, b.name_ar AS bld_ar,
                       f.code AS flr_code
                FROM facility_locations l
                JOIN buildings b ON b.id = l.building_id
                JOIN floors f ON f.id = l.floor_id
                WHERE l.id = ?
              `)
              .get(nextLocId) as
              | { id: string; code: string; department_id: string; bld_en: string; bld_ar: string; flr_code: string }
              | undefined;
            if (!locRow) throw new ApiError(400, "Selected location does not exist.");
            locationIdVal = locRow.id;
            deptId = locRow.department_id;
            buildingEn = locRow.bld_en;
            buildingAr = locRow.bld_ar;
            floorStr = locRow.flr_code;
            if (!optStr(patch, "room", 60)) roomStr = locRow.code;
          }
        }

        assertActorDepartmentScope(
          actorUserId,
          role,
          actorDepartmentId,
          deptId,
          "You cannot move an asset outside your assigned department."
        );

        const cost =
          patch.acquisitionCost !== undefined
            ? reqNum(patch, "acquisitionCost")
            : Number(existing.acquisition_cost);
        if (!Number.isFinite(cost) || cost < 0 || cost > 1000000000000) {
          throw new ApiError(400, "Acquisition cost must be a finite non-negative amount within the supported limit.");
        }
        const acquisitionDate = optStr(patch, "acquisitionDate", 10) || String(existing.acquisition_date);
        const parsedAcquisitionDate = new Date(acquisitionDate);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(acquisitionDate) ||
          Number.isNaN(parsedAcquisitionDate.getTime()) ||
          parsedAcquisitionDate.toISOString().slice(0, 10) !== acquisitionDate
        ) {
          throw new ApiError(400, "Acquisition date must be a valid YYYY-MM-DD date.");
        }
        const accountingReferenceCount = db.prepare(`
          SELECT
            (SELECT COUNT(*) FROM asset_book_settings WHERE asset_id = ?) +
            (SELECT COUNT(*) FROM depreciation_run_lines WHERE asset_id = ?) +
            (SELECT COUNT(*) FROM journal_lines WHERE asset_id = ?) AS cnt
        `).get(id, id, id) as { cnt: number };
        if (
          Number(accountingReferenceCount.cnt) > 0 &&
          (
            category !== String(existing.category) ||
            cost !== Number(existing.acquisition_cost) ||
            acquisitionDate !== String(existing.acquisition_date)
          )
        ) {
          throw new ApiError(
            409,
            "Asset category, acquisition cost, and acquisition date are locked after accounting setup or posting. Use a controlled revaluation/reclassification process."
          );
        }

        runTransaction(db, () => {
          db.prepare(`
            UPDATE assets SET
              category = ?, name_en = ?, name_ar = ?, description_en = ?, description_ar = ?,
              manufacturer = ?, model = ?, serial_number = ?, acquisition_date = ?, acquisition_cost = ?,
              warranty_until = ?, condition = ?, department_id = ?, building_en = ?, building_ar = ?,
              floor = ?, room = ?, location_id = ?, notes = ?
            WHERE id = ?
          `).run(
            category,
            nameEn,
            nameAr,
            descEn,
            descAr,
            optStr(patch, "manufacturer", 120) || String(existing.manufacturer),
            optStr(patch, "model", 120) || String(existing.model),
            optStr(patch, "serialNumber", 100) || String(existing.serial_number),
            acquisitionDate,
            cost,
            optStr(patch, "warrantyUntil", 32) || String(existing.warranty_until),
            condition,
            deptId,
            buildingEn,
            buildingAr,
            floorStr,
            roomStr,
            locationIdVal,
            patch.notes !== undefined ? optStr(patch, "notes", 600) || null : (existing.notes as string | null),
            id
          );
          insertAuditLog(
            db,
            role,
            "asset.update",
            "asset",
            id,
            `Updated asset record ${id} (${nameEn}).`,
            `تحديث بيانات الأصل ${id} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "asset.toggleDeactivate": {
        assertPerm(role, "asset:deactivate");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT status FROM assets WHERE id = ?").get(id) as
            | { status: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Asset not found.");
          if (existing.status === "retired") throw new ApiError(409, "Retired assets cannot be reactivated or deactivated; use a controlled disposal/reversal workflow.");
          const nextStatus = existing.status === "deactivated" ? "active" : "deactivated";
          db.prepare("UPDATE assets SET status = ? WHERE id = ?").run(nextStatus, id);
          insertAuditLog(
            db,
            role,
            "asset.deactivate",
            "asset",
            id,
            nextStatus === "deactivated" ? `Deactivated asset ${id}.` : `Reactivated asset ${id}.`,
            nextStatus === "deactivated" ? `إيقاف تفعيل الأصل ${id}.` : `إعادة تفعيل الأصل ${id}.`,
            actor
          );
        });
        break;
      }

      case "custody.assign": {
        assertPerm(role, "custody:assign");
        const assetId = reqStr(payload, "assetId", 80);
        const assigneeType = reqStr(payload, "assigneeType", 32);
        const assigneeId = reqStr(payload, "assigneeId", 80);
        const dueAckDate = reqStr(payload, "dueAckDate", 40);
        const conditionAtHandover = reqStr(payload, "conditionAtHandover", 32) as AssetCondition;
        const notes = optStr(payload, "notes", 500) || null;
        if (assigneeType !== "employee" && assigneeType !== "department") {
          throw new ApiError(400, "Invalid assignee type.");
        }
        if (!VALID_CONDITIONS.has(conditionAtHandover)) {
          throw new ApiError(400, "Invalid condition.");
        }

        runTransaction(db, () => {
          const asset = db.prepare("SELECT id, department_id, status FROM assets WHERE id = ?").get(assetId) as
            | { id: string; department_id: string; status: string }
            | undefined;
          if (!asset) throw new ApiError(404, "Asset not found.");
          if (asset.status !== "active") throw new ApiError(409, "Only active assets can be assigned into custody.");
          const openCustody = db.prepare("SELECT id FROM custody_records WHERE asset_id = ? AND status IN ('pending_ack', 'acknowledged', 'overdue') LIMIT 1").get(assetId);
          if (openCustody) throw new ApiError(409, "This asset already has an open custody assignment; close it before reassignment.");

          let nameEn = "";
          let nameAr = "";
          let deptId = asset.department_id;
          if (assigneeType === "employee") {
            const stf = db.prepare("SELECT name_en, name_ar, department_id FROM staff WHERE id = ?").get(assigneeId) as
              | { name_en: string; name_ar: string; department_id: string }
              | undefined;
            if (!stf) throw new ApiError(404, "Employee not found.");
            nameEn = stf.name_en;
            nameAr = stf.name_ar;
            deptId = stf.department_id;
          } else {
            const dept = db.prepare("SELECT id, name_en, name_ar FROM departments WHERE id = ?").get(assigneeId) as
              | { id: string; name_en: string; name_ar: string }
              | undefined;
            if (!dept) throw new ApiError(404, "Department not found.");
            nameEn = dept.name_en;
            nameAr = dept.name_ar;
            deptId = dept.id;
          }

          const custodyId = generateId("CST");
          db.prepare(`
            INSERT INTO custody_records (
              id, asset_id, assignee_type, assignee_id, assignee_name_en, assignee_name_ar,
              department_id, handed_over_by_en, handed_over_by_ar, handover_date, due_ack_date,
              status, condition_at_handover, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_ack', ?, ?)
          `).run(
            custodyId,
            assetId,
            assigneeType,
            assigneeId,
            nameEn,
            nameAr,
            deptId,
            actor.en,
            actor.ar,
            new Date().toISOString(),
            new Date(dueAckDate).toISOString(),
            conditionAtHandover,
            notes
          );
          db.prepare(`
            UPDATE assets
            SET department_id = ?, condition = ?, custodian_id = ?, custodian_name_en = ?, custodian_name_ar = ?
            WHERE id = ?
          `).run(deptId, conditionAtHandover, assigneeId, nameEn, nameAr, assetId);
          insertAuditLog(
            db,
            role,
            "custody.assign",
            "custody",
            custodyId,
            `Assigned ${assetId} to ${nameEn}.`,
            `تسليم عهدة ${assetId} إلى ${nameAr}.`,
            actor
          );
        });
        break;
      }

      case "custody.acknowledge": {
        assertPerm(role, "custody:acknowledge");
        const custodyId = reqStr(payload, "custodyId", 80);
        runTransaction(db, () => {
          const rec = db.prepare("SELECT asset_id, department_id, status FROM custody_records WHERE id = ?").get(custodyId) as
            | { asset_id: string; department_id: string; status: string }
            | undefined;
          if (!rec) throw new ApiError(404, "Custody record not found.");
          if (
            actorUserId &&
            role !== "system_admin" &&
            role !== "asset_manager" &&
            (!actorDepartmentId || actorDepartmentId !== rec.department_id)
          ) {
            throw new ApiError(403, "You can only acknowledge custody records in your assigned department.");
          }
          if (rec.status !== "pending_ack" && rec.status !== "overdue") {
            throw new ApiError(409, "Only pending custody receipts can be acknowledged.");
          }
          const update = db.prepare(`
            UPDATE custody_records SET status = 'acknowledged', acknowledged_date = ? WHERE id = ? AND status IN ('pending_ack', 'overdue')
          `).run(new Date().toISOString(), custodyId);
          if (Number(update.changes) !== 1) throw new ApiError(409, "Custody record state changed; refresh and retry.");
          insertAuditLog(
            db,
            role,
            "custody.acknowledge",
            "custody",
            custodyId,
            `Acknowledged custody receipt ${custodyId} for ${rec.asset_id}.`,
            `تأكيد استلام العهدة ${custodyId} للأصل ${rec.asset_id}.`,
            actor
          );
        });
        break;
      }

      case "custody.return": {
        assertPerm(role, "custody:return");
        const custodyId = reqStr(payload, "custodyId", 80);
        const conditionAtReturn = reqStr(payload, "conditionAtReturn", 32) as AssetCondition;
        const returnNotes = optStr(payload, "notes", 400);
        if (!VALID_CONDITIONS.has(conditionAtReturn)) {
          throw new ApiError(400, "Invalid condition.");
        }
        runTransaction(db, () => {
          const rec = db.prepare("SELECT asset_id, notes, department_id, status FROM custody_records WHERE id = ?").get(custodyId) as
            | { asset_id: string; notes: string | null; department_id: string; status: string }
            | undefined;
          if (!rec) throw new ApiError(404, "Custody record not found.");
          if (
            actorUserId &&
            role !== "system_admin" &&
            role !== "asset_manager" &&
            (!actorDepartmentId || actorDepartmentId !== rec.department_id)
          ) {
            throw new ApiError(403, "You can only return custody records in your assigned department.");
          }
          if (rec.status !== "acknowledged" && rec.status !== "pending_ack" && rec.status !== "overdue") {
            throw new ApiError(409, "This custody record has already been returned or closed.");
          }
          const mergedNotes = returnNotes
            ? `${rec.notes ? rec.notes + " | " : ""}${returnNotes}`
            : rec.notes;
          db.prepare(`
            UPDATE custody_records
            SET status = 'returned', return_date = ?, condition_at_return = ?, notes = ?
            WHERE id = ?
          `).run(new Date().toISOString(), conditionAtReturn, mergedNotes, custodyId);
          db.prepare(`
            UPDATE assets
            SET condition = ?, custodian_id = NULL, custodian_name_en = NULL, custodian_name_ar = NULL
            WHERE id = ?
          `).run(conditionAtReturn, rec.asset_id);
          insertAuditLog(
            db,
            role,
            "custody.return",
            "custody",
            custodyId,
            `Returned asset ${rec.asset_id} from custody (${custodyId}).`,
            `إرجاع الأصل ${rec.asset_id} من العهدة (${custodyId}).`,
            actor
          );
        });
        break;
      }

      case "custody.signReceipt": {
        if (
          !hasPermission(role, "custody:acknowledge") &&
          !hasPermission(role, "custody:assign") &&
          !hasPermission(role, "maintenance:manage")
        ) {
          throw new ApiError(403, "Your current role does not have permission to sign handover receipts.");
        }
        const custodyId = reqStr(payload, "custodyId", 80);
        const signoffRole = (optStr(payload, "signoffRole", 24) || "doctor") as ReceiptSignoffRole;
        if (!VALID_SIGNOFF_ROLES.has(signoffRole)) {
          throw new ApiError(400, "Invalid sign-off role.");
        }
        const signoffName = optStr(payload, "signoffName", 140) || actor.en;
        const signoffBadge = optStr(payload, "signoffBadge", 60) || null;
        const recipientSignature = validatePngDataUrl(
          optStr(payload, "recipientSignature", 180000),
          "recipientSignature"
        );
        const signoffSignature = validatePngDataUrl(
          optStr(payload, "signoffSignature", 180000),
          "signoffSignature"
        );
        const markAcknowledged = Boolean(payload.markAcknowledged);
        const rawChecklist = payload.inspectionChecklist ? asObj(payload.inspectionChecklist) : {};
        const checklistJson = JSON.stringify({
          visualOk: rawChecklist.visualOk !== false,
          functionalOk: rawChecklist.functionalOk !== false,
          accessoriesOk: rawChecklist.accessoriesOk !== false,
        });

        runTransaction(db, () => {
          const rec = db
            .prepare("SELECT id, asset_id, department_id, status FROM custody_records WHERE id = ?")
            .get(custodyId) as { id: string; asset_id: string; department_id: string; status: string } | undefined;
          if (!rec) throw new ApiError(404, "Custody record not found.");
          if (
            actorUserId &&
            role !== "system_admin" &&
            role !== "asset_manager" &&
            (!actorDepartmentId || actorDepartmentId !== rec.department_id)
          ) {
            throw new ApiError(403, "You can only sign custody receipts in your assigned department.");
          }
          if (rec.status === "returned") throw new ApiError(409, "Returned custody records cannot be edited.");
          const now = new Date().toISOString();

          db.prepare(`
            UPDATE custody_records
            SET
              recipient_signature = COALESCE(?, recipient_signature),
              signoff_role = ?,
              signoff_name = ?,
              signoff_badge = ?,
              signoff_signature = COALESCE(?, signoff_signature),
              signed_at = ?,
              checklist_json = ?
            WHERE id = ?
          `).run(
            recipientSignature,
            signoffRole,
            signoffName,
            signoffBadge,
            signoffSignature,
            now,
            checklistJson,
            custodyId
          );

          if (
            markAcknowledged &&
            (rec.status === "pending_ack" || rec.status === "overdue") &&
            hasPermission(role, "custody:acknowledge")
          ) {
            db.prepare(
              "UPDATE custody_records SET status = 'acknowledged', acknowledged_date = COALESCE(acknowledged_date, ?) WHERE id = ?"
            ).run(now, custodyId);
          }

          insertAuditLog(
            db,
            role,
            "custody.sign_receipt",
            "custody",
            custodyId,
            `Signed handover receipt ${custodyId} for ${rec.asset_id} (${signoffRole}: ${signoffName}).`,
            `توقيع محضر التسليم ${custodyId} للأصل ${rec.asset_id} (${signoffRole}: ${signoffName}).`,
            actor
          );
        });
        break;
      }

      case "supply.create": {
        assertPerm(role, "inventory:create");
        const sku = reqStr(payload, "sku", 80).toUpperCase();
        const category = reqStr(payload, "category", 40) as SupplyItem["category"];
        if (!VALID_SUPPLY_CATS.has(category)) throw new ApiError(400, "Invalid supply category.");
        const nameObj = asObj(payload.name);
        const unitObj = asObj(payload.unit);
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const unitEn = reqStr(unitObj, "en", 60);
        const unitAr = optStr(unitObj, "ar", 60) || unitEn;
        const minStock = Math.max(0, Math.floor(reqNum(payload, "minStock")));
        const unitCost = Math.max(0, reqNum(payload, "unitCost"));
        const batchNumber = optStr(payload, "batchNumber", 80) || "BT-NEW";
        const expiryDate = optStr(payload, "expiryDate", 32) || null;
        const initialWarehouseId = reqStr(payload, "initialWarehouseId", 80);
        const initialQty = Math.floor(reqNum(payload, "initialQty"));
        if (!Number.isSafeInteger(initialQty) || initialQty < 0 || initialQty > 500000) {
          throw new ApiError(400, "Initial stock must be between 0 and 500,000 units.");
        }
        if (initialQty > 0 && !db.prepare("SELECT 1 FROM warehouses WHERE id = ?").get(initialWarehouseId)) {
          throw new ApiError(404, "Initial warehouse not found.");
        }
        if (initialQty > 0 && expiryDate) {
          const parsedExpiry = new Date(expiryDate);
          const today = new Date().toISOString().slice(0, 10);
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
            Number.isNaN(parsedExpiry.getTime()) ||
            parsedExpiry.toISOString().slice(0, 10) !== expiryDate ||
            expiryDate <= today
          ) {
            throw new ApiError(400, "Initial lot expiry must be a valid future YYYY-MM-DD date.");
          }
        }

        runTransaction(db, () => {
          const exists = db.prepare("SELECT 1 FROM supply_items WHERE id = ? OR sku = ?").get(sku, sku);
          if (exists) throw new ApiError(409, "SKU already exists.");
          db.prepare(`
            INSERT INTO supply_items (id, sku, name_en, name_ar, category, unit_en, unit_ar, min_stock, batch_number, expiry_date, unit_cost)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            sku,
            sku,
            nameEn,
            nameAr,
            category,
            unitEn,
            unitAr,
            minStock,
            batchNumber,
            expiryDate,
            unitCost
          );
          if (initialQty > 0) {
            db.prepare("INSERT INTO warehouse_stock (item_id, warehouse_id, quantity) VALUES (?, ?, ?)").run(
              sku,
              initialWarehouseId,
              initialQty
            );
            db.prepare(`
              INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
              VALUES (?, ?, ?, ?, ?, ?, ?, 0)
            `).run(
              generateId("LOT"),
              sku,
              initialWarehouseId,
              batchNumber,
              expiryDate,
              initialQty,
              new Date().toISOString()
            );
            const openingMovementId = generateId("MOV");
            const openingTimestamp = new Date().toISOString();
            db.prepare(`
              INSERT INTO stock_movements (
                id, item_id, type, quantity, delta, from_warehouse_id, to_warehouse_id,
                department_id, reference, performed_by_en, performed_by_ar, performed_role, timestamp, notes
              ) VALUES (?, ?, 'receipt', ?, NULL, NULL, ?, NULL, ?, ?, ?, ?, ?, ?)
            `).run(
              openingMovementId,
              sku,
              initialQty,
              initialWarehouseId,
              `OPENING-BALANCE-${sku}`,
              actor.en,
              actor.ar,
              role,
              openingTimestamp,
              "Initial stock balance"
            );
          }
          insertAuditLog(
            db,
            role,
            "inventory.create",
            "supply",
            sku,
            `Added supply item ${sku} (${nameEn}).`,
            `إضافة صنف مخزني ${sku} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "inventory.move": {
        const type = reqStr(payload, "type", 32) as StockMovementType;
        if (!VALID_MOVE_TYPES.has(type)) throw new ApiError(400, "Invalid movement type.");
        assertPerm(role, type === "adjustment" ? "inventory:adjust" : "inventory:move");
        if (role === "biomedical_staff" && type !== "issue") {
          throw new ApiError(403, "Biomedical staff may issue parts to their assigned department but cannot receive, transfer, or adjust warehouse stock.");
        }

        const itemId = reqStr(payload, "itemId", 80);
        const quantity = Math.max(0, Math.floor(Number(payload.quantity ?? 0)));
        const delta = Math.floor(Number(payload.delta ?? 0));
        const fromWh = optStr(payload, "fromWarehouseId", 80) || null;
        const toWh = optStr(payload, "toWarehouseId", 80) || null;
        const deptId = optStr(payload, "departmentId", 80) || null;
        if (type === "issue" && role === "biomedical_staff") {
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            deptId,
            "You can only issue stock to your assigned department."
          );
        }
        const lotId = optStr(payload, "lotId", 80) || null;
        const movId = generateId("MOV");
        const reference = optStr(payload, "reference", 80) || movId;
        let notes = optStr(payload, "notes", 400) || null;

        runTransaction(db, () => {
          const item = db.prepare("SELECT id, name_en, name_ar FROM supply_items WHERE id = ?").get(itemId) as
            | { id: string; name_en: string; name_ar: string }
            | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");
          if (type !== "adjustment" && (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 500000)) {
            throw new ApiError(400, "Movement quantity must be between 1 and 500,000 whole units.");
          }
          if (type === "adjustment" && (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 500000)) {
            throw new ApiError(400, "Stock adjustment must be a non-zero whole number within 500,000 units.");
          }
          const lotCount = db.prepare("SELECT COUNT(*) AS count FROM supply_lots WHERE item_id = ?").get(itemId) as { count: number };
          const lotTracked = Number(lotCount.count) > 0;
          const todayStr = new Date().toISOString().slice(0, 10);

          const addToLot = (warehouseId: string, batchNumber: string, expiryDate: string | null, addQty: number) => {
            if (!batchNumber.trim()) throw new ApiError(400, "Batch number is required for lot-tracked stock.");
            if (expiryDate) {
              const parsedExpiry = new Date(expiryDate);
              if (
                !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
                Number.isNaN(parsedExpiry.getTime()) ||
                parsedExpiry.toISOString().slice(0, 10) !== expiryDate
              ) {
                throw new ApiError(400, "Expiry date must use a valid YYYY-MM-DD date.");
              }
              if (expiryDate <= todayStr) throw new ApiError(409, "Expired batches cannot be received into available stock.");
            }
            const matches = db.prepare(
              "SELECT id, expiry_date, quantity, quarantined FROM supply_lots WHERE item_id = ? AND warehouse_id = ? AND UPPER(batch_number) = UPPER(?)"
            ).all(itemId, warehouseId, batchNumber) as {
              id: string; expiry_date: string | null; quantity: number; quarantined: number;
            }[];
            if (matches.length > 1) {
              throw new ApiError(409, `Duplicate lot records exist for batch ${batchNumber}; reconcile the batch before receiving more stock.`);
            }
            const existingLot = matches[0];
            if (existingLot) {
              if (existingLot.quarantined === 1) {
                throw new ApiError(409, `Batch ${batchNumber} is quarantined and cannot receive available stock.`);
              }
              if (existingLot.expiry_date !== null && existingLot.expiry_date <= todayStr) {
                throw new ApiError(409, `Batch ${batchNumber} is expired and cannot receive available stock.`);
              }
              if (expiryDate && existingLot.expiry_date && expiryDate !== existingLot.expiry_date) {
                throw new ApiError(409, `Batch ${batchNumber} already has a different expiry date.`);
              }
              if (expiryDate && !existingLot.expiry_date) {
                db.prepare("UPDATE supply_lots SET quantity = ?, expiry_date = ? WHERE id = ?").run(
                  Number(existingLot.quantity) + addQty,
                  expiryDate,
                  existingLot.id
                );
              } else {
                db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(
                  Number(existingLot.quantity) + addQty,
                  existingLot.id
                );
              }
            } else {
              db.prepare(`
                INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
                VALUES (?, ?, ?, ?, ?, ?, ?, 0)
              `).run(generateId("LOT"), itemId, warehouseId, batchNumber, expiryDate, addQty, new Date().toISOString());
            }
          };

          const getStock = (whId: string): number => {
            const row = db
              .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
              .get(itemId, whId) as { quantity: number } | undefined;
            return row?.quantity ?? 0;
          };

          const setStock = (whId: string, qty: number) => {
            db.prepare(`
              INSERT INTO warehouse_stock (item_id, warehouse_id, quantity)
              VALUES (?, ?, ?)
              ON CONFLICT(item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity
            `).run(itemId, whId, qty);
          };

          if (type === "receipt" || type === "return") {
            if (!toWh || quantity <= 0) throw new ApiError(400, "Invalid warehouse or quantity.");
            const receiptBatch = optStr(payload, "batchNumber", 80);
            if (type === "receipt" && (lotTracked || Boolean(receiptBatch))) {
              assertWarehouseLotBalance(db, itemId, toWh);
              const batchNumber = reqStr(payload, "batchNumber", 80);
              const expiryDate = optStr(payload, "expiryDate", 32) || null;
              addToLot(toWh, batchNumber, expiryDate, quantity);
            } else if (lotTracked && type === "return") {
              assertWarehouseLotBalance(db, itemId, toWh);
              const returnLotId = reqStr(payload, "lotId", 80);
              const returnLot = db.prepare(
                "SELECT id, quantity FROM supply_lots WHERE id = ? AND item_id = ? AND warehouse_id = ?"
              ).get(returnLotId, itemId, toWh) as { id: string; quantity: number } | undefined;
              if (!returnLot) throw new ApiError(404, "The return lot was not found for this item and warehouse.");
              db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(
                Number(returnLot.quantity) + quantity,
                returnLot.id
              );
            }
            setStock(toWh, getStock(toWh) + quantity);
          } else if (type === "issue") {
            if (!fromWh || quantity <= 0) throw new ApiError(400, "Invalid warehouse or quantity.");
            const { deductedBatches } = deductStockWithFefo(db, itemId, fromWh, quantity, lotId);
            if (!notes && deductedBatches.length > 0) {
              notes = `FEFO lot(s): ${deductedBatches.map((b) => `${b.batchNumber} (-${b.taken})`).join(", ")}`;
            }
          } else if (type === "transfer") {
            if (!fromWh || !toWh || quantity <= 0) {
              throw new ApiError(400, "Invalid transfer warehouses or quantity.");
            }
            if (fromWh === toWh) {
              throw new ApiError(400, "Source and destination warehouses must be different.");
            }
            const { deductedBatches } = deductStockWithFefo(db, itemId, fromWh, quantity, lotId);
            if (lotTracked) assertWarehouseLotBalance(db, itemId, toWh);
            setStock(toWh, getStock(toWh) + quantity);
            const nowIso = new Date().toISOString();
            for (const b of deductedBatches) {
              const destLots = db
                .prepare("SELECT id, quantity, expiry_date, quarantined FROM supply_lots WHERE item_id = ? AND warehouse_id = ? AND UPPER(batch_number) = UPPER(?)")
                .all(itemId, toWh, b.batchNumber) as { id: string; quantity: number; expiry_date: string | null; quarantined: number }[];
              if (destLots.length > 1) {
                throw new ApiError(409, `Duplicate destination lot records exist for batch ${b.batchNumber}.`);
              }
              const destLot = destLots[0];
              if (destLot) {
                if (destLot.quarantined === 1 || destLot.expiry_date !== b.expiryDate) {
                  throw new ApiError(409, `Destination batch ${b.batchNumber} has incompatible quarantine or expiry metadata.`);
                }
                db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(Number(destLot.quantity) + b.taken, destLot.id);
              } else {
                db.prepare(`
                  INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 0)
                `).run(generateId("LOT"), itemId, toWh, b.batchNumber, b.expiryDate, b.taken, nowIso);
              }
            }
          } else if (type === "adjustment") {
            const targetWh = toWh || fromWh;
            if (!targetWh || delta === 0) throw new ApiError(400, "Invalid stock adjustment.");
            if (lotTracked && delta < 0) {
              deductStockWithFefo(db, itemId, targetWh, Math.abs(delta));
            } else if ((lotTracked || optStr(payload, "batchNumber", 80)) && delta > 0) {
              assertWarehouseLotBalance(db, itemId, targetWh);
              const batchNumber = reqStr(payload, "batchNumber", 80);
              const expiryDate = optStr(payload, "expiryDate", 32) || null;
              addToLot(targetWh, batchNumber, expiryDate, delta);
              setStock(targetWh, getStock(targetWh) + delta);
            } else {
              const updated = getStock(targetWh) + delta;
              if (updated < 0) throw new ApiError(409, "Stock quantity cannot become negative.");
              setStock(targetWh, updated);
            }
          }

          db.prepare(`
            INSERT INTO stock_movements (
              id, item_id, type, quantity, delta, from_warehouse_id, to_warehouse_id,
              department_id, reference, performed_by_en, performed_by_ar, performed_role, timestamp, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            movId,
            itemId,
            type,
            type === "adjustment" ? Math.abs(delta) : quantity,
            type === "adjustment" ? delta : null,
            fromWh,
            toWh,
            deptId,
            reference,
            actor.en,
            actor.ar,
            role,
            new Date().toISOString(),
            notes
          );

          const actionMap = {
            receipt: "inventory.receipt",
            issue: "inventory.issue",
            return: "inventory.return",
            transfer: "inventory.transfer",
            adjustment: "inventory.adjustment",
          } as const;
          const qtyText = type === "adjustment" ? `${delta > 0 ? "+" : ""}${delta}` : String(quantity);
          insertAuditLog(
            db,
            role,
            actionMap[type],
            "supply",
            itemId,
            `${type} (${qtyText}) for ${item.name_en} [${reference}].`,
            `حركة مخزنية (${type}: ${qtyText}) للصنف ${item.name_ar} [${reference}].`,
            actor
          );
        });
        break;
      }

      case "audit.create": {
        assertPerm(role, "audit:create");
        const titleObj = asObj(payload.title);
        const titleEn = reqStr(titleObj, "en", 160);
        const titleAr = optStr(titleObj, "ar", 160) || titleEn;
        const scopeType = reqStr(payload, "scopeType", 32);
        const scopeId = reqStr(payload, "scopeId", 80);
        if (scopeType !== "department" && scopeType !== "warehouse") {
          throw new ApiError(400, "Invalid audit scope type.");
        }
        runTransaction(db, () => {
          const scope = (
            scopeType === "department"
              ? db.prepare("SELECT name_en, name_ar FROM departments WHERE id = ?").get(scopeId)
              : db.prepare("SELECT name_en, name_ar FROM warehouses WHERE id = ?").get(scopeId)
          ) as { name_en: string; name_ar: string } | undefined;
          if (!scope) throw new ApiError(404, "Scope not found.");
          const countRow = db.prepare("SELECT COUNT(*) as cnt FROM audit_sessions").get() as { cnt: number };
          const year = new Date().getFullYear();
          let seq = countRow.cnt + 1;
          let id = `AUD-${year}-${String(seq).padStart(2, "0")}`;
          while (db.prepare("SELECT id FROM audit_sessions WHERE id = ?").get(id)) {
            seq += 1;
            id = `AUD-${year}-${String(seq).padStart(2, "0")}`;
          }
          db.prepare(`
            INSERT INTO audit_sessions (
              id, title_en, title_ar, scope_type, scope_id, scope_name_en, scope_name_ar,
              status, started_by_en, started_by_ar, started_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, ?, ?)
          `).run(
            id,
            titleEn,
            titleAr,
            scopeType,
            scopeId,
            scope.name_en,
            scope.name_ar,
            actor.en,
            actor.ar,
            new Date().toISOString()
          );
          insertAuditLog(
            db,
            role,
            "audit.create",
            "audit",
            id,
            `Started audit session ${id} (${titleEn}).`,
            `بدء جلسة جرد ${id} (${titleAr}).`,
            actor
          );
        });
        break;
      }

      case "audit.update": {
        assertPerm(role, "audit:create");
        const sessionId = reqStr(payload, "sessionId", 80);
        const titleObj = asObj(payload.title);
        const titleEn = reqStr(titleObj, "en", 160);
        const titleAr = optStr(titleObj, "ar", 160) || titleEn;
        const scopeType = optStr(payload, "scopeType", 32);
        const scopeId = optStr(payload, "scopeId", 80);

        runTransaction(db, () => {
          const existing = db
            .prepare("SELECT status, scope_type, scope_id, scope_name_en, scope_name_ar FROM audit_sessions WHERE id = ?")
            .get(sessionId) as
            | {
                status: string;
                scope_type: "department" | "warehouse";
                scope_id: string;
                scope_name_en: string;
                scope_name_ar: string;
              }
            | undefined;
          if (!existing) throw new ApiError(404, "Audit session not found.");
          if (existing.status !== "in_progress") {
            throw new ApiError(409, "Only in-progress audit sessions can be edited.");
          }

          let nextScopeType = existing.scope_type;
          let nextScopeId = existing.scope_id;
          let nextScopeNameEn = existing.scope_name_en;
          let nextScopeNameAr = existing.scope_name_ar;

          if (
            scopeType &&
            scopeId &&
            (scopeType !== existing.scope_type || scopeId !== existing.scope_id)
          ) {
            if (scopeType !== "department" && scopeType !== "warehouse") {
              throw new ApiError(400, "Invalid audit scope type.");
            }
            const itemCount = db
              .prepare("SELECT COUNT(*) as cnt FROM audit_items WHERE session_id = ?")
              .get(sessionId) as { cnt: number };
            if (itemCount.cnt > 0) {
              throw new ApiError(
                409,
                "Cannot change audit scope after items have been counted."
              );
            }
            const scope = (
              scopeType === "department"
                ? db.prepare("SELECT name_en, name_ar FROM departments WHERE id = ?").get(scopeId)
                : db.prepare("SELECT name_en, name_ar FROM warehouses WHERE id = ?").get(scopeId)
            ) as { name_en: string; name_ar: string } | undefined;
            if (!scope) throw new ApiError(404, "Scope not found.");
            nextScopeType = scopeType;
            nextScopeId = scopeId;
            nextScopeNameEn = scope.name_en;
            nextScopeNameAr = scope.name_ar;
          }

          db.prepare(`
            UPDATE audit_sessions
            SET title_en = ?, title_ar = ?, scope_type = ?, scope_id = ?, scope_name_en = ?, scope_name_ar = ?
            WHERE id = ?
          `).run(
            titleEn,
            titleAr,
            nextScopeType,
            nextScopeId,
            nextScopeNameEn,
            nextScopeNameAr,
            sessionId
          );

          insertAuditLog(
            db,
            role,
            "audit.update",
            "audit",
            sessionId,
            `Updated audit session ${sessionId} (${titleEn}).`,
            `تحديث بيانات جلسة الجرد ${sessionId} (${titleAr}).`,
            actor
          );
        });
        break;
      }

      case "audit.delete": {
        assertPerm(role, "audit:create");
        const sessionId = reqStr(payload, "sessionId", 80);
        runTransaction(db, () => {
          const existing = db
            .prepare("SELECT status, title_en, title_ar FROM audit_sessions WHERE id = ?")
            .get(sessionId) as { status: string; title_en: string; title_ar: string } | undefined;
          if (!existing) throw new ApiError(404, "Audit session not found.");
          if (existing.status === "approved") {
            throw new ApiError(409, "Approved audit sessions are locked and cannot be deleted.");
          }
          db.prepare("DELETE FROM audit_sessions WHERE id = ?").run(sessionId);
          insertAuditLog(
            db,
            role,
            "audit.delete",
            "audit",
            sessionId,
            `Deleted audit session ${sessionId} (${existing.title_en}).`,
            `حذف جلسة الجرد ${sessionId} (${existing.title_ar}).`,
            actor
          );
        });
        break;
      }

      case "audit.recordItem": {
        assertPerm(role, "audit:count");
        const sessionId = reqStr(payload, "sessionId", 80);
        const rawCode = reqStr(payload, "code", 80).toUpperCase();
        const rawFinding = reqStr(payload, "finding", 32) as AuditItemFinding;
        if (!VALID_FINDINGS.has(rawFinding)) throw new ApiError(400, "Invalid audit finding.");
        const actualLoc = optStr(payload, "actualLocation", 200);
        const notesInput = optStr(payload, "notes", 400);

        let countedQtyInput: number | null = null;
        if (payload.countedQty !== undefined && payload.countedQty !== null && payload.countedQty !== "") {
          const parsed = Math.floor(Number(payload.countedQty));
          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
            throw new ApiError(400, "Invalid counted quantity.");
          }
          countedQtyInput = parsed;
        }

        runTransaction(db, () => {
          const session = db
            .prepare(
              "SELECT status, scope_type, scope_id, scope_name_en, scope_name_ar FROM audit_sessions WHERE id = ?"
            )
            .get(sessionId) as
            | {
                status: string;
                scope_type: "department" | "warehouse";
                scope_id: string;
                scope_name_en: string;
                scope_name_ar: string;
              }
            | undefined;
          if (!session) throw new ApiError(404, "Audit session not found.");
          if (session.status !== "in_progress") {
            throw new ApiError(409, "Audit session is not open for counting.");
          }

          const asset = db
            .prepare(
              "SELECT id, name_en, name_ar, building_en, building_ar, floor, room FROM assets WHERE UPPER(id) = ? OR UPPER(serial_number) = ?"
            )
            .get(rawCode, rawCode) as
            | {
                id: string;
                name_en: string;
                name_ar: string;
                building_en: string;
                building_ar: string;
                floor: string;
                room: string;
              }
            | undefined;
          const supply = !asset
            ? (db
                .prepare("SELECT id, sku, name_en, name_ar FROM supply_items WHERE UPPER(sku) = ? OR UPPER(id) = ?")
                .get(rawCode, rawCode) as
                | { id: string; sku: string; name_en: string; name_ar: string }
                | undefined)
            : undefined;

          const canonicalCode = asset ? asset.id : supply ? supply.sku : rawCode;
          const entityType = asset ? "asset" : supply ? "supply" : "unknown";
          const nameEn = asset
            ? asset.name_en
            : supply
            ? supply.name_en
            : `Unregistered Tag (${canonicalCode})`;
          const nameAr = asset
            ? asset.name_ar
            : supply
            ? supply.name_ar
            : `وسم غير مسجل (${canonicalCode})`;
          const expEn = asset
            ? `${asset.building_en} · F${asset.floor} · ${asset.room}`
            : supply && session.scope_type === "warehouse"
            ? session.scope_name_en
            : supply
            ? "Assigned Warehouse"
            : "Not in Registry";
          const expAr = asset
            ? `${asset.building_ar} · ط${asset.floor} · ${asset.room}`
            : supply && session.scope_type === "warehouse"
            ? session.scope_name_ar
            : supply
            ? "المستودع المحدد"
            : "غير موجود بالسجل";

          let expectedQty: number | null = null;
          let countedQty: number | null = countedQtyInput;
          if (supply && session.scope_type === "warehouse") {
            const stockRow = db
              .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
              .get(supply.id, session.scope_id) as { quantity: number } | undefined;
            expectedQty = Number(stockRow?.quantity ?? 0);
            if (countedQty === null && rawFinding === "matched") {
              countedQty = expectedQty;
            } else if (countedQty === null && rawFinding === "missing") {
              countedQty = 0;
            }
          }

          const finding: AuditItemFinding = entityType === "unknown" ? "unregistered" : rawFinding;
          const varianceNote =
            expectedQty !== null && countedQty !== null && countedQty !== expectedQty
              ? `Variance ${countedQty - expectedQty > 0 ? "+" : ""}${countedQty - expectedQty} (${countedQty}/${expectedQty})`
              : null;
          const resolvedNotes = notesInput || varianceNote;
          const nowIso = new Date().toISOString();

          const existing = db
            .prepare("SELECT id FROM audit_items WHERE session_id = ? AND UPPER(code) = ?")
            .get(sessionId, canonicalCode.toUpperCase()) as { id: string } | undefined;

          if (existing) {
            db.prepare(`
              UPDATE audit_items
              SET entity_type = ?, name_en = ?, name_ar = ?,
                  expected_location_en = ?, expected_location_ar = ?,
                  actual_location_en = ?, actual_location_ar = ?,
                  finding = ?, expected_qty = ?, counted_qty = ?,
                  counted_by_en = ?, counted_by_ar = ?, timestamp = ?, notes = ?
              WHERE id = ? AND session_id = ?
            `).run(
              entityType,
              nameEn,
              nameAr,
              expEn,
              expAr,
              actualLoc || expEn,
              actualLoc || expAr,
              finding,
              expectedQty,
              countedQty,
              actor.en,
              actor.ar,
              nowIso,
              resolvedNotes,
              existing.id,
              sessionId
            );
          } else {
            db.prepare(`
              INSERT INTO audit_items (
                id, session_id, code, entity_type, name_en, name_ar, expected_location_en, expected_location_ar,
                actual_location_en, actual_location_ar, finding, expected_qty, counted_qty,
                counted_by_en, counted_by_ar, timestamp, notes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              generateId("AI"),
              sessionId,
              canonicalCode,
              entityType,
              nameEn,
              nameAr,
              expEn,
              expAr,
              actualLoc || expEn,
              actualLoc || expAr,
              finding,
              expectedQty,
              countedQty,
              actor.en,
              actor.ar,
              nowIso,
              resolvedNotes
            );
          }

          insertAuditLog(
            db,
            role,
            "audit.scan",
            "audit",
            sessionId,
            `Audited ${canonicalCode} in ${sessionId}: ${finding}${
              expectedQty !== null && countedQty !== null ? ` (${countedQty}/${expectedQty})` : ""
            }.`,
            `جرد الرمز ${canonicalCode} في ${sessionId}: ${finding}${
              expectedQty !== null && countedQty !== null ? ` (${countedQty}/${expectedQty})` : ""
            }.`,
            actor
          );
        });
        break;
      }

      case "audit.removeItem": {
        assertPerm(role, "audit:count");
        const sessionId = reqStr(payload, "sessionId", 80);
        const itemId = reqStr(payload, "itemId", 80);
        runTransaction(db, () => {
          const session = db
            .prepare("SELECT status FROM audit_sessions WHERE id = ?")
            .get(sessionId) as { status: string } | undefined;
          if (!session) throw new ApiError(404, "Audit session not found.");
          if (session.status !== "in_progress") {
            throw new ApiError(409, "Only in-progress audit sessions can be modified.");
          }
          const item = db
            .prepare("SELECT id, code FROM audit_items WHERE id = ? AND session_id = ?")
            .get(itemId, sessionId) as { id: string; code: string } | undefined;
          if (!item) throw new ApiError(404, "Audit item not found.");
          db.prepare("DELETE FROM audit_items WHERE id = ? AND session_id = ?").run(itemId, sessionId);
          insertAuditLog(
            db,
            role,
            "audit.remove",
            "audit",
            sessionId,
            `Removed audit entry ${item.code} from session ${sessionId}.`,
            `إزالة سجل جرد الرمز ${item.code} من الجلسة ${sessionId}.`,
            actor
          );
        });
        break;
      }

      case "audit.submit": {
        assertPerm(role, "audit:count");
        const sessionId = reqStr(payload, "sessionId", 80);
        runTransaction(db, () => {
          const session = db
            .prepare("SELECT status FROM audit_sessions WHERE id = ?")
            .get(sessionId) as { status: string } | undefined;
          if (!session) throw new ApiError(404, "Audit session not found.");
          if (session.status !== "in_progress") {
            throw new ApiError(409, "Only in-progress audit sessions can be submitted.");
          }
          const itemCount = db
            .prepare("SELECT COUNT(*) as cnt FROM audit_items WHERE session_id = ?")
            .get(sessionId) as { cnt: number };
          if (itemCount.cnt === 0) {
            throw new ApiError(400, "Count at least one item before submitting for approval.");
          }
          db.prepare("UPDATE audit_sessions SET status = 'pending_approval', submitted_at = ? WHERE id = ?").run(
            new Date().toISOString(),
            sessionId
          );
          insertAuditLog(
            db,
            role,
            "audit.submit",
            "audit",
            sessionId,
            `Submitted audit session ${sessionId} for approval.`,
            `رفع جلسة الجرد ${sessionId} للاعتماد.`,
            actor
          );
        });
        break;
      }

      case "audit.review": {
        assertPerm(role, "audit:approve");
        const sessionId = reqStr(payload, "sessionId", 80);
        const decision = reqStr(payload, "decision", 20);
        const note = optStr(payload, "note", 400) || null;
        if (decision !== "approved" && decision !== "rejected") {
          throw new ApiError(400, "Invalid review decision.");
        }
        const nextStatus = decision === "approved" ? "approved" : "in_progress";
        runTransaction(db, () => {
          const session = db
            .prepare("SELECT status FROM audit_sessions WHERE id = ?")
            .get(sessionId) as { status: string } | undefined;
          if (!session) throw new ApiError(404, "Audit session not found.");
          if (session.status !== "pending_approval") {
            throw new ApiError(409, "Only sessions pending approval can be reviewed.");
          }
          db.prepare(`
            UPDATE audit_sessions
            SET status = ?, approved_by_en = ?, approved_by_ar = ?, approved_at = ?, approval_note = ?
            WHERE id = ?
          `).run(nextStatus, actor.en, actor.ar, new Date().toISOString(), note, sessionId);
          insertAuditLog(
            db,
            role,
            decision === "approved" ? "audit.approve" : "audit.reject",
            "audit",
            sessionId,
            `${decision === "approved" ? "Approved" : "Rejected & reopened"} audit ${sessionId}.`,
            `${decision === "approved" ? "اعتماد" : "رفض وإعادة فتح"} جلسة الجرد ${sessionId}.`,
            actor
          );
        });
        break;
      }

      case "annual.create": {
        assertPerm(role, "audit:create");
        const parsedYear = Math.floor(Number(payload.fiscalYear ?? new Date().getFullYear()));
        if (!Number.isFinite(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
          throw new ApiError(400, "Invalid fiscal year.");
        }
        const includeAssets = payload.includeAssets !== false;
        const includeSupplies = payload.includeSupplies !== false;
        if (!includeAssets && !includeSupplies) {
          throw new ApiError(400, "Select at least assets or supplies for the annual campaign.");
        }
        const titleObj = payload.title ? asObj(payload.title) : null;
        const notes = optStr(payload, "notes", 400) || null;

        runTransaction(db, () => {
          const maxSeqRow = db
            .prepare("SELECT COALESCE(MAX(sequence_number), 0) as max_seq FROM annual_campaigns WHERE fiscal_year = ?")
            .get(parsedYear) as { max_seq: number };
          let seq = Number(maxSeqRow?.max_seq ?? 0) + 1;
          let id = `ANN-${parsedYear}-${String(seq).padStart(2, "0")}`;
          while (db.prepare("SELECT id FROM annual_campaigns WHERE id = ?").get(id)) {
            seq += 1;
            id = `ANN-${parsedYear}-${String(seq).padStart(2, "0")}`;
          }
          const titleEn =
            (titleObj ? optStr(titleObj, "en", 160) : "") ||
            `Annual Inventory ${parsedYear} — #${seq}`;
          const titleAr =
            (titleObj ? optStr(titleObj, "ar", 160) : "") ||
            `الجرد السنوي ${parsedYear} — رقم ${seq}`;

          db.prepare(`
            INSERT INTO annual_campaigns (
              id, fiscal_year, sequence_number, title_en, title_ar,
              include_assets, include_supplies, status, started_by_en, started_by_ar, started_at, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, ?, ?, ?)
          `).run(
            id,
            parsedYear,
            seq,
            titleEn,
            titleAr,
            includeAssets ? 1 : 0,
            includeSupplies ? 1 : 0,
            actor.en,
            actor.ar,
            new Date().toISOString(),
            notes
          );

          insertAuditLog(
            db,
            role,
            "annual.create",
            "audit",
            id,
            `Created annual inventory campaign ${id} (${titleEn}).`,
            `إنشاء حملة الجرد السنوي ${id} (${titleAr}).`,
            actor
          );
        });
        break;
      }

      case "annual.recordItem": {
        assertPerm(role, "audit:count");
        const campaignId = reqStr(payload, "campaignId", 80);
        const rawCode = reqStr(payload, "code", 80).toUpperCase();
        const rawFinding = reqStr(payload, "finding", 32) as AuditItemFinding;
        if (!VALID_FINDINGS.has(rawFinding)) throw new ApiError(400, "Invalid audit finding.");

        const actualLocEn = optStr(payload, "actualLocationEn", 200) || optStr(payload, "actualLocation", 200);
        const actualLocAr = optStr(payload, "actualLocationAr", 200) || actualLocEn;
        const scopeBuildingId = optStr(payload, "buildingId", 80) || null;
        const scopeFloorId = optStr(payload, "floorId", 80) || null;
        const scopeDepartmentId = optStr(payload, "departmentId", 80) || null;
        const scopeLocationId = optStr(payload, "locationId", 80) || null;
        const warehouseId = optStr(payload, "warehouseId", 80) || null;
        const notesInput = optStr(payload, "notes", 400);

        let countedQtyInput: number | null = null;
        if (payload.countedQty !== undefined && payload.countedQty !== null && payload.countedQty !== "") {
          const parsed = Math.floor(Number(payload.countedQty));
          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
            throw new ApiError(400, "Invalid counted quantity.");
          }
          countedQtyInput = parsed;
        }

        runTransaction(db, () => {
          const camp = db
            .prepare("SELECT status, title_en, title_ar FROM annual_campaigns WHERE id = ?")
            .get(campaignId) as { status: string; title_en: string; title_ar: string } | undefined;
          if (!camp) throw new ApiError(404, "Annual inventory campaign not found.");
          if (camp.status !== "in_progress") {
            throw new ApiError(409, "Campaign is locked and not open for counting.");
          }

          const asset = db
            .prepare(`
              SELECT a.id, a.name_en, a.name_ar, a.building_en, a.building_ar, a.floor, a.room,
                     a.department_id, a.location_id, d.building_id AS dept_building_id, d.floor_id AS dept_floor_id
              FROM assets a
              LEFT JOIN departments d ON d.id = a.department_id
              WHERE UPPER(a.id) = ? OR UPPER(a.serial_number) = ?
            `)
            .get(rawCode, rawCode) as
            | {
                id: string;
                name_en: string;
                name_ar: string;
                building_en: string;
                building_ar: string;
                floor: string;
                room: string;
                department_id: string;
                location_id: string | null;
                dept_building_id: string | null;
                dept_floor_id: string | null;
              }
            | undefined;

          const supply = !asset
            ? (db
                .prepare("SELECT id, sku, name_en, name_ar FROM supply_items WHERE UPPER(sku) = ? OR UPPER(id) = ?")
                .get(rawCode, rawCode) as
                | { id: string; sku: string; name_en: string; name_ar: string }
                | undefined)
            : undefined;

          const canonicalCode = asset ? asset.id : supply ? supply.sku : rawCode;
          const entityType = asset ? "asset" : supply ? "supply" : "unknown";
          const nameEn = asset
            ? asset.name_en
            : supply
            ? supply.name_en
            : `Unregistered Tag (${canonicalCode})`;
          const nameAr = asset
            ? asset.name_ar
            : supply
            ? supply.name_ar
            : `وسم غير مسجل (${canonicalCode})`;

          const expEn = asset
            ? `${asset.building_en} · F${asset.floor} · ${asset.room}`
            : supply
            ? warehouseId || "Warehouse Stock"
            : "Not in Registry";
          const expAr = asset
            ? `${asset.building_ar} · ط${asset.floor} · ${asset.room}`
            : supply
            ? warehouseId || "رصيد المستودع"
            : "غير موجود بالسجل";

          const resolvedBuildingId = asset ? asset.dept_building_id ?? scopeBuildingId : scopeBuildingId;
          const resolvedFloorId = asset ? asset.dept_floor_id ?? scopeFloorId : scopeFloorId;
          const resolvedDepartmentId = asset ? asset.department_id : scopeDepartmentId;
          const resolvedLocationId = asset ? asset.location_id ?? scopeLocationId : scopeLocationId;

          let expectedQty: number | null = null;
          let countedQty: number | null = countedQtyInput;
          if (supply) {
            if (warehouseId) {
              const stockRow = db
                .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
                .get(supply.id, warehouseId) as { quantity: number } | undefined;
              expectedQty = Number(stockRow?.quantity ?? 0);
            } else {
              const totalRow = db
                .prepare("SELECT COALESCE(SUM(quantity), 0) as qty FROM warehouse_stock WHERE item_id = ?")
                .get(supply.id) as { qty: number };
              expectedQty = Number(totalRow?.qty ?? 0);
            }
            if (countedQty === null && rawFinding === "matched") {
              countedQty = expectedQty;
            } else if (countedQty === null && rawFinding === "missing") {
              countedQty = 0;
            }
          }

          const finding: AuditItemFinding = entityType === "unknown" ? "unregistered" : rawFinding;
          const varianceNote =
            expectedQty !== null && countedQty !== null && countedQty !== expectedQty
              ? `Variance ${countedQty - expectedQty > 0 ? "+" : ""}${countedQty - expectedQty} (${countedQty}/${expectedQty})`
              : null;
          const resolvedNotes = notesInput || varianceNote;
          const nowIso = new Date().toISOString();

          const existing = db
            .prepare("SELECT id FROM annual_count_entries WHERE campaign_id = ? AND UPPER(code) = ?")
            .get(campaignId, canonicalCode.toUpperCase()) as { id: string } | undefined;

          if (existing) {
            db.prepare(`
              UPDATE annual_count_entries
              SET entity_type = ?, name_en = ?, name_ar = ?,
                  building_id = ?, floor_id = ?, department_id = ?, location_id = ?,
                  expected_location_en = ?, expected_location_ar = ?,
                  actual_location_en = ?, actual_location_ar = ?,
                  finding = ?, expected_qty = ?, counted_qty = ?,
                  counted_by_en = ?, counted_by_ar = ?, timestamp = ?, notes = ?
              WHERE id = ? AND campaign_id = ?
            `).run(
              entityType,
              nameEn,
              nameAr,
              resolvedBuildingId,
              resolvedFloorId,
              resolvedDepartmentId,
              resolvedLocationId,
              expEn,
              expAr,
              actualLocEn || expEn,
              actualLocAr || expAr,
              finding,
              expectedQty,
              countedQty,
              actor.en,
              actor.ar,
              nowIso,
              resolvedNotes,
              existing.id,
              campaignId
            );
          } else {
            db.prepare(`
              INSERT INTO annual_count_entries (
                id, campaign_id, code, entity_type, name_en, name_ar,
                building_id, floor_id, department_id, location_id,
                expected_location_en, expected_location_ar,
                actual_location_en, actual_location_ar,
                finding, expected_qty, counted_qty, counted_by_en, counted_by_ar, timestamp, notes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              generateId("ANN"),
              campaignId,
              canonicalCode,
              entityType,
              nameEn,
              nameAr,
              resolvedBuildingId,
              resolvedFloorId,
              resolvedDepartmentId,
              resolvedLocationId,
              expEn,
              expAr,
              actualLocEn || expEn,
              actualLocAr || expAr,
              finding,
              expectedQty,
              countedQty,
              actor.en,
              actor.ar,
              nowIso,
              resolvedNotes
            );
          }

          insertAuditLog(
            db,
            role,
            "annual.record",
            "audit",
            campaignId,
            `Annual audit ${campaignId}: ${canonicalCode} marked ${finding}.`,
            `الجرد السنوي ${campaignId}: تسجيل ${canonicalCode} (${finding}).`,
            actor
          );
        });
        break;
      }

      case "annual.removeItem": {
        assertPerm(role, "audit:count");
        const campaignId = reqStr(payload, "campaignId", 80);
        const entryId = reqStr(payload, "entryId", 80);
        runTransaction(db, () => {
          const camp = db
            .prepare("SELECT status FROM annual_campaigns WHERE id = ?")
            .get(campaignId) as { status: string } | undefined;
          if (!camp) throw new ApiError(404, "Annual inventory campaign not found.");
          if (camp.status !== "in_progress") {
            throw new ApiError(409, "Only active campaigns can be modified.");
          }
          const entry = db
            .prepare("SELECT id, code FROM annual_count_entries WHERE id = ? AND campaign_id = ?")
            .get(entryId, campaignId) as { id: string; code: string } | undefined;
          if (!entry) throw new ApiError(404, "Annual count entry not found.");
          db.prepare("DELETE FROM annual_count_entries WHERE id = ? AND campaign_id = ?").run(
            entryId,
            campaignId
          );
          insertAuditLog(
            db,
            role,
            "annual.remove",
            "audit",
            campaignId,
            `Removed ${entry.code} from annual campaign ${campaignId}.`,
            `إزالة ${entry.code} من حملة الجرد السنوي ${campaignId}.`,
            actor
          );
        });
        break;
      }

      case "annual.updateStatus": {
        const campaignId = reqStr(payload, "campaignId", 80);
        const status = reqStr(payload, "status", 32);
        if (!["in_progress", "pending_approval", "completed", "archived"].includes(status)) {
          throw new ApiError(400, "Invalid campaign status.");
        }
        if (status === "completed" || status === "archived") {
          assertPerm(role, "audit:approve");
        } else {
          assertPerm(role, "audit:count");
        }
        runTransaction(db, () => {
          const camp = db
            .prepare("SELECT status FROM annual_campaigns WHERE id = ?")
            .get(campaignId) as { status: string } | undefined;
          if (!camp) throw new ApiError(404, "Annual inventory campaign not found.");
          const completedAt = status === "completed" ? new Date().toISOString() : null;
          db.prepare("UPDATE annual_campaigns SET status = ?, completed_at = COALESCE(?, completed_at) WHERE id = ?").run(
            status,
            completedAt,
            campaignId
          );
          insertAuditLog(
            db,
            role,
            status === "completed" ? "annual.complete" : "annual.reopen",
            "audit",
            campaignId,
            `Updated annual campaign ${campaignId} status to ${status}.`,
            `تحديث حالة الجرد السنوي ${campaignId} إلى ${status}.`,
            actor
          );
        });
        break;
      }

      case "building.add": {
        assertPerm(role, "admin:manage");
        const code = reqStr(payload, "code", 24).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 120);
        const nameAr = optStr(nameObj, "ar", 120) || nameEn;
        const slug = code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const id = `bld-${slug || "x"}-${Date.now().toString(36).slice(-4)}`;

        runTransaction(db, () => {
          db.prepare("INSERT INTO buildings (id, code, name_en, name_ar) VALUES (?, ?, ?, ?)").run(
            id,
            code,
            nameEn,
            nameAr
          );
          insertAuditLog(
            db,
            role,
            "admin.building_add",
            "building",
            code,
            `Added building ${nameEn} (${code}).`,
            `إضافة المبنى ${nameAr} (${code}).`,
            actor
          );
        });
        break;
      }

      case "floor.add": {
        assertPerm(role, "admin:manage");
        const buildingId = reqStr(payload, "buildingId", 80);
        const code = reqStr(payload, "code", 24).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 120);
        const nameAr = optStr(nameObj, "ar", 120) || nameEn;
        const sortOrder = Math.floor(Number(payload.sortOrder ?? 0));

        runTransaction(db, () => {
          const bld = db.prepare("SELECT code FROM buildings WHERE id = ?").get(buildingId) as
            | { code: string }
            | undefined;
          if (!bld) throw new ApiError(404, "Parent building not found.");
          const slug = `${bld.code}-${code}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          const id = `flr-${slug}-${Date.now().toString(36).slice(-3)}`;
          db.prepare(
            "INSERT INTO floors (id, building_id, code, name_en, name_ar, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
          ).run(id, buildingId, code, nameEn, nameAr, Number.isFinite(sortOrder) ? sortOrder : 0);
          insertAuditLog(
            db,
            role,
            "admin.floor_add",
            "floor",
            `${bld.code}-${code}`,
            `Added floor ${nameEn} (${bld.code} · ${code}).`,
            `إضافة الدور ${nameAr} (${bld.code} · ${code}).`,
            actor
          );
        });
        break;
      }

      case "location.add": {
        assertPerm(role, "admin:manage");
        const departmentId = reqStr(payload, "departmentId", 80);
        const buildingIdInput = optStr(payload, "buildingId", 80);
        const floorIdInput = optStr(payload, "floorId", 80);
        const code = reqStr(payload, "code", 40).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 140);
        const nameAr = optStr(nameObj, "ar", 140) || nameEn;
        const type = (optStr(payload, "type", 24) || "room") as LocationType;
        if (!VALID_LOC_TYPES.has(type)) throw new ApiError(400, "Invalid location type.");

        runTransaction(db, () => {
          const dept = db
            .prepare("SELECT id, building_id, floor_id FROM departments WHERE id = ?")
            .get(departmentId) as { id: string; building_id: string | null; floor_id: string | null } | undefined;
          if (!dept) throw new ApiError(404, "Parent department not found.");

          const resolvedFloorId = floorIdInput || dept.floor_id;
          let resolvedBuildingId = buildingIdInput || dept.building_id;
          if (!resolvedFloorId) throw new ApiError(400, "A floor is required for this location.");
          const flr = db.prepare("SELECT id, building_id FROM floors WHERE id = ?").get(resolvedFloorId) as
            | { id: string; building_id: string }
            | undefined;
          if (!flr) throw new ApiError(404, "Parent floor not found.");
          if (!resolvedBuildingId) resolvedBuildingId = flr.building_id;
          if (flr.building_id !== resolvedBuildingId) {
            throw new ApiError(400, "Selected floor does not belong to the selected building.");
          }

          const slug = code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          const id = `loc-${slug || "x"}-${Date.now().toString(36).slice(-3)}`;
          db.prepare(`
            INSERT INTO facility_locations (id, code, building_id, floor_id, department_id, name_en, name_ar, type)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(id, code, resolvedBuildingId, resolvedFloorId, departmentId, nameEn, nameAr, type);
          insertAuditLog(
            db,
            role,
            "admin.location_add",
            "location",
            code,
            `Added location ${nameEn} (${code}, ${type}).`,
            `إضافة الموقع ${nameAr} (${code}، ${type}).`,
            actor
          );
        });
        break;
      }

      case "location.assignAssets": {
        assertPerm(role, "admin:manage");
        const locationId = reqStr(payload, "locationId", 80);
        const rawIds = payload.assetIds;
        if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 100) {
          throw new ApiError(400, "Please select between 1 and 100 assets to assign.");
        }
        const assetIds = Array.from(
          new Set(
            rawIds
              .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
              .map((v) => v.trim().slice(0, 80))
          )
        );
        if (assetIds.length === 0) {
          throw new ApiError(400, "No valid asset IDs supplied.");
        }

        runTransaction(db, () => {
          const locRow = db
            .prepare(`
              SELECT l.id, l.code, l.department_id, l.name_en, l.name_ar,
                     b.name_en AS bld_en, b.name_ar AS bld_ar,
                     f.code AS flr_code
              FROM facility_locations l
              JOIN buildings b ON b.id = l.building_id
              JOIN floors f ON f.id = l.floor_id
              WHERE l.id = ?
            `)
            .get(locationId) as
            | {
                id: string;
                code: string;
                department_id: string;
                name_en: string;
                name_ar: string;
                bld_en: string;
                bld_ar: string;
                flr_code: string;
              }
            | undefined;
          if (!locRow) throw new ApiError(404, "Selected room/location not found.");

          const updAsset = db.prepare(`
            UPDATE assets
            SET location_id = ?, department_id = ?, building_en = ?, building_ar = ?, floor = ?, room = ?
            WHERE id = ?
          `);
          let assignedCount = 0;
          for (const aid of assetIds) {
            const res = updAsset.run(
              locRow.id,
              locRow.department_id,
              locRow.bld_en,
              locRow.bld_ar,
              locRow.flr_code,
              locRow.code,
              aid
            );
            if (res.changes > 0) assignedCount += 1;
          }
          if (assignedCount === 0) {
            throw new ApiError(404, "No matching assets found.");
          }
          insertAuditLog(
            db,
            role,
            "admin.room_assign_assets",
            "location",
            locRow.code,
            `Assigned ${assignedCount} asset(s) to room ${locRow.code} (${locRow.name_en}).`,
            `تعيين ${assignedCount} أصل إلى الغرفة ${locRow.code} (${locRow.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "location.unassignAsset": {
        assertPerm(role, "admin:manage");
        const assetId = reqStr(payload, "assetId", 80);
        runTransaction(db, () => {
          const asset = db
            .prepare("SELECT id, room FROM assets WHERE id = ?")
            .get(assetId) as { id: string; room: string } | undefined;
          if (!asset) throw new ApiError(404, "Asset not found.");
          db.prepare("UPDATE assets SET location_id = NULL WHERE id = ?").run(assetId);
          insertAuditLog(
            db,
            role,
            "admin.room_assign_assets",
            "asset",
            assetId,
            `Unassigned asset ${assetId} from room ${asset.room}.`,
            `إلغاء ربط الأصل ${assetId} بالغرفة ${asset.room}.`,
            actor
          );
        });
        break;
      }

      case "location.assignSupply": {
        assertPerm(role, "admin:manage");
        const locationId = reqStr(payload, "locationId", 80);
        const itemId = reqStr(payload, "itemId", 80);
        const quantity = Math.max(0, Math.floor(reqNum(payload, "quantity")));
        const parLevel =
          payload.parLevel !== undefined
            ? Math.max(0, Math.floor(reqNum(payload, "parLevel")))
            : quantity;
        const mode = optStr(payload, "mode", 16) || "set";
        const sourceWarehouseId = optStr(payload, "sourceWarehouseId", 80) || null;
        const notes = optStr(payload, "notes", 300) || null;

        if (mode !== "set" && mode !== "issue") {
          throw new ApiError(400, "Invalid allocation mode.");
        }

        runTransaction(db, () => {
          const loc = db
            .prepare("SELECT id, code, department_id, name_en, name_ar FROM facility_locations WHERE id = ?")
            .get(locationId) as
            | { id: string; code: string; department_id: string; name_en: string; name_ar: string }
            | undefined;
          if (!loc) throw new ApiError(404, "Location not found.");

          const item = db
            .prepare("SELECT id, sku, name_en, name_ar FROM supply_items WHERE id = ?")
            .get(itemId) as { id: string; sku: string; name_en: string; name_ar: string } | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");

          const now = new Date().toISOString();
          const existing = db
            .prepare("SELECT id, quantity, par_level FROM location_supplies WHERE location_id = ? AND item_id = ?")
            .get(locationId, itemId) as { id: string; quantity: number; par_level: number } | undefined;

          if (mode === "issue") {
            if (!sourceWarehouseId || quantity <= 0) {
              throw new ApiError(400, "Source warehouse and positive quantity are required to issue stock.");
            }
            const stockRow = db
              .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
              .get(itemId, sourceWarehouseId) as { quantity: number } | undefined;
            const avail = stockRow?.quantity ?? 0;
            if (avail < quantity) {
              throw new ApiError(409, "Insufficient stock in the selected warehouse.");
            }
            db.prepare("UPDATE warehouse_stock SET quantity = ? WHERE item_id = ? AND warehouse_id = ?").run(
              avail - quantity,
              itemId,
              sourceWarehouseId
            );
            const movId = generateId("MOV");
            db.prepare(`
              INSERT INTO stock_movements (
                id, item_id, type, quantity, from_warehouse_id, department_id, reference,
                performed_by_en, performed_by_ar, performed_role, timestamp, notes
              ) VALUES (?, ?, 'issue', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              movId,
              itemId,
              quantity,
              sourceWarehouseId,
              loc.department_id,
              loc.code,
              actor.en,
              actor.ar,
              role,
              now,
              notes ?? `Room stock issue to ${loc.code}`
            );

            const nextQty = (existing?.quantity ?? 0) + quantity;
            const nextPar = Math.max(parLevel, existing?.par_level ?? 0);
            if (existing) {
              db.prepare(
                "UPDATE location_supplies SET quantity = ?, par_level = ?, notes = COALESCE(?, notes), updated_at = ? WHERE id = ?"
              ).run(nextQty, nextPar, notes, now, existing.id);
            } else {
              db.prepare(
                "INSERT INTO location_supplies (id, location_id, item_id, quantity, par_level, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
              ).run(generateId("LOCSUP"), locationId, itemId, nextQty, nextPar, notes, now);
            }
          } else {
            if (quantity === 0 && parLevel === 0) {
              throw new ApiError(400, "Specify a positive quantity or par level.");
            }
            if (existing) {
              db.prepare(
                "UPDATE location_supplies SET quantity = ?, par_level = ?, notes = ?, updated_at = ? WHERE id = ?"
              ).run(quantity, parLevel, notes, now, existing.id);
            } else {
              db.prepare(
                "INSERT INTO location_supplies (id, location_id, item_id, quantity, par_level, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
              ).run(generateId("LOCSUP"), locationId, itemId, quantity, parLevel, notes, now);
            }
          }

          insertAuditLog(
            db,
            role,
            "admin.room_assign_supply",
            "location",
            loc.code,
            `Allocated ${item.name_en} (${quantity} units) to room ${loc.code}.`,
            `تخصيص ${item.name_ar} (${quantity} وحدة) للغرفة ${loc.code}.`,
            actor
          );
        });
        break;
      }

      case "location.removeSupply": {
        assertPerm(role, "admin:manage");
        const allocationId = reqStr(payload, "allocationId", 80);
        runTransaction(db, () => {
          const existing = db
            .prepare("SELECT id, location_id, item_id FROM location_supplies WHERE id = ?")
            .get(allocationId) as { id: string; location_id: string; item_id: string } | undefined;
          if (!existing) throw new ApiError(404, "Room supply allocation not found.");
          db.prepare("DELETE FROM location_supplies WHERE id = ?").run(allocationId);
          insertAuditLog(
            db,
            role,
            "admin.room_remove_supply",
            "location",
            existing.location_id,
            `Removed supply allocation ${existing.item_id} from location ${existing.location_id}.`,
            `إزالة تخصيص الصنف ${existing.item_id} من الموقع ${existing.location_id}.`,
            actor
          );
        });
        break;
      }

      case "department.add": {
        assertPerm(role, "admin:manage");
        const code = reqStr(payload, "code", 24).toUpperCase();
        const nameObj = asObj(payload.name);
        const bldObj = asObj(payload.building ?? {});
        const headObj = asObj(payload.headName ?? {});
        const nameEn = reqStr(nameObj, "en", 120);
        const nameAr = optStr(nameObj, "ar", 120) || nameEn;
        let bldEn = optStr(bldObj, "en", 120) || "Tower A";
        let bldAr = optStr(bldObj, "ar", 120) || bldEn;
        let floorStr = optStr(payload, "floor", 20) || "1";
        let buildingId = optStr(payload, "buildingId", 80) || null;
        const floorId = optStr(payload, "floorId", 80) || null;
        const headEn = optStr(headObj, "en", 120) || "—";
        const headAr = optStr(headObj, "ar", 120) || headEn;
        const id = `dept-${code.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36).slice(-3)}`;

        runTransaction(db, () => {
          if (floorId) {
            const flr = db
              .prepare("SELECT id, building_id, code FROM floors WHERE id = ?")
              .get(floorId) as { id: string; building_id: string; code: string } | undefined;
            if (!flr) throw new ApiError(404, "Selected floor not found.");
            if (buildingId && buildingId !== flr.building_id) {
              throw new ApiError(400, "Selected floor does not belong to the selected building.");
            }
            buildingId = flr.building_id;
            floorStr = flr.code;
          }
          if (buildingId) {
            const bld = db
              .prepare("SELECT name_en, name_ar FROM buildings WHERE id = ?")
              .get(buildingId) as { name_en: string; name_ar: string } | undefined;
            if (!bld) throw new ApiError(404, "Selected building not found.");
            bldEn = bld.name_en;
            bldAr = bld.name_ar;
          }

          db.prepare(`
            INSERT INTO departments (
              id, code, name_en, name_ar, building_en, building_ar, floor, building_id, floor_id, room_count, head_name_en, head_name_ar
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            id,
            code,
            nameEn,
            nameAr,
            bldEn,
            bldAr,
            floorStr,
            buildingId,
            floorId,
            Math.max(1, Math.floor(reqNum(payload, "roomCount"))),
            headEn,
            headAr
          );
          insertAuditLog(
            db,
            role,
            "admin.department_add",
            "department",
            code,
            `Added department ${nameEn} (${code}).`,
            `إضافة القسم ${nameAr} (${code}).`,
            actor
          );
        });
        break;
      }

      case "warehouse.add": {
        assertPerm(role, "admin:manage");
        const code = reqStr(payload, "code", 24).toUpperCase();
        const type = reqStr(payload, "type", 32) as Warehouse["type"];
        if (!VALID_WH_TYPES.has(type)) throw new ApiError(400, "Invalid warehouse type.");
        const nameObj = asObj(payload.name);
        const bldObj = asObj(payload.building);
        const mgrObj = asObj(payload.managerName ?? {});
        const nameEn = reqStr(nameObj, "en", 120);
        const nameAr = optStr(nameObj, "ar", 120) || nameEn;
        const bldEn = optStr(bldObj, "en", 120) || "Logistics Center";
        const bldAr = optStr(bldObj, "ar", 120) || bldEn;
        const mgrEn = optStr(mgrObj, "en", 120) || "—";
        const mgrAr = optStr(mgrObj, "ar", 120) || mgrEn;
        const id = `wh-${code.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36).slice(-3)}`;

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO warehouses (id, code, name_en, name_ar, building_en, building_ar, type, manager_name_en, manager_name_ar)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(id, code, nameEn, nameAr, bldEn, bldAr, type, mgrEn, mgrAr);
          insertAuditLog(
            db,
            role,
            "admin.warehouse_add",
            "warehouse",
            code,
            `Added warehouse ${nameEn} (${code}).`,
            `إضافة المستودع ${nameAr} (${code}).`,
            actor
          );
        });
        break;
      }

      case "assets.bulkImport": {
        assertPerm(role, "asset:create");
        const rowsRaw = payload.rows;
        if (!Array.isArray(rowsRaw) || rowsRaw.length === 0) {
          throw new ApiError(400, "No asset rows supplied.");
        }
        if (rowsRaw.length > 200) {
          throw new ApiError(400, "Maximum 200 rows per import batch.");
        }
        const defaultDept = db.prepare("SELECT id FROM departments ORDER BY code ASC LIMIT 1").get() as
          | { id: string }
          | undefined;
        if (!defaultDept) throw new ApiError(400, "No department available.");

        let importedCount = 0;
        const skipped: string[] = [];
        runTransaction(db, () => {
          const ins = db.prepare(`
            INSERT INTO assets (
              id, category, name_en, name_ar, description_en, description_ar,
              manufacturer, model, serial_number, acquisition_date, acquisition_cost,
              warranty_until, condition, status, department_id, building_en, building_ar,
              floor, room, custodian_id, custodian_name_en, custodian_name_ar, last_maintenance_date, notes
            ) VALUES (?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)
          `);
          for (const rawRow of rowsRaw) {
            const r = asObj(rawRow);
            const nameEn = optStr(r, "nameEn", 160);
            const serial = optStr(r, "serialNumber", 100);
            const room = optStr(r, "room", 60) || "General";
            if (!nameEn || !serial) {
              skipped.push(serial || nameEn || "invalid row");
              continue;
            }
            const exists = db.prepare("SELECT 1 FROM assets WHERE serial_number = ?").get(serial);
            if (exists) {
              skipped.push(serial);
              continue;
            }
            const cat = (optStr(r, "category") || "medical") as AssetCategory;
            const cond = (optStr(r, "condition") || "good") as AssetCondition;
            const deptCode = optStr(r, "departmentCode").toUpperCase();
            const deptRow = deptCode
              ? (db.prepare("SELECT id FROM departments WHERE UPPER(code) = ?").get(deptCode) as
                  | { id: string }
                  | undefined)
              : undefined;
            const today = new Date().toISOString().slice(0, 10);
            const newId = `MND-AST-${Math.floor(2000 + Math.random() * 7800)}`;
            if (db.prepare("SELECT 1 FROM assets WHERE id = ?").get(newId)) {
              skipped.push(serial);
              continue;
            }
            ins.run(
              newId,
              VALID_CATEGORIES.has(cat) ? cat : "medical",
              nameEn,
              optStr(r, "nameAr", 160) || nameEn,
              optStr(r, "manufacturer", 120) || "—",
              optStr(r, "model", 120) || "—",
              serial,
              optStr(r, "acquisitionDate", 32) || today,
              Math.max(0, Number(r.acquisitionCost) || 0),
              optStr(r, "warrantyUntil", 32) || today,
              VALID_CONDITIONS.has(cond) ? cond : "good",
              deptRow?.id ?? defaultDept.id,
              optStr(r, "building", 100) || "Tower A",
              optStr(r, "building", 100) || "البرج أ",
              optStr(r, "floor", 20) || "1",
              room,
              today,
              optStr(r, "notes", 400) || null
            );
            importedCount += 1;
          }
          insertAuditLog(
            db,
            role,
            "asset.import",
            "asset",
            "BULK-CSV",
            `Imported ${importedCount} assets via CSV (${skipped.length} skipped).`,
            `استيراد ${importedCount} أصل عبر CSV (تم تخطي ${skipped.length}).`,
            actor
          );
        });
        return NextResponse.json({
          ok: true,
          importedCount,
          skippedCount: skipped.length,
          state: readFullState(db),
        });
      }

      case "maintenance.create": {
        assertPerm(role, "maintenance:manage");
        const assetId = reqStr(payload, "assetId", 80);
        const type = reqStr(payload, "type", 32) as MaintenanceType;
        if (!VALID_MAINT_TYPES.has(type)) throw new ApiError(400, "Invalid maintenance type.");
        const titleObj = asObj(payload.title);
        const titleEn = reqStr(titleObj, "en", 180);
        const titleAr = optStr(titleObj, "ar", 180) || titleEn;
        const scheduledDate = reqStr(payload, "scheduledDate", 32);
        const cost = Math.max(0, Number(payload.cost ?? 0));
        const notes = optStr(payload, "notes", 500) || null;

        runTransaction(db, () => {
          const asset = db.prepare("SELECT department_id FROM assets WHERE id = ?").get(assetId) as
            | { department_id: string }
            | undefined;
          if (!asset) throw new ApiError(404, "Asset not found.");
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            asset.department_id,
            "You can only manage maintenance for assets in your assigned department."
          );
          const countRow = db.prepare("SELECT COUNT(*) as cnt FROM maintenance_orders").get() as { cnt: number };
          const id = `WO-${new Date().getFullYear()}-${String(countRow.cnt + 1).padStart(2, "0")}-${Math.floor(10 + Math.random() * 89)}`;
          const today = new Date().toISOString().slice(0, 10);
          const initStatus: MaintenanceStatus = scheduledDate < today ? "overdue" : "scheduled";
          db.prepare(`
            INSERT INTO maintenance_orders (
              id, asset_id, type, title_en, title_ar, scheduled_date, status,
              technician_en, technician_ar, cost, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            id, assetId, type, titleEn, titleAr, scheduledDate, initStatus,
            actor.en, actor.ar, cost, notes, new Date().toISOString()
          );
          insertAuditLog(
            db,
            role,
            "maintenance.create",
            "maintenance",
            id,
            `Scheduled ${type} work order ${id} for ${assetId}.`,
            `جدولة أمر صيانة ${id} (${type}) للأصل ${assetId}.`,
            actor
          );
        });
        break;
      }

      case "maintenance.updateStatus": {
        assertPerm(role, "maintenance:manage");
        const id = reqStr(payload, "id", 80);
        const status = reqStr(payload, "status", 32) as MaintenanceStatus;
        if (!VALID_MAINT_STATUSES.has(status)) throw new ApiError(400, "Invalid status.");
        runTransaction(db, () => {
          const row = db
            .prepare(`SELECT m.asset_id, a.department_id
              FROM maintenance_orders m
              JOIN assets a ON a.id = m.asset_id
              WHERE m.id = ?`)
            .get(id) as { asset_id: string; department_id: string } | undefined;
          if (!row) throw new ApiError(404, "Work order not found.");
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            row.department_id,
            "You can only update maintenance orders in your assigned department."
          );
          const completedDate = status === "completed" ? new Date().toISOString().slice(0, 10) : null;
          db.prepare("UPDATE maintenance_orders SET status = ?, completed_date = COALESCE(?, completed_date) WHERE id = ?").run(
            status,
            completedDate,
            id
          );
          if (status === "completed") {
            db.prepare("UPDATE assets SET last_maintenance_date = ?, status = CASE WHEN status = 'in_maintenance' THEN 'active' ELSE status END WHERE id = ?").run(
              completedDate,
              row.asset_id
            );
          } else if (status === "in_progress") {
            db.prepare("UPDATE assets SET status = 'in_maintenance' WHERE id = ?").run(row.asset_id);
          }
          insertAuditLog(
            db,
            role,
            "maintenance.update",
            "maintenance",
            id,
            `Updated work order ${id} to ${status}.`,
            `تحديث حالة أمر الصيانة ${id} إلى ${status}.`,
            actor
          );
        });
        break;
      }

      case "maintenance.consumePart": {
        assertPerm(role, "maintenance:manage");
        const orderId = reqStr(payload, "orderId", 80);
        const itemId = reqStr(payload, "itemId", 80);
        const warehouseId = reqStr(payload, "warehouseId", 80);
        const quantity = Math.floor(reqNum(payload, "quantity"));
        if (quantity < 1 || quantity > 1000) {
          throw new ApiError(400, "Spare part quantity must be between 1 and 1,000.");
        }

        runTransaction(db, () => {
          const order = db
            .prepare(`
              SELECT m.id, m.asset_id, m.status, a.department_id
              FROM maintenance_orders m
              JOIN assets a ON a.id = m.asset_id
              WHERE m.id = ?
            `)
            .get(orderId) as
            | { id: string; asset_id: string; status: string; department_id: string }
            | undefined;
          if (!order) throw new ApiError(404, "Maintenance work order not found.");
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            order.department_id,
            "You can only consume parts for maintenance in your assigned department."
          );
          if (order.status === "completed") {
            throw new ApiError(409, "Cannot deduct spare parts on a completed work order.");
          }

          const item = db
            .prepare("SELECT id, name_en, name_ar, unit_cost FROM supply_items WHERE id = ?")
            .get(itemId) as
            | { id: string; name_en: string; name_ar: string; unit_cost: number }
            | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");
          if (!db.prepare("SELECT 1 FROM warehouses WHERE id = ?").get(warehouseId)) {
            throw new ApiError(404, "Warehouse not found.");
          }

          const { deductedBatches } = deductStockWithFefo(db, itemId, warehouseId, quantity);
          const now = new Date().toISOString();
          const movId = generateId("MOV");
          const lotNote =
            deductedBatches.length > 0
              ? ` · Lots: ${deductedBatches.map((b) => `${b.batchNumber} (-${b.taken})`).join(", ")}`
              : "";

          db.prepare(`
            INSERT INTO stock_movements (
              id, item_id, type, quantity, from_warehouse_id, department_id, reference,
              performed_by_en, performed_by_ar, performed_role, timestamp, notes
            ) VALUES (?, ?, 'issue', ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            movId,
            itemId,
            quantity,
            warehouseId,
            order.department_id,
            order.id,
            actor.en,
            actor.ar,
            role,
            now,
            `Spare part issued for ${order.asset_id} (${order.id})${lotNote}`
          );

          const partId = generateId("MP");
          db.prepare(`
            INSERT INTO maintenance_parts (
              id, order_id, item_id, warehouse_id, quantity, unit_cost, deducted_movement_id,
              added_by_en, added_by_ar, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            partId,
            order.id,
            itemId,
            warehouseId,
            quantity,
            item.unit_cost,
            movId,
            actor.en,
            actor.ar,
            now
          );

          const addedCost = Number(item.unit_cost) * quantity;
          db.prepare("UPDATE maintenance_orders SET cost = cost + ? WHERE id = ?").run(addedCost, order.id);

          insertAuditLog(
            db,
            role,
            "maintenance.part_consume",
            "maintenance",
            order.id,
            `Consumed ${quantity} × ${item.name_en} on work order ${order.id} (${movId}).`,
            `صرف ${quantity} × ${item.name_ar} لأمر الصيانة ${order.id} (${movId}).`,
            actor
          );
        });
        break;
      }

      case "lot.add": {
        assertPerm(role, "inventory:move");
        const itemId = reqStr(payload, "itemId", 80);
        const warehouseId = reqStr(payload, "warehouseId", 80);
        const batchNumber = reqStr(payload, "batchNumber", 80);
        const expiryDate = optStr(payload, "expiryDate", 32) || null;
        const quantity = Math.floor(reqNum(payload, "quantity"));
        if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 500000) {
          throw new ApiError(400, "Lot quantity must be between 1 and 500,000.");
        }

        runTransaction(db, () => {
          const item = db.prepare("SELECT name_en, name_ar FROM supply_items WHERE id = ?").get(itemId) as
            | { name_en: string; name_ar: string }
            | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");
          if (!db.prepare("SELECT 1 FROM warehouses WHERE id = ?").get(warehouseId)) {
            throw new ApiError(404, "Warehouse not found.");
          }
          assertWarehouseLotBalance(db, itemId, warehouseId);
          if (expiryDate) {
            const parsedExpiry = new Date(expiryDate);
            const today = new Date().toISOString().slice(0, 10);
            if (
              !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
              Number.isNaN(parsedExpiry.getTime()) ||
              parsedExpiry.toISOString().slice(0, 10) !== expiryDate ||
              expiryDate <= today
            ) {
              throw new ApiError(400, "Lot expiry must be a valid future YYYY-MM-DD date.");
            }
          }
          const matchingLots = db.prepare(
            "SELECT id, quantity, expiry_date, quarantined FROM supply_lots WHERE item_id = ? AND warehouse_id = ? AND UPPER(batch_number) = UPPER(?)"
          ).all(itemId, warehouseId, batchNumber) as {
            id: string; quantity: number; expiry_date: string | null; quarantined: number;
          }[];
          if (matchingLots.length > 1) {
            throw new ApiError(409, "Duplicate lot records exist for this batch; reconcile before receiving more stock.");
          }
          const existingLot = matchingLots[0];
          if (existingLot) {
            if (existingLot.quarantined === 1) {
              throw new ApiError(409, "This batch is quarantined and cannot receive available stock.");
            }
            if (existingLot.expiry_date !== null && existingLot.expiry_date <= new Date().toISOString().slice(0, 10)) {
              throw new ApiError(409, "This batch is expired and cannot receive available stock.");
            }
            if (expiryDate && existingLot.expiry_date && expiryDate !== existingLot.expiry_date) {
              throw new ApiError(409, "This batch already has a different expiry date.");
            }
            if (expiryDate && !existingLot.expiry_date) {
              db.prepare("UPDATE supply_lots SET quantity = ?, expiry_date = ? WHERE id = ?").run(
                Number(existingLot.quantity) + quantity,
                expiryDate,
                existingLot.id
              );
            } else {
              db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(
                Number(existingLot.quantity) + quantity,
                existingLot.id
              );
            }
          } else {
            const lotId = generateId("LOT");
            db.prepare(`
              INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
              VALUES (?, ?, ?, ?, ?, ?, ?, 0)
            `).run(lotId, itemId, warehouseId, batchNumber, expiryDate, quantity, new Date().toISOString());
          }

          const cur = db
            .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
            .get(itemId, warehouseId) as { quantity: number } | undefined;
          db.prepare(`
            INSERT INTO warehouse_stock (item_id, warehouse_id, quantity)
            VALUES (?, ?, ?)
            ON CONFLICT(item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity
          `).run(itemId, warehouseId, (cur?.quantity ?? 0) + quantity);

          const movementId = generateId("MOV");
          const movementTime = new Date().toISOString();
          db.prepare(`
            INSERT INTO stock_movements (
              id, item_id, type, quantity, delta, from_warehouse_id, to_warehouse_id,
              department_id, reference, performed_by_en, performed_by_ar, performed_role, timestamp, notes
            ) VALUES (?, ?, 'receipt', ?, NULL, NULL, ?, NULL, ?, ?, ?, ?, ?, ?)
          `).run(
            movementId,
            itemId,
            quantity,
            warehouseId,
            `LOT-RECEIPT-${batchNumber}`,
            actor.en,
            actor.ar,
            role,
            movementTime,
            `Lot receipt ${batchNumber}`
          );

          insertAuditLog(
            db,
            role,
            "inventory.lot_add",
            "supply",
            itemId,
            `Received lot ${batchNumber} (+${quantity}) for ${item.name_en}.`,
            `استلام التشغيلة ${batchNumber} (+${quantity}) للصنف ${item.name_ar}.`,
            actor
          );
        });
        break;
      }

      case "lot.toggleQuarantine": {
        if (!hasPermission(role, "inventory:adjust") && !hasPermission(role, "inventory:move")) {
          throw new ApiError(403, "Your current role does not have permission for this action.");
        }
        const lotId = reqStr(payload, "lotId", 80);
        const reason = optStr(payload, "reason", 300) || null;
        const explicitState = typeof payload.quarantined === "boolean" ? payload.quarantined : null;

        runTransaction(db, () => {
          const lot = db
            .prepare("SELECT id, item_id, batch_number, quarantined, expiry_date FROM supply_lots WHERE id = ?")
            .get(lotId) as
            | { id: string; item_id: string; batch_number: string; quarantined: number; expiry_date: string | null }
            | undefined;
          if (!lot) throw new ApiError(404, "Supply lot not found.");
          const nextQ = explicitState !== null ? (explicitState ? 1 : 0) : lot.quarantined === 1 ? 0 : 1;
          const todayStr = new Date().toISOString().slice(0, 10);
          if (nextQ === 0 && lot.expiry_date !== null && lot.expiry_date <= todayStr) {
            throw new ApiError(409, "Expired lots cannot be released from quarantine.");
          }
          const nextReason =
            nextQ === 1
              ? reason ?? "Manual quality/expiry quarantine"
              : null;
          db.prepare("UPDATE supply_lots SET quarantined = ?, quarantine_reason = ? WHERE id = ?").run(
            nextQ,
            nextReason,
            lotId
          );
          insertAuditLog(
            db,
            role,
            "inventory.lot_quarantine",
            "supply",
            lot.item_id,
            `${nextQ === 1 ? "Quarantined" : "Released"} batch ${lot.batch_number}${nextReason ? ` (${nextReason})` : ""}.`,
            `${nextQ === 1 ? "حجز" : "إفراج"} التشغيلة ${lot.batch_number}${nextReason ? ` (${nextReason})` : ""}.`,
            actor
          );
        });
        break;
      }

      case "lot.quarantineExpired": {
        if (!hasPermission(role, "inventory:adjust") && !hasPermission(role, "inventory:move")) {
          throw new ApiError(403, "Your current role does not have permission for this action.");
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        let quarantinedCount = 0;

        runTransaction(db, () => {
          const expiredLots = db
            .prepare(`
              SELECT id, item_id, batch_number, expiry_date
              FROM supply_lots
              WHERE quantity > 0 AND quarantined = 0 AND expiry_date IS NOT NULL AND expiry_date <= ?
            `)
            .all(todayStr) as { id: string; item_id: string; batch_number: string; expiry_date: string }[];

          if (expiredLots.length === 0) {
            throw new ApiError(409, "No unquarantined expired batches found.");
          }

          const upd = db.prepare("UPDATE supply_lots SET quarantined = 1, quarantine_reason = ? WHERE id = ?");
          for (const lot of expiredLots) {
            upd.run(`Auto-quarantined expired batch (${lot.expiry_date})`, lot.id);
            quarantinedCount += 1;
          }

          insertAuditLog(
            db,
            role,
            "inventory.lot_quarantine",
            "supply",
            "EXPIRED-BATCHES",
            `Auto-quarantined ${quarantinedCount} expired supply batch(es).`,
            `حجز ${quarantinedCount} تشغيلة منتهية الصلاحية تلقائياً.`,
            actor
          );
        });
        extraResponse = { quarantinedCount };
        break;
      }

      case "po.create": {
        assertPerm(role, "po:manage");
        const supplierObj = asObj(payload.supplierName);
        const supplierEn = reqStr(supplierObj, "en", 140);
        const supplierAr = optStr(supplierObj, "ar", 140) || supplierEn;
        const itemId = reqStr(payload, "itemId", 80);
        const warehouseId = reqStr(payload, "warehouseId", 80);
        const quantity = Math.floor(reqNum(payload, "quantity"));
        if (quantity < 1 || quantity > 500000) {
          throw new ApiError(400, "Order quantity must be between 1 and 500,000.");
        }
        const requisitionId = optStr(payload, "requisitionId", 80) || null;
        const expectedDate = optStr(payload, "expectedDate", 32) || null;
        const notes = optStr(payload, "notes", 400) || null;
        const initialStatus: PurchaseOrderStatus =
          optStr(payload, "status", 20) === "draft" ? "draft" : "ordered";

        runTransaction(db, () => {
          const item = db
            .prepare("SELECT id, name_en, name_ar, unit_cost FROM supply_items WHERE id = ?")
            .get(itemId) as
            | { id: string; name_en: string; name_ar: string; unit_cost: number }
            | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");
          if (!db.prepare("SELECT 1 FROM warehouses WHERE id = ?").get(warehouseId)) {
            throw new ApiError(404, "Warehouse not found.");
          }
          if (requisitionId && !db.prepare("SELECT 1 FROM requisitions WHERE id = ?").get(requisitionId)) {
            throw new ApiError(404, "Linked requisition not found.");
          }

          const unitCost =
            payload.unitCost !== undefined && Number(payload.unitCost) >= 0
              ? Number(payload.unitCost)
              : Number(item.unit_cost);
          const countRow = db.prepare("SELECT COUNT(*) as cnt FROM purchase_orders").get() as { cnt: number };
          const year = new Date().getFullYear();
          let seq = countRow.cnt + 1;
          let poId = `PO-${year}-${String(seq).padStart(2, "0")}`;
          while (db.prepare("SELECT 1 FROM purchase_orders WHERE id = ?").get(poId)) {
            seq += 1;
            poId = `PO-${year}-${String(seq).padStart(2, "0")}`;
          }
          const now = new Date().toISOString();

          db.prepare(`
            INSERT INTO purchase_orders (
              id, supplier_name_en, supplier_name_ar, warehouse_id, item_id, quantity, unit_cost,
              status, requisition_id, expected_date, created_by_en, created_by_ar, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            poId,
            supplierEn,
            supplierAr,
            warehouseId,
            itemId,
            quantity,
            unitCost,
            initialStatus,
            requisitionId,
            expectedDate,
            actor.en,
            actor.ar,
            notes,
            now,
            now
          );

          insertAuditLog(
            db,
            role,
            "po.create",
            "purchase_order",
            poId,
            `Created purchase order ${poId} (${quantity} × ${item.name_en}) from ${supplierEn}.`,
            `إنشاء أمر شراء ${poId} (${quantity} × ${item.name_ar}) من المورد ${supplierAr}.`,
            actor
          );
        });
        break;
      }

      case "po.updateStatus": {
        assertPerm(role, "po:manage");
        const id = reqStr(payload, "id", 80);
        const nextStatus = reqStr(payload, "status", 24) as PurchaseOrderStatus;
        if (nextStatus !== "ordered" && nextStatus !== "cancelled") {
          throw new ApiError(400, "Invalid purchase order status transition.");
        }
        runTransaction(db, () => {
          const po = db
            .prepare("SELECT status FROM purchase_orders WHERE id = ?")
            .get(id) as { status: string } | undefined;
          if (!po) throw new ApiError(404, "Purchase order not found.");
          if (po.status === "received" || po.status === "cancelled") {
            throw new ApiError(409, "Completed or cancelled purchase orders cannot be modified.");
          }
          if (nextStatus === "ordered" && po.status !== "draft") {
            throw new ApiError(409, "Only draft purchase orders can be marked as ordered.");
          }
          db.prepare("UPDATE purchase_orders SET status = ?, updated_at = ? WHERE id = ?").run(
            nextStatus,
            new Date().toISOString(),
            id
          );
          insertAuditLog(
            db,
            role,
            "po.update",
            "purchase_order",
            id,
            `Updated purchase order ${id} status to ${nextStatus}.`,
            `تحديث حالة أمر الشراء ${id} إلى ${nextStatus}.`,
            actor
          );
        });
        break;
      }

      case "po.receive": {
        assertPerm(role, "po:manage");
        const id = reqStr(payload, "id", 80);
        const batchNumber = reqStr(payload, "batchNumber", 80).toUpperCase();
        const expiryDate = optStr(payload, "expiryDate", 32) || null;
        const notes = optStr(payload, "notes", 400) || null;

        runTransaction(db, () => {
          const po = db
            .prepare("SELECT * FROM purchase_orders WHERE id = ?")
            .get(id) as
            | {
                id: string;
                item_id: string;
                warehouse_id: string;
                quantity: number;
                status: string;
                supplier_name_en: string;
              }
            | undefined;
          if (!po) throw new ApiError(404, "Purchase order not found.");
          if (po.status !== "draft" && po.status !== "ordered") {
            throw new ApiError(409, "Only open purchase orders can be received.");
          }

          const receivedQtyRaw = payload.receivedQty !== undefined
            ? Number(payload.receivedQty)
            : Number(po.quantity);
          if (
            !Number.isSafeInteger(receivedQtyRaw) ||
            receivedQtyRaw < 1 ||
            receivedQtyRaw > 500000 ||
            receivedQtyRaw > Number(po.quantity)
          ) {
            throw new ApiError(400, "Received quantity must be a whole number from 1 up to the purchase order quantity (maximum 500,000).");
          }
          const receivedQty = receivedQtyRaw;
          const item = db
            .prepare("SELECT name_en, name_ar FROM supply_items WHERE id = ?")
            .get(po.item_id) as { name_en: string; name_ar: string } | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");

          const now = new Date().toISOString();
          const todayStr = now.slice(0, 10);
          if (expiryDate) {
            const parsedExpiry = new Date(expiryDate);
            if (
              !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
              Number.isNaN(parsedExpiry.getTime()) ||
              parsedExpiry.toISOString().slice(0, 10) !== expiryDate ||
              expiryDate <= todayStr
            ) {
              throw new ApiError(400, "Received lot expiry must be a valid future YYYY-MM-DD date.");
            }
          }

          assertWarehouseLotBalance(db, po.item_id, po.warehouse_id);
          const matchingLots = db.prepare(
            "SELECT id, quantity, expiry_date, quarantined FROM supply_lots WHERE item_id = ? AND warehouse_id = ? AND UPPER(batch_number) = UPPER(?)"
          ).all(po.item_id, po.warehouse_id, batchNumber) as {
            id: string; quantity: number; expiry_date: string | null; quarantined: number;
          }[];
          if (matchingLots.length > 1) {
            throw new ApiError(409, "Duplicate lot records exist for this batch; reconcile before receiving the purchase order.");
          }
          const existingLot = matchingLots[0];
          if (existingLot) {
            if (existingLot.quarantined === 1) {
              throw new ApiError(409, "This batch is quarantined and cannot receive available stock.");
            }
            if (existingLot.expiry_date !== null && existingLot.expiry_date <= todayStr) {
              throw new ApiError(409, "This batch is expired and cannot receive available stock.");
            }
            if (expiryDate && existingLot.expiry_date && expiryDate !== existingLot.expiry_date) {
              throw new ApiError(409, "This batch already has a different expiry date.");
            }
            if (expiryDate && !existingLot.expiry_date) {
              db.prepare("UPDATE supply_lots SET quantity = ?, expiry_date = ? WHERE id = ?").run(
                Number(existingLot.quantity) + receivedQty,
                expiryDate,
                existingLot.id
              );
            } else {
              db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(
                Number(existingLot.quantity) + receivedQty,
                existingLot.id
              );
            }
          } else {
            db.prepare(`
              INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
              VALUES (?, ?, ?, ?, ?, ?, ?, 0)
            `).run(generateId("LOT"), po.item_id, po.warehouse_id, batchNumber, expiryDate, receivedQty, now);
          }

          db.prepare(`
            UPDATE purchase_orders
            SET status = 'received',
                quantity = ?,
                received_date = ?,
                batch_number = ?,
                expiry_date = ?,
                received_by_en = ?,
                received_by_ar = ?,
                notes = COALESCE(?, notes),
                updated_at = ?
            WHERE id = ?
          `).run(
            receivedQty,
            todayStr,
            batchNumber,
            expiryDate,
            actor.en,
            actor.ar,
            notes,
            now,
            id
          );

          const curStock = db
            .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
            .get(po.item_id, po.warehouse_id) as { quantity: number } | undefined;
          db.prepare(`
            INSERT INTO warehouse_stock (item_id, warehouse_id, quantity)
            VALUES (?, ?, ?)
            ON CONFLICT(item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity
          `).run(po.item_id, po.warehouse_id, (curStock?.quantity ?? 0) + receivedQty);

          const movId = generateId("MOV");
          db.prepare(`
            INSERT INTO stock_movements (
              id, item_id, type, quantity, to_warehouse_id, reference,
              performed_by_en, performed_by_ar, performed_role, timestamp, notes
            ) VALUES (?, ?, 'receipt', ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            movId,
            po.item_id,
            receivedQty,
            po.warehouse_id,
            po.id,
            actor.en,
            actor.ar,
            role,
            now,
            `Received PO ${po.id} from ${po.supplier_name_en} · Lot ${batchNumber}`
          );

          insertAuditLog(
            db,
            role,
            "po.receive",
            "purchase_order",
            po.id,
            `Received ${po.id}: +${receivedQty} × ${item.name_en} (Lot ${batchNumber}).`,
            `استلام أمر الشراء ${po.id}: +${receivedQty} × ${item.name_ar} (تشغيلة ${batchNumber}).`,
            actor
          );
        });
        break;
      }

      case "requisition.create": {
        assertPerm(role, "requisition:create");
        const departmentId = reqStr(payload, "departmentId", 80);
        if (
          actorUserId &&
          (role === "department_custodian" || role === "biomedical_staff") &&
          (!actorDepartmentId || actorDepartmentId !== departmentId)
        ) {
          throw new ApiError(403, "You can only submit requisitions for your assigned department.");
        }
        const locationId = optStr(payload, "locationId", 80) || null;
        const itemId = reqStr(payload, "itemId", 80);
        const warehouseId = reqStr(payload, "warehouseId", 80);
        const qtyRaw = reqNum(payload, "quantity");
        if (qtyRaw < 1 || qtyRaw > 100000) {
          throw new ApiError(400, "Quantity must be between 1 and 100,000.");
        }
        const quantity = Math.floor(qtyRaw);
        const priority = (optStr(payload, "priority", 24) || "routine") as RequisitionPriority;
        if (!VALID_REQ_PRIORITIES.has(priority)) {
          throw new ApiError(400, "Invalid requisition priority.");
        }
        const reason = optStr(payload, "reason", 400) || null;

        let requesterTitleEn: string;
        let requesterTitleAr: string;
        if (payload.requesterTitle && typeof payload.requesterTitle === "object" && !Array.isArray(payload.requesterTitle)) {
          const titleObj = asObj(payload.requesterTitle);
          requesterTitleEn = optStr(titleObj, "en", 120) || getRoleDefinition(role).label.en;
          requesterTitleAr = optStr(titleObj, "ar", 120) || requesterTitleEn;
        } else if (role === "department_custodian") {
          requesterTitleEn = "Head Nurse / Department Custodian";
          requesterTitleAr = "رئيس تمريض / أمين عهدة القسم";
        } else if (role === "biomedical_staff") {
          requesterTitleEn = "Biomedical Engineer";
          requesterTitleAr = "مهندس طبي";
        } else {
          const def = getRoleDefinition(role);
          requesterTitleEn = def.label.en;
          requesterTitleAr = def.label.ar;
        }

        runTransaction(db, () => {
          const dept = db.prepare("SELECT id, name_en, name_ar FROM departments WHERE id = ?").get(departmentId) as
            | { id: string; name_en: string; name_ar: string }
            | undefined;
          if (!dept) throw new ApiError(404, "Selected department not found.");

          const item = db.prepare("SELECT id, name_en, name_ar FROM supply_items WHERE id = ?").get(itemId) as
            | { id: string; name_en: string; name_ar: string }
            | undefined;
          if (!item) throw new ApiError(404, "Selected supply item not found.");

          const wh = db.prepare("SELECT id FROM warehouses WHERE id = ?").get(warehouseId);
          if (!wh) throw new ApiError(404, "Selected warehouse not found.");

          if (locationId) {
            const loc = db
              .prepare("SELECT id, department_id FROM facility_locations WHERE id = ?")
              .get(locationId) as { id: string; department_id: string } | undefined;
            if (!loc) throw new ApiError(404, "Selected room/location not found.");
            if (loc.department_id !== departmentId) {
              throw new ApiError(400, "Selected room does not belong to the requesting department.");
            }
          }

          const id = generateId("REQ");
          const now = new Date().toISOString();
          db.prepare(`
            INSERT INTO requisitions (
              id, department_id, location_id, item_id, warehouse_id, quantity, priority, status,
              requested_by_en, requested_by_ar, requester_role, requester_title_en, requester_title_ar,
              reason, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            id,
            departmentId,
            locationId,
            itemId,
            warehouseId,
            quantity,
            priority,
            actor.en,
            actor.ar,
            role,
            requesterTitleEn,
            requesterTitleAr,
            reason,
            now,
            now
          );
          insertAuditLog(
            db,
            role,
            "requisition.create",
            "requisition",
            id,
            `${requesterTitleEn} submitted ${priority} requisition ${id} for ${quantity} × ${item.name_en} (${dept.name_en}).`,
            `تقديم طلب صرف (${priority}) رقم ${id} بكمية ${quantity} من ${item.name_ar} لقسم ${dept.name_ar}.`,
            actor
          );
        });
        break;
      }

      case "requisition.autoLowStock": {
        assertPerm(role, "requisition:create");
        const targetItemId = optStr(payload, "itemId", 80) || null;
        const preferredDeptId = optStr(payload, "departmentId", 80) || null;
        const preferredWhId = optStr(payload, "warehouseId", 80) || null;
        if (
          actorUserId &&
          (role === "department_custodian" || role === "biomedical_staff") &&
          (!actorDepartmentId || (preferredDeptId && preferredDeptId !== actorDepartmentId))
        ) {
          throw new ApiError(403, "You can only generate requisitions for your assigned department.");
        }

        let createdCount = 0;

        runTransaction(db, () => {
          if (preferredDeptId) {
            const deptExists = db.prepare("SELECT 1 FROM departments WHERE id = ?").get(preferredDeptId);
            if (!deptExists) throw new ApiError(404, "Selected department not found.");
          }
          if (preferredWhId) {
            const whExists = db.prepare("SELECT 1 FROM warehouses WHERE id = ?").get(preferredWhId);
            if (!whExists) throw new ApiError(404, "Selected warehouse not found.");
          }

          const departmentRows = db.prepare("SELECT id, code, name_en, name_ar FROM departments").all() as {
            id: string;
            code: string;
            name_en: string;
            name_ar: string;
          }[];
          const allDepts =
            actorUserId && (role === "department_custodian" || role === "biomedical_staff")
              ? departmentRows.filter((department) => department.id === actorDepartmentId)
              : departmentRows;
          if (allDepts.length === 0) throw new ApiError(400, "No departments configured for this user.");

          const allWarehouses = db.prepare("SELECT id FROM warehouses").all() as { id: string }[];
          if (allWarehouses.length === 0) throw new ApiError(400, "No warehouses configured.");

          let fallbackDeptId = allDepts[0].id;
          if (role === "biomedical_staff") {
            fallbackDeptId = allDepts.find((d) => d.code === "BME")?.id ?? fallbackDeptId;
          } else if (role === "department_custodian") {
            fallbackDeptId = allDepts.find((d) => d.code === "ICU")?.id ?? fallbackDeptId;
          }

          const candidates = (
            targetItemId
              ? db
                  .prepare(
                    "SELECT id, sku, name_en, name_ar, category, min_stock, unit_en, unit_ar FROM supply_items WHERE id = ?"
                  )
                  .all(targetItemId)
              : db
                  .prepare(
                    "SELECT id, sku, name_en, name_ar, category, min_stock, unit_en, unit_ar FROM supply_items"
                  )
                  .all()
          ) as {
            id: string;
            sku: string;
            name_en: string;
            name_ar: string;
            category: string;
            min_stock: number;
            unit_en: string;
            unit_ar: string;
          }[];

          if (targetItemId && candidates.length === 0) {
            throw new ApiError(404, "Supply item not found.");
          }

          const defLabel = getRoleDefinition(role).label;
          const requesterTitleEn =
            role === "department_custodian"
              ? "Head Nurse / Department Custodian"
              : role === "biomedical_staff"
              ? "Biomedical Engineer"
              : defLabel.en;
          const requesterTitleAr =
            role === "department_custodian"
              ? "رئيس تمريض / أمين عهدة القسم"
              : role === "biomedical_staff"
              ? "مهندس طبي"
              : defLabel.ar;

          const now = new Date().toISOString();

          for (const item of candidates) {
            const stockRows = db
              .prepare("SELECT warehouse_id, quantity FROM warehouse_stock WHERE item_id = ?")
              .all(item.id) as { warehouse_id: string; quantity: number }[];
            const totalStock = stockRows.reduce((acc, row) => acc + Number(row.quantity), 0);

            if (totalStock > item.min_stock) {
              if (targetItemId) {
                throw new ApiError(409, "Item stock is currently above its minimum threshold.");
              }
              continue;
            }

            const existingPending = db
              .prepare("SELECT id FROM requisitions WHERE item_id = ? AND status = 'pending' LIMIT 1")
              .get(item.id) as { id: string } | undefined;
            if (existingPending) {
              if (targetItemId) {
                throw new ApiError(409, `A pending requisition (${existingPending.id}) already exists for this item.`);
              }
              continue;
            }

            const targetDeptId =
              preferredDeptId ??
              (item.category === "biomedical_parts"
                ? allDepts.find((d) => d.code === "BME")?.id ?? fallbackDeptId
                : fallbackDeptId);
            const dept = allDepts.find((d) => d.id === targetDeptId) ?? allDepts[0];

            let chosenWhId = preferredWhId ?? allWarehouses[0].id;
            if (!preferredWhId) {
              let bestQty = -1;
              for (const row of stockRows) {
                if (row.quantity > bestQty) {
                  bestQty = row.quantity;
                  chosenWhId = row.warehouse_id;
                }
              }
            }

            const quantity =
              item.min_stock === 0 ? 10 : Math.max(1, item.min_stock * 2 - totalStock);
            const priority: RequisitionPriority = totalStock === 0 ? "critical" : "urgent";
            const reason = `Auto-replenishment triggered below minimum stock (${totalStock}/${item.min_stock} ${item.unit_en}).`;
            const reqId = generateId("REQ");

            db.prepare(`
              INSERT INTO requisitions (
                id, department_id, location_id, item_id, warehouse_id, quantity, priority, status,
                requested_by_en, requested_by_ar, requester_role, requester_title_en, requester_title_ar,
                reason, created_at, updated_at
              ) VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              reqId,
              targetDeptId,
              item.id,
              chosenWhId,
              quantity,
              priority,
              actor.en,
              actor.ar,
              role,
              requesterTitleEn,
              requesterTitleAr,
              reason,
              now,
              now
            );

            insertAuditLog(
              db,
              role,
              "requisition.create",
              "requisition",
              reqId,
              `Auto-generated ${priority} low-stock requisition ${reqId} for ${quantity} × ${item.name_en} (${dept.name_en}).`,
              `إنشاء طلب صرف تلقائي (${priority}) رقم ${reqId} بكمية ${quantity} من ${item.name_ar} لانخفاضه عن الحد الأدنى.`,
              actor
            );
            createdCount += 1;
          }

          if (createdCount === 0) {
            throw new ApiError(409, "All low-stock items already have pending requisitions.");
          }
        });

        extraResponse = { createdCount };
        break;
      }

      case "requisition.review": {
        assertPerm(role, "requisition:approve");
        const id = reqStr(payload, "id", 80);
        const decision = reqStr(payload, "decision", 24);
        const reviewNote = optStr(payload, "note", 400) || null;
        if (decision !== "approved" && decision !== "rejected" && decision !== "fulfilled") {
          throw new ApiError(400, "Invalid requisition decision.");
        }
        runTransaction(db, () => {
          const r = db.prepare("SELECT * FROM requisitions WHERE id = ?").get(id) as
            | Record<string, unknown>
            | undefined;
          if (!r) throw new ApiError(404, "Requisition not found.");
          const currentStatus = String(r.status);
          const existingMovId = typeof r.deducted_movement_id === "string" && r.deducted_movement_id.length > 0
            ? r.deducted_movement_id
            : null;

          if ((decision === "approved" || decision === "rejected") && currentStatus !== "pending") {
            throw new ApiError(409, "Only pending requisitions can be approved or rejected.");
          }
          if (decision === "approved" && existingMovId !== null) {
            throw new ApiError(409, "This requisition already has a recorded stock deduction.");
          }
          if (decision === "fulfilled" && currentStatus !== "approved") {
            throw new ApiError(409, "Only approved requisitions can be marked as fulfilled.");
          }

          const now = new Date().toISOString();
          let deductedMovementId: string | null = null;

          if (decision === "approved" || (decision === "fulfilled" && existingMovId === null)) {
            const itemId = String(r.item_id);
            const whId = String(r.warehouse_id);
            const deptId = String(r.department_id);
            const locId = typeof r.location_id === "string" && r.location_id.length > 0 ? r.location_id : null;
            const qty = Number(r.quantity);
            const { deductedBatches } = deductStockWithFefo(db, itemId, whId, qty);
            const movId = generateId("MOV");
            deductedMovementId = movId;
            const fefoSuffix =
              deductedBatches.length > 0
                ? ` · FEFO: ${deductedBatches.map((b) => `${b.batchNumber} (-${b.taken})`).join(", ")}`
                : "";
            db.prepare(`
              INSERT INTO stock_movements (
                id, item_id, type, quantity, from_warehouse_id, department_id, reference,
                performed_by_en, performed_by_ar, performed_role, timestamp, notes
              ) VALUES (?, ?, 'issue', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              movId,
              itemId,
              qty,
              whId,
              deptId,
              id,
              actor.en,
              actor.ar,
              role,
              now,
              reviewNote ? `${reviewNote}${fefoSuffix}` : `Auto-deducted upon approval of requisition ${id}${fefoSuffix}`
            );

            // If target room/location was specified, credit room supplies automatically
            if (locId) {
              const locExists = db.prepare("SELECT 1 FROM facility_locations WHERE id = ?").get(locId);
              if (locExists) {
                db.prepare(`
                  INSERT INTO location_supplies (id, location_id, item_id, quantity, par_level, notes, updated_at)
                  VALUES (?, ?, ?, ?, 0, ?, ?)
                  ON CONFLICT(location_id, item_id) DO UPDATE SET
                    quantity = location_supplies.quantity + excluded.quantity,
                    notes = COALESCE(excluded.notes, location_supplies.notes),
                    updated_at = excluded.updated_at
                `).run(
                  generateId("locsup"),
                  locId,
                  itemId,
                  qty,
                  `Issued via requisition ${id}`,
                  now
                );
              }
            }
          }

          db.prepare(`
            UPDATE requisitions
            SET status = ?,
                reviewed_by_en = ?,
                reviewed_by_ar = ?,
                review_note = ?,
                deducted_movement_id = COALESCE(?, deducted_movement_id),
                updated_at = ?
            WHERE id = ?
          `).run(decision, actor.en, actor.ar, reviewNote, deductedMovementId, now, id);

          const actionMap = {
            approved: "requisition.approve",
            rejected: "requisition.reject",
            fulfilled: "requisition.fulfill",
          } as const;
          insertAuditLog(
            db,
            role,
            actionMap[decision],
            "requisition",
            id,
            decision === "approved"
              ? `Approved requisition ${id} and auto-deducted ${r.quantity} units (${deductedMovementId}).`
              : `Requisition ${id} marked ${decision}.`,
            decision === "approved"
              ? `اعتماد طلب الصرف ${id} وخصم ${r.quantity} وحدة تلقائياً (${deductedMovementId}).`
              : `تحديث حالة الطلب ${id} إلى ${decision}.`,
            actor
          );
        });
        break;
      }

      case "user.toggleActive": {
        assertPerm(role, "admin:manage");
        const userId = reqStr(payload, "userId", 80);
        runTransaction(db, () => {
          const u = db.prepare("SELECT username, active FROM users WHERE id = ?").get(userId) as
            | { username: string; active: number }
            | undefined;
          if (!u) throw new ApiError(404, "User not found.");
          const nextActive = u.active === 1 ? 0 : 1;
          db.prepare("UPDATE users SET active = ? WHERE id = ?").run(nextActive, userId);
          if (nextActive === 0) {
            db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
          }
          insertAuditLog(
            db,
            role,
            "admin.user_toggle",
            "user",
            userId,
            `${nextActive === 1 ? "Activated" : "Deactivated"} user account ${u.username}.`,
            `${nextActive === 1 ? "تفعيل" : "تعطيل"} حساب المستخدم ${u.username}.`,
            actor
          );
        });
        break;
      }

      case "enterprise.branch_create": {
        if (!hasPermission(role, "enterprise:manage") && !hasPermission(role, "admin:manage")) {
          throw new ApiError(403, "Permission enterprise:manage required.");
        }
        const branchCode = reqStr(payload, "branchCode", 40).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const addrObj = payload.address ? asObj(payload.address) : {};
        const addressEn = optStr(addrObj, "en", 300) || "Yemen";
        const addressAr = optStr(addrObj, "ar", 300) || addressEn;
        const countryCode = optStr(payload, "countryCode", 10) || "YE";
        const cityId = optStr(payload, "cityId", 80) || null;
        const isHeadquarters = Boolean(payload.isHeadquarters);

        runTransaction(db, () => {
          const org = db.prepare("SELECT id FROM organizations LIMIT 1").get() as { id: string } | undefined;
          const orgId = org?.id ?? "org-albarakani-holding";
          const id = generateId("BR");
          db.prepare(`
            INSERT INTO branches (
              id, organization_id, branch_code, name_en, name_ar, country_code,
              city_id, address_en, address_ar, is_headquarters, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
          `).run(
            id,
            orgId,
            branchCode,
            nameEn,
            nameAr,
            countryCode,
            cityId,
            addressEn,
            addressAr,
            isHeadquarters ? 1 : 0,
            new Date().toISOString()
          );
          insertAuditLog(
            db,
            role,
            "enterprise.branch_create",
            "enterprise",
            id,
            `Created branch ${branchCode} (${nameEn}).`,
            `إضافة فرع جديد ${branchCode} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.exchange_rate_add": {
        assertPerm(role, "enterprise:manage");
        const fromCurrency = reqStr(payload, "fromCurrency", 10).toUpperCase();
        const toCurrency = optStr(payload, "toCurrency", 10).toUpperCase() || "YER";
        const rate = reqNum(payload, "rate");
        if (fromCurrency === toCurrency) {
          throw new ApiError(400, "Source and target currencies must be different.");
        }
        if (!Number.isFinite(rate) || rate <= 0 || rate > 1000000000000) {
          throw new ApiError(400, "Exchange rate must be a positive finite value within the supported limit.");
        }
        const fromExists = db.prepare(
          "SELECT code FROM currencies WHERE code = ? AND active = 1"
        ).get(fromCurrency);
        const toExists = db.prepare(
          "SELECT code FROM currencies WHERE code = ? AND active = 1"
        ).get(toCurrency);
        if (!fromExists || !toExists) {
          throw new ApiError(400, "Both currencies must exist and be active before registering an exchange rate.");
        }
        const source = optStr(payload, "source", 140) || "Commercial Central Rate";
        const id = generateId("XR");
        const rateDate = new Date().toISOString().slice(0, 10);

        runTransaction(db, () => {
          const duplicate = db.prepare(
            "SELECT id FROM exchange_rates WHERE from_currency = ? AND to_currency = ? AND rate_date = ?"
          ).get(fromCurrency, toCurrency, rateDate);
          if (duplicate) {
            throw new ApiError(409, "An exchange rate for this currency pair already exists for today.");
          }
          db.prepare(`
            INSERT INTO exchange_rates (id, from_currency, to_currency, rate, rate_date, source, approval_status)
            VALUES (?, ?, ?, ?, ?, ?, 'approved')
          `).run(id, fromCurrency, toCurrency, rate, rateDate, source);
          insertAuditLog(
            db,
            role,
            "enterprise.exchange_rate_add",
            "enterprise",
            id,
            `Registered exchange rate ${fromCurrency}/${toCurrency} = ${rate}.`,
            `تسجيل سعر صرف ${fromCurrency}/${toCurrency} = ${rate}.`,
            actor
          );
        });
        break;
      }

      case "enterprise.person_create": {
        assertPerm(role, "enterprise:manage");
        const employeeCode = reqStr(payload, "employeeCode", 50).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const titleObj = payload.title ? asObj(payload.title) : {};
        const titleEn = optStr(titleObj, "en", 140) || "Staff Custodian";
        const titleAr = optStr(titleObj, "ar", 140) || titleEn;
        const email = optStr(payload, "email", 140) || `${employeeCode.toLowerCase()}@albarakani-efam.ye`;
        const phone = optStr(payload, "phone", 50) || "+967-1-000000";
        const branchId = optStr(payload, "branchId", 80) || "br-sna-hq";
        const departmentId = optStr(payload, "departmentId", 80) || "dept-icu";
        const id = generateId("PER");

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO people (id, employee_code, name_en, name_ar, email, phone, branch_id, department_id, title_en, title_ar, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
          `).run(id, employeeCode, nameEn, nameAr, email, phone, branchId, departmentId, titleEn, titleAr);
          insertAuditLog(
            db,
            role,
            "enterprise.person_create",
            "enterprise",
            id,
            `Added custodian profile ${employeeCode} (${nameEn}).`,
            `إضافة أمين عهدة / موظف ${employeeCode} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.company_create": {
        assertPerm(role, "enterprise:manage");
        const code = reqStr(payload, "code", 50).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const taxReference = reqStr(payload, "taxReference", 80);
        const contactPerson = optStr(payload, "contactPerson", 120) || "Procurement Officer";
        const phone = optStr(payload, "phone", 50) || "+967-1-000000";
        const email = optStr(payload, "email", 120) || `vendor@${code.toLowerCase()}.com`;
        const cityObj = payload.city ? asObj(payload.city) : {};
        const cityEn = optStr(cityObj, "en", 80) || "Sana'a";
        const cityAr = optStr(cityObj, "ar", 80) || "صنعاء";
        const countryCode = optStr(payload, "countryCode", 10) || "YE";
        const id = generateId("CMP");

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO companies (id, code, name_en, name_ar, tax_reference, contact_person, phone, email, city_en, city_ar, country_code, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
          `).run(id, code, nameEn, nameAr, taxReference, contactPerson, phone, email, cityEn, cityAr, countryCode);
          insertAuditLog(
            db,
            role,
            "enterprise.company_create",
            "enterprise",
            id,
            `Registered company/supplier ${code} (${nameEn}) [Tax: ${taxReference}].`,
            `تسجيل شركة / مورد ${code} (${nameAr}) [رقم ضريبي: ${taxReference}].`,
            actor
          );
        });
        break;
      }

      case "enterprise.period_close": {
        if (role !== "system_admin") throw new ApiError(403, "Only a system administrator can close accounting periods.");
        const bookId = reqStr(payload, "bookId", 50);
        const periodCode = reqStr(payload, "periodCode", 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodCode)) throw new ApiError(400, "Accounting period must use YYYY-MM format.");
        if (periodCode > new Date().toISOString().slice(0, 7)) throw new ApiError(400, "Future accounting periods cannot be closed.");
        runTransaction(db, () => {
          const book = db.prepare("SELECT id FROM accounting_books WHERE id = ? AND active = 1").get(bookId);
          if (!book) throw new ApiError(404, "Active accounting book not found.");
          const existing = db.prepare("SELECT status FROM accounting_period_controls WHERE book_id = ? AND period_code = ?").get(bookId, periodCode) as { status: string } | undefined;
          if (existing?.status === "closed") throw new ApiError(409, "Accounting period is already closed.");
          const now = new Date().toISOString();
          db.prepare("INSERT INTO accounting_period_controls (id, book_id, period_code, status, closed_at, closed_by) VALUES (?, ?, ?, 'closed', ?, ?) ON CONFLICT(book_id, period_code) DO UPDATE SET status = 'closed', closed_at = excluded.closed_at, closed_by = excluded.closed_by, reopened_at = NULL, reopened_by = NULL").run(generateId("APC"), bookId, periodCode, now, actor.en);
          insertAuditLog(db, role, "enterprise.period_close", "enterprise", bookId + ":" + periodCode, "Closed accounting period " + periodCode + " for book " + bookId + ".", "إقفال الفترة المحاسبية " + periodCode + " للدفتر " + bookId + ".", actor);
        });
        break;
      }

      case "enterprise.period_reopen": {
        if (role !== "system_admin") throw new ApiError(403, "Only a system administrator can reopen accounting periods.");
        const bookId = reqStr(payload, "bookId", 50);
        const periodCode = reqStr(payload, "periodCode", 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodCode)) throw new ApiError(400, "Accounting period must use YYYY-MM format.");
        runTransaction(db, () => {
          const control = db.prepare("SELECT status FROM accounting_period_controls WHERE book_id = ? AND period_code = ?").get(bookId, periodCode) as { status: string } | undefined;
          if (!control || control.status !== "closed") throw new ApiError(409, "Accounting period is not closed.");
          const now = new Date().toISOString();
          db.prepare("UPDATE accounting_period_controls SET status = 'open', reopened_at = ?, reopened_by = ? WHERE book_id = ? AND period_code = ? AND status = 'closed'").run(now, actor.en, bookId, periodCode);
          insertAuditLog(db, role, "enterprise.period_reopen", "enterprise", bookId + ":" + periodCode, "Reopened accounting period " + periodCode + " for book " + bookId + ".", "إعادة فتح الفترة المحاسبية " + periodCode + " للدفتر " + bookId + ".", actor);
        });
        break;
      }
      case "enterprise.depreciation_run": {
        assertPerm(role, "enterprise:manage");
        const bookId = reqStr(payload, "bookId", 50);
        const periodCode = reqStr(payload, "periodCode", 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodCode)) {
          throw new ApiError(400, "Depreciation period must use YYYY-MM format.");
        }
        const [periodYear, periodMonth] = periodCode.split("-").map(Number);
        const periodEnd = new Date(Date.UTC(periodYear, periodMonth, 0));
        const today = new Date();
        const currentPeriod = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
        if (periodCode > currentPeriod) {
          throw new ApiError(400, "Future depreciation periods cannot be posted.");
        }

        runTransaction(db, () => {
          const book = db.prepare(
            "SELECT id, functional_currency, active FROM accounting_books WHERE id = ?"
          ).get(bookId) as { id: string; functional_currency: string; active: number } | undefined;
          if (!book) throw new ApiError(404, "Accounting book not found.");
          if (book.active !== 1) throw new ApiError(409, "The selected accounting book is inactive.");
          assertAccountingPeriodOpen(db, bookId, periodEnd.toISOString().slice(0, 10));

          const currency = db.prepare(
            "SELECT code, active, minor_unit FROM currencies WHERE code = ?"
          ).get(book.functional_currency) as { code: string; active: number; minor_unit: number } | undefined;
          if (
            !currency ||
            currency.active !== 1 ||
            !Number.isInteger(currency.minor_unit) ||
            currency.minor_unit < 0 ||
            currency.minor_unit > 4
          ) {
            throw new ApiError(409, "The accounting book's functional currency is missing, inactive, or has invalid precision.");
          }
          const scale = 10 ** currency.minor_unit;
          const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * scale) / scale;

          const existingRun = db.prepare(
            "SELECT id FROM depreciation_runs WHERE book_id = ? AND period_code = ?"
          ).get(bookId, periodCode) as { id: string } | undefined;
          if (existingRun) {
            throw new ApiError(409, `A depreciation run already exists for period ${periodCode} in this book.`);
          }

          const settings = db.prepare(`
            SELECT s.*, a.category, a.status AS asset_status
            FROM asset_book_settings s
            INNER JOIN assets a ON a.id = s.asset_id
            WHERE s.book_id = ? AND s.current_book_value > s.residual_value
            ORDER BY s.asset_id
          `).all(bookId) as {
            id: string;
            asset_id: string;
            book_id: string;
            depreciable_basis: number;
            residual_value: number;
            useful_life_years: number;
            accumulated_depreciation: number;
            current_book_value: number;
            start_date: string;
            category: string;
            asset_status: string;
          }[];

          if (settings.length === 0) {
            throw new ApiError(400, "No depreciable asset settings with remaining book value found for this book.");
          }

          const policies = db.prepare(
            "SELECT code, method, useful_life_years, rate_percent, effective_from FROM depreciation_policies WHERE book_id = ?"
          ).all(bookId) as {
            code: string; method: string; useful_life_years: number; rate_percent: number; effective_from: string;
          }[];
          const policyByCode = new Map(policies.map((policy) => [policy.code, policy]));
          const runId = generateId("RUN");
          const jeId = generateId("JE");
          const now = new Date().toISOString();
          let totalDep = 0;
          let assetCount = 0;
          const depreciationByAccount = new Map<string, {
            expenseAccountId: string;
            accumulatedAccountId: string;
            amount: number;
          }>();
          // The run header must exist before detail rows because run_id is a foreign key.
          db.prepare(`
            INSERT INTO depreciation_runs (id, book_id, period_code, total_depreciation, assets_count, status, run_date, journal_entry_id)
            VALUES (?, ?, ?, 0, 0, 'draft', ?, ?)
          `).run(runId, bookId, periodCode, now, jeId);

          const insLine = db.prepare(`
            INSERT INTO depreciation_run_lines (
              id, run_id, asset_id, opening_book_value, depreciation_amount,
              accumulated_depreciation, closing_book_value, method_applied
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);
          const updSetting = db.prepare(`
            UPDATE asset_book_settings
            SET accumulated_depreciation = ?, current_book_value = ?
            WHERE id = ?
          `);

          for (const s of settings) {
            if (s.asset_status === "retired" || s.asset_status === "deactivated") continue;
            const basis = Number(s.depreciable_basis);
            const residual = Number(s.residual_value);
            const opening = Number(s.current_book_value);
            const accumulated = Number(s.accumulated_depreciation);
            const life = Number(s.useful_life_years);
            const startDate = new Date(`${s.start_date}T00:00:00.000Z`);
            if (
              !Number.isFinite(basis) || basis <= 0 ||
              !Number.isFinite(residual) || residual < 0 || residual >= basis ||
              !Number.isFinite(opening) || opening <= residual ||
              !Number.isFinite(accumulated) || accumulated < 0 ||
              accumulated > basis - residual + 1 / scale ||
              opening > basis - accumulated + 1 / scale ||
              !Number.isFinite(life) || life <= 0 ||
              Number.isNaN(startDate.getTime()) ||
              startDate.toISOString().slice(0, 10) !== s.start_date
            ) {
              throw new ApiError(409, `Invalid depreciation basis or dates for asset ${s.asset_id}; correct its book settings before posting.`);
            }
            if (s.start_date.slice(0, 7) > periodCode) continue;

            const categoryCode = s.category === "medical"
              ? (bookId === "bk-tax" ? "POL-TAX-MED" : "POL-FIN-MED")
              : s.category === "it_equipment"
                ? (bookId === "bk-tax" ? "POL-TAX-IT" : "POL-FIN-IT")
                : "";
            const policy = categoryCode ? policyByCode.get(categoryCode) : undefined;
            const method = policy?.method || "straight_line";
            if (method !== "straight_line" && method !== "declining_balance") {
              throw new ApiError(409, `Unsupported depreciation method for asset ${s.asset_id}: ${method}.`);
            }
            const usefulLife = Number(policy?.useful_life_years || life);
            const effectiveFrom = policy?.effective_from || s.start_date;
            if (effectiveFrom.slice(0, 7) > periodCode) continue;
            if (!Number.isFinite(usefulLife) || usefulLife <= 0) {
              throw new ApiError(409, `Invalid useful life for asset ${s.asset_id}.`);
            }

            const calculation = calculateMonthlyDepreciation({
              depreciableBasis: basis,
              residualValue: residual,
              openingBookValue: opening,
              accumulatedDepreciation: accumulated,
              usefulLifeYears: usefulLife,
              method,
              ratePercent: policy ? Number(policy.rate_percent) : undefined,
              scale,
            });
            const depAmount = calculation.depreciationAmount;
            if (!Number.isFinite(depAmount) || depAmount < 0) {
              throw new ApiError(409, `Calculated depreciation is invalid for asset ${s.asset_id}.`);
            }
            if (depAmount === 0) continue;

            const closing = calculation.closingBookValue;
            const nextAccumulated = calculation.accumulatedDepreciation;
            if (closing < residual - 1 / scale || nextAccumulated > basis - residual + 1 / scale) {
              throw new ApiError(409, `Depreciation would exceed the depreciable amount for asset ${s.asset_id}.`);
            }
            const accountMapping = s.category === "medical"
              ? { expenseAccountId: "acc-6500", accumulatedAccountId: "acc-1590" }
              : s.category === "it_equipment"
                ? { expenseAccountId: "acc-6510", accumulatedAccountId: "acc-1591" }
                : null;
            if (!accountMapping) {
              throw new ApiError(409, `No depreciation expense/accumulated account mapping is configured for asset category ${s.category} (asset ${s.asset_id}).`);
            }
            const mappingKey = `${accountMapping.expenseAccountId}:${accountMapping.accumulatedAccountId}`;
            const mapped = depreciationByAccount.get(mappingKey);
            depreciationByAccount.set(mappingKey, {
              ...accountMapping,
              amount: roundMoney((mapped?.amount ?? 0) + depAmount),
            });

            totalDep = roundMoney(totalDep + depAmount);
            assetCount += 1;
            insLine.run(generateId("DRL"), runId, s.asset_id, opening, depAmount, nextAccumulated, closing, method);
            updSetting.run(nextAccumulated, closing, s.id);
          }

          if (assetCount === 0 || totalDep <= 0) {
            throw new ApiError(400, "No eligible depreciation amount exists for the selected period.");
          }

          for (const mapping of depreciationByAccount.values()) {
            const expenseAccount = db.prepare(
              "SELECT id, type, is_active FROM chart_of_accounts WHERE id = ?"
            ).get(mapping.expenseAccountId) as { id: string; type: string; is_active: number } | undefined;
            const accumulatedAccount = db.prepare(
              "SELECT id, type, is_active FROM chart_of_accounts WHERE id = ?"
            ).get(mapping.accumulatedAccountId) as { id: string; type: string; is_active: number } | undefined;
            if (!expenseAccount || expenseAccount.type !== "expense" || expenseAccount.is_active !== 1) {
              throw new ApiError(409, `Configured depreciation expense account ${mapping.expenseAccountId} is missing, inactive, or not an expense account.`);
            }
            if (!accumulatedAccount || accumulatedAccount.type !== "asset" || accumulatedAccount.is_active !== 1) {
              throw new ApiError(409, `Configured accumulated depreciation account ${mapping.accumulatedAccountId} is missing, inactive, or not an asset account.`);
            }
          }

          const entryNum = `JE-${bookId.toUpperCase()}-DEP-${periodCode.replace("-", "")}`;
          const descEn = `Depreciation Run — ${periodCode}`;
          const descAr = `قيد الإهلاك للفترة ${periodCode}`;
          db.prepare(`
            UPDATE depreciation_runs
            SET total_depreciation = ?, assets_count = ?, status = 'posted'
            WHERE id = ? AND status = 'draft'
          `).run(totalDep, assetCount, runId);

          db.prepare(`
            INSERT INTO journal_entries (id, book_id, entry_number, accounting_date, description_en, description_ar, total_debit, total_credit, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?)
          `).run(jeId, bookId, entryNum, periodEnd.toISOString().slice(0, 10), descEn, descAr, totalDep, totalDep, now);

          const insertJournalLine = db.prepare(`
            INSERT INTO journal_lines (id, entry_id, account_id, debit, credit, currency_code, functional_amount, branch_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
          `);
          for (const mapping of depreciationByAccount.values()) {
            insertJournalLine.run(
              generateId("JEL"), jeId, mapping.expenseAccountId, mapping.amount, 0,
              book.functional_currency, mapping.amount
            );
            insertJournalLine.run(
              generateId("JEL"), jeId, mapping.accumulatedAccountId, 0, mapping.amount,
              book.functional_currency, mapping.amount
            );
          }

          insertAuditLog(
            db,
            role,
            "enterprise.depreciation_run",
            "enterprise",
            runId,
            `Posted depreciation run for ${bookId} (${periodCode}): ${totalDep} ${book.functional_currency} across ${assetCount} assets. Generated balanced entry ${entryNum}.`,
            `اعتماد دورة إهلاك ${bookId} (${periodCode}): ${totalDep} ${book.functional_currency} على ${assetCount} أصل. إنشاء القيد المتوازن ${entryNum}.`,
            actor
          );
        });
        break;
      }

      case "enterprise.journal_entry_create": {
        assertPerm(role, "enterprise:manage");
        const bookId = reqStr(payload, "bookId", 50);
        const entryNumber = reqStr(payload, "entryNumber", 50);
        const accountingDate = reqStr(payload, "accountingDate", 10);
        const descObj = asObj(payload.description);
        const descriptionEn = reqStr(descObj, "en", 200);
        const descriptionAr = optStr(descObj, "ar", 200) || descriptionEn;
        const rawLines = Array.isArray(payload.lines) ? (payload.lines as Record<string, unknown>[]) : [];

        if (rawLines.length < 2 || rawLines.length > 200) {
          throw new ApiError(400, "Journal entry must contain between 2 and 200 lines.");
        }
        const parsedDate = new Date(accountingDate);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(accountingDate) ||
          Number.isNaN(parsedDate.getTime()) ||
          parsedDate.toISOString().slice(0, 10) !== accountingDate
        ) {
          throw new ApiError(400, "Accounting date must be a valid YYYY-MM-DD date.");
        }

        const book = db.prepare(
          "SELECT id, functional_currency, active FROM accounting_books WHERE id = ?"
        ).get(bookId) as { id: string; functional_currency: string; active: number } | undefined;
        if (!book) throw new ApiError(404, "Accounting book not found.");
        if (book.active !== 1) throw new ApiError(409, "The selected accounting book is inactive.");
        const functionalCurrency = db.prepare(
          "SELECT code, active, minor_unit FROM currencies WHERE code = ?"
        ).get(book.functional_currency) as { code: string; active: number; minor_unit: number } | undefined;
        if (
          !functionalCurrency ||
          functionalCurrency.active !== 1 ||
          !Number.isInteger(functionalCurrency.minor_unit) ||
          functionalCurrency.minor_unit < 0 ||
          functionalCurrency.minor_unit > 4
        ) {
          throw new ApiError(409, "The accounting book's functional currency is missing, inactive, or has invalid precision.");
        }
        const roundMoney = (value: number, minorUnit: number) => {
          const scale = 10 ** minorUnit;
          return Math.round((value + Number.EPSILON) * scale) / scale;
        };

        const validatedLines = rawLines.map((line, index) => {
          const accountId = reqStr(line, "accountId", 80);
          const currencyCode = optStr(line, "currencyCode", 10) || book.functional_currency;
          const currency = db.prepare(
            "SELECT code, active, minor_unit FROM currencies WHERE code = ?"
          ).get(currencyCode) as { code: string; active: number; minor_unit: number } | undefined;
          if (
            !currency ||
            currency.active !== 1 ||
            !Number.isInteger(currency.minor_unit) ||
            currency.minor_unit < 0 ||
            currency.minor_unit > 4
          ) {
            throw new ApiError(400, `Journal line ${index + 1}: currency ${currencyCode} is missing, inactive, or has invalid precision.`);
          }
          const debitRaw = reqNum(line, "debit");
          const creditRaw = reqNum(line, "credit");
          if (debitRaw < 0 || creditRaw < 0) {
            throw new ApiError(400, `Journal line ${index + 1}: debit and credit cannot be negative.`);
          }
          const debit = roundMoney(debitRaw, currency.minor_unit);
          const credit = roundMoney(creditRaw, currency.minor_unit);
          if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
            throw new ApiError(400, `Journal line ${index + 1}: enter either a debit or a credit, not both or neither.`);
          }
          if (
            debitRaw > 1000000000000 ||
            creditRaw > 1000000000000 ||
            !Number.isFinite(debitRaw) ||
            !Number.isFinite(creditRaw)
          ) {
            throw new ApiError(400, `Journal line ${index + 1}: amounts exceed the supported limit.`);
          }
          if (
            Math.abs(debitRaw - debit) > 0.000001 ||
            Math.abs(creditRaw - credit) > 0.000001
          ) {
            throw new ApiError(400, `Journal line ${index + 1}: amounts may have at most ${currency.minor_unit} decimal places.`);
          }

          const account = db.prepare(
            "SELECT id, is_active FROM chart_of_accounts WHERE id = ?"
          ).get(accountId) as { id: string; is_active: number } | undefined;
          if (!account) throw new ApiError(400, `Journal line ${index + 1}: account ${accountId} does not exist.`);
          if (account.is_active !== 1) throw new ApiError(409, `Journal line ${index + 1}: account ${accountId} is inactive.`);

          const amount = debit > 0 ? debit : credit;
          let exchangeRate = 1;
          if (currencyCode !== book.functional_currency) {
            const directRate = db.prepare(`
              SELECT rate FROM exchange_rates
              WHERE from_currency = ? AND to_currency = ? AND rate_date <= ? AND approval_status = 'approved'
              ORDER BY rate_date DESC LIMIT 1
            `).get(currencyCode, book.functional_currency, accountingDate) as { rate: number } | undefined;
            if (directRate && Number(directRate.rate) > 0) {
              exchangeRate = Number(directRate.rate);
            } else {
              const inverseRate = db.prepare(`
                SELECT rate FROM exchange_rates
                WHERE from_currency = ? AND to_currency = ? AND rate_date <= ? AND approval_status = 'approved'
                ORDER BY rate_date DESC LIMIT 1
              `).get(book.functional_currency, currencyCode, accountingDate) as { rate: number } | undefined;
              if (!inverseRate || Number(inverseRate.rate) <= 0) {
                throw new ApiError(400, `Journal line ${index + 1}: no approved exchange rate for ${currencyCode} on ${accountingDate}.`);
              }
              exchangeRate = 1 / Number(inverseRate.rate);
            }
          }
          const functionalAmount = roundMoney(amount * exchangeRate, functionalCurrency.minor_unit);
          if (!Number.isFinite(functionalAmount) || functionalAmount <= 0) {
            throw new ApiError(400, `Journal line ${index + 1}: calculated functional amount is invalid.`);
          }

          const branchId = optStr(line, "branchId", 80) || null;
          if (branchId) {
            const branch = db.prepare(
              "SELECT id FROM branches WHERE id = ? AND status = 'active'"
            ).get(branchId);
            if (!branch) throw new ApiError(400, `Journal line ${index + 1}: branch ${branchId} is missing or inactive.`);
          }

          const assetId = optStr(line, "assetId", 80) || null;
          if (assetId && !db.prepare("SELECT 1 FROM assets WHERE id = ?").get(assetId)) {
            throw new ApiError(400, `Journal line ${index + 1}: linked asset ${assetId} does not exist.`);
          }

          return { accountId, debit, credit, currencyCode, functionalAmount, branchId, assetId };
        });

        const sumDebit = roundMoney(
          validatedLines.reduce((sum, line) => sum + (line.debit > 0 ? line.functionalAmount : 0), 0),
          functionalCurrency.minor_unit
        );
        const sumCredit = roundMoney(
          validatedLines.reduce((sum, line) => sum + (line.credit > 0 ? line.functionalAmount : 0), 0),
          functionalCurrency.minor_unit
        );
        if (sumDebit <= 0 || sumCredit <= 0 || Math.abs(sumDebit - sumCredit) > 0.000001) {
          throw new ApiError(
            400,
            `Functional-currency imbalance: debit (${sumDebit}) must equal credit (${sumCredit}) and be greater than zero.`
          );
        }

        runTransaction(db, () => {
          // Serialize the period-open check with journal insertion so a concurrent
          // period close cannot slip between validation and posting.
          assertAccountingPeriodOpen(db, bookId, accountingDate);
          const duplicate = db.prepare(
            "SELECT 1 FROM journal_entries WHERE entry_number = ?"
          ).get(entryNumber);
          if (duplicate) throw new ApiError(409, "Journal entry number already exists.");

          const id = generateId("JE");
          db.prepare(`
            INSERT INTO journal_entries (id, book_id, entry_number, accounting_date, description_en, description_ar, total_debit, total_credit, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?)
          `).run(id, bookId, entryNumber, accountingDate, descriptionEn, descriptionAr, sumDebit, sumCredit, new Date().toISOString());

          const insJl = db.prepare(`
            INSERT INTO journal_lines (id, entry_id, account_id, debit, credit, currency_code, functional_amount, branch_id, asset_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const line of validatedLines) {
            insJl.run(
              generateId("JEL"),
              id,
              line.accountId,
              line.debit,
              line.credit,
              line.currencyCode,
              line.functionalAmount,
              line.branchId,
              line.assetId
            );
          }
          insertAuditLog(
            db,
            role,
            "enterprise.journal_entry_create",
            "enterprise",
            id,
            `Posted manual journal entry ${entryNumber} (Balanced: ${sumDebit} ${book.functional_currency}).`,
            `ترحيل قيد يومية متوازن ${entryNumber} (المبلغ: ${sumDebit} ${book.functional_currency}).`,
            actor
          );
        });
        break;
      }

      case "asset.delete": {
        assertPerm(role, "asset:deactivate");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT id, name_en, name_ar, serial_number FROM assets WHERE id = ?").get(id) as
            | { id: string; name_en: string; name_ar: string; serial_number: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Asset not found.");
          const custodyRef = db.prepare("SELECT COUNT(*) as cnt FROM custody_records WHERE asset_id = ?").get(id) as { cnt: number };
          const depRef = db.prepare("SELECT COUNT(*) as cnt FROM depreciation_run_lines WHERE asset_id = ?").get(id) as { cnt: number };
          const jeRef = db.prepare("SELECT COUNT(*) as cnt FROM journal_lines WHERE asset_id = ?").get(id) as { cnt: number };
          const documentRef = db.prepare("SELECT COUNT(*) as cnt FROM asset_documents WHERE asset_id = ?").get(id) as { cnt: number };
          const maintenanceRef = db.prepare("SELECT COUNT(*) as cnt FROM maintenance_orders WHERE asset_id = ?").get(id) as { cnt: number };
          const auditRef = db.prepare(
            "SELECT (SELECT COUNT(*) FROM audit_items WHERE UPPER(code) IN (UPPER(?), UPPER(?))) + (SELECT COUNT(*) FROM annual_count_entries WHERE UPPER(code) IN (UPPER(?), UPPER(?))) AS cnt"
          ).get(id, existing.serial_number, id, existing.serial_number) as { cnt: number };
          if (
            custodyRef.cnt > 0 ||
            depRef.cnt > 0 ||
            jeRef.cnt > 0 ||
            documentRef.cnt > 0 ||
            maintenanceRef.cnt > 0 ||
            auditRef.cnt > 0
          ) {
            throw new ApiError(
              409,
              "This asset has linked custody, depreciation, GL, document, maintenance, or audit history and cannot be deleted. Deactivate it instead."
            );
          }
          db.prepare("DELETE FROM asset_book_settings WHERE asset_id = ?").run(id);
          db.prepare("DELETE FROM assets WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "asset.delete",
            "asset",
            id,
            `Deleted unreferenced asset ${id} (${existing.name_en}).`,
            `حذف الأصل غير المرتبط ${id} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "supply.update": {
        assertPerm(role, "inventory:create");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM supply_items WHERE id = ?").get(id) as
          | Record<string, unknown>
          | undefined;
        if (!existing) throw new ApiError(404, "Supply item not found.");
        const category = (optStr(payload, "category", 40) || String(existing.category)) as SupplyItem["category"];
        if (!VALID_SUPPLY_CATS.has(category)) throw new ApiError(400, "Invalid supply category.");
        const nameObj = payload.name ? asObj(payload.name) : null;
        const unitObj = payload.unit ? asObj(payload.unit) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const unitEn = unitObj ? reqStr(unitObj, "en", 60) : String(existing.unit_en);
        const unitAr = unitObj ? optStr(unitObj, "ar", 60) || unitEn : String(existing.unit_ar);
        const minStock =
          payload.minStock !== undefined ? Math.max(0, Math.floor(reqNum(payload, "minStock"))) : Number(existing.min_stock);
        const unitCost =
          payload.unitCost !== undefined ? Math.max(0, reqNum(payload, "unitCost")) : Number(existing.unit_cost);
        const batchNumber = optStr(payload, "batchNumber", 80) || String(existing.batch_number);
        const expiryDate =
          payload.expiryDate !== undefined ? optStr(payload, "expiryDate", 32) || null : (existing.expiry_date as string | null);

        runTransaction(db, () => {
          db.prepare(`
            UPDATE supply_items
            SET name_en = ?, name_ar = ?, category = ?, unit_en = ?, unit_ar = ?,
                min_stock = ?, batch_number = ?, expiry_date = ?, unit_cost = ?
            WHERE id = ?
          `).run(nameEn, nameAr, category, unitEn, unitAr, minStock, batchNumber, expiryDate, unitCost, id);
          insertAuditLog(
            db,
            role,
            "inventory.update",
            "supply",
            id,
            `Updated supply item ${id} (${nameEn}).`,
            `تحديث الصنف المخزني ${id} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "supply.delete": {
        assertPerm(role, "inventory:create");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT id, sku, name_en, name_ar FROM supply_items WHERE id = ?").get(id) as
            | { id: string; sku: string; name_en: string; name_ar: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Supply item not found.");
          const movRef = db.prepare("SELECT COUNT(*) as cnt FROM stock_movements WHERE item_id = ?").get(id) as { cnt: number };
          const reqRef = db.prepare("SELECT COUNT(*) as cnt FROM requisitions WHERE item_id = ?").get(id) as { cnt: number };
          const poRef = db.prepare("SELECT COUNT(*) as cnt FROM purchase_orders WHERE item_id = ?").get(id) as { cnt: number };
          const partRef = db.prepare("SELECT COUNT(*) as cnt FROM maintenance_parts WHERE item_id = ?").get(id) as { cnt: number };
          const lotRef = db.prepare("SELECT COUNT(*) as cnt FROM supply_lots WHERE item_id = ?").get(id) as { cnt: number };
          const stockRef = db.prepare("SELECT COUNT(*) as cnt FROM warehouse_stock WHERE item_id = ? AND quantity > 0").get(id) as { cnt: number };
          const locationRef = db.prepare("SELECT COUNT(*) as cnt FROM location_supplies WHERE item_id = ? AND quantity > 0").get(id) as { cnt: number };
          const auditRef = db.prepare(
            "SELECT (SELECT COUNT(*) FROM audit_items WHERE UPPER(code) IN (UPPER(?), UPPER(?))) + (SELECT COUNT(*) FROM annual_count_entries WHERE UPPER(code) IN (UPPER(?), UPPER(?))) AS cnt"
          ).get(id, existing.sku, id, existing.sku) as { cnt: number };
          if (
            movRef.cnt > 0 ||
            reqRef.cnt > 0 ||
            poRef.cnt > 0 ||
            partRef.cnt > 0 ||
            lotRef.cnt > 0 ||
            stockRef.cnt > 0 ||
            locationRef.cnt > 0 ||
            auditRef.cnt > 0
          ) {
            throw new ApiError(
              409,
              "This supply item has linked movements, stock lots/balances, requisitions, purchase orders, location allocations, maintenance, or audit history and cannot be deleted."
            );
          }
          db.prepare("DELETE FROM supply_items WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "inventory.delete",
            "supply",
            id,
            `Deleted supply item ${existing.sku} (${existing.name_en}).`,
            `حذف الصنف المخزني ${existing.sku} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.org_update": {
        assertPerm(role, "enterprise:manage");
        const org = db.prepare("SELECT * FROM organizations LIMIT 1").get() as Record<string, unknown> | undefined;
        if (!org) throw new ApiError(404, "Organization record not found.");
        const legalObj = payload.legalName ? asObj(payload.legalName) : null;
        const cityObj = payload.city ? asObj(payload.city) : null;
        const legalNameEn = legalObj ? reqStr(legalObj, "en", 200) : String(org.legal_name_en);
        const legalNameAr = legalObj ? optStr(legalObj, "ar", 200) || legalNameEn : String(org.legal_name_ar);
        const registrationRef = optStr(payload, "registrationRef", 100) || String(org.registration_ref);
        const taxNumber = optStr(payload, "taxNumber", 100) || String(org.tax_number);
        const fiscalYearStart = optStr(payload, "fiscalYearStart", 16) || String(org.fiscal_year_start);
        const timezone = optStr(payload, "timezone", 80) || String(org.timezone);
        const cityEn = cityObj ? optStr(cityObj, "en", 100) || String(org.city_en) : String(org.city_en);
        const cityAr = cityObj ? optStr(cityObj, "ar", 100) || cityEn : String(org.city_ar);
        const status = optStr(payload, "status", 20) === "suspended" ? "suspended" : "active";

        runTransaction(db, () => {
          db.prepare(`
            UPDATE organizations
            SET legal_name_en = ?, legal_name_ar = ?, registration_ref = ?, tax_number = ?,
                fiscal_year_start = ?, timezone = ?, city_en = ?, city_ar = ?, status = ?
            WHERE id = ?
          `).run(
            legalNameEn,
            legalNameAr,
            registrationRef,
            taxNumber,
            fiscalYearStart,
            timezone,
            cityEn,
            cityAr,
            status,
            String(org.id)
          );
          insertAuditLog(
            db,
            role,
            "enterprise.org_update",
            "enterprise",
            String(org.id),
            `Updated organization profile (${legalNameEn}).`,
            `تحديث بيانات الكيان المؤسسي (${legalNameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.branch_update": {
        if (!hasPermission(role, "enterprise:manage") && !hasPermission(role, "admin:manage")) {
          throw new ApiError(403, "Permission enterprise:manage required.");
        }
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM branches WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!existing) throw new ApiError(404, "Branch not found.");
        const branchCode = (optStr(payload, "branchCode", 40) || String(existing.branch_code)).toUpperCase();
        const nameObj = payload.name ? asObj(payload.name) : null;
        const addrObj = payload.address ? asObj(payload.address) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const addressEn = addrObj ? optStr(addrObj, "en", 300) || String(existing.address_en) : String(existing.address_en);
        const addressAr = addrObj ? optStr(addrObj, "ar", 300) || addressEn : String(existing.address_ar);
        const cityId = payload.cityId !== undefined ? optStr(payload, "cityId", 80) || null : (existing.city_id as string | null);
        const countryCode = optStr(payload, "countryCode", 10) || String(existing.country_code);
        const isHq = payload.isHeadquarters !== undefined ? Boolean(payload.isHeadquarters) : Number(existing.is_headquarters) === 1;
        const status = optStr(payload, "status", 20) === "inactive" ? "inactive" : "active";

        runTransaction(db, () => {
          db.prepare(`
            UPDATE branches
            SET branch_code = ?, name_en = ?, name_ar = ?, country_code = ?, city_id = ?,
                address_en = ?, address_ar = ?, is_headquarters = ?, status = ?
            WHERE id = ?
          `).run(branchCode, nameEn, nameAr, countryCode, cityId, addressEn, addressAr, isHq ? 1 : 0, status, id);
          insertAuditLog(
            db,
            role,
            "enterprise.branch_update",
            "enterprise",
            id,
            `Updated branch ${branchCode} (${nameEn}).`,
            `تحديث بيانات الفرع ${branchCode} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.branch_delete": {
        if (!hasPermission(role, "enterprise:manage") && !hasPermission(role, "admin:manage")) {
          throw new ApiError(403, "Permission enterprise:manage required.");
        }
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT branch_code, name_en, name_ar, is_headquarters FROM branches WHERE id = ?").get(id) as
            | { branch_code: string; name_en: string; name_ar: string; is_headquarters: number }
            | undefined;
          if (!existing) throw new ApiError(404, "Branch not found.");
          if (existing.is_headquarters === 1) {
            throw new ApiError(409, "The headquarters branch cannot be deleted.");
          }
          const ccCnt = (db.prepare("SELECT COUNT(*) as cnt FROM cost_centers WHERE branch_id = ?").get(id) as { cnt: number }).cnt;
          const pplCnt = (db.prepare("SELECT COUNT(*) as cnt FROM people WHERE branch_id = ?").get(id) as { cnt: number }).cnt;
          const jlCnt = (db.prepare("SELECT COUNT(*) as cnt FROM journal_lines WHERE branch_id = ?").get(id) as { cnt: number }).cnt;
          if (ccCnt > 0 || pplCnt > 0 || jlCnt > 0) {
            throw new ApiError(
              409,
              "Cannot delete branch referenced by cost centers, personnel, or GL journal lines."
            );
          }
          db.prepare("DELETE FROM branches WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "enterprise.branch_delete",
            "enterprise",
            id,
            `Deleted branch ${existing.branch_code} (${existing.name_en}).`,
            `حذف الفرع ${existing.branch_code} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.cost_center_create": {
        assertPerm(role, "enterprise:manage");
        const branchId = reqStr(payload, "branchId", 80);
        const code = reqStr(payload, "code", 40).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const managerName = optStr(payload, "managerName", 140) || "Department Head";
        const id = generateId("CC");

        runTransaction(db, () => {
          const br = db.prepare("SELECT id FROM branches WHERE id = ?").get(branchId);
          if (!br) throw new ApiError(400, "Selected branch does not exist.");
          db.prepare(`
            INSERT INTO cost_centers (id, branch_id, code, name_en, name_ar, manager_name)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(id, branchId, code, nameEn, nameAr, managerName);
          insertAuditLog(
            db,
            role,
            "enterprise.cost_center_create",
            "enterprise",
            id,
            `Created cost center ${code} (${nameEn}).`,
            `إضافة مركز التكلفة ${code} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.cost_center_update": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM cost_centers WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!existing) throw new ApiError(404, "Cost center not found.");
        const branchId = optStr(payload, "branchId", 80) || String(existing.branch_id);
        const code = (optStr(payload, "code", 40) || String(existing.code)).toUpperCase();
        const nameObj = payload.name ? asObj(payload.name) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const managerName = optStr(payload, "managerName", 140) || String(existing.manager_name);

        runTransaction(db, () => {
          db.prepare(`
            UPDATE cost_centers
            SET branch_id = ?, code = ?, name_en = ?, name_ar = ?, manager_name = ?
            WHERE id = ?
          `).run(branchId, code, nameEn, nameAr, managerName, id);
          insertAuditLog(
            db,
            role,
            "enterprise.cost_center_update",
            "enterprise",
            id,
            `Updated cost center ${code} (${nameEn}).`,
            `تحديث مركز التكلفة ${code} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.cost_center_delete": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT code, name_en, name_ar FROM cost_centers WHERE id = ?").get(id) as
            | { code: string; name_en: string; name_ar: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Cost center not found.");
          db.prepare("DELETE FROM cost_centers WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "enterprise.cost_center_delete",
            "enterprise",
            id,
            `Deleted cost center ${existing.code} (${existing.name_en}).`,
            `حذف مركز التكلفة ${existing.code} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.exchange_rate_update": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM exchange_rates WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!existing) throw new ApiError(404, "Exchange rate not found.");
        const fromCurrency = (optStr(payload, "fromCurrency", 10) || String(existing.from_currency)).toUpperCase();
        const toCurrency = (optStr(payload, "toCurrency", 10) || String(existing.to_currency)).toUpperCase();
        const rate = payload.rate !== undefined ? reqNum(payload, "rate") : Number(existing.rate);
        if (fromCurrency === toCurrency) {
          throw new ApiError(400, "Source and target currencies must be different.");
        }
        if (!Number.isFinite(rate) || rate <= 0 || rate > 1000000000000) {
          throw new ApiError(400, "Exchange rate must be a positive finite value within the supported limit.");
        }
        const fromExists = db.prepare(
          "SELECT code FROM currencies WHERE code = ? AND active = 1"
        ).get(fromCurrency);
        const toExists = db.prepare(
          "SELECT code FROM currencies WHERE code = ? AND active = 1"
        ).get(toCurrency);
        if (!fromExists || !toExists) {
          throw new ApiError(400, "Both currencies must exist and be active before updating an exchange rate.");
        }
        const source = optStr(payload, "source", 140) || String(existing.source);
        const rateDate = optStr(payload, "rateDate", 10) || String(existing.rate_date);
        const parsedRateDate = new Date(rateDate);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(rateDate) ||
          Number.isNaN(parsedRateDate.getTime()) ||
          parsedRateDate.toISOString().slice(0, 10) !== rateDate
        ) {
          throw new ApiError(400, "Exchange rate date must be a valid YYYY-MM-DD date.");
        }
        const rawStatus = optStr(payload, "approvalStatus", 20);
        if (rawStatus && !["pending", "rejected", "approved"].includes(rawStatus)) {
          throw new ApiError(400, "Invalid exchange-rate approval status.");
        }
        const approvalStatus = rawStatus || String(existing.approval_status);

        runTransaction(db, () => {
          const duplicate = db.prepare(
            "SELECT id FROM exchange_rates WHERE from_currency = ? AND to_currency = ? AND rate_date = ? AND id <> ?"
          ).get(fromCurrency, toCurrency, rateDate, id);
          if (duplicate) {
            throw new ApiError(409, "Another exchange rate already exists for this currency pair and date.");
          }
          const potentiallyReferenced = db.prepare(`
            SELECT COUNT(*) AS count
            FROM journal_lines l
            INNER JOIN journal_entries e ON e.id = l.entry_id
            INNER JOIN accounting_books b ON b.id = e.book_id
            WHERE e.accounting_date >= ?
              AND (
                (l.currency_code = ? AND b.functional_currency = ?) OR
                (l.currency_code = ? AND b.functional_currency = ?)
              )
          `).get(
            String(existing.rate_date),
            String(existing.from_currency),
            String(existing.to_currency),
            String(existing.to_currency),
            String(existing.from_currency)
          ) as { count: number };
          if (Number(potentiallyReferenced.count) > 0) {
            throw new ApiError(409, "This exchange rate may substantiate posted journal entries and cannot be edited. Register a corrected rate with a new effective date.");
          }
          db.prepare(`
            UPDATE exchange_rates
            SET from_currency = ?, to_currency = ?, rate = ?, rate_date = ?, source = ?, approval_status = ?
            WHERE id = ?
          `).run(fromCurrency, toCurrency, rate, rateDate, source, approvalStatus, id);
          insertAuditLog(
            db,
            role,
            "enterprise.exchange_rate_update",
            "enterprise",
            id,
            `Updated exchange rate ${fromCurrency}/${toCurrency} = ${rate}.`,
            `تحديث سعر الصرف ${fromCurrency}/${toCurrency} = ${rate}.`,
            actor
          );
        });
        break;
      }

      case "enterprise.exchange_rate_delete": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT from_currency, to_currency, rate, rate_date FROM exchange_rates WHERE id = ?").get(id) as
            | { from_currency: string; to_currency: string; rate: number; rate_date: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Exchange rate not found.");
          const potentiallyReferenced = db.prepare(`
            SELECT COUNT(*) AS count
            FROM journal_lines l
            INNER JOIN journal_entries e ON e.id = l.entry_id
            INNER JOIN accounting_books b ON b.id = e.book_id
            WHERE e.accounting_date >= ?
              AND (
                (l.currency_code = ? AND b.functional_currency = ?) OR
                (l.currency_code = ? AND b.functional_currency = ?)
              )
          `).get(
            existing.rate_date,
            existing.from_currency,
            existing.to_currency,
            existing.to_currency,
            existing.from_currency
          ) as { count: number };
          if (Number(potentiallyReferenced.count) > 0) {
            throw new ApiError(409, "This exchange rate may be required to substantiate posted journal entries; retain it for the audit trail.");
          }
          db.prepare("DELETE FROM exchange_rates WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "enterprise.exchange_rate_delete",
            "enterprise",
            id,
            `Deleted exchange rate ${existing.from_currency}/${existing.to_currency}.`,
            `حذف سعر الصرف ${existing.from_currency}/${existing.to_currency}.`,
            actor
          );
        });
        break;
      }

      case "enterprise.category_create": {
        assertPerm(role, "enterprise:manage");
        const code = reqStr(payload, "code", 40).toUpperCase();
        const nameObj = asObj(payload.name);
        const nameEn = reqStr(nameObj, "en", 160);
        const nameAr = optStr(nameObj, "ar", 160) || nameEn;
        const parentId = optStr(payload, "parentId", 80) || null;
        const usefulLifeYears = Math.max(1, reqNum(payload, "usefulLifeYears"));
        const method =
          optStr(payload, "depreciationMethod", 32) === "declining_balance"
            ? "declining_balance"
            : "straight_line";
        const id = generateId("CAT");

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO asset_categories_efam (id, code, name_en, name_ar, parent_id, useful_life_years, depreciation_method)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(id, code, nameEn, nameAr, parentId, usefulLifeYears, method);
          insertAuditLog(
            db,
            role,
            "enterprise.category_create",
            "enterprise",
            id,
            `Created asset category ${code} (${nameEn}).`,
            `إضافة تصنيف أصول ${code} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.category_update": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM asset_categories_efam WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!existing) throw new ApiError(404, "Category not found.");
        const code = (optStr(payload, "code", 40) || String(existing.code)).toUpperCase();
        const nameObj = payload.name ? asObj(payload.name) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const usefulLifeYears =
          payload.usefulLifeYears !== undefined
            ? Math.max(1, reqNum(payload, "usefulLifeYears"))
            : Number(existing.useful_life_years);
        const rawMethod = optStr(payload, "depreciationMethod", 32);
        const method =
          rawMethod === "declining_balance" || rawMethod === "straight_line"
            ? rawMethod
            : String(existing.depreciation_method);

        runTransaction(db, () => {
          db.prepare(`
            UPDATE asset_categories_efam
            SET code = ?, name_en = ?, name_ar = ?, useful_life_years = ?, depreciation_method = ?
            WHERE id = ?
          `).run(code, nameEn, nameAr, usefulLifeYears, method, id);
          insertAuditLog(
            db,
            role,
            "enterprise.category_update",
            "enterprise",
            id,
            `Updated asset category ${code} (${nameEn}).`,
            `تحديث تصنيف الأصول ${code} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.category_delete": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT code, name_en, name_ar FROM asset_categories_efam WHERE id = ?").get(id) as
            | { code: string; name_en: string; name_ar: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Category not found.");
          const clsCnt = (db.prepare("SELECT COUNT(*) as cnt FROM asset_classes_efam WHERE category_id = ?").get(id) as { cnt: number }).cnt;
          const childCnt = (db.prepare("SELECT COUNT(*) as cnt FROM asset_categories_efam WHERE parent_id = ?").get(id) as { cnt: number }).cnt;
          if (clsCnt > 0 || childCnt > 0) {
            throw new ApiError(409, "Cannot delete a category that has child categories or asset classes.");
          }
          db.prepare("DELETE FROM asset_categories_efam WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "enterprise.category_delete",
            "enterprise",
            id,
            `Deleted asset category ${existing.code} (${existing.name_en}).`,
            `حذف تصنيف الأصول ${existing.code} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.person_update": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM people WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!existing) throw new ApiError(404, "Person not found.");
        const employeeCode = (optStr(payload, "employeeCode", 50) || String(existing.employee_code)).toUpperCase();
        const nameObj = payload.name ? asObj(payload.name) : null;
        const titleObj = payload.title ? asObj(payload.title) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const titleEn = titleObj ? optStr(titleObj, "en", 140) || String(existing.title_en) : String(existing.title_en);
        const titleAr = titleObj ? optStr(titleObj, "ar", 140) || titleEn : String(existing.title_ar);
        const email = optStr(payload, "email", 140) || String(existing.email);
        const phone = optStr(payload, "phone", 50) || String(existing.phone);
        const branchId = optStr(payload, "branchId", 80) || String(existing.branch_id);
        const departmentId = optStr(payload, "departmentId", 80) || String(existing.department_id);
        const status = optStr(payload, "status", 20) === "inactive" ? "inactive" : "active";

        runTransaction(db, () => {
          db.prepare(`
            UPDATE people
            SET employee_code = ?, name_en = ?, name_ar = ?, email = ?, phone = ?,
                branch_id = ?, department_id = ?, title_en = ?, title_ar = ?, status = ?
            WHERE id = ?
          `).run(employeeCode, nameEn, nameAr, email, phone, branchId, departmentId, titleEn, titleAr, status, id);
          insertAuditLog(
            db,
            role,
            "enterprise.person_update",
            "enterprise",
            id,
            `Updated custodian profile ${employeeCode} (${nameEn}).`,
            `تحديث بيانات أمين العهدة ${employeeCode} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.person_delete": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT employee_code, name_en, name_ar FROM people WHERE id = ?").get(id) as
            | { employee_code: string; name_en: string; name_ar: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Person not found.");
          const assetCustodyCount = db.prepare(
            "SELECT COUNT(*) AS cnt FROM assets WHERE custodian_id = ?"
          ).get(id) as { cnt: number };
          const handoverCount = db.prepare(
            "SELECT COUNT(*) AS cnt FROM custody_records WHERE assignee_type = 'employee' AND assignee_id = ?"
          ).get(id) as { cnt: number };
          if (assetCustodyCount.cnt > 0 || handoverCount.cnt > 0) {
            throw new ApiError(409, "This person is referenced by active asset custody or custody history and cannot be deleted. Deactivate or reassign the person instead.");
          }
          db.prepare("DELETE FROM people WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "enterprise.person_delete",
            "enterprise",
            id,
            `Deleted custodian profile ${existing.employee_code} (${existing.name_en}).`,
            `حذف ملف أمين العهدة ${existing.employee_code} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.company_update": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        const existing = db.prepare("SELECT * FROM companies WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!existing) throw new ApiError(404, "Company not found.");
        const code = (optStr(payload, "code", 50) || String(existing.code)).toUpperCase();
        const nameObj = payload.name ? asObj(payload.name) : null;
        const cityObj = payload.city ? asObj(payload.city) : null;
        const nameEn = nameObj ? reqStr(nameObj, "en", 160) : String(existing.name_en);
        const nameAr = nameObj ? optStr(nameObj, "ar", 160) || nameEn : String(existing.name_ar);
        const taxReference = optStr(payload, "taxReference", 80) || String(existing.tax_reference);
        const contactPerson = optStr(payload, "contactPerson", 120) || String(existing.contact_person);
        const phone = optStr(payload, "phone", 50) || String(existing.phone);
        const email = optStr(payload, "email", 120) || String(existing.email);
        const cityEn = cityObj ? optStr(cityObj, "en", 80) || String(existing.city_en) : String(existing.city_en);
        const cityAr = cityObj ? optStr(cityObj, "ar", 80) || cityEn : String(existing.city_ar);
        const countryCode = optStr(payload, "countryCode", 10) || String(existing.country_code);
        const status = optStr(payload, "status", 20) === "inactive" ? "inactive" : "active";

        runTransaction(db, () => {
          db.prepare(`
            UPDATE companies
            SET code = ?, name_en = ?, name_ar = ?, tax_reference = ?, contact_person = ?,
                phone = ?, email = ?, city_en = ?, city_ar = ?, country_code = ?, status = ?
            WHERE id = ?
          `).run(code, nameEn, nameAr, taxReference, contactPerson, phone, email, cityEn, cityAr, countryCode, status, id);
          insertAuditLog(
            db,
            role,
            "enterprise.company_update",
            "enterprise",
            id,
            `Updated company/supplier ${code} (${nameEn}).`,
            `تحديث بيانات الشركة/المورد ${code} (${nameAr}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.company_delete": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const existing = db.prepare("SELECT code, name_en, name_ar FROM companies WHERE id = ?").get(id) as
            | { code: string; name_en: string; name_ar: string }
            | undefined;
          if (!existing) throw new ApiError(404, "Company not found.");
          db.prepare("DELETE FROM companies WHERE id = ?").run(id);
          insertAuditLog(
            db,
            role,
            "enterprise.company_delete",
            "enterprise",
            id,
            `Deleted company/supplier ${existing.code} (${existing.name_en}).`,
            `حذف الشركة/المورد ${existing.code} (${existing.name_ar}).`,
            actor
          );
        });
        break;
      }

      case "enterprise.journal_entry_reverse": {
        assertPerm(role, "enterprise:manage");
        const id = reqStr(payload, "id", 80);
        runTransaction(db, () => {
          const orig = db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(id) as Record<string, unknown> | undefined;
          if (!orig) throw new ApiError(404, "Journal entry not found.");
          if (String(orig.status) === "reversed") {
            throw new ApiError(409, "This journal entry has already been reversed.");
          }
          const origLines = db.prepare("SELECT * FROM journal_lines WHERE entry_id = ?").all(id) as Record<string, unknown>[];
          const revId = generateId("JE");
          const revNum = `REV-${String(orig.entry_number)}`.slice(0, 50);
          const now = new Date().toISOString();
          assertAccountingPeriodOpen(db, String(orig.book_id), now.slice(0, 10));

          db.prepare("UPDATE journal_entries SET status = 'reversed' WHERE id = ?").run(id);
          db.prepare(`
            INSERT INTO journal_entries (id, book_id, entry_number, accounting_date, description_en, description_ar, total_debit, total_credit, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?)
          `).run(
            revId,
            String(orig.book_id),
            revNum,
            now.slice(0, 10),
            `Reversal of ${String(orig.entry_number)}`,
            `قيد عكسي للقيد ${String(orig.entry_number)}`,
            Number(orig.total_credit),
            Number(orig.total_debit),
            now
          );

          const insJl = db.prepare(`
            INSERT INTO journal_lines (id, entry_id, account_id, debit, credit, currency_code, functional_amount, branch_id, asset_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const l of origLines) {
            insJl.run(
              generateId("JEL"),
              revId,
              String(l.account_id),
              Number(l.credit),
              Number(l.debit),
              String(l.currency_code),
              Number(l.functional_amount),
              (l.branch_id as string | null) ?? null,
              (l.asset_id as string | null) ?? null
            );
          }

          insertAuditLog(
            db,
            role,
            "enterprise.journal_entry_reverse",
            "enterprise",
            id,
            `Reversed journal entry ${String(orig.entry_number)} via balanced entry ${revNum}.`,
            `عكس قيد اليومية ${String(orig.entry_number)} بالقيد المتوازن ${revNum}.`,
            actor
          );
        });
        break;
      }

      case "settings.update": {
        assertPerm(role, "admin:manage");
        const rawLang = reqStr(payload, "defaultLanguage", 5);
        if (rawLang !== "en" && rawLang !== "ar") {
          throw new ApiError(400, "Invalid defaultLanguage.");
        }
        const defaultLanguage: Language = rawLang;
        const defaultCurrency = reqStr(payload, "defaultCurrency", 10).toUpperCase();
        const currExists = db
          .prepare("SELECT code FROM currencies WHERE code = ?")
          .get(defaultCurrency) as { code: string } | undefined;
        if (!currExists) {
          throw new ApiError(400, "Selected defaultCurrency does not exist.");
        }

        const fiscalYearStartMonth = Math.round(reqNum(payload, "fiscalYearStartMonth"));
        if (fiscalYearStartMonth < 1 || fiscalYearStartMonth > 12) {
          throw new ApiError(400, "fiscalYearStartMonth must be between 1 and 12.");
        }

        const dateFormat = reqStr(payload, "dateFormat", 20) as DateFormatOption;
        if (!VALID_DATE_FORMATS.has(dateFormat)) {
          throw new ApiError(400, "Invalid dateFormat.");
        }

        const assetTagPrefix = reqStr(payload, "assetTagPrefix", 16).toUpperCase();
        const supplySkuPrefix = reqStr(payload, "supplySkuPrefix", 16).toUpperCase();
        if (!/^[A-Z0-9-]{2,16}$/.test(assetTagPrefix) || !/^[A-Z0-9-]{2,16}$/.test(supplySkuPrefix)) {
          throw new ApiError(400, "Prefixes must be 2–16 alphanumeric or hyphen characters.");
        }

        const autoGenerateTags = Boolean(payload.autoGenerateTags);
        const warrantyAlertDays = Math.round(reqNum(payload, "warrantyAlertDays"));
        if (warrantyAlertDays < 0 || warrantyAlertDays > 730) {
          throw new ApiError(400, "warrantyAlertDays must be between 0 and 730.");
        }
        const expiryAlertDays = Math.round(reqNum(payload, "expiryAlertDays"));
        if (expiryAlertDays < 0 || expiryAlertDays > 730) {
          throw new ApiError(400, "expiryAlertDays must be between 0 and 730.");
        }
        const lowStockThresholdPercent = Math.round(reqNum(payload, "lowStockThresholdPercent"));
        if (lowStockThresholdPercent < 10 || lowStockThresholdPercent > 300) {
          throw new ApiError(400, "lowStockThresholdPercent must be between 10 and 300.");
        }
        const enforceFefoIssue = Boolean(payload.enforceFefoIssue);
        const requirePoApprovalAbove = Number(reqNum(payload, "requirePoApprovalAbove"));
        if (requirePoApprovalAbove < 0 || requirePoApprovalAbove > 100000000) {
          throw new ApiError(400, "requirePoApprovalAbove must be non-negative.");
        }
        const requireCustodyChecklist = Boolean(payload.requireCustodyChecklist);
        const custodyAckSlaDays = Math.round(reqNum(payload, "custodyAckSlaDays"));
        if (custodyAckSlaDays < 1 || custodyAckSlaDays > 90) {
          throw new ApiError(400, "custodyAckSlaDays must be between 1 and 90.");
        }
        const allowUnregisteredAuditTags = Boolean(payload.allowUnregisteredAuditTags);
        const continuousBarcodeScanDefault = Boolean(payload.continuousBarcodeScanDefault);
        const annualFiscalYear = Math.round(reqNum(payload, "annualFiscalYear"));
        if (annualFiscalYear < 2020 || annualFiscalYear > 2050) {
          throw new ApiError(400, "annualFiscalYear must be between 2020 and 2050.");
        }
        const sessionTimeoutMinutes = Math.round(reqNum(payload, "sessionTimeoutMinutes"));
        if (sessionTimeoutMinutes < 15 || sessionTimeoutMinutes > 1440) {
          throw new ApiError(400, "sessionTimeoutMinutes must be between 15 and 1440.");
        }
        const auditLogRetentionDays = Math.round(reqNum(payload, "auditLogRetentionDays"));
        if (auditLogRetentionDays < 30 || auditLogRetentionDays > 3650) {
          throw new ApiError(400, "auditLogRetentionDays must be between 30 and 3650.");
        }
        const now = new Date().toISOString();

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO system_settings (
              id, default_language, default_currency, fiscal_year_start_month, date_format,
              asset_tag_prefix, supply_sku_prefix, auto_generate_tags,
              warranty_alert_days, expiry_alert_days, low_stock_threshold_percent,
              enforce_fefo_issue, require_po_approval_above,
              require_custody_checklist, custody_ack_sla_days,
              allow_unregistered_audit_tags, continuous_barcode_scan_default, annual_fiscal_year,
              session_timeout_minutes, audit_log_retention_days, updated_at
            ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              default_language = excluded.default_language,
              default_currency = excluded.default_currency,
              fiscal_year_start_month = excluded.fiscal_year_start_month,
              date_format = excluded.date_format,
              asset_tag_prefix = excluded.asset_tag_prefix,
              supply_sku_prefix = excluded.supply_sku_prefix,
              auto_generate_tags = excluded.auto_generate_tags,
              warranty_alert_days = excluded.warranty_alert_days,
              expiry_alert_days = excluded.expiry_alert_days,
              low_stock_threshold_percent = excluded.low_stock_threshold_percent,
              enforce_fefo_issue = excluded.enforce_fefo_issue,
              require_po_approval_above = excluded.require_po_approval_above,
              require_custody_checklist = excluded.require_custody_checklist,
              custody_ack_sla_days = excluded.custody_ack_sla_days,
              allow_unregistered_audit_tags = excluded.allow_unregistered_audit_tags,
              continuous_barcode_scan_default = excluded.continuous_barcode_scan_default,
              annual_fiscal_year = excluded.annual_fiscal_year,
              session_timeout_minutes = excluded.session_timeout_minutes,
              audit_log_retention_days = excluded.audit_log_retention_days,
              updated_at = excluded.updated_at
          `).run(
            defaultLanguage,
            defaultCurrency,
            fiscalYearStartMonth,
            dateFormat,
            assetTagPrefix,
            supplySkuPrefix,
            autoGenerateTags ? 1 : 0,
            warrantyAlertDays,
            expiryAlertDays,
            lowStockThresholdPercent,
            enforceFefoIssue ? 1 : 0,
            requirePoApprovalAbove,
            requireCustodyChecklist ? 1 : 0,
            custodyAckSlaDays,
            allowUnregisteredAuditTags ? 1 : 0,
            continuousBarcodeScanDefault ? 1 : 0,
            annualFiscalYear,
            sessionTimeoutMinutes,
            auditLogRetentionDays,
            now
          );

          insertAuditLog(
            db,
            role,
            "settings.update",
            "system",
            "default",
            `Updated workspace system settings (${assetTagPrefix} / ${defaultCurrency}, warranty ${warrantyAlertDays}d, expiry ${expiryAlertDays}d).`,
            `تحديث إعدادات وتكوينات النظام (${assetTagPrefix} / ${defaultCurrency}، الضمان ${warrantyAlertDays} يوم، الصلاحية ${expiryAlertDays} يوم).`,
            actor
          );
        });
        break;
      }

      case "asset.scan_ping": {
        assertPerm(role, "asset:edit");
        const assetId = reqStr(payload, "assetId", 80);
        const locEn = optStr(payload, "locationEn", 160);
        const locAr = optStr(payload, "locationAr", 160) || locEn;
        const now = new Date().toISOString();
        runTransaction(db, () => {
          const existing = db.prepare("SELECT id, name_en, name_ar, department_id FROM assets WHERE id = ?").get(assetId) as
            | { id: string; name_en: string; name_ar: string; department_id: string }
            | undefined;
          if (!existing) return;
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            existing.department_id,
            "You can only scan assets in your assigned department."
          );
          db.prepare(`
            UPDATE assets
            SET last_seen_at = ?,
                last_seen_location_en = CASE WHEN ? <> '' THEN ? ELSE last_seen_location_en END,
                last_seen_location_ar = CASE WHEN ? <> '' THEN ? ELSE last_seen_location_ar END,
                last_seen_by_en = ?,
                last_seen_by_ar = ?
            WHERE id = ?
          `).run(now, locEn, locEn, locAr, locAr, actor.en, actor.ar, assetId);
        });
        break;
      }

      case "asset.link_tag": {
        assertPerm(role, "asset:edit");
        const assetId = reqStr(payload, "assetId", 80);
        const newTag = reqStr(payload, "newTag", 80).toUpperCase();
        runTransaction(db, () => {
          const existing = db.prepare("SELECT * FROM assets WHERE id = ?").get(assetId) as
            | Record<string, unknown>
            | undefined;
          if (!existing) throw new ApiError(404, "Target asset not found.");
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            String(existing.department_id),
            "You can only relink QR tags for assets in your assigned department."
          );
          if (assetId === newTag) return;
          const conflict = db.prepare("SELECT id FROM assets WHERE id = ?").get(newTag);
          if (conflict) {
            throw new ApiError(409, `Tag ${newTag} is already registered to another asset.`);
          }
          const skuConflict = db.prepare("SELECT id FROM supply_items WHERE id = ? OR sku = ?").get(newTag, newTag);
          if (skuConflict) {
            throw new ApiError(409, `Tag ${newTag} is already registered to a warehouse item.`);
          }

          db.prepare("UPDATE custody_records SET asset_id = ? WHERE asset_id = ?").run(newTag, assetId);
          db.prepare("UPDATE maintenance_orders SET asset_id = ? WHERE asset_id = ?").run(newTag, assetId);
          db.prepare("UPDATE asset_documents SET asset_id = ? WHERE asset_id = ?").run(newTag, assetId);
          db.prepare("UPDATE asset_book_settings SET asset_id = ? WHERE asset_id = ?").run(newTag, assetId);
          db.prepare("UPDATE journal_lines SET asset_id = ? WHERE asset_id = ?").run(newTag, assetId);
          db.prepare("UPDATE assets SET id = ? WHERE id = ?").run(newTag, assetId);

          insertAuditLog(
            db,
            role,
            "asset.link_tag",
            "asset",
            newTag,
            `Linked physical QR tag ${newTag} to asset (${String(existing.name_en)}). Previous ID: ${assetId}.`,
            `ربط ملصق الباركود ${newTag} بالأصل (${String(existing.name_ar)}). الرمز السابق: ${assetId}.`,
            actor
          );
        });
        break;
      }

      case "asset.quick_onboard": {
        assertPerm(role, "asset:create");
        const scannedTag = reqStr(payload, "tag", 80).toUpperCase();
        const conflict = db.prepare("SELECT id FROM assets WHERE id = ?").get(scannedTag);
        if (conflict) {
          throw new ApiError(409, `Tag ${scannedTag} is already registered to an asset.`);
        }
        const nameEn = reqStr(payload, "nameEn", 160);
        const nameAr = optStr(payload, "nameAr", 160) || nameEn;
        const rawCat = optStr(payload, "category", 50) || "medical";
        const category = VALID_CATEGORIES.has(rawCat) ? (rawCat as AssetCategory) : "medical";
        const deptId = reqStr(payload, "departmentId", 80);
        const dept = db.prepare("SELECT * FROM departments WHERE id = ?").get(deptId) as Record<string, unknown> | undefined;
        if (!dept) throw new ApiError(400, "Selected department does not exist.");
        assertActorDepartmentScope(
          actorUserId,
          role,
          actorDepartmentId,
          deptId,
          "You can only onboard assets into your assigned department."
        );

        const room = optStr(payload, "room", 80) || "Floor Area";
        const serialNumber = optStr(payload, "serialNumber", 100) || `SN-${scannedTag}`;
        const condition = optStr(payload, "condition", 20) || "good";
        const now = new Date().toISOString();
        const today = now.slice(0, 10);
        const warrantyDate = new Date();
        warrantyDate.setFullYear(warrantyDate.getFullYear() + 2);

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO assets (
              id, category, name_en, name_ar, description_en, description_ar,
              manufacturer, model, serial_number, acquisition_date, acquisition_cost,
              warranty_until, condition, status, department_id, location_id, building_en, building_ar,
              floor, room, custodian_id, custodian_name_en, custodian_name_ar, last_maintenance_date, notes,
              last_seen_at, last_seen_location_en, last_seen_location_ar, last_seen_by_en, last_seen_by_ar, is_kit
            ) VALUES (?, ?, ?, ?, '', '', 'Hospital Inbound', 'Model-Standard', ?, ?, 0, ?, ?, 'active', ?, NULL, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'Field quick-onboarded via scan', ?, ?, ?, ?, ?, 0)
          `).run(
            scannedTag,
            category,
            nameEn,
            nameAr,
            serialNumber,
            today,
            warrantyDate.toISOString().slice(0, 10),
            VALID_CONDITIONS.has(condition) ? condition : "good",
            deptId,
            String(dept.building_en),
            String(dept.building_ar),
            String(dept.floor),
            room,
            today,
            now,
            `${String(dept.building_en)} - ${room}`,
            `${String(dept.building_ar)} - ${room}`,
            actor.en,
            actor.ar
          );

          insertAuditLog(
            db,
            role,
            "asset.quick_onboard",
            "asset",
            scannedTag,
            `Fast onboarded field asset ${scannedTag} (${nameEn}) in ${String(dept.building_en)} ${room}.`,
            `تسجيل ميداني سريع للأصل ${scannedTag} (${nameAr}) في ${String(dept.building_ar)} ${room}.`,
            actor
          );
        });
        break;
      }

      case "asset.report_issue": {
        assertPerm(role, "maintenance:manage");
        const assetId = reqStr(payload, "assetId", 80);
        const titleEn = reqStr(payload, "titleEn", 200);
        const titleAr = optStr(payload, "titleAr", 200) || titleEn;
        const notes = optStr(payload, "notes", 600);
        const type = optStr(payload, "type", 40) || "corrective";
        const today = new Date().toISOString().slice(0, 10);
        const orderId = generateId("MO");

        runTransaction(db, () => {
          const asset = db.prepare("SELECT * FROM assets WHERE id = ?").get(assetId) as Record<string, unknown> | undefined;
          if (!asset) throw new ApiError(404, "Asset not found.");
          assertActorDepartmentScope(
            actorUserId,
            role,
            actorDepartmentId,
            String(asset.department_id),
            "You can only report issues for assets in your assigned department."
          );

          db.prepare(`
            INSERT INTO maintenance_orders (
              id, asset_id, type, title_en, title_ar, scheduled_date, status,
              technician_en, technician_ar, cost, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'scheduled', 'Biomedical On-Call Team', 'فريق الصيانة الطبية المناوب', 0, ?, datetime('now'))
          `).run(
            orderId,
            assetId,
            VALID_MAINT_TYPES.has(type) ? type : "corrective",
            titleEn,
            titleAr,
            today,
            notes || `Reported via QR label quick scan by ${actor.en}`
          );

          if (String(asset.status) === "active") {
            db.prepare("UPDATE assets SET status = 'in_maintenance' WHERE id = ?").run(assetId);
          }

          insertAuditLog(
            db,
            role,
            "asset.report_issue",
            "asset",
            assetId,
            `Reported urgent issue on ${assetId}: ${titleEn}. Work order: ${orderId}.`,
            `إبلاغ عن عطل طارئ في الأصل ${assetId}: ${titleAr}. أمر عمل الصيانة: ${orderId}.`,
            actor
          );
        });
        break;
      }

      case "system.reset": {
        assertPerm(role, "admin:manage");
        resetSqliteToSeed(db, role);
        break;
      }

      default:
        throw new ApiError(400, "Unsupported action.");
    }

    const updatedState = scopeStateForActor(readFullState(db), resolved);
    return NextResponse.json({ ok: true, ...extraResponse, state: updatedState });
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE constraint failed")) {
      return NextResponse.json(
        { ok: false, error: "A record with that unique code or serial number already exists." },
        { status: 409 }
      );
    }
    console.error("[SQLite POST /api/actions]", err);
    return NextResponse.json(
      { ok: false, error: "Database operation failed." },
      { status: 500 }
    );
  }
}
