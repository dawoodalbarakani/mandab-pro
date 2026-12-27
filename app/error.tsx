'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gray-50 text-center">
      <div>
        <h2 className="text-2xl font-bold text-red-600 mb-2">Something went wrong / حدث خطأ ما</h2>
        <p className="text-gray-600 mb-4">{error.message || "An unexpected error occurred."}</p>
        <button
          onClick={() => reset()}
          className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium"
        >
          Try again / إعادة المحاولة
        </button>
      </div>
    </div>
  );
}
