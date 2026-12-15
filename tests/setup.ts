import { vi } from "vitest";
import "@testing-library/jest-dom/vitest";

// Server modules import this marker package, which throws outside Next.js.
vi.mock("server-only", () => ({}));
