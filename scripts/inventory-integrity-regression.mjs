import assert from "node:assert/strict";

const BASE = process.env.MANDAB_BASE_URL || "http://127.0.0.1:3000";
const ADMIN_USERNAME = "ci-regression-admin";
const ADMIN_PASSWORD = "A-Strong-Test-Password-123!";

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  return { status: response.status, response };
}

function cookieFrom(response) {
  const value = response.headers.get("set-cookie") || "";
  const match = value.match(/mandab_session=([^;]+)/);
  assert.ok(match?.[1], "Expected an HttpOnly session cookie");
  return `mandab_session=${match[1]}`;
}

async function action(cookie, action, payload) {
  return request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action, payload }),
  });
}

async function getState(cookie) {
  const result = await request("/api/state", { headers: { Cookie: cookie } });
  assert.equal(result.status, 200, "Administrator must be able to read inventory state");
  return (await result.response.json()).state;
}

function stockFor(state, itemId, warehouseId) {
  const item = state.supplies.find((s) => s.id === itemId);
  return Number(item?.stockByWarehouse?.[warehouseId] ?? 0);
}

function lotBalance(state, itemId, warehouseId) {
  return state.supplyLots
    .filter((lot) => lot.itemId === itemId && lot.warehouseId === warehouseId)
    .reduce((sum, lot) => sum + Number(lot.quantity), 0);
}

