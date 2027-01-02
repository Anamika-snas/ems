import type React from "react";
import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import { SHARE_IMAGE, SITE_URL } from "@/lib/site";
import { Providers } from "@/components/providers";
import ConditionalFooter from "@/components/ui/conditional-footer";
import { EquinoxChatLazy } from "@/components/equinox-chat/EquinoxChatLazy";

export const metadata: Metadata = {
  title: "EMS · MLRIT",
  description: "Campus events, clubs and registrations at MLRIT.",
  metadataBase: new URL(SITE_URL),
  // "./" = each page's own address, without its query.
  alternates: { canonical: "./" },
  openGraph: { siteName: "EMS.MLRIT", type: "website", images: SHARE_IMAGE },
  twitter: { card: "summary_large_image" },
};

// `cover` is what gives env(safe-area-inset-*) real values on phones with a
// notch or home indicator. Zoom stays on.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Only the chat panel uses this face, so it is not preloaded on every page;
// the browser fetches it the first time the panel is opened.
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  preload: false,
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (localStorage.getItem('theme-choice') === 'light') {
                  document.documentElement.classList.remove('dark');
                }
              })();
            `,
          }}
        />
      </head>
      <body
        className={`font-sans ${GeistSans.variable} ${GeistMono.variable} ${spaceGrotesk.variable} ${GeistSans.className}`}
      >
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-[#6d5ee8] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          Skip to content
        </a>
        <Providers>
          {/* Each frame brings its own <main id="main">. */}
          <div className="min-h-screen bg-background text-foreground">
            {children}
          </div>
        </Providers>
        <ConditionalFooter />
        <EquinoxChatLazy />
      </body>
    </html>
  );
}
