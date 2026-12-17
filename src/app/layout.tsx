import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Leaf to Line", template: "%s | Leaf to Line" }, description: "Plan-to-production view of leaf, blends and factory lines. Illustrative data." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eef0f3" }, { media: "(prefers-color-scheme: dark)", color: "#0c0f14" }] };

export default function RootLayout({ children }: { children: ReactNode }) {
  // Browser extensions add their own scripts to <head> before the page starts, so this one may not be where React left it.
  return <html lang="en" suppressHydrationWarning><head><script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head><body>{children}</body></html>;
}
