import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'MANDAB Pro | إدارة أصول المستشفى',
  description: 'منصة إدارة الأصول والعُهد والمخزون للمستشفيات',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
