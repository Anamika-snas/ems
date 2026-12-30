"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

// Set only by the theme button. The old "theme" key is ignored because it was
// saved on every visit, so it does not show what the visitor picked.
// app/layout.tsx reads the same key before the first paint.
const THEME_KEY = "theme-choice";

type ThemeContextType = {
  theme: Theme;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Dark is the default, whatever the device prefers. Starting with it also
  // keeps the server and first client render the same.
  const [theme, setTheme] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Setting state in an effect is intentional here: we must read localStorage
    // after mount to avoid SSR hydration mismatches.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(THEME_KEY) === "light") setTheme("light");
    setMounted(true);
  }, []);

  // Update document class when theme changes
  useEffect(() => {
    if (!mounted) return;
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
  }, [theme, mounted]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
