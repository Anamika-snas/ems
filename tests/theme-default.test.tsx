import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeButton } from "@/components/shell/ThemeButton";

const open = () =>
  render(
    <ThemeProvider>
      <ThemeButton />
    </ThemeProvider>
  );
const isDark = () => document.documentElement.classList.contains("dark");

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "dark";
});
afterEach(cleanup);

it("opens dark, even where an earlier visit auto-saved light", () => {
  localStorage.setItem("theme", "light");
  open();
  expect(isDark()).toBe(true);
});

it("remembers light once the visitor picks it", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
  expect(isDark()).toBe(false);
  cleanup();
  document.documentElement.className = "dark";
  open();
  expect(isDark()).toBe(false);
});
