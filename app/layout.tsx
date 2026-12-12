import type React from "react";
import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import {
  DM_Sans,
  Space_Grotesk,
  Big_Shoulders,
  Caveat,
} from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import ConditionalFooter from "@/components/ui/conditional-footer";
import { DemoBar } from "@/components/demo/DemoBar";
import { EquinoxChat } from "@/components/equinox-chat/EquinoxChat";

export const metadata: Metadata = {
  title: "Club Event Dashboard",
  description: "Event management dashboard",
  generator: "v0.app",
};

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});

const bigShouldersDisplay = Big_Shoulders({
  subsets: ["latin"],
  // Variable font, not a weight list: for fixed weights Google now returns
  // "l/font?kit=...&skey=..." URLs, which Turbopack's font loader cannot
  // resolve ("next/font/google queries have exactly one entry").
  weight: "variable",
  variable: "--font-big-shoulders",
  // Next has no metric overrides for this font. Turbopack still looks them up
  // (and warns on every compile) unless an explicit fallback is given.
  adjustFontFallback: false,
  fallback: ["Arial Narrow", "sans-serif"],
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: "variable", // see Big_Shoulders above
  variable: "--font-caveat",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                const theme = localStorage.getItem('theme');
                const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                if (theme === 'dark' || (!theme && systemDark)) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              })();
            `,
          }}
        />
      </head>
      <body
        className={`font-sans ${GeistMono.variable} ${dmSans.variable} ${spaceGrotesk.variable} ${bigShouldersDisplay.variable} ${caveat.variable} ${dmSans.className}`}
      >
        <Providers>
          {/* Spacer to offset the fixed top bar height */}
          <main className="min-h-screen bg-background text-foreground">
            {children}
          </main>
          <DemoBar />
        </Providers>
        <ConditionalFooter />
        <EquinoxChat />
      </body>
    </html>
  );
}
