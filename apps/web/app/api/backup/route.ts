import { NextRequest, NextResponse } from 'next/server';
import { resolveDrizzleRequestActor } from '@/lib/auth-drizzle';
import { hasPermission } from '@mandab/domain/legacy';
import { getDb, readFullState } from '@/lib/sqlite';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const demoRole = req.nextUrl.searchParams.get('role');
    const actor = await resolveDrizzleRequestActor(req, demoRole);
    if (!actor) {
      return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401 });
    }
    if (!hasPermission(actor.role, 'admin:manage')) {
      return NextResponse.json(
        { ok: false, error: 'Administrator permission is required to export a backup.' },
        { status: 403 },
      );
    }

    const data = readFullState(db);
    const snapshot = {
      app: 'MANDAB Pro',
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      exportedBy: actor.displayName.en,
      note: 'Excludes password hashes, active session tokens, and binary document BLOBs.',
      counts: {
        buildings: data.buildings.length,
        floors: data.floors.length,
        departments: data.departments.length,
        locations: data.locations.length,
        locationSupplies: data.locationSupplies.length,
        warehouses: data.warehouses.length,
        users: data.users.length,
        assets: data.assets.length,
        assetDocuments: data.assetDocuments.length,
        maintenanceOrders: data.maintenanceOrders.length,
        maintenanceParts: data.maintenanceParts.length,
        custodyRecords: data.custodyRecords.length,
        supplies: data.supplies.length,
        supplyLots: data.supplyLots.length,
        requisitions: data.requisitions.length,
        purchaseOrders: data.purchaseOrders.length,
        movements: data.movements.length,
        auditSessions: data.auditSessions.length,
        auditLogs: data.auditLogs.length,
      },
      data,
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="mandab-backup-${dateStamp}.json"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[SQLite GET /api/backup]', err);
    return NextResponse.json({ ok: false, error: 'Backup export failed.' }, { status: 500 });
  }
}
