import type React from "react";
import Link from "next/link";
import { ThemeButton } from "@/components/shell/ThemeButton";
import { SeasonSky } from "@/components/student/SeasonSky";
import "./login.css";

// Posters of events held at MLRIT (the same files the landing page shows).
const POSTERS = [
  ["metaloop", "Poster for MetaLoop, a 36-hour hackathon"],
  ["b2b", "Poster for Business 2 Brand, a brand revival hackathon"],
  ["hustle", "Poster for Hustle Mania 2 at MLRIT CIE"],
  ["carnival", "Poster for Workshop Carnival"],
] as const;

/** Frame for sign-in and sign-up: the form, beside four event posters. */
export function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="au">
      <SeasonSky calm />
      <div className="au-main">
        <div className="au-bar">
          <Link href="/" className="og-brand" aria-label="EMS.MLRIT home">
            <i aria-hidden />
            <span>EMS</span>
          </Link>
          <ThemeButton className="st-icon og-auth-theme" />
        </div>
        {children}
      </div>
      <div className="au-posters">
        {POSTERS.map(([file, alt]) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={file}
            src={`/landing/img/${file}.jpg`}
            alt={alt}
            width={640}
            height={800}
          />
        ))}
      </div>
    </div>
  );
}
