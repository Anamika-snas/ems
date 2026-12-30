/**
 * lib/supabase/browserClient.ts
 *
 * Reads public data (live events, clubs) through our own backend at /sb.
 * There is no Supabase address or key in the browser: the backend adds the
 * key, and only lets reads of public tables through (backend/app/sb).
 * Private data and every change go through /api.
 */

import { createClient } from "@supabase/supabase-js";

// supabase-js insists on a key; the backend ignores this one.
const NO_KEY = "added-by-the-backend";

// Queries only run in the browser. The other address is never called; it is
// there because the client is also created while pages are pre-rendered.
const url =
  typeof window !== "undefined"
    ? `${window.location.origin}/sb`
    : "http://localhost/sb";

export const supabase = createClient(url, NO_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
