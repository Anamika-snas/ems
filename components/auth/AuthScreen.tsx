import type React from "react";
import Link from "next/link";
import { ThemeButton } from "@/components/shell/ThemeButton";
import { SeasonSky } from "@/components/student/SeasonSky";
import "./login.css";

/** Frame for sign-in and sign-up: the form in one card. */
export function AuthScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="au">
      <SeasonSky calm />
      <div className="au-bar">
        <Link href="/" className="og-brand" aria-label="EMS.MLRIT home">
          <i aria-hidden />
          <span>EMS</span>
        </Link>
        <ThemeButton className="st-icon og-auth-theme" />
      </div>
      <div className="au-card og-glass og-rise">{children}</div>
    </div>
  );
}
