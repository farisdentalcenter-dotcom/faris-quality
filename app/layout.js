import { Almarai } from "next/font/google";
import "./globals.css";

const almarai = Almarai({ subsets: ["arabic"], weight: ["400", "700", "800"] });

export const metadata = { title: "منصة الجودة | عيادة الفارس", robots: { index: false, follow: false } };

export default function Layout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={almarai.className}>{children}</body>
    </html>
  );
}