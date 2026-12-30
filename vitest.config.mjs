import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [react()],
  // Tests never render CSS; skip the app's Tailwind PostCSS pipeline.
  css: { postcss: { plugins: [] } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}", "**/__tests__/**/*.{ts,tsx}"],
    exclude: ["node_modules", ".next", "dist", "backend"],
    // Newer Node versions have their own localStorage, which hides the one of
    // the test browser.
    execArgv: ["--no-experimental-webstorage"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      // Match tsconfig.json paths: "@/*" → "./*"
      "@": resolve(__dirname, "."),
    },
  },
});
