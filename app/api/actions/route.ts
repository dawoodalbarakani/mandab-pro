import { NextRequest, NextResponse } from "next/server";
import { getDb, insertAuditLog, readFullState, resetSqliteToSeed, runTransaction } from "@/lib/sqlite";
import { getRoleDefinition, hasPermission, ROLES } from "@/lib/rbac";
import {
  AssetCategory,
  AssetCondition,
  AuditItemFinding,
  Permission,
  StockMovementType,
  SupplyItem,
  UserRole,
  Warehouse,
} from "@/lib/types";
import { generateId } from "@/lib/utils";

export const dynamic = "force-dynamic";

const VALID_ROLES = new Set<string>(ROLES.map((r) => r.id));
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

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const body = asObj(rawBody);
    const roleRaw = optStr(body, "role", 64);
    if (!VALID_ROLES.has(roleRaw)) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }
    const role = roleRaw as UserRole;
    const action = reqStr(body, "action", 64);
    const payload = asObj(body.payload ?? {});

    const db = getDb();
    const actor = getRoleDefinition(role).sampleUser;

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
        const buildingEn = optStr(bldObj, "en", 120) || "Tower A";
        const buildingAr = optStr(bldObj, "ar", 120) || buildingEn;
        const serialNumber = reqStr(payload, "serialNumber", 100);
        const departmentId = reqStr(payload, "departmentId", 80);
        const cost = Math.max(0, reqNum(payload, "acquisitionCost"));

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
              floor, room, custodian_id, custodian_name_en, custodian_name_ar, last_maintenance_date, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)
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
            optStr(payload, "floor", 20) || "1",
            reqStr(payload, "room", 60),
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
            `تسجيل الأصل ${newId} (${nameAr}).`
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
        const buildingEn = bldObj ? optStr(bldObj, "en", 120) || "Tower A" : String(existing.building_en);
        const buildingAr = bldObj ? optStr(bldObj, "ar", 120) || buildingEn : String(existing.building_ar);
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
              floor = ?, room = ?, notes = ?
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
            optStr(patch, "departmentId", 80) || String(existing.department_id),
            buildingEn,
            buildingAr,
            optStr(patch, "floor", 20) || String(existing.floor),
            optStr(patch, "room", 60) || String(existing.room),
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
            `تحديث بيانات الأصل ${id} (${nameAr}).`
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
            nextStatus === "deactivated" ? `إيقاف تفعيل الأصل ${id}.` : `إعادة تفعيل الأصل ${id}.`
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
            `تسليم عهدة ${assetId} إلى ${nameAr}.`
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
            `تأكيد استلام العهدة ${custodyId} للأصل ${rec.asset_id}.`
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
            `إرجاع الأصل ${rec.asset_id} من العهدة (${custodyId}).`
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
            optStr(payload, "batchNumber", 80) || "BT-NEW",
            optStr(payload, "expiryDate", 32) || null,
            unitCost
          );
          if (initialQty > 0) {
            db.prepare("INSERT INTO warehouse_stock (item_id, warehouse_id, quantity) VALUES (?, ?, ?)").run(
              sku,
              initialWarehouseId,
              initialQty
            );
          }
          insertAuditLog(
            db,
            role,
            "inventory.create",
            "supply",
            sku,
            `Added supply item ${sku} (${nameEn}).`,
            `إضافة صنف مخزني ${sku} (${nameAr}).`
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
        const movId = generateId("MOV");
        const reference = optStr(payload, "reference", 80) || movId;
        const notes = optStr(payload, "notes", 400) || null;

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
            const avail = getStock(fromWh);
            if (avail < quantity) {
              throw new ApiError(409, "Insufficient stock in the selected warehouse.");
            }
            setStock(fromWh, avail - quantity);
          } else if (type === "transfer") {
            if (!fromWh || !toWh || quantity <= 0) {
              throw new ApiError(400, "Invalid transfer warehouses or quantity.");
            }
            if (fromWh === toWh) {
              throw new ApiError(400, "Source and destination warehouses must be different.");
            }
            const avail = getStock(fromWh);
            if (avail < quantity) {
              throw new ApiError(409, "Insufficient stock in the selected warehouse.");
            }
            setStock(fromWh, avail - quantity);
            setStock(toWh, getStock(toWh) + quantity);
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
            `حركة مخزنية (${type}: ${qtyText}) للصنف ${item.name_ar} [${reference}].`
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
          const table = scopeType === "department" ? "departments" : "warehouses";
          const scope = db.prepare(`SELECT name_en, name_ar FROM ${table} WHERE id = ?`).get(scopeId) as
            | { name_en: string; name_ar: string }
            | undefined;
          if (!scope) throw new ApiError(404, "Scope not found.");
          const countRow = db.prepare("SELECT COUNT(*) as cnt FROM audit_sessions").get() as { cnt: number };
          const id = `AUD-${new Date().getFullYear()}-${String(countRow.cnt + 1).padStart(2, "0")}`;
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
            `بدء جلسة جرد ${id} (${titleAr}).`
          );
        });
        break;
      }

      case "audit.recordItem": {
        assertPerm(role, "audit:count");
        const sessionId = reqStr(payload, "sessionId", 80);
        const code = reqStr(payload, "code", 80).toUpperCase();
        const rawFinding = reqStr(payload, "finding", 32) as AuditItemFinding;
        if (!VALID_FINDINGS.has(rawFinding)) throw new ApiError(400, "Invalid audit finding.");
        const actualLoc = optStr(payload, "actualLocation", 200);
        const notes = optStr(payload, "notes", 400) || null;

        runTransaction(db, () => {
          const session = db.prepare("SELECT status FROM audit_sessions WHERE id = ?").get(sessionId) as
            | { status: string }
            | undefined;
          if (!session || session.status !== "in_progress") {
            throw new ApiError(409, "Audit session is not open for counting.");
          }

          const asset = db
            .prepare("SELECT name_en, name_ar, building_en, building_ar, floor, room FROM assets WHERE UPPER(id) = ?")
            .get(code) as
            | {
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
                .prepare("SELECT name_en, name_ar FROM supply_items WHERE UPPER(sku) = ?")
                .get(code) as { name_en: string; name_ar: string } | undefined)
            : undefined;

          const entityType = asset ? "asset" : supply ? "supply" : "unknown";
          const nameEn = asset ? asset.name_en : supply ? supply.name_en : `Unregistered Tag (${code})`;
          const nameAr = asset ? asset.name_ar : supply ? supply.name_ar : `وسم غير مسجل (${code})`;
          const expEn = asset
            ? `${asset.building_en} · F${asset.floor} · ${asset.room}`
            : supply
            ? "Assigned Warehouse"
            : "Not in Registry";
          const expAr = asset
            ? `${asset.building_ar} · ط${asset.floor} · ${asset.room}`
            : supply
            ? "المستودع المحدد"
            : "غير موجود بالسجل";
          const finding: AuditItemFinding = entityType === "unknown" ? "unregistered" : rawFinding;

          db.prepare(`
            INSERT INTO audit_items (
              id, session_id, code, entity_type, name_en, name_ar, expected_location_en, expected_location_ar,
              actual_location_en, actual_location_ar, finding, counted_by_en, counted_by_ar, timestamp, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            generateId("AI"),
            sessionId,
            code,
            entityType,
            nameEn,
            nameAr,
            expEn,
            expAr,
            actualLoc || expEn,
            actualLoc || expAr,
            finding,
            actor.en,
            actor.ar,
            new Date().toISOString(),
            notes
          );
          insertAuditLog(
            db,
            role,
            "audit.scan",
            "audit",
            sessionId,
            `Audited ${code} in ${sessionId}: ${finding}.`,
            `جرد الرمز ${code} في ${sessionId}: ${finding}.`
          );
        });
        break;
      }

      case "audit.submit": {
        assertPerm(role, "audit:count");
        const sessionId = reqStr(payload, "sessionId", 80);
        runTransaction(db, () => {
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
            `رفع جلسة الجرد ${sessionId} للاعتماد.`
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
            `${decision === "approved" ? "اعتماد" : "رفض وإعادة فتح"} جلسة الجرد ${sessionId}.`
          );
        });
        break;
      }

      case "department.add": {
        assertPerm(role, "admin:manage");
        const code = reqStr(payload, "code", 24).toUpperCase();
        const nameObj = asObj(payload.name);
        const bldObj = asObj(payload.building);
        const headObj = asObj(payload.headName ?? {});
        const nameEn = reqStr(nameObj, "en", 120);
        const nameAr = optStr(nameObj, "ar", 120) || nameEn;
        const bldEn = optStr(bldObj, "en", 120) || "Tower A";
        const bldAr = optStr(bldObj, "ar", 120) || bldEn;
        const headEn = optStr(headObj, "en", 120) || "—";
        const headAr = optStr(headObj, "ar", 120) || headEn;
        const id = `dept-${code.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36).slice(-3)}`;

        runTransaction(db, () => {
          db.prepare(`
            INSERT INTO departments (id, code, name_en, name_ar, building_en, building_ar, floor, room_count, head_name_en, head_name_ar)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            id,
            code,
            nameEn,
            nameAr,
            bldEn,
            bldAr,
            optStr(payload, "floor", 20) || "1",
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
            `إضافة القسم ${nameAr} (${code}).`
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
            `إضافة المستودع ${nameAr} (${code}).`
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
    return NextResponse.json({ ok: true, state: updatedState });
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
