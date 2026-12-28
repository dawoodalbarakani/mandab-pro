'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
        <h2 style={{ fontSize: '24px', fontWeight: 'bold', color: '#dc2626', marginBottom: '8px' }}>
          Something went wrong / حدث خطأ ما
        </h2>
        <p style={{ color: '#475569', marginBottom: '16px' }}>
          {error.message || 'An unexpected error occurred.'}
        </p>
        <button
          onClick={() => reset()}
          style={{
            padding: '10px 20px',
            background: '#0d9488',
            color: '#ffffff',
            borderRadius: '12px',
            fontSize: '14px',
            fontWeight: '500',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Try again / إعادة المحاولة
        </button>
      </div>
    </div>
  );
}
