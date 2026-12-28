'use client';

import React from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CornerDownLeft,
  FileSpreadsheet,
  Mail,
  MapPin,
  Package,
  Phone,
  Printer,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMandab } from '../MandabContext';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  localize,
} from '@mandab/domain/legacy';
import { SlideOverDrawer, StatusText, StatusTone } from './primitives';

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-[var(--border)] last:border-b-0">
      <span className="text-xs text-[var(--muted)] shrink-0">{label}</span>
      <span
        className={`text-xs text-[var(--foreground)] text-end break-words ${
          mono ? 'font-mono tabular-nums' : 'font-medium'
        }`}
      >
        {value ?? '—'}
      </span>
    </div>
  );
}

function SectionBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
        {title}
      </h3>
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 py-1.5">
        {children}
      </div>
    </section>
  );
}

export function RecordDetailDrawer() {
  const {
    state,
    t,
    lang,
    can,
    drawerTarget,
    closeDrawer,
    setActiveNav,
    setFocusedAssetId,
    setFocusedSupplyId,
    setFocusedEnterpriseTab,
    acknowledgeCustody,
    reviewRequisition,
    openCrudPage,
  } = useMandab();
  const isRtl = lang === 'ar';

  if (!drawerTarget) {
    return (
      <SlideOverDrawer open={false} onClose={closeDrawer} title="" lang={lang}>
        {null}
      </SlideOverDrawer>
    );
  }

  const { kind, id } = drawerTarget;

  // Asset Inspector
  if (kind === 'asset') {
    const asset = state.assets.find((a) => a.id === id);
    const dept = asset ? state.departments.find((d) => d.id === asset.departmentId) : undefined;
    const bookSettings = asset ? state.assetBookSettings.filter((b) => b.assetId === asset.id) : [];
    const orders = asset ? state.maintenanceOrders.filter((m) => m.assetId === asset.id) : [];
    const statusTone: StatusTone =
      asset?.status === 'active'
        ? 'ok'
        : asset?.status === 'in_maintenance'
          ? 'warn'
          : asset?.status === 'deactivated'
            ? 'err'
            : 'neutral';

    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={asset ? localize(asset.name, lang) : isRtl ? 'الأصل غير موجود' : 'Asset Not Found'}
        subtitle={asset?.id ?? id}
        lang={lang}
        footer={
          asset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  openCrudPage('asset', 'view', asset.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                <span>{isRtl ? 'فتح في صفحة كاملة' : 'Full Page'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusedAssetId(asset.id);
                  setActiveNav('assets');
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
              >
                <span>{isRtl ? 'سجل الأصول' : 'Asset Register'}</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {asset ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <StatusText tone={statusTone} label={asset.status.replace('_', ' ')} />
              <span className="text-xs text-[var(--muted)] font-mono">
                {asset.manufacturer} · {asset.model}
              </span>
            </div>

            <SectionBlock title={isRtl ? 'بيانات الأصل والتتبع' : 'Identification & Specs'}>
              <DetailRow
                label={isRtl ? 'الرقم التسلسلي' : 'Serial Number'}
                value={asset.serialNumber}
                mono
              />
              <DetailRow
                label={isRtl ? 'التصنيف' : 'Category'}
                value={asset.category.replace('_', ' ')}
              />
              <DetailRow label={isRtl ? 'الحالة الفنية' : 'Condition'} value={asset.condition} />
              <DetailRow
                label={isRtl ? 'تاريخ الاستحواذ' : 'Acquisition Date'}
                value={formatDate(asset.acquisitionDate, lang)}
                mono
              />
              <DetailRow
                label={isRtl ? 'التكلفة التاريخية' : 'Acquisition Cost'}
                value={formatCurrency(asset.acquisitionCost, lang)}
                mono
              />
              <DetailRow
                label={isRtl ? 'نهاية الضمان' : 'Warranty Until'}
                value={formatDate(asset.warrantyUntil, lang)}
                mono
              />
            </SectionBlock>

            <SectionBlock title={isRtl ? 'الموقع والعهدة الحالية' : 'Location & Custody'}>
              <DetailRow
                label={isRtl ? 'القسم' : 'Department'}
                value={dept ? localize(dept.name, lang) : asset.departmentId}
              />
              <DetailRow
                label={isRtl ? 'المبنى / الدور / الغرفة' : 'Building / Floor / Room'}
                value={`${localize(asset.building, lang)} · F${asset.floor} · ${asset.room}`}
              />
              <DetailRow
                label={isRtl ? 'أمين العهدة' : 'Custodian'}
                value={
                  asset.custodianName
                    ? localize(asset.custodianName, lang)
                    : isRtl
                      ? 'غير مسند'
                      : 'Unassigned'
                }
              />
            </SectionBlock>

            {bookSettings.length > 0 && (
              <SectionBlock
                title={isRtl ? 'الدفاتر المحاسبية (IFRS / الضريبة)' : 'Accounting Books Valuation'}
              >
                {bookSettings.map((bs) => {
                  const book = state.accountingBooks.find((b) => b.id === bs.bookId);
                  return (
                    <div
                      key={bs.id}
                      className="py-2 border-b border-[var(--border)] last:border-b-0"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[var(--foreground)]">
                        <span>{book ? localize(book.name, lang) : bs.bookId}</span>
                        <span className="font-mono tabular-nums text-[var(--primary)]">
                          {formatNumber(Math.round(bs.currentBookValue), lang)}{' '}
                          {book?.functionalCurrency ?? 'YER'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--muted)] font-mono tabular-nums mt-0.5">
                        <span>
                          {isRtl ? 'المتراكم:' : 'Accum.:'}{' '}
                          {formatNumber(Math.round(bs.accumulatedDepreciation), lang)}
                        </span>
                        <span>
                          {isRtl ? 'العمر:' : 'Life:'} {bs.usefulLifeYears}y
                        </span>
                      </div>
                    </div>
                  );
                })}
              </SectionBlock>
            )}

            {orders.length > 0 && (
              <SectionBlock title={isRtl ? 'أوامر الصيانة الأخيرة' : 'Recent Maintenance Orders'}>
                {orders.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="py-2 border-b border-[var(--border)] last:border-b-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--foreground)] truncate">
                        {localize(m.title, lang)}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--muted)]">
                        {formatDate(m.scheduledDate, lang)} · {m.type}
                      </div>
                    </div>
                    <StatusText
                      tone={
                        m.status === 'completed' ? 'ok' : m.status === 'overdue' ? 'err' : 'warn'
                      }
                      label={m.status.replace('_', ' ')}
                      showIcon={false}
                    />
                  </div>
                ))}
              </SectionBlock>
            )}
          </>
        ) : null}
      </SlideOverDrawer>
    );
  }

  // Supply Inspector
  if (kind === 'supply') {
    const supply = state.supplies.find((s) => s.id === id);
    const totalStock = supply
      ? Object.values(supply.stockByWarehouse).reduce((acc, n) => acc + n, 0)
      : 0;
    const lots = supply ? state.supplyLots.filter((l) => l.itemId === supply.id) : [];

    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={
          supply ? localize(supply.name, lang) : isRtl ? 'الصنف غير موجود' : 'Supply Not Found'
        }
        subtitle={supply?.sku ?? id}
        lang={lang}
        footer={
          supply ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  openCrudPage('supply', 'view', supply.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                <span>{isRtl ? 'فتح في صفحة كاملة' : 'Full Page'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusedSupplyId(supply.id);
                  setActiveNav('inventory');
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
              >
                <span>{isRtl ? 'المخزون' : 'Inventory'}</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {supply && (
          <>
            <div className="flex items-center justify-between">
              <StatusText
                tone={totalStock <= supply.minStock ? 'warn' : 'ok'}
                label={
                  totalStock <= supply.minStock
                    ? isRtl
                      ? 'مخزون منخفض'
                      : 'Below min stock'
                    : isRtl
                      ? 'متوفر بالمخزون'
                      : 'In stock'
                }
              />
              <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
                {formatNumber(totalStock, lang)} / {isRtl ? 'الحد:' : 'min:'}{' '}
                {formatNumber(supply.minStock, lang)}
              </span>
            </div>

            <SectionBlock title={isRtl ? 'تفاصيل الصنف' : 'Item Specifications'}>
              <DetailRow
                label={isRtl ? 'الفئة' : 'Category'}
                value={supply.category.replace('_', ' ')}
              />
              <DetailRow label={isRtl ? 'الوحدة' : 'Unit'} value={localize(supply.unit, lang)} />
              <DetailRow
                label={isRtl ? 'تكلفة الوحدة' : 'Unit Cost'}
                value={formatCurrency(supply.unitCost, lang)}
                mono
              />
              <DetailRow
                label={isRtl ? 'رقم التشغيلة الأساسية' : 'Primary Batch'}
                value={supply.batchNumber}
                mono
              />
              <DetailRow
                label={isRtl ? 'تاريخ الانتهاء' : 'Expiry'}
                value={formatDate(supply.expiryDate, lang)}
                mono
              />
            </SectionBlock>

            <SectionBlock title={isRtl ? 'الرصيد حسب المستودع' : 'Stock by Warehouse'}>
              {Object.entries(supply.stockByWarehouse).map(([whId, qty]) => {
                const wh = state.warehouses.find((w) => w.id === whId);
                return (
                  <DetailRow
                    key={whId}
                    label={wh ? localize(wh.name, lang) : whId}
                    value={`${formatNumber(qty, lang)} ${localize(supply.unit, lang)}`}
                    mono
                  />
                );
              })}
            </SectionBlock>

            {lots.length > 0 && (
              <SectionBlock title={isRtl ? 'التشغيلات المسجلة' : 'Registered Lots'}>
                {lots.map((lot) => (
                  <div
                    key={lot.id}
                    className="py-2 border-b border-[var(--border)] last:border-b-0 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-mono font-medium text-[var(--foreground)]">
                        {lot.batchNumber}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--muted)]">
                        {formatDate(lot.expiryDate, lang)} · {formatNumber(lot.quantity, lang)}
                      </div>
                    </div>
                    <StatusText
                      tone={lot.quarantined ? 'err' : 'ok'}
                      label={
                        lot.quarantined
                          ? isRtl
                            ? 'محجور'
                            : 'Quarantined'
                          : isRtl
                            ? 'نشط'
                            : 'Active'
                      }
                      showIcon={false}
                    />
                  </div>
                ))}
              </SectionBlock>
            )}
          </>
        )}
      </SlideOverDrawer>
    );
  }

  // Custody Inspector
  if (kind === 'custody') {
    const rec = state.custodyRecords.find((c) => c.id === id);
    const asset = rec ? state.assets.find((a) => a.id === rec.assetId) : undefined;
    const dept = rec ? state.departments.find((d) => d.id === rec.departmentId) : undefined;
    const tone: StatusTone =
      rec?.status === 'acknowledged'
        ? 'ok'
        : rec?.status === 'overdue'
          ? 'err'
          : rec?.status === 'pending_ack'
            ? 'warn'
            : 'neutral';

    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={asset ? localize(asset.name, lang) : (rec?.assetId ?? id)}
        subtitle={rec?.id ?? id}
        lang={lang}
        footer={
          rec ? (
            <div className="flex flex-wrap items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  openCrudPage('custody', 'view', rec.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--foreground)] cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>{isRtl ? 'الصفحة الكاملة' : 'Full Page'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  openCrudPage('custody', 'print', rec.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--foreground)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>{isRtl ? 'طباعة السند' : 'Print Receipt'}</span>
              </button>
              {(rec.status === 'pending_ack' || rec.status === 'overdue') &&
                can('custody:acknowledge') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await acknowledgeCustody(rec.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.custody.acknowledge}</span>
                  </button>
                )}
              {rec.status !== 'returned' && can('custody:return') && (
                <button
                  type="button"
                  onClick={() => {
                    openCrudPage('custody', 'edit', rec.id);
                    closeDrawer();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--foreground)] cursor-pointer"
                >
                  <CornerDownLeft className="w-3.5 h-3.5" />
                  <span>{t.custody.returnAsset}</span>
                </button>
              )}
            </div>
          ) : undefined
        }
      >
        {rec && (
          <>
            <div className="flex items-center justify-between">
              <StatusText tone={tone} label={t.custodyStatuses[rec.status]} />
              <button
                type="button"
                onClick={() => {
                  openCrudPage('asset', 'view', rec.assetId);
                  closeDrawer();
                }}
                className="text-xs font-mono font-semibold text-[var(--primary)] hover:underline cursor-pointer"
              >
                {rec.assetId}
              </button>
            </div>
            <SectionBlock title={isRtl ? 'أطراف العهدة والتواريخ' : 'Custody Parties & Dates'}>
              <DetailRow
                label={isRtl ? 'المستلم' : 'Assignee'}
                value={localize(rec.assigneeName, lang)}
              />
              <DetailRow
                label={t.custody.assigneeType}
                value={
                  rec.assigneeType === 'employee' ? t.custody.employee : t.custody.departmentOption
                }
              />
              {dept && <DetailRow label={t.common.department} value={localize(dept.name, lang)} />}
              <DetailRow label={t.custody.handedOverBy} value={localize(rec.handedOverBy, lang)} />
              <DetailRow
                label={t.custody.handoverDate}
                value={formatDateTime(rec.handoverDate, lang)}
                mono
              />
              <DetailRow
                label={t.custody.dueAckDate}
                value={formatDate(rec.dueAckDate, lang)}
                mono
              />
              <DetailRow
                label={t.custody.ackDate}
                value={formatDateTime(rec.acknowledgedDate, lang)}
                mono
              />
              <DetailRow
                label={t.custody.handoverCondition}
                value={t.conditions[rec.conditionAtHandover]}
              />
              {rec.returnDate && (
                <DetailRow
                  label={t.custody.returnedDate}
                  value={formatDateTime(rec.returnDate, lang)}
                  mono
                />
              )}
              <DetailRow
                label={isRtl ? 'التوقيع الرقمي' : 'Digital Sign-Off'}
                value={
                  rec.recipientSignature || rec.signoffSignature
                    ? isRtl
                      ? 'موقّع رقمياً'
                      : 'Digitally Signed'
                    : isRtl
                      ? 'بانتظار التوقيع'
                      : 'Unsigned'
                }
              />
            </SectionBlock>
            {rec.notes && (
              <SectionBlock title={isRtl ? 'ملاحظات' : 'Notes'}>
                <p className="text-xs text-[var(--foreground)] py-2 leading-relaxed">{rec.notes}</p>
              </SectionBlock>
            )}
          </>
        )}
      </SlideOverDrawer>
    );
  }

  // Requisition Inspector
  if (kind === 'requisition') {
    const req = state.requisitions.find((r) => r.id === id);
    const item = req ? state.supplies.find((s) => s.id === req.itemId) : undefined;
    const dept = req ? state.departments.find((d) => d.id === req.departmentId) : undefined;
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={item ? localize(item.name, lang) : isRtl ? 'طلب مستلزمات' : 'Requisition'}
        subtitle={req?.id ?? id}
        lang={lang}
        footer={
          req && req.status === 'pending' && can('requisition:approve') ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await reviewRequisition(req.id, 'rejected');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                {isRtl ? 'رفض' : 'Reject'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await reviewRequisition(req.id, 'approved');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                {isRtl ? 'اعتماد وصرف' : 'Approve & Deduct'}
              </button>
            </div>
          ) : undefined
        }
      >
        {req && (
          <SectionBlock title={isRtl ? 'تفاصيل الطلب' : 'Requisition Details'}>
            <DetailRow label={isRtl ? 'الحالة' : 'Status'} value={req.status} />
            <DetailRow label={isRtl ? 'الأولوية' : 'Priority'} value={req.priority} />
            <DetailRow
              label={isRtl ? 'القسم' : 'Department'}
              value={dept ? localize(dept.name, lang) : req.departmentId}
            />
            <DetailRow
              label={isRtl ? 'الكمية' : 'Quantity'}
              value={formatNumber(req.quantity, lang)}
              mono
            />
            <DetailRow
              label={isRtl ? 'مقدم الطلب' : 'Requested By'}
              value={localize(req.requestedBy, lang)}
            />
            <DetailRow
              label={isRtl ? 'التاريخ' : 'Created'}
              value={formatDateTime(req.createdAt, lang)}
              mono
            />
            {req.reason && <DetailRow label={isRtl ? 'السبب' : 'Reason'} value={req.reason} />}
          </SectionBlock>
        )}
      </SlideOverDrawer>
    );
  }

  // Purchase Order Inspector
  if (kind === 'purchase_order') {
    const po = state.purchaseOrders.find((p) => p.id === id);
    const item = po ? state.supplies.find((s) => s.id === po.itemId) : undefined;
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={po ? localize(po.supplierName, lang) : isRtl ? 'أمر شراء' : 'Purchase Order'}
        subtitle={po?.id ?? id}
        lang={lang}
      >
        {po && (
          <SectionBlock title={isRtl ? 'بيانات أمر الشراء' : 'Purchase Order Details'}>
            <DetailRow label={isRtl ? 'الحالة' : 'Status'} value={po.status} />
            <DetailRow
              label={isRtl ? 'الصنف' : 'Item'}
              value={item ? localize(item.name, lang) : po.itemId}
            />
            <DetailRow
              label={isRtl ? 'الكمية' : 'Quantity'}
              value={formatNumber(po.quantity, lang)}
              mono
            />
            <DetailRow
              label={isRtl ? 'تكلفة الوحدة' : 'Unit Cost'}
              value={formatCurrency(po.unitCost, lang)}
              mono
            />
            <DetailRow
              label={isRtl ? 'الإجمالي' : 'Total Value'}
              value={formatCurrency(po.quantity * po.unitCost, lang)}
              mono
            />
            <DetailRow
              label={isRtl ? 'التسليم المتوقع' : 'Expected Date'}
              value={formatDate(po.expectedDate, lang)}
              mono
            />
            <DetailRow
              label={isRtl ? 'تاريخ الاستلام' : 'Received Date'}
              value={formatDate(po.receivedDate, lang)}
              mono
            />
          </SectionBlock>
        )}
      </SlideOverDrawer>
    );
  }

  // Audit Session Inspector
  if (kind === 'audit_session') {
    const session = state.auditSessions.find((s) => s.id === id);
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={session ? localize(session.title, lang) : isRtl ? 'جلسة جرد' : 'Audit Session'}
        subtitle={session?.id ?? id}
        lang={lang}
        footer={
          session ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  openCrudPage('audit_session', 'view', session.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                <span>{isRtl ? 'فتح في صفحة كاملة' : 'Full Page'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                onClick={() => {
                  openCrudPage('audit_session', 'print', session.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isRtl ? 'طباعة' : 'Print'}</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {session && (
          <>
            <SectionBlock title={isRtl ? 'ملخص الجلسة' : 'Session Summary'}>
              <DetailRow
                label={isRtl ? 'النطاق' : 'Scope'}
                value={`${
                  session.scopeType === 'department' ? t.common.department : t.common.warehouse
                } · ${localize(session.scopeName, lang)}`}
              />
              <DetailRow
                label={isRtl ? 'الحالة' : 'Status'}
                value={t.auditStatuses[session.status]}
              />
              <DetailRow
                label={isRtl ? 'بدأت بواسطة' : 'Started By'}
                value={localize(session.startedBy, lang)}
              />
              <DetailRow
                label={isRtl ? 'تاريخ البدء' : 'Started At'}
                value={formatDateTime(session.startedAt, lang)}
                mono
              />
              <DetailRow
                label={isRtl ? 'عدد السجلات' : 'Counted Items'}
                value={formatNumber(session.items.length, lang)}
                mono
              />
            </SectionBlock>
            {session.items.length > 0 && (
              <SectionBlock title={isRtl ? 'النتائج المسجلة' : 'Recorded Findings'}>
                {session.items.slice(0, 12).map((it) => (
                  <div
                    key={it.id}
                    className="py-2 border-b border-[var(--border)] last:border-b-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--foreground)] truncate">
                        {localize(it.name, lang)}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--muted)]">{it.code}</div>
                    </div>
                    <StatusText
                      tone={
                        it.finding === 'matched'
                          ? 'ok'
                          : it.finding === 'missing' || it.finding === 'damaged'
                            ? 'err'
                            : 'warn'
                      }
                      label={t.auditFindings[it.finding]}
                      showIcon={false}
                    />
                  </div>
                ))}
              </SectionBlock>
            )}
          </>
        )}
      </SlideOverDrawer>
    );
  }

  // Branch Inspector
  if (kind === 'branch') {
    const branch = state.branches.find((b) => b.id === id);
    const city = branch?.cityId ? state.cities.find((c) => c.id === branch.cityId) : undefined;
    const country = branch ? state.countries.find((c) => c.code === branch.countryCode) : undefined;
    const branchCenters = state.costCenters.filter((cc) => cc.branchId === id);
    const branchPeople = state.people.filter((p) => p.branchId === id);
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={branch ? localize(branch.name, lang) : isRtl ? 'الفرع' : 'Branch'}
        subtitle={branch?.branchCode ?? id}
        lang={lang}
        footer={
          branch ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  openCrudPage('branch', 'view', branch.id);
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
              >
                <span>{isRtl ? 'صفحة كاملة' : 'Full Page'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusedEnterpriseTab('branches');
                  setActiveNav('enterprise');
                  closeDrawer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{isRtl ? 'الفروع' : 'Branches'}</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {branch && (
          <>
            <SectionBlock title={isRtl ? 'تفاصيل الفرع' : 'Branch Profile'}>
              <DetailRow
                label={isRtl ? 'رمز الفرع' : 'Branch Code'}
                value={branch.branchCode}
                mono
              />
              <DetailRow
                label={isRtl ? 'النوع' : 'Classification'}
                value={
                  branch.isHeadquarters
                    ? isRtl
                      ? 'المقر الرئيسي'
                      : 'Headquarters'
                    : isRtl
                      ? 'فرع تشغيلي'
                      : 'Regional Branch'
                }
              />
              <DetailRow
                label={isRtl ? 'الدولة / المدينة' : 'Country / City'}
                value={`${country ? localize(country.name, lang) : branch.countryCode}${city ? ` · ${localize(city.name, lang)}` : ''}`}
              />
              <DetailRow
                label={isRtl ? 'العنوان' : 'Address'}
                value={localize(branch.address, lang)}
              />
              <DetailRow label={isRtl ? 'الحالة' : 'Status'} value={branch.status} />
            </SectionBlock>
            <SectionBlock title={isRtl ? 'مراكز التكلفة' : 'Cost Centers'}>
              {branchCenters.length === 0 ? (
                <p className="text-xs text-[var(--muted)] py-2">
                  {isRtl ? 'لا توجد مراكز تكلفة مرتبطة' : 'No cost centers linked'}
                </p>
              ) : (
                branchCenters.map((cc) => (
                  <DetailRow key={cc.id} label={cc.code} value={localize(cc.name, lang)} />
                ))
              )}
            </SectionBlock>
            <SectionBlock title={isRtl ? 'الأفراد والأمناء' : 'Assigned Personnel'}>
              <DetailRow
                label={isRtl ? 'إجمالي الأفراد' : 'Headcount'}
                value={formatNumber(branchPeople.length, lang)}
                mono
              />
            </SectionBlock>
          </>
        )}
      </SlideOverDrawer>
    );
  }

  // Person Inspector
  if (kind === 'person') {
    const person = state.people.find((p) => p.id === id);
    const branch = person ? state.branches.find((b) => b.id === person.branchId) : undefined;
    const dept = person ? state.departments.find((d) => d.id === person.departmentId) : undefined;
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={person ? localize(person.name, lang) : isRtl ? 'فرد' : 'Person'}
        subtitle={person?.employeeCode ?? id}
        lang={lang}
        footer={
          person ? (
            <button
              type="button"
              onClick={() => {
                openCrudPage('person', 'view', person.id);
                closeDrawer();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
            >
              <span>{isRtl ? 'فتح في صفحة كاملة' : 'Full Page'}</span>
              <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
            </button>
          ) : undefined
        }
      >
        {person && (
          <SectionBlock title={isRtl ? 'ملف الموظف / أمين العهدة' : 'Custodian Profile'}>
            <DetailRow
              label={isRtl ? 'الرقم الوظيفي' : 'Employee Code'}
              value={person.employeeCode}
              mono
            />
            <DetailRow
              label={isRtl ? 'المسمى الوظيفي' : 'Title'}
              value={localize(person.title, lang)}
            />
            <DetailRow
              label={isRtl ? 'الفرع' : 'Branch'}
              value={branch ? localize(branch.name, lang) : person.branchId}
            />
            <DetailRow
              label={isRtl ? 'القسم' : 'Department'}
              value={dept ? localize(dept.name, lang) : person.departmentId}
            />
            <DetailRow
              label={isRtl ? 'البريد الإلكتروني' : 'Email'}
              value={
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[var(--muted)]" />
                  {person.email || '—'}
                </span>
              }
            />
            <DetailRow
              label={isRtl ? 'الهاتف' : 'Phone'}
              value={
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-3 h-3 text-[var(--muted)]" />
                  {person.phone || '—'}
                </span>
              }
            />
            <DetailRow label={isRtl ? 'الحالة' : 'Status'} value={person.status} />
          </SectionBlock>
        )}
      </SlideOverDrawer>
    );
  }

  // Company / Supplier Inspector
  if (kind === 'company') {
    const comp = state.companies.find((c) => c.id === id);
    const country = comp ? state.countries.find((c) => c.code === comp.countryCode) : undefined;
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={comp ? localize(comp.name, lang) : isRtl ? 'شركة / مورد' : 'Company / Supplier'}
        subtitle={comp?.code ?? id}
        lang={lang}
        footer={
          comp ? (
            <button
              type="button"
              onClick={() => {
                openCrudPage('company', 'view', comp.id);
                closeDrawer();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
            >
              <span>{isRtl ? 'فتح في صفحة كاملة' : 'Full Page'}</span>
              <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
            </button>
          ) : undefined
        }
      >
        {comp && (
          <SectionBlock title={isRtl ? 'بيانات الشركة والمورد' : 'Entity & Vendor Details'}>
            <DetailRow label={isRtl ? 'الرمز' : 'Code'} value={comp.code} mono />
            <DetailRow
              label={isRtl ? 'الرقم الضريبي' : 'Tax Reference'}
              value={comp.taxReference}
              mono
            />
            <DetailRow
              label={isRtl ? 'مسؤول التواصل' : 'Contact Person'}
              value={comp.contactPerson || '—'}
            />
            <DetailRow label={isRtl ? 'البريد الإلكتروني' : 'Email'} value={comp.email || '—'} />
            <DetailRow label={isRtl ? 'الهاتف' : 'Phone'} value={comp.phone || '—'} mono />
            <DetailRow
              label={isRtl ? 'المدينة / الدولة' : 'Location'}
              value={
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[var(--muted)]" />
                  {localize(comp.city, lang)} ·{' '}
                  {country ? localize(country.name, lang) : comp.countryCode}
                </span>
              }
            />
            <DetailRow label={isRtl ? 'الحالة' : 'Status'} value={comp.status} />
          </SectionBlock>
        )}
      </SlideOverDrawer>
    );
  }

  // Journal Entry Inspector
  if (kind === 'journal_entry') {
    const entry = state.journalEntries.find((j) => j.id === id);
    const book = entry ? state.accountingBooks.find((b) => b.id === entry.bookId) : undefined;
    const isBalanced = entry ? Math.abs(entry.totalDebit - entry.totalCredit) < 0.01 : true;
    return (
      <SlideOverDrawer
        open
        onClose={closeDrawer}
        title={entry ? localize(entry.description, lang) : isRtl ? 'قيد يومية' : 'Journal Entry'}
        subtitle={entry?.entryNumber ?? id}
        lang={lang}
        widthClass="max-w-2xl"
        footer={
          entry ? (
            <button
              type="button"
              onClick={() => {
                openCrudPage('journal_entry', 'view', entry.id);
                closeDrawer();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
            >
              <span>{isRtl ? 'فتح في صفحة كاملة' : 'Full Page'}</span>
              <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
            </button>
          ) : undefined
        }
      >
        {entry && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusText
                tone={
                  entry.status === 'posted' ? 'ok' : entry.status === 'reversed' ? 'err' : 'warn'
                }
                label={entry.status}
              />
              <StatusText
                tone={isBalanced ? 'ok' : 'err'}
                label={
                  isBalanced
                    ? isRtl
                      ? 'قيد متوازن (Dr = Cr)'
                      : 'Balanced (Dr = Cr)'
                    : isRtl
                      ? 'غير متوازن'
                      : 'Out of balance'
                }
              />
            </div>
            <SectionBlock title={isRtl ? 'ترويسة القيد' : 'Entry Header'}>
              <DetailRow
                label={isRtl ? 'رقم القيد' : 'Entry Number'}
                value={entry.entryNumber}
                mono
              />
              <DetailRow
                label={isRtl ? 'الدفتر المحاسبي' : 'Accounting Book'}
                value={book ? localize(book.name, lang) : entry.bookId}
              />
              <DetailRow
                label={isRtl ? 'تاريخ القيد' : 'Accounting Date'}
                value={formatDate(entry.accountingDate, lang)}
                mono
              />
              <DetailRow
                label={isRtl ? 'إجمالي المدين' : 'Total Debit'}
                value={`${formatNumber(entry.totalDebit, lang)} ${book?.functionalCurrency ?? 'YER'}`}
                mono
              />
              <DetailRow
                label={isRtl ? 'إجمالي الدائن' : 'Total Credit'}
                value={`${formatNumber(entry.totalCredit, lang)} ${book?.functionalCurrency ?? 'YER'}`}
                mono
              />
            </SectionBlock>

            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{isRtl ? 'بنود القيد (مدين / دائن)' : 'Journal Lines (Debit / Credit)'}</span>
              </h3>
              <div className="rounded-xl border border-[var(--border)] overflow-x-auto bg-[var(--surface)]">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-start whitespace-nowrap">
                        {isRtl ? 'الحساب' : 'Account'}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap">
                        {isRtl ? 'مدين' : 'Debit'}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-end whitespace-nowrap">
                        {isRtl ? 'دائن' : 'Credit'}
                      </th>
                      <th className="px-3 py-2 text-[11px] font-semibold text-[var(--muted)] text-start whitespace-nowrap">
                        {isRtl ? 'العملة' : 'CCY'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {(entry.lines ?? []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-xs text-[var(--muted)]"
                        >
                          {isRtl
                            ? 'لا توجد بنود مفصلة مسجلة لهذا القيد'
                            : 'No line breakdown recorded for this entry'}
                        </td>
                      </tr>
                    ) : (
                      (entry.lines ?? []).map((line) => {
                        const acct = state.chartOfAccounts.find((a) => a.id === line.accountId);
                        return (
                          <tr key={line.id}>
                            <td className="px-3 py-2 text-xs text-[var(--foreground)] whitespace-nowrap">
                              <span className="font-mono text-[var(--muted)] me-1.5">
                                {acct?.code ?? line.accountId}
                              </span>
                              <span>{acct ? localize(acct.name, lang) : ''}</span>
                            </td>
                            <td className="px-3 py-2 text-xs font-mono tabular-nums text-end text-[var(--foreground)] whitespace-nowrap">
                              {line.debit > 0 ? formatNumber(line.debit, lang) : '—'}
                            </td>
                            <td className="px-3 py-2 text-xs font-mono tabular-nums text-end text-[var(--foreground)] whitespace-nowrap">
                              {line.credit > 0 ? formatNumber(line.credit, lang) : '—'}
                            </td>
                            <td className="px-3 py-2 text-xs font-mono text-[var(--muted)] whitespace-nowrap">
                              {line.currencyCode}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot className="bg-[var(--surface-muted)]/70 border-t border-[var(--border)] font-semibold">
                    <tr>
                      <td className="px-3 py-2 text-xs text-[var(--foreground)]">
                        {isRtl ? 'الإجمالي' : 'Totals'}
                      </td>
                      <td className="px-3 py-2 text-xs font-mono tabular-nums text-end text-[var(--foreground)]">
                        {formatNumber(entry.totalDebit, lang)}
                      </td>
                      <td className="px-3 py-2 text-xs font-mono tabular-nums text-end text-[var(--foreground)]">
                        {formatNumber(entry.totalCredit, lang)}
                      </td>
                      <td className="px-3 py-2 text-xs font-mono text-[var(--muted)]">
                        {book?.functionalCurrency ?? 'YER'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}
      </SlideOverDrawer>
    );
  }

  return (
    <SlideOverDrawer open={false} onClose={closeDrawer} title="" lang={lang}>
      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
        <ShieldCheck className="w-4 h-4" />
        <Package className="w-4 h-4" />
        <UserCheck className="w-4 h-4" />
        <Users className="w-4 h-4" />
      </div>
    </SlideOverDrawer>
  );
}
