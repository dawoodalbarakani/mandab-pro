import { NextRequest, NextResponse } from "next/server";
import { resolveRequestActor } from "@/lib/auth";
import { getDb, insertAuditLog, readFullState, resetSqliteToSeed, runTransaction } from "@/lib/sqlite";
import { getRoleDefinition, hasPermission } from "@/lib/rbac";
import {
  AssetCategory,
  AssetCondition,
  AuditItemFinding,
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

interface DeductedBatch {
  batchNumber: string;
  expiryDate: string | null;
  taken: number;
}

function deductStockWithFefo(
  db: ReturnType<typeof getDb>,
  itemId: string,
  whId: string,
  qty: number,
  explicitLotId?: string | null
): { avail: number; deductedBatches: DeductedBatch[] } {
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

  const lockedQty = lots
    .filter((l) => l.quarantined === 1 || (l.expiry_date !== null && l.expiry_date <= todayStr))
    .reduce((acc, l) => acc + Number(l.quantity), 0);

  const issuable = Math.max(0, avail - lockedQty);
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

  db.prepare(`
    INSERT INTO warehouse_stock (item_id, warehouse_id, quantity)
    VALUES (?, ?, ?)
    ON CONFLICT(item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity
  `).run(itemId, whId, avail - qty);

  const deductedBatches: DeductedBatch[] = [];
  let remaining = qty;

  if (explicitLotId) {
    const chosen = lots.find((l) => l.id === explicitLotId);
    if (!chosen) {
      throw new ApiError(404, "Selected lot was not found in this warehouse.");
    }
    if (chosen.quarantined === 1) {
      throw new ApiError(409, `Lot ${chosen.batch_number} is quarantined and cannot be issued.`);
    }
    if (chosen.expiry_date !== null && chosen.expiry_date <= todayStr) {
      throw new ApiError(409, `Lot ${chosen.batch_number} is expired (${chosen.expiry_date}) and locked from issuance.`);
    }
    if (chosen.quantity < qty) {
      throw new ApiError(409, `Lot ${chosen.batch_number} only has ${chosen.quantity} unit(s) available.`);
    }
    db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(chosen.quantity - qty, chosen.id);
    deductedBatches.push({
      batchNumber: chosen.batch_number,
      expiryDate: chosen.expiry_date,
      taken: qty,
    });
    return { avail, deductedBatches };
  }

  for (const lot of lots) {
    if (remaining <= 0) break;
    if (lot.quarantined === 1) continue;
    if (lot.expiry_date !== null && lot.expiry_date <= todayStr) continue;
    const take = Math.min(lot.quantity, remaining);
    db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(lot.quantity - take, lot.id);
    deductedBatches.push({
      batchNumber: lot.batch_number,
      expiryDate: lot.expiry_date,
      taken: take,
    });
    remaining -= take;
  }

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

        const cost =
          patch.acquisitionCost !== undefined
            ? Math.max(0, reqNum(patch, "acquisitionCost"))
            : Number(existing.acquisition_cost);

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
            optStr(patch, "acquisitionDate", 32) || String(existing.acquisition_date),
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
        const existing = db.prepare("SELECT status FROM assets WHERE id = ?").get(id) as
          | { status: string }
          | undefined;
        if (!existing) throw new ApiError(404, "Asset not found.");
        const nextStatus = existing.status === "deactivated" ? "active" : "deactivated";
        runTransaction(db, () => {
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
          const asset = db.prepare("SELECT id, department_id FROM assets WHERE id = ?").get(assetId) as
            | { id: string; department_id: string }
            | undefined;
          if (!asset) throw new ApiError(404, "Asset not found.");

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
          const rec = db.prepare("SELECT asset_id FROM custody_records WHERE id = ?").get(custodyId) as
            | { asset_id: string }
            | undefined;
          if (!rec) throw new ApiError(404, "Custody record not found.");
          db.prepare(`
            UPDATE custody_records SET status = 'acknowledged', acknowledged_date = ? WHERE id = ?
          `).run(new Date().toISOString(), custodyId);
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
          const rec = db.prepare("SELECT asset_id, notes FROM custody_records WHERE id = ?").get(custodyId) as
            | { asset_id: string; notes: string | null }
            | undefined;
          if (!rec) throw new ApiError(404, "Custody record not found.");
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
            .prepare("SELECT id, asset_id, status FROM custody_records WHERE id = ?")
            .get(custodyId) as { id: string; asset_id: string; status: string } | undefined;
          if (!rec) throw new ApiError(404, "Custody record not found.");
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
        const initialQty = Math.max(0, Math.floor(reqNum(payload, "initialQty")));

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

        const itemId = reqStr(payload, "itemId", 80);
        const quantity = Math.max(0, Math.floor(Number(payload.quantity ?? 0)));
        const delta = Math.floor(Number(payload.delta ?? 0));
        const fromWh = optStr(payload, "fromWarehouseId", 80) || null;
        const toWh = optStr(payload, "toWarehouseId", 80) || null;
        const deptId = optStr(payload, "departmentId", 80) || null;
        const lotId = optStr(payload, "lotId", 80) || null;
        const movId = generateId("MOV");
        const reference = optStr(payload, "reference", 80) || movId;
        let notes = optStr(payload, "notes", 400) || null;

        runTransaction(db, () => {
          const item = db.prepare("SELECT id, name_en, name_ar FROM supply_items WHERE id = ?").get(itemId) as
            | { id: string; name_en: string; name_ar: string }
            | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");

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
            setStock(toWh, getStock(toWh) + quantity);
            const nowIso = new Date().toISOString();
            for (const b of deductedBatches) {
              const destLot = db
                .prepare("SELECT id, quantity FROM supply_lots WHERE item_id = ? AND warehouse_id = ? AND batch_number = ? LIMIT 1")
                .get(itemId, toWh, b.batchNumber) as { id: string; quantity: number } | undefined;
              if (destLot) {
                db.prepare("UPDATE supply_lots SET quantity = ? WHERE id = ?").run(destLot.quantity + b.taken, destLot.id);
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
            const updated = getStock(targetWh) + delta;
            if (updated < 0) throw new ApiError(409, "Stock quantity cannot become negative.");
            setStock(targetWh, updated);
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
          const exists = db.prepare("SELECT 1 FROM assets WHERE id = ?").get(assetId);
          if (!exists) throw new ApiError(404, "Asset not found.");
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
            .prepare("SELECT asset_id FROM maintenance_orders WHERE id = ?")
            .get(id) as { asset_id: string } | undefined;
          if (!row) throw new ApiError(404, "Work order not found.");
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
        const quantity = Math.max(1, Math.floor(reqNum(payload, "quantity")));

        runTransaction(db, () => {
          const item = db.prepare("SELECT name_en, name_ar FROM supply_items WHERE id = ?").get(itemId) as
            | { name_en: string; name_ar: string }
            | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");
          const lotId = generateId("LOT");
          db.prepare(`
            INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0)
          `).run(lotId, itemId, warehouseId, batchNumber, expiryDate, quantity, new Date().toISOString());

          const cur = db
            .prepare("SELECT quantity FROM warehouse_stock WHERE item_id = ? AND warehouse_id = ?")
            .get(itemId, warehouseId) as { quantity: number } | undefined;
          db.prepare(`
            INSERT INTO warehouse_stock (item_id, warehouse_id, quantity)
            VALUES (?, ?, ?)
            ON CONFLICT(item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity
          `).run(itemId, warehouseId, (cur?.quantity ?? 0) + quantity);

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

          const receivedQty =
            payload.receivedQty !== undefined && Number(payload.receivedQty) > 0
              ? Math.floor(Number(payload.receivedQty))
              : Number(po.quantity);
          const item = db
            .prepare("SELECT name_en, name_ar FROM supply_items WHERE id = ?")
            .get(po.item_id) as { name_en: string; name_ar: string } | undefined;
          if (!item) throw new ApiError(404, "Supply item not found.");

          const now = new Date().toISOString();
          const todayStr = now.slice(0, 10);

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

          const lotId = generateId("LOT");
          db.prepare(`
            INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0)
          `).run(lotId, po.item_id, po.warehouse_id, batchNumber, expiryDate, receivedQty, now);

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

          const allDepts = db.prepare("SELECT id, code, name_en, name_ar FROM departments").all() as {
            id: string;
            code: string;
            name_en: string;
            name_ar: string;
          }[];
          if (allDepts.length === 0) throw new ApiError(400, "No departments configured.");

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
          if (decision === "fulfilled" && (currentStatus !== "approved" || existingMovId !== null)) {
            throw new ApiError(409, "This requisition has already had its inventory deducted or is not awaiting fulfillment.");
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
        if (rate <= 0) throw new ApiError(400, "Exchange rate must be positive.");
        const source = optStr(payload, "source", 140) || "Commercial Central Rate";
        const id = generateId("XR");

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO exchange_rates (id, from_currency, to_currency, rate, rate_date, source, approval_status)
            VALUES (?, ?, ?, ?, ?, ?, 'approved')
          `).run(id, fromCurrency, toCurrency, rate, new Date().toISOString().slice(0, 10), source);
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

      case "enterprise.depreciation_run": {
        assertPerm(role, "enterprise:manage");
        const bookId = reqStr(payload, "bookId", 50);
        const periodCode = reqStr(payload, "periodCode", 20);

        runTransaction(db, () => {
          const existingRun = db
            .prepare("SELECT id FROM depreciation_runs WHERE book_id = ? AND period_code = ? AND status = 'posted'")
            .get(bookId, periodCode) as { id: string } | undefined;
          if (existingRun) {
            throw new ApiError(409, `A posted depreciation run for period ${periodCode} already exists in this book.`);
          }

          const settings = db
            .prepare("SELECT * FROM asset_book_settings WHERE book_id = ? AND current_book_value > residual_value")
            .all(bookId) as {
            id: string;
            asset_id: string;
            book_id: string;
            depreciable_basis: number;
            residual_value: number;
            useful_life_years: number;
            accumulated_depreciation: number;
            current_book_value: number;
          }[];

          if (settings.length === 0) {
            throw new ApiError(400, "No depreciable asset settings with remaining book value found for this book.");
          }

          const runId = generateId("RUN");
          const jeId = generateId("JE");
          let totalDep = 0;
          let assetCount = 0;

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
            const monthlyDepRaw = (s.depreciable_basis - s.residual_value) / (s.useful_life_years * 12);
            const depAmount = Math.min(
              Math.round(monthlyDepRaw * 100) / 100,
              Math.max(0, s.current_book_value - s.residual_value)
            );
            if (depAmount <= 0) continue;

            const closing = Math.round((s.current_book_value - depAmount) * 100) / 100;
            const accum = Math.round((s.accumulated_depreciation + depAmount) * 100) / 100;
            totalDep += depAmount;
            assetCount += 1;

            insLine.run(generateId("DRL"), runId, s.asset_id, s.current_book_value, depAmount, accum, closing, "straight_line");
            updSetting.run(accum, closing, s.id);
          }

          totalDep = Math.round(totalDep * 100) / 100;

          const isTax = bookId === "bk-tax";
          const descEn = isTax
            ? `Tax Statutory Depreciation Run — Law No. 17 / Period ${periodCode}`
            : `Commercial Depreciation Schedule — IFRS / Period ${periodCode}`;
          const descAr = isTax
            ? `جدول الإهلاك الضريبي النظامي — قانون الضرائب رقم 17 للفترة ${periodCode}`
            : `جدول الاستهلاك المالي التجاري — المعايير الدولية للفترة ${periodCode}`;

          db.prepare(`
            INSERT INTO depreciation_runs (id, book_id, period_code, total_depreciation, assets_count, status, run_date, journal_entry_id)
            VALUES (?, ?, ?, ?, ?, 'posted', ?, ?)
          `).run(runId, bookId, periodCode, totalDep, assetCount, new Date().toISOString(), jeId);

          const entryNum = `JE-${isTax ? "TAX" : "DEP"}-${periodCode.replace("-", "")}`;
          db.prepare(`
            INSERT INTO journal_entries (id, book_id, entry_number, accounting_date, description_en, description_ar, total_debit, total_credit, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?)
          `).run(jeId, bookId, entryNum, new Date().toISOString().slice(0, 10), descEn, descAr, totalDep, totalDep, new Date().toISOString());

          db.prepare(`
            INSERT INTO journal_lines (id, entry_id, account_id, debit, credit, currency_code, functional_amount, branch_id)
            VALUES (?, ?, 'acc-6500', ?, 0, 'YER', ?, 'br-sna-hq')
          `).run(generateId("JEL"), jeId, totalDep, totalDep);

          db.prepare(`
            INSERT INTO journal_lines (id, entry_id, account_id, debit, credit, currency_code, functional_amount, branch_id)
            VALUES (?, ?, 'acc-1590', 0, ?, 'YER', ?, 'br-sna-hq')
          `).run(generateId("JEL"), jeId, totalDep, totalDep);

          insertAuditLog(
            db,
            role,
            "enterprise.depreciation_run",
            "enterprise",
            runId,
            `Posted depreciation run for ${bookId} (${periodCode}): ${totalDep} YER across ${assetCount} assets. Generated balanced entry ${entryNum}.`,
            `اعتماد دورة استهلاك ${bookId} (${periodCode}): ${totalDep} ريال يمني على ${assetCount} أصل. إنشاء القيد المتوازن ${entryNum}.`,
            actor
          );
        });
        break;
      }

      case "enterprise.journal_entry_create": {
        assertPerm(role, "enterprise:manage");
        const bookId = reqStr(payload, "bookId", 50);
        const entryNumber = reqStr(payload, "entryNumber", 50);
        const accountingDate = reqStr(payload, "accountingDate", 30);
        const descObj = asObj(payload.description);
        const descriptionEn = reqStr(descObj, "en", 200);
        const descriptionAr = optStr(descObj, "ar", 200) || descriptionEn;
        const rawLines = Array.isArray(payload.lines) ? (payload.lines as Record<string, unknown>[]) : [];
        if (rawLines.length < 2) {
          throw new ApiError(400, "Journal entry requires at least 2 lines (debit and credit).");
        }

        let sumDebit = 0;
        let sumCredit = 0;
        const validatedLines = rawLines.map((l) => {
          const accountId = reqStr(l, "accountId", 80);
          const debit = Math.max(0, reqNum(l, "debit"));
          const credit = Math.max(0, reqNum(l, "credit"));
          const currencyCode = optStr(l, "currencyCode", 10) || "YER";
          const functionalAmount = reqNum(l, "functionalAmount") || (debit > 0 ? debit : credit);
          sumDebit += debit;
          sumCredit += credit;
          return {
            accountId,
            debit,
            credit,
            currencyCode,
            functionalAmount,
            branchId: optStr(l, "branchId", 80) || null,
            assetId: optStr(l, "assetId", 80) || null,
          };
        });

        sumDebit = Math.round(sumDebit * 100) / 100;
        sumCredit = Math.round(sumCredit * 100) / 100;
        if (Math.abs(sumDebit - sumCredit) > 0.01) {
          throw new ApiError(
            400,
            `Double-entry imbalance: Total debit (${sumDebit}) must equal total credit (${sumCredit}).`
          );
        }

        runTransaction(db, () => {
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
            `Posted manual journal entry ${entryNumber} (Balanced: ${sumDebit} YER).`,
            `ترحيل قيد يومية متوازن ${entryNumber} (المبلغ: ${sumDebit} ريال يمني).`,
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

    const updatedState = readFullState(db);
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
