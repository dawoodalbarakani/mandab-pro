import type { Metadata } from "next";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "MANDAB Pro — Hospital Asset, Custody & Inventory Platform",
  description:
    "Bilingual (Arabic RTL / English LTR) hospital asset, custody, and inventory management platform with QR/barcode labeling, physical audits, and role-based access control.",
  openGraph: {
    title: "MANDAB Pro — Hospital Asset, Custody & Inventory Platform",
    description:
      "Bilingual hospital asset, custody, and supplies inventory platform with QR/barcode scanning and audit trails.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)] overflow-x-hidden transition-colors duration-150">
        {children}
      </body>
    </html>
  );
}
