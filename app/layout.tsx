import type React from "react";
import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import ConditionalFooter from "@/components/ui/conditional-footer";
import { EquinoxChatLazy } from "@/components/equinox-chat/EquinoxChatLazy";

export const metadata: Metadata = {
  title: "EMS · MLRIT",
  description: "Campus events, clubs and registrations at MLRIT.",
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
        className={`font-sans ${GeistSans.variable} ${GeistMono.variable} ${spaceGrotesk.variable} ${GeistSans.className}`}
      >
        <Providers>
          {/* Spacer to offset the fixed top bar height */}
          <main className="min-h-screen bg-background text-foreground">
            {children}
          </main>
        </Providers>
        <ConditionalFooter />
        <EquinoxChatLazy />
      </body>
    </html>
  );
}
