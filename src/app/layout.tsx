import type { Metadata, Viewport } from "next";
import { OfflineSetup } from "@/components/install";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "오늘도 한 알",
  description: "하루에 한 알씩, 작은 습관으로 나만의 포도밭을 키워요.",
  manifest: base + "/manifest.webmanifest",
  icons: { icon: base + "/icon.svg", apple: base + "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "오늘도 한 알", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#fff9f6",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        {children}
        <OfflineSetup />
      </body>
    </html>
  );
}
