import type { Metadata } from "next";
import { Plus_Jakarta_Sans, IBM_Plex_Sans_Arabic, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

export const dynamic = "force-dynamic";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-en",
  display: "swap",
});

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-ar",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono-code",
  display: "swap",
});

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
      className={`${plusJakartaSans.variable} ${ibmPlexSansArabic.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[#f7f9fa] text-slate-900 overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
