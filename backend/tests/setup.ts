import { vi } from "vitest";

// Server modules import this marker package, which throws outside Next.js.
vi.mock("server-only", () => ({}));
