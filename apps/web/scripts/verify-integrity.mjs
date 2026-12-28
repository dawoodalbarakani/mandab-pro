import assert from 'node:assert/strict';

const BASE = process.env.MANDAB_BASE_URL || 'http://127.0.0.1:3000';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function main() {
  console.log(`Running MANDAB Pro integrity tests against ${BASE}`);

  // 1. State endpoint & overdue auto-flagging
  const stateRes = await req('/api/state');
  assert.equal(stateRes.status, 200, 'GET /api/state should return 200');
  assert.ok(stateRes.json?.state?.assets?.length > 0, 'Seeded assets should exist');
  assert.ok(
    stateRes.json.state.custodyRecords.some((c) => c.status === 'overdue'),
    'Overdue custody record should be auto-flagged',
  );
  assert.ok(
    stateRes.json.state.maintenanceOrders.some((m) => m.status === 'overdue'),
    'Overdue maintenance order should be auto-flagged',
  );
  assert.ok(stateRes.json.state.buildings?.length >= 5, 'Seeded buildings should exist');
  assert.ok(stateRes.json.state.floors?.length >= 7, 'Seeded floors should exist');
  assert.ok(stateRes.json.state.locations?.length >= 11, 'Seeded facility locations should exist');
  assert.ok(
    stateRes.json.state.locationSupplies?.length >= 6,
    'Seeded room supply allocations should exist',
  );
  assert.ok(
    stateRes.json.state.assets.some((a) => Boolean(a.locationId)),
    'Existing assets should link to facility_locations via locationId',
  );
  console.log('  [PASS] State hydration, location hierarchy & overdue auto-flagging');

  // 2. RBAC server-side enforcement
  const denyAsset = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'executive_readonly', action: 'asset.create', payload: {} }),
  });
  assert.equal(denyAsset.status, 403, 'executive_readonly must not create assets');

  const denyBackup = await req('/api/backup?role=warehouse_manager');
  assert.equal(denyBackup.status, 403, 'warehouse_manager must not download admin backup');

  const denyRequisitionApprove = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'biomedical_staff',
      action: 'requisition.review',
      payload: { id: 'REQ-001', decision: 'approved' },
    }),
  });
  assert.equal(
    denyRequisitionApprove.status,
    403,
    'biomedical_staff must not approve requisitions',
  );

  for (const hierAction of [
    'building.add',
    'floor.add',
    'location.add',
    'location.assignAssets',
    'location.assignSupply',
    'location.removeSupply',
  ]) {
    const denyHier = await req('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'asset_manager', action: hierAction, payload: {} }),
    });
    assert.equal(denyHier.status, 403, `asset_manager must not execute ${hierAction}`);
  }

  const denySignReceipt = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'executive_readonly',
      action: 'custody.signReceipt',
      payload: { custodyId: stateRes.json.state.custodyRecords[0].id },
    }),
  });
  assert.equal(denySignReceipt.status, 403, 'executive_readonly must not sign custody receipts');

  const badSigFormat = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'biomedical_staff',
      action: 'custody.signReceipt',
      payload: {
        custodyId: stateRes.json.state.custodyRecords[0].id,
        signoffRole: 'technician',
        signoffName: 'Eng. Test',
        signoffSignature: 'javascript:alert(1)',
      },
    }),
  });
  assert.equal(
    badSigFormat.status,
    400,
    'Non-PNG signature image payload must be rejected with 400',
  );
  console.log('  [PASS] Server-side RBAC enforcement');

  // 3. Backup endpoint returns valid JSON without password hashes or sessions
  const backupRes = await req('/api/backup?role=system_admin');
  assert.equal(backupRes.status, 200, 'system_admin backup export should return 200');
  assert.equal(backupRes.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(backupRes.json?.data, 'Backup JSON must contain data payload');
  assert.ok(backupRes.json?.counts?.buildings >= 5, 'Backup counts must include buildings');
  assert.ok(backupRes.json?.counts?.floors >= 7, 'Backup counts must include floors');
  assert.ok(backupRes.json?.counts?.locations >= 11, 'Backup counts must include locations');
  assert.ok(
    backupRes.json?.counts?.locationSupplies >= 6,
    'Backup counts must include locationSupplies',
  );
  assert.ok(!backupRes.text.includes('password_hash'), 'Backup must never leak password hashes');
  assert.ok(!backupRes.text.includes('token_hash'), 'Backup must never leak session hashes');
  console.log('  [PASS] Backup integrity & secret exclusion');

  // 4. Stock quantity integrity guards (non-negative & distinct transfer warehouses)
  const sampleSupply = stateRes.json.state.supplies[0];
  const sampleWh = stateRes.json.state.warehouses[0];
  const overIssue = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'inventory.move',
      payload: {
        itemId: sampleSupply.id,
        type: 'issue',
        quantity: 999999,
        fromWarehouseId: sampleWh.id,
        departmentId: stateRes.json.state.departments[0].id,
        reference: 'TEST-OVERISSUE',
      },
    }),
  });
  assert.equal(overIssue.status, 409, 'Issuing more than on-hand stock must fail with 409');

  const negAdjust = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'inventory.move',
      payload: {
        itemId: sampleSupply.id,
        type: 'adjustment',
        delta: -999999,
        toWarehouseId: sampleWh.id,
        reference: 'TEST-NEG-ADJ',
      },
    }),
  });
  assert.equal(negAdjust.status, 409, 'Negative stock adjustment below zero must fail with 409');

  const sameWhTransfer = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'inventory.move',
      payload: {
        itemId: sampleSupply.id,
        type: 'transfer',
        quantity: 1,
        fromWarehouseId: sampleWh.id,
        toWarehouseId: sampleWh.id,
        reference: 'TEST-SAME-WH',
      },
    }),
  });
  assert.equal(
    sameWhTransfer.status,
    400,
    'Transferring within the same warehouse must fail with 400',
  );
  console.log('  [PASS] Stock quantity integrity & non-negative guards');

  // 5. Auth validation checks (username >= 3 chars, password > 3 chars)
  const shortPw = await req('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'testadmin', password: '123', displayNameEn: 'Test' }),
  });
  assert.ok(
    shortPw.status === 400 || shortPw.status === 409,
    'Password <= 3 chars must be rejected',
  );
  const badUser = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'nonexistent_verify_user', password: 'wrongpassword' }),
  });
  assert.equal(badUser.status, 401, 'Invalid login credentials must return 401');
  console.log('  [PASS] Auth input validation & login rejection');

  // 6. Document upload allowlist guard
  const fd = new FormData();
  fd.append('assetId', stateRes.json.state.assets[0].id);
  fd.append('role', 'asset_manager');
  fd.append('file', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'bad.html');
  const badUpload = await req('/api/documents', { method: 'POST', body: fd });
  assert.equal(badUpload.status, 400, 'Disallowed HTML upload must be rejected with 400');
  console.log('  [PASS] Document upload MIME allowlist guard');

  // 7. Departmental supply requisition & automated inventory deduction upon approval
  const targetWh = 'wh-main';
  const targetItem = stateRes.json.state.supplies.find(
    (s) => (s.stockByWarehouse[targetWh] ?? 0) >= 5,
  );
  assert.ok(targetItem, 'Expected supply item with >= 5 units in wh-main');
  const beforeQty = targetItem.stockByWarehouse[targetWh];
  const beforeLotTotal = stateRes.json.state.supplyLots
    .filter((l) => l.itemId === targetItem.id && l.warehouseId === targetWh)
    .reduce((acc, l) => acc + l.quantity, 0);

  // Biomedical Engineer creates a critical requisition
  const bmeReqRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'biomedical_staff',
      action: 'requisition.create',
      payload: {
        departmentId: 'dept-bme',
        locationId: 'loc-bme-store',
        itemId: targetItem.id,
        warehouseId: targetWh,
        quantity: 2,
        priority: 'critical',
        reason: 'Integrity check biomedical requisition',
      },
    }),
  });
  assert.equal(bmeReqRes.status, 200, 'biomedical_staff must be able to submit requisitions');
  const createdBmeReq = bmeReqRes.json.state.requisitions.find(
    (r) => r.reason === 'Integrity check biomedical requisition' && r.status === 'pending',
  );
  assert.ok(createdBmeReq, 'Created requisition should appear in pending queue');
  assert.equal(createdBmeReq.priority, 'critical');

  // Head Nurse (department_custodian) creates an oversized requisition to test insufficient-stock guard
  const overReqRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'department_custodian',
      action: 'requisition.create',
      payload: {
        departmentId: 'dept-icu',
        itemId: targetItem.id,
        warehouseId: targetWh,
        quantity: beforeQty + 500,
        priority: 'urgent',
        reason: 'Integrity check over-stock requisition',
      },
    }),
  });
  assert.equal(overReqRes.status, 200, 'department_custodian must be able to submit requisitions');
  const createdOverReq = overReqRes.json.state.requisitions.find(
    (r) => r.reason === 'Integrity check over-stock requisition' && r.status === 'pending',
  );
  assert.ok(createdOverReq, 'Head Nurse requisition should appear in pending queue');

  // Approving oversized requisition must fail with 409 without deducting stock
  const denyOverApprove = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'requisition.review',
      payload: { id: createdOverReq.id, decision: 'approved' },
    }),
  });
  assert.equal(
    denyOverApprove.status,
    409,
    'Approving requisition exceeding warehouse stock must return 409',
  );

  // Reject oversized requisition cleanly
  const rejectOver = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'requisition.review',
      payload: { id: createdOverReq.id, decision: 'rejected', note: 'Exceeds available stock' },
    }),
  });
  assert.equal(rejectOver.status, 200, 'warehouse_manager should be able to reject requisition');

  // Warehouse manager approves biomedical requisition -> must auto-deduct warehouse stock, FEFO lots, and log issue movement
  const approveRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'requisition.review',
      payload: { id: createdBmeReq.id, decision: 'approved', note: 'Approved in integrity test' },
    }),
  });
  assert.equal(approveRes.status, 200, 'warehouse_manager approval must succeed');
  const updatedSupply = approveRes.json.state.supplies.find((s) => s.id === targetItem.id);
  assert.equal(
    updatedSupply.stockByWarehouse[targetWh],
    beforeQty - 2,
    'Approving requisition must automatically deduct warehouse stock',
  );
  const approvedReq = approveRes.json.state.requisitions.find((r) => r.id === createdBmeReq.id);
  assert.equal(approvedReq.status, 'approved');
  assert.ok(
    approvedReq.deductedMovementId?.startsWith('MOV-'),
    'Approved requisition must link to auto-created issue movement',
  );
  const linkedMovement = approveRes.json.state.movements.find(
    (m) => m.id === approvedReq.deductedMovementId,
  );
  assert.ok(
    linkedMovement && linkedMovement.type === 'issue' && linkedMovement.quantity === 2,
    'Linked issue movement must exist',
  );
  if (beforeLotTotal >= 2) {
    const afterLotTotal = approveRes.json.state.supplyLots
      .filter((l) => l.itemId === targetItem.id && l.warehouseId === targetWh)
      .reduce((acc, l) => acc + l.quantity, 0);
    assert.equal(
      afterLotTotal,
      beforeLotTotal - 2,
      'Approving requisition must deduct matching FEFO lots',
    );
  }

  // Re-approving the already-approved requisition must fail with 409 (no double deduction)
  const doubleApprove = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'requisition.review',
      payload: { id: createdBmeReq.id, decision: 'approved' },
    }),
  });
  assert.equal(
    doubleApprove.status,
    409,
    'Re-approving an already approved requisition must return 409',
  );

  // Restore deducted stock via return movement so repeated test runs stay balanced
  await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'inventory.move',
      payload: {
        itemId: targetItem.id,
        type: 'return',
        quantity: 2,
        toWarehouseId: targetWh,
        reference: 'TEST-RESTORE',
      },
    }),
  });
  console.log('  [PASS] Departmental supply requisition & automated deduction on approval');

  // 8. Physical Audit & Warehouse Stocktaking variance tracking + RBAC & state guards
  const createAuditRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.create',
      payload: {
        title: { en: 'Integrity Warehouse Cycle Count', ar: 'جرد اختبار المستودع' },
        scopeType: 'warehouse',
        scopeId: targetWh,
      },
    }),
  });
  assert.equal(
    createAuditRes.status,
    200,
    'auditor must be able to start a warehouse audit session',
  );
  const testAudit = createAuditRes.json.state.auditSessions.find(
    (s) => s.title.en === 'Integrity Warehouse Cycle Count',
  );
  assert.ok(testAudit, 'Newly created warehouse audit session must exist');

  // Empty session submission must return 400
  const emptySubmitRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.submit',
      payload: { sessionId: testAudit.id },
    }),
  });
  assert.equal(emptySubmitRes.status, 400, 'Submitting empty audit session must fail with 400');

  // Record a physical count with variance against system balance
  const sysQty = targetItem.stockByWarehouse[targetWh];
  const counted = Math.max(0, sysQty - 3);
  const recItem1 = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.recordItem',
      payload: {
        sessionId: testAudit.id,
        code: targetItem.sku,
        finding: 'damaged',
        actualLocation: 'Main Medical Warehouse',
        countedQty: counted,
      },
    }),
  });
  assert.equal(recItem1.status, 200, 'Recording warehouse stocktaking count must succeed');
  const afterRec1 = recItem1.json.state.auditSessions.find((s) => s.id === testAudit.id);
  const itemRec1 = afterRec1.items.find((i) => i.code === targetItem.sku);
  assert.ok(itemRec1, 'Counted SKU entry must exist');
  assert.equal(itemRec1.expectedQty, sysQty, 'expectedQty must match live warehouse balance');
  assert.equal(itemRec1.countedQty, counted, 'countedQty must be persisted');

  // Re-counting the same SKU in the same session must upsert rather than duplicate
  const recItem2 = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.recordItem',
      payload: {
        sessionId: testAudit.id,
        code: targetItem.sku,
        finding: 'matched',
        actualLocation: 'Main Medical Warehouse',
        countedQty: sysQty,
      },
    }),
  });
  assert.equal(recItem2.status, 200, 'Upserting same SKU count must succeed');
  const afterRec2 = recItem2.json.state.auditSessions.find((s) => s.id === testAudit.id);
  assert.equal(
    afterRec2.items.filter((i) => i.code === targetItem.sku).length,
    1,
    'Re-counting the same SKU must update in place without creating duplicates',
  );
  assert.equal(afterRec2.items[0].countedQty, sysQty);

  // Record a temporary unregistered tag and remove it while in_progress
  const extraTag = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.recordItem',
      payload: {
        sessionId: testAudit.id,
        code: 'TMP-TAG-999',
        finding: 'unregistered',
        actualLocation: 'Bay Z',
      },
    }),
  });
  assert.equal(extraTag.status, 200);
  const extraEntry = extraTag.json.state.auditSessions
    .find((s) => s.id === testAudit.id)
    .items.find((i) => i.code === 'TMP-TAG-999');
  assert.ok(extraEntry, 'Temporary tag entry must exist before removal');

  const removeRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.removeItem',
      payload: { sessionId: testAudit.id, itemId: extraEntry.id },
    }),
  });
  assert.equal(removeRes.status, 200, 'audit.removeItem must remove entry during in_progress');

  // Submit for approval
  const submitAuditRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.submit',
      payload: { sessionId: testAudit.id },
    }),
  });
  assert.equal(submitAuditRes.status, 200, 'Submitting non-empty audit session must succeed');

  // Role without audit:approve must not approve audit reconciliation
  const denyApproveAudit = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'asset_manager',
      action: 'audit.review',
      payload: { sessionId: testAudit.id, decision: 'approved' },
    }),
  });
  assert.equal(denyApproveAudit.status, 403, 'asset_manager must not approve audit reconciliation');

  // System Admin approves reconciliation
  const approveAuditRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'system_admin',
      action: 'audit.review',
      payload: {
        sessionId: testAudit.id,
        decision: 'approved',
        note: 'Verified in integrity check',
      },
    }),
  });
  assert.equal(approveAuditRes.status, 200, 'system_admin must be able to approve audit');
  const finalAudit = approveAuditRes.json.state.auditSessions.find((s) => s.id === testAudit.id);
  assert.equal(finalAudit.status, 'approved');

  // Approved session must reject further counts with 409
  const countClosed = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'auditor',
      action: 'audit.recordItem',
      payload: {
        sessionId: testAudit.id,
        code: targetItem.sku,
        finding: 'matched',
        actualLocation: 'Main Medical Warehouse',
      },
    }),
  });
  assert.equal(countClosed.status, 409, 'Approved audit session must reject new item counts');
  console.log('  [PASS] Physical audit & warehouse stocktaking variance, upsert, removal & RBAC');

  // 9. Auto-generate supply requisition for low-stock items
  const denyAutoReq = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'executive_readonly',
      action: 'requisition.autoLowStock',
      payload: {},
    }),
  });
  assert.equal(denyAutoReq.status, 403, 'executive_readonly must not auto-generate requisitions');

  const healthyItem = approveAuditRes.json.state.supplies.find((s) => {
    const total = Object.values(s.stockByWarehouse).reduce((a, b) => a + b, 0);
    return total > s.minStock;
  });
  if (healthyItem) {
    const rejectHealthy = await req('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'warehouse_manager',
        action: 'requisition.autoLowStock',
        payload: { itemId: healthyItem.id },
      }),
    });
    assert.equal(
      rejectHealthy.status,
      409,
      'Items above minimum stock must fail auto-requisition with 409',
    );
  }

  let lowItem = approveAuditRes.json.state.supplies.find((s) => {
    const total = Object.values(s.stockByWarehouse).reduce((a, b) => a + b, 0);
    const hasPending = approveAuditRes.json.state.requisitions.some(
      (r) => r.itemId === s.id && r.status === 'pending',
    );
    return total <= s.minStock && !hasPending;
  });
  if (!lowItem) {
    lowItem = approveAuditRes.json.state.supplies.find((s) => {
      const total = Object.values(s.stockByWarehouse).reduce((a, b) => a + b, 0);
      return total <= s.minStock;
    });
    if (lowItem) {
      for (const r of approveAuditRes.json.state.requisitions.filter(
        (reqRow) => reqRow.itemId === lowItem.id && reqRow.status === 'pending',
      )) {
        await req('/api/actions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: 'warehouse_manager',
            action: 'requisition.review',
            payload: { id: r.id, decision: 'rejected', note: 'Reset for integrity check' },
          }),
        });
      }
    }
  }
  assert.ok(lowItem, 'Seeded state must include at least one low-stock item');
  const lowTotal = Object.values(lowItem.stockByWarehouse).reduce((a, b) => a + b, 0);
  const expectedAutoQty =
    lowItem.minStock === 0 ? 10 : Math.max(1, lowItem.minStock * 2 - lowTotal);

  const autoRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'department_custodian',
      action: 'requisition.autoLowStock',
      payload: { itemId: lowItem.id },
    }),
  });
  assert.equal(
    autoRes.status,
    200,
    'department_custodian must auto-generate requisition for low-stock item',
  );
  assert.equal(autoRes.json.createdCount, 1);
  const autoReq = autoRes.json.state.requisitions.find(
    (r) => r.itemId === lowItem.id && r.status === 'pending',
  );
  assert.ok(autoReq, 'Auto-generated requisition must exist in pending queue');
  assert.equal(
    autoReq.quantity,
    expectedAutoQty,
    'Auto-generated quantity should replenish to 2x minStock',
  );
  assert.ok(autoReq.priority === 'urgent' || autoReq.priority === 'critical');

  const dupAuto = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'department_custodian',
      action: 'requisition.autoLowStock',
      payload: { itemId: lowItem.id },
    }),
  });
  assert.equal(
    dupAuto.status,
    409,
    'Duplicate auto-requisition for item with pending request must return 409',
  );

  // Clean up test requisition so repeat runs stay clean
  await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'requisition.review',
      payload: { id: autoReq.id, decision: 'rejected', note: 'Integrity test cleanup' },
    }),
  });
  console.log('  [PASS] Auto-generate low-stock supply requisition & duplicate/threshold guards');

  // 10. Lot Quarantine & FEFO Expiration Lock
  const expSku = `MND-EXP-${Date.now().toString().slice(-4)}`;
  const expItemRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'supply.create',
      payload: {
        sku: expSku,
        name: { en: 'Expired Lock Test Kit', ar: 'طقم اختبار حجر الصلاحية' },
        category: 'consumables',
        unit: { en: 'Box', ar: 'علبة' },
        minStock: 2,
        batchNumber: `BT-EXP-${Date.now().toString().slice(-4)}`,
        expiryDate: '2022-05-01',
        unitCost: 40,
        initialWarehouseId: 'wh-main',
        initialQty: 5,
      },
    }),
  });
  assert.equal(expItemRes.status, 200, 'Creating test supply item with expired batch must succeed');
  const expLot = expItemRes.json.state.supplyLots.find((l) => l.itemId === expSku);
  assert.ok(expLot, 'Expired test lot must exist');

  const blockedIssue = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'inventory.move',
      payload: {
        itemId: expSku,
        type: 'issue',
        quantity: 1,
        fromWarehouseId: 'wh-main',
        departmentId: 'dept-icu',
        reference: 'FEFO-BLOCK-TEST',
      },
    }),
  });
  assert.equal(blockedIssue.status, 409, 'Issuing stock from expired lot must be blocked with 409');

  const autoQuarRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'lot.quarantineExpired',
      payload: {},
    }),
  });
  assert.equal(autoQuarRes.status, 200, 'lot.quarantineExpired must succeed for warehouse_manager');
  assert.ok(
    autoQuarRes.json.quarantinedCount >= 1,
    'At least the expired test lot must be quarantined',
  );
  const qLotAfter = autoQuarRes.json.state.supplyLots.find((l) => l.id === expLot.id);
  assert.equal(qLotAfter.quarantined, true, 'Expired lot must now be marked quarantined');

  const releaseRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'lot.toggleQuarantine',
      payload: { lotId: expLot.id, quarantined: false },
    }),
  });
  assert.equal(releaseRes.status, 200, 'lot.toggleQuarantine release must succeed');
  assert.equal(releaseRes.json.state.supplyLots.find((l) => l.id === expLot.id).quarantined, false);
  await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'lot.toggleQuarantine',
      payload: { lotId: expLot.id, quarantined: true, reason: 'Integrity expired hold' },
    }),
  });
  console.log('  [PASS] Lot quarantine, auto-quarantine expired batches & FEFO lock enforcement');

  // 11. Purchase Orders Lifecycle & Delivery Receiving
  const denyPoCreate = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'department_custodian',
      action: 'po.create',
      payload: {
        supplierName: { en: 'Unauthorized Supplier', ar: 'مورد غير مصرح' },
        itemId: 'MND-SKU-2001',
        warehouseId: 'wh-main',
        quantity: 5,
        unitCost: 10,
      },
    }),
  });
  assert.equal(denyPoCreate.status, 403, 'department_custodian must not create purchase orders');

  const poCreateRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'po.create',
      payload: {
        supplierName: { en: 'Integrity MedTech Supply', ar: 'مورد اختبار التكامل' },
        itemId: expSku,
        warehouseId: 'wh-main',
        quantity: 12,
        unitCost: 40,
        status: 'draft',
        notes: 'Integrity PO lifecycle test',
      },
    }),
  });
  assert.equal(poCreateRes.status, 200, 'warehouse_manager must create draft PO');
  const createdPo = poCreateRes.json.state.purchaseOrders.find(
    (p) => p.supplierName.en === 'Integrity MedTech Supply' && p.itemId === expSku,
  );
  assert.ok(createdPo && createdPo.status === 'draft', 'Draft PO must exist');

  const poOrderRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'po.updateStatus',
      payload: { id: createdPo.id, status: 'ordered' },
    }),
  });
  assert.equal(poOrderRes.status, 200, 'Draft PO transition to ordered must succeed');

  const poBatch = `BT-PO-${Date.now().toString().slice(-4)}`;
  const stockBeforeReceive =
    poOrderRes.json.state.supplies.find((s) => s.id === expSku).stockByWarehouse['wh-main'] ?? 0;

  const poRecRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'po.receive',
      payload: {
        id: createdPo.id,
        batchNumber: poBatch,
        expiryDate: '2028-12-31',
        receivedQty: 12,
        notes: 'Delivered intact',
      },
    }),
  });
  assert.equal(poRecRes.status, 200, 'Receiving ordered PO must succeed');
  const receivedPo = poRecRes.json.state.purchaseOrders.find((p) => p.id === createdPo.id);
  assert.equal(receivedPo.status, 'received');
  assert.equal(receivedPo.batchNumber, poBatch);
  const stockAfterReceive =
    poRecRes.json.state.supplies.find((s) => s.id === expSku).stockByWarehouse['wh-main'] ?? 0;
  assert.equal(
    stockAfterReceive,
    stockBeforeReceive + 12,
    'PO receipt must increment warehouse stock',
  );
  const receivedLot = poRecRes.json.state.supplyLots.find(
    (l) => l.itemId === expSku && l.batchNumber === poBatch,
  );
  assert.ok(receivedLot && receivedLot.quantity === 12, 'PO receipt must create a SupplyLot');

  const dupReceiveRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'warehouse_manager',
      action: 'po.receive',
      payload: { id: createdPo.id, batchNumber: 'BT-DUP' },
    }),
  });
  assert.equal(dupReceiveRes.status, 409, 'Re-receiving an already received PO must fail with 409');
  console.log(
    '  [PASS] Purchase order RBAC, draft -> ordered -> received workflow & stock lot creation',
  );

  // 12. Maintenance Spare-Part Deduction & Completed Order Guard
  const denyPartRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'executive_readonly',
      action: 'maintenance.consumePart',
      payload: {
        orderId: 'WO-2026-01',
        itemId: expSku,
        warehouseId: 'wh-main',
        quantity: 1,
      },
    }),
  });
  assert.equal(
    denyPartRes.status,
    403,
    'executive_readonly must not consume maintenance spare parts',
  );

  const openOrder = poRecRes.json.state.maintenanceOrders.find((m) => m.status !== 'completed');
  assert.ok(openOrder, 'Seeded state must include at least one non-completed maintenance order');
  const costBeforePart = openOrder.cost;
  const stockBeforePart =
    poRecRes.json.state.supplies.find((s) => s.id === expSku).stockByWarehouse['wh-main'] ?? 0;

  const consumePartRes = await req('/api/actions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'biomedical_staff',
      action: 'maintenance.consumePart',
      payload: {
        orderId: openOrder.id,
        itemId: expSku,
        warehouseId: 'wh-main',
        quantity: 2,
        notes: 'Integrity repair part deduction',
      },
    }),
  });
  assert.equal(
    consumePartRes.status,
    200,
    'biomedical_staff must deduct active spare parts for open work order',
  );
  const updatedOrder = consumePartRes.json.state.maintenanceOrders.find(
    (m) => m.id === openOrder.id,
  );
  assert.equal(
    updatedOrder.cost,
    costBeforePart + 80,
    'Work order cost must increase by parts totalCost (2 * 40)',
  );
  const stockAfterPart =
    consumePartRes.json.state.supplies.find((s) => s.id === expSku).stockByWarehouse['wh-main'] ??
    0;
  assert.equal(
    stockAfterPart,
    stockBeforePart - 2,
    'Warehouse stock must decrease by consumed spare parts',
  );

  const completedOrder = consumePartRes.json.state.maintenanceOrders.find(
    (m) => m.status === 'completed',
  );
  if (completedOrder) {
    const blockedPart = await req('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'biomedical_staff',
        action: 'maintenance.consumePart',
        payload: {
          orderId: completedOrder.id,
          itemId: expSku,
          warehouseId: 'wh-main',
          quantity: 1,
        },
      }),
    });
    assert.equal(
      blockedPart.status,
      409,
      'Completed work order must reject spare-part deduction with 409',
    );
  }
  console.log('  [PASS] Maintenance spare-parts FEFO deduction, work-order cost rollup & RBAC');

  console.log('All MANDAB Pro integrity tests passed.');
}

main().catch((err) => {
  console.error('INTEGRITY TEST FAILED:', err);
  process.exit(1);
});
