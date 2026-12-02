import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/literata";
import "@fontsource-variable/nunito-sans";
import { THEME_BOOTSTRAP_SCRIPT } from "@/lib/theme/bootstrap-script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Puro",
  description: "A calm personal AI workspace with four specialised assistants, powered by Groq. Created by NSkyman (Ngoc Nhat).",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Theme attributes are set by an inline script before first paint, hence suppressHydrationWarning.
    <html lang="en" data-theme="vanilla" data-mode="light" data-density="comfortable" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
