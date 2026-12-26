'use client';
import { useEffect, useMemo, useState } from 'react';
import { ar, en, getDirection, type Locale } from '@mandab/i18n';
const icons: Record<string, string> = {
  overview: '▦',
  assets: '▣',
  custody: '♙',
  inventory: '▤',
  audits: '▥',
  reports: '⌁',
  settings: '⚙',
  departments: '▦',
  locations: '⌖',
};
type SystemStatus = {
  databaseConfigured: boolean;
  dialect: 'sqlite' | 'postgresql' | null;
  configuration: 'missing' | 'configured-unverified';
};

export default function Home() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [active, setActive] = useState('overview');
  const [query, setQuery] = useState('');
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  useEffect(() => {
    let active = true;
    fetch('/api/system/status', { cache: 'no-store' })
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error('status unavailable')),
      )
      .then((status: SystemStatus) => {
        if (active) setSystemStatus(status);
      })
      .catch(() => {
        if (active)
          setSystemStatus({ databaseConfigured: false, dialect: null, configuration: 'missing' });
      });
    return () => {
      active = false;
    };
  }, []);
  const t = useMemo(() => (locale === 'ar' ? ar : en), [locale]);
  const dir = getDirection(locale);
  const nav = [
    { id: 'overview', label: t.overview },
    { id: 'assets', label: t.assets },
    { id: 'custody', label: t.custody },
    { id: 'inventory', label: t.inventory },
    { id: 'audits', label: t.audits },
    { id: 'reports', label: t.reports },
  ];
  const metrics = [
    { label: t.totalAssets, icon: '▣', tone: 'teal' },
    { label: t.assignedCustody, icon: '♙', tone: 'blue' },
    { label: t.inventoryItems, icon: '▤', tone: 'amber' },
    { label: t.pendingAudits, icon: '▥', tone: 'violet' },
  ];
  return (
    <main className="app-shell" dir={dir}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            M<i />
          </div>
          <div className="brand-copy">
            <strong>
              MANDAB <em>Pro</em>
            </strong>
            <small>HOSPITAL OPERATIONS</small>
          </div>
        </div>
        <div className="hospital-switch">
          <div className="hospital-icon">▦</div>
          <div>
            <strong>{locale === 'ar' ? 'مساحة المستشفى' : 'Hospital workspace'}</strong>
            <small>{locale === 'ar' ? 'لم يتم ربط منشأة بعد' : 'No facility connected'}</small>
          </div>
          <span>⌄</span>
        </div>
        <div className="nav-label">{locale === 'ar' ? 'مساحة العمل' : 'WORKSPACE'}</div>
        <nav className="main-nav">
          {nav.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${active === item.id ? 'selected' : ''}`}
              onClick={() => setActive(item.id)}
            >
              <span className="nav-icon">{icons[item.id]}</span>
              <span>{item.label}</span>
              {item.id === 'assets' && <small className="nav-tag">01</small>}
            </button>
          ))}
        </nav>
        <div className="nav-label secondary-label">
          {locale === 'ar' ? 'الإدارة' : 'ADMINISTRATION'}
        </div>
        <nav className="main-nav">
          {[
            { id: 'departments', label: t.departments },
            { id: 'locations', label: t.locations },
            { id: 'settings', label: t.settings },
          ].map((x) => (
            <button key={x.id} className="nav-item" onClick={() => setActive(x.id)}>
              <span className="nav-icon">{icons[x.id]}</span>
              <span>{x.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="security-note">
            <span>⬡</span>
            <div>
              <strong>
                {locale === 'ar' ? 'بياناتك ضمن نطاق منشأتك' : 'Your data stays in scope'}
              </strong>
              <small>
                {locale === 'ar' ? 'صلاحيات دقيقة وسجل تدقيق' : 'Scoped access & audit trail'}
              </small>
            </div>
          </div>
          <div className="profile">
            <div className="avatar">MP</div>
            <div>
              <strong>{locale === 'ar' ? 'لم يتم تسجيل الدخول' : 'Not signed in'}</strong>
              <small>
                {locale === 'ar' ? 'بانتظار إعداد المصادقة' : 'Authentication setup pending'}
              </small>
            </div>
            <button>•••</button>
          </div>
        </div>
      </aside>
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{t.appName}</span>
            <b>/</b>
            <strong>
              {nav.find((n) => n.id === active)?.label ??
                (active === 'departments'
                  ? t.departments
                  : active === 'locations'
                    ? t.locations
                    : t.settings)}
            </strong>
          </div>
          <div className="top-actions">
            <label className="search-box">
              <span>⌕</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.search}
              />
              <kbd>⌘ K</kbd>
            </label>
            <button className="icon-button" aria-label={t.notifications}>
              ♧<i />
            </button>
            <button
              className="language-button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
            >
              {t.language}
            </button>
          </div>
        </header>
        <div className="content">
          <div className="welcome-row">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                {locale === 'ar' ? 'منصة إدارة المستشفى' : 'HOSPITAL MANAGEMENT PLATFORM'}
              </div>
              <h1>
                {active === 'overview'
                  ? t.welcome
                  : (nav.find((n) => n.id === active)?.label ?? t.appName)}
              </h1>
              <p>{t.subtitle}</p>
            </div>
            <button className="primary-button" onClick={() => setActive('assets')}>
              <span>＋</span>
              {t.addAsset}
            </button>
          </div>
          <div className="setup-banner">
            <div className="setup-symbol">▦</div>
            <div className="setup-copy">
              <strong>{t.setupTitle}</strong>
              <p>{t.setupBody}</p>
            </div>
            <button onClick={() => setActive('departments')}>
              {locale === 'ar' ? 'إعداد المنشأة' : 'Configure workspace'} <span>←</span>
            </button>
            <div className="banner-orbit orbit-one" />
            <div className="banner-orbit orbit-two" />
          </div>
          <section className="metrics-grid">
            {metrics.map((m) => (
              <article className="metric-card" key={m.label}>
                <div className={`metric-icon ${m.tone}`}>{m.icon}</div>
                <div className="metric-label">{m.label}</div>
                <div className="metric-value">—</div>
                <div className="metric-foot">
                  <span className="neutral-dot" />
                  {t.noData}
                </div>
              </article>
            ))}
          </section>
          <div className="lower-grid">
            <section className="panel quick-panel">
              <div className="panel-heading">
                <div>
                  <h2>{t.quickAccess}</h2>
                  <p>
                    {locale === 'ar'
                      ? 'انتقل مباشرة إلى المهام الأساسية'
                      : 'Jump into the core workflows'}
                  </p>
                </div>
                <span className="panel-index">01 — 04</span>
              </div>
              <div className="quick-links">
                {[
                  {
                    id: 'assets',
                    label: t.assets,
                    sub: locale === 'ar' ? 'سجل الأصول والترقيم' : 'Register & identify assets',
                    tone: 'qi-teal',
                    icon: '▣',
                  },
                  {
                    id: 'custody',
                    label: t.custody,
                    sub: locale === 'ar' ? 'تسليم واستلام المسؤولية' : 'Assign and hand over',
                    tone: 'qi-blue',
                    icon: '♙',
                  },
                  {
                    id: 'inventory',
                    label: t.inventory,
                    sub: locale === 'ar' ? 'حركة الأصناف والأرصدة' : 'Items, movements & balances',
                    tone: 'qi-amber',
                    icon: '▤',
                  },
                  {
                    id: 'audits',
                    label: t.audits,
                    sub: locale === 'ar' ? 'الجرد ومطابقة الموجودات' : 'Count and reconcile',
                    tone: 'qi-violet',
                    icon: '▥',
                  },
                ].map((x) => (
                  <button key={x.id} onClick={() => setActive(x.id)}>
                    <span className={`quick-icon ${x.tone}`}>{x.icon}</span>
                    <span>
                      <strong>{x.label}</strong>
                      <small>{x.sub}</small>
                    </span>
                    <b>←</b>
                  </button>
                ))}
              </div>
            </section>
            <section className="panel activity-panel">
              <div className="panel-heading">
                <div>
                  <h2>{t.recentActivity}</h2>
                  <p>
                    {locale === 'ar'
                      ? 'آخر التغييرات المسجلة في النظام'
                      : 'Latest recorded changes'}
                  </p>
                </div>
                <button className="text-action">{t.viewAll} ←</button>
              </div>
              <div className="empty-state">
                <div className="empty-illustration">
                  <div className="empty-sheet">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="empty-clock">◷</div>
                </div>
                <strong>{t.noData}</strong>
                <p>{t.emptyActivity}</p>
              </div>
            </section>
          </div>
          <footer className="page-footer">
            <span>
              MANDAB Pro <b>·</b>{' '}
              {locale === 'ar'
                ? 'إدارة الأصول والعُهد والمخزون'
                : 'Assets, custody & inventory management'}
            </span>
            <span className="footer-status status-pending">
              <i />{' '}
              {systemStatus?.databaseConfigured
                ? locale === 'ar'
                  ? `إعداد ${systemStatus?.dialect === 'sqlite' ? 'SQLite' : 'PostgreSQL'} موجود — الاتصال غير متحقق`
                  : `${systemStatus?.dialect === 'sqlite' ? 'SQLite' : 'PostgreSQL'} configured — connection unverified`
                : locale === 'ar'
                  ? 'إعداد قاعدة البيانات مفقود'
                  : 'Database configuration missing'}
            </span>
          </footer>
        </div>
      </section>
    </main>
  );
}
