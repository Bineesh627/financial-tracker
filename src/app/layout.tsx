import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { AuthProvider } from "@/lib/auth";
import { InstallProvider } from "@/lib/install";
import { Shell } from "@/components/shell";

export const metadata: Metadata = {
  title: "Ledgerly — personal finance & wealth",
  description: "Track income, expenses, loans, investments and net worth in one place.",
  appleWebApp: { capable: true, title: "Ledgerly", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080A18",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="font-sans">
        <InstallProvider>
          <StoreProvider>
            <AuthProvider>
              <Shell>{children}</Shell>
            </AuthProvider>
          </StoreProvider>
        </InstallProvider>
      </body>
    </html>
  );
}