async function main() {
  const login = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: ADMIN_USERNAME, password: ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200, "CI administrator must sign in for inventory tests");
  const cookie = cookieFrom(login.response);
  const loginPayload = await login.response.json();
  assert.equal(loginPayload.token, undefined, "Session token must not be exposed to JavaScript");

  const initialState = await getState(cookie);
  assert.ok(initialState.warehouses.length >= 2, "Inventory tests require two warehouses");
  assert.ok(initialState.departments.length > 0, "Inventory tests require a department");

  const itemId = "CI-LOT-INTEGRITY-001";
  const sourceWarehouse = initialState.warehouses[0].id;
  const destinationWarehouse = initialState.warehouses[1].id;
  const departmentId = initialState.departments[0].id;
  const futureExpiry = "2030-12-31";

  const createItem = await action(cookie, "supply.create", {
    sku: itemId,
    category: "consumables",
    name: { en: "CI Lot Integrity Item", ar: "صنف اختبار سلامة الدفعات" },
    unit: { en: "Unit", ar: "وحدة" },
    minStock: 0,
    unitCost: 2,
    batchNumber: "CI-INITIAL-BATCH",
    expiryDate: futureExpiry,
    initialWarehouseId: sourceWarehouse,
    initialQty: 5,
  });
  assert.equal(createItem.status, 200, "Lot-tracked test item should be created with an opening lot");

  let state = await getState(cookie);
  assert.equal(stockFor(state, itemId, sourceWarehouse), 5);
  assert.equal(lotBalance(state, itemId, sourceWarehouse), 5);

  const issue = await action(cookie, "inventory.move", {
    type: "issue",
    itemId,
    quantity: 2,
    fromWarehouseId: sourceWarehouse,
    departmentId,
    reference: "CI-FEFO-ISSUE",
  });
  assert.equal(issue.status, 200, "FEFO issue should deduct the requested quantity");
  state = await getState(cookie);
  assert.equal(stockFor(state, itemId, sourceWarehouse), 3);
  assert.equal(lotBalance(state, itemId, sourceWarehouse), 3);

  const excessiveIssue = await action(cookie, "inventory.move", {
    type: "issue",
    itemId,
    quantity: 10,
    fromWarehouseId: sourceWarehouse,
    departmentId,
    reference: "CI-EXCESS-ISSUE",
  });
  assert.equal(excessiveIssue.status, 409, "Issue above available lot balance must be rejected");
  state = await getState(cookie);
  assert.equal(stockFor(state, itemId, sourceWarehouse), 3, "Rejected issue must not change warehouse balance");
  assert.equal(lotBalance(state, itemId, sourceWarehouse), 3, "Rejected issue must not change lot balance");

  const receipt = await action(cookie, "inventory.move", {
    type: "receipt",
    itemId,
    quantity: 4,
    toWarehouseId: sourceWarehouse,
    batchNumber: "CI-RECEIPT-BATCH",
    expiryDate: futureExpiry,
    reference: "CI-RECEIPT",
  });
  assert.equal(receipt.status, 200, "Lot-tracked receipt should add both warehouse and lot quantity");
  state = await getState(cookie);
  const receiptLot = state.supplyLots.find(
    (lot) => lot.itemId === itemId &&
      lot.warehouseId === sourceWarehouse &&
      lot.batchNumber === "CI-RECEIPT-BATCH"
  );
  assert.ok(receiptLot, "Receipt should create the requested batch");
  const explicitLotIssue = await action(cookie, "inventory.move", {
    type: "issue",
    itemId,
    quantity: 1,
    fromWarehouseId: sourceWarehouse,
    departmentId,
    lotId: receiptLot.id,
    reference: "CI-EXPLICIT-LOT-ISSUE",
  });
  assert.equal(explicitLotIssue.status, 200, "Explicit lot issue should deduct from the selected lot");

  const transfer = await action(cookie, "inventory.move", {
    type: "transfer",
    itemId,
    quantity: 2,
    fromWarehouseId: sourceWarehouse,
    toWarehouseId: destinationWarehouse,
    reference: "CI-TRANSFER",
  });
  assert.equal(transfer.status, 200, "Lot-tracked transfer should move both warehouse and batch balances");
  state = await getState(cookie);
  assert.equal(stockFor(state, itemId, sourceWarehouse), 4);
  assert.equal(lotBalance(state, itemId, sourceWarehouse), 4);
  assert.equal(stockFor(state, itemId, destinationWarehouse), 2);
  assert.equal(lotBalance(state, itemId, destinationWarehouse), 2);

  const destinationLot = state.supplyLots.find(
    (lot) => lot.itemId === itemId && lot.warehouseId === destinationWarehouse
  );
  assert.ok(destinationLot, "Transfer should create a destination lot record");
  const returned = await action(cookie, "inventory.move", {
    type: "return",
    itemId,
    quantity: 1,
    toWarehouseId: destinationWarehouse,
    lotId: destinationLot.id,
    reference: "CI-RETURN",
  });
  assert.equal(returned.status, 200, "Return should restore the original lot and warehouse balance");

  const positiveAdjustment = await action(cookie, "inventory.move", {
    type: "adjustment",
    itemId,
    delta: 2,
    toWarehouseId: destinationWarehouse,
    batchNumber: "CI-ADJUSTMENT-BATCH",
    expiryDate: futureExpiry,
    reference: "CI-POSITIVE-ADJUSTMENT",
  });
  assert.equal(positiveAdjustment.status, 200, "Positive adjustment should create or increment a tracked lot");

  const negativeAdjustment = await action(cookie, "inventory.move", {
    type: "adjustment",
    itemId,
    delta: -1,
    toWarehouseId: destinationWarehouse,
    reference: "CI-NEGATIVE-ADJUSTMENT",
  });
  assert.equal(negativeAdjustment.status, 200, "Negative adjustment should deduct from FEFO lots");

  const duplicateBatchReceipt = await action(cookie, "lot.add", {
    itemId,
    warehouseId: destinationWarehouse,
    batchNumber: "ci-adjustment-batch",
    expiryDate: futureExpiry,
    quantity: 1,
  });
  assert.equal(duplicateBatchReceipt.status, 200, "Case-insensitive receipt of an existing batch should increment its existing lot row");

  const expiredLot = await action(cookie, "lot.add", {
    itemId,
    warehouseId: destinationWarehouse,
    batchNumber: "CI-EXPIRED-BATCH",
    expiryDate: "2020-01-01",
    quantity: 1,
  });
  assert.equal(expiredLot.status, 400, "Expired lots must not be received into available inventory");

  const createPo = await action(cookie, "po.create", {
    supplierName: { en: "CI Test Supplier", ar: "مورد اختبار" },
    itemId,
    warehouseId: sourceWarehouse,
    quantity: 2,
    unitCost: 2,
  });
  assert.equal(createPo.status, 200, "CI purchase order should be created");
  state = await getState(cookie);
  const testPo = state.purchaseOrders.find(
    (po) => po.itemId === itemId && po.warehouseId === sourceWarehouse &&
      po.supplierName.en === "CI Test Supplier" && po.status === "ordered"
  );
  assert.ok(testPo, "Created purchase order must be present in state");
  const poReceipt = await action(cookie, "po.receive", {
    id: testPo.id,
    batchNumber: "CI-PO-BATCH",
    expiryDate: futureExpiry,
    receivedQty: 2,
  });
  assert.equal(poReceipt.status, 200, "Purchase order receipt should reconcile warehouse and lot balances");

  const createOversizePo = await action(cookie, "po.create", {
    supplierName: { en: "CI Oversize Supplier", ar: "مورد اختبار كمية زائدة" },
    itemId,
    warehouseId: sourceWarehouse,
    quantity: 1,
    unitCost: 2,
  });
  assert.equal(createOversizePo.status, 200);
  state = await getState(cookie);
  const oversizePo = state.purchaseOrders.find(
    (po) => po.itemId === itemId && po.warehouseId === sourceWarehouse &&
      po.supplierName.en === "CI Oversize Supplier" && po.status === "ordered"
  );
  assert.ok(oversizePo);
  const oversizeReceipt = await action(cookie, "po.receive", {
    id: oversizePo.id,
    batchNumber: "CI-PO-OVERSIZE",
    expiryDate: futureExpiry,
    receivedQty: 2,
  });
  assert.equal(oversizeReceipt.status, 400, "Purchase orders must reject receipts above the ordered quantity");

  const createRequisition = await action(cookie, "requisition.create", {
    departmentId,
    itemId,
    warehouseId: sourceWarehouse,
    quantity: 1,
    priority: "routine",
    reason: "CI requisition state transition test",
  });
  assert.equal(createRequisition.status, 200, "CI requisition should be created");
  state = await getState(cookie);
  const testRequisition = state.requisitions.find(
    (requisition) => requisition.itemId === itemId &&
      requisition.departmentId === departmentId &&
      requisition.reason === "CI requisition state transition test"
  );
  assert.ok(testRequisition, "Created requisition must be present in state");
  const beforeApproval = stockFor(state, itemId, sourceWarehouse);
  const approved = await action(cookie, "requisition.review", {
    id: testRequisition.id,
    decision: "approved",
    note: "CI approval",
  });
  assert.equal(approved.status, 200, "Approving a requisition should deduct stock once");
  state = await getState(cookie);
  const afterApproval = stockFor(state, itemId, sourceWarehouse);
  assert.equal(afterApproval, beforeApproval - 1, "Approval must deduct the requested quantity exactly once");

  const fulfilled = await action(cookie, "requisition.review", {
    id: testRequisition.id,
    decision: "fulfilled",
    note: "CI fulfillment confirmation",
  });
  assert.equal(fulfilled.status, 200, "An approved requisition should be markable as fulfilled");
  state = await getState(cookie);
  assert.equal(stockFor(state, itemId, sourceWarehouse), afterApproval, "Fulfillment confirmation must not deduct stock again");

  const duplicateFulfillment = await action(cookie, "requisition.review", {
    id: testRequisition.id,
    decision: "fulfilled",
  });
  assert.equal(duplicateFulfillment.status, 409, "A fulfilled requisition cannot be fulfilled twice");

  state = await getState(cookie);
  for (const warehouseId of [sourceWarehouse, destinationWarehouse]) {
    assert.equal(
      stockFor(state, itemId, warehouseId),
      lotBalance(state, itemId, warehouseId),
      `Warehouse balance and lot sum must reconcile in warehouse ${warehouseId}`
    );
  }
  const adjustmentBatchRows = state.supplyLots.filter(
    (lot) => lot.itemId === itemId &&
      lot.warehouseId === destinationWarehouse &&
      lot.batchNumber === "CI-ADJUSTMENT-BATCH"
  );
  assert.equal(adjustmentBatchRows.length, 1, "Duplicate batch receipt must not create duplicate lot rows");

  console.log("[PASS] FEFO, receipts, PO receipt bounds, transfer, return, adjustments, duplicate batch and expiry guards");
}

main().catch((error) => {
  console.error("[FAIL] Inventory integrity regression checks", error);
  process.exitCode = 1;
});
