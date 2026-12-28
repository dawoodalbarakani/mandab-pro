import Link from 'next/link';

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: '#f8fafc',
        textAlign: 'center',
        fontFamily: 'sans-serif',
      }}
    >
      <div>
        <h2 style={{ fontSize: '24px', fontWeight: 'bold', color: '#0f172a', marginBottom: '8px' }}>
          Page Not Found / الصفحة غير موجودة
        </h2>
        <p style={{ color: '#475569', marginBottom: '16px' }}>
          The page you are looking for does not exist.
        </p>
        <Link
          href="/"
          style={{
            display: 'inline-block',
            padding: '10px 20px',
            background: '#0d9488',
            color: '#ffffff',
            borderRadius: '12px',
            fontSize: '14px',
            fontWeight: '500',
            textDecoration: 'none',
          }}
        >
          Return Home / العودة للرئيسية
        </Link>
      </div>
    </div>
  );
}
