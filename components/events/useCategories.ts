"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browserClient";
import { CATEGORIES, type CategoryOption } from "@/lib/events/lifecycle";

const FALLBACK: CategoryOption[] = CATEGORIES.map((c) => ({
  value: c.value,
  label: c.label,
}));
let cache: CategoryOption[] | null = null;

/**
 * Active event categories from event_categories (the admin manages them),
 * in the admin's order. Falls back to the built-in list until loaded.
 */
export function useCategories() {
  const [list, setList] = useState<CategoryOption[]>(cache ?? FALLBACK);
  useEffect(() => {
    if (cache) return;
    supabase
      .from("event_categories")
      .select("slug, label, is_active, sort_order")
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data, error }) => {
        if (error || !data?.length) return;
        cache = data.map((c) => ({ value: c.slug, label: c.label }));
        setList(cache);
      });
  }, []);
  return list;
}
