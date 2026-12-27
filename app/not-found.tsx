import Link from "next/link";

export const dynamic = "force-dynamic";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gray-50 text-center">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Page Not Found / الصفحة غير موجودة</h2>
        <p className="text-gray-600 mb-4">The page you are looking for does not exist.</p>
        <Link href="/" className="inline-block px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">
          Return Home / العودة للرئيسية
        </Link>
      </div>
    </div>
  );
}
