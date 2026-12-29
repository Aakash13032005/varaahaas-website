import type { Metadata, Viewport } from "next";
import { BRAND } from "@/lib/crm/brand";
import "./crm.css";

export const metadata: Metadata = {
  title: { default: `${BRAND.name} CRM`, template: `%s · ${BRAND.name}` },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
