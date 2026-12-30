"use client";

/**
 * lib/session-state.ts
 *
 * State that outlives a page. A screen that already loaded shows its data at
 * once when you come back to it, and quietly refreshes in the background,
 * instead of starting over with "Loading…".
 *
 * It lives in this tab's memory only: a hard refresh, closing the tab or
 * signing out empties it. Nothing is written to cookies or localStorage, so
 * no personal data stays behind on a shared computer.
 */

import {
  useCallback,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";

const values = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();
/** Loading flags that already reached "loaded" once. */
const settled = new Set<string>();

function notify(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

function subscribe(key: string, fn: () => void) {
  const set = listeners.get(key) ?? new Set();
  set.add(fn);
  listeners.set(key, set);
  return () => {
    set.delete(fn);
    if (!set.size && listeners.get(key) === set) listeners.delete(key);
  };
}

export function readSessionState<T>(key: string): T | undefined {
  return values.get(key) as T | undefined;
}

export function hasSessionState(key: string) {
  return values.has(key);
}

export function writeSessionState(key: string, value: unknown) {
  values.set(key, value);
  notify(key);
}

/** Forget everything, or only keys starting with `prefix`. */
export function clearSessionState(prefix = "") {
  for (const key of [...values.keys()]) {
    if (!key.startsWith(prefix)) continue;
    values.delete(key);
    notify(key);
  }
  for (const key of [...settled])
    if (key.startsWith(prefix)) settled.delete(key);
}

/**
 * useState that remembers its value under `key` for the rest of the visit.
 * Components using the same key share the value. A null key (for example
 * while the user is not known yet) behaves like plain useState.
 */
export function useSessionState<T>(
  key: string | null,
  initial: T | (() => T)
): [T, Dispatch<SetStateAction<T>>] {
  const [local, setLocal] = useState<T>(initial);
  const [first] = useState<T>(local);

  const value = useSyncExternalStore(
    useCallback(
      (fn: () => void) => (key === null ? () => {} : subscribe(key, fn)),
      [key]
    ),
    () => (key !== null && values.has(key) ? (values.get(key) as T) : first),
    () => first
  );

  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      if (key === null) return setLocal(next);
      const now = values.has(key) ? (values.get(key) as T) : first;
      const v =
        typeof next === "function" ? (next as (prev: T) => T)(now) : next;
      if (values.has(key) && Object.is(v, now)) return;
      writeSessionState(key, v);
    },
    [key, first]
  );

  return [key === null ? local : value, set];
}

/**
 * A loading flag for data kept with useSessionState. Once the first load
 * finished, later refreshes no longer count as loading, so the screen stays.
 */
export function useSessionLoading(
  key: string | null,
  initial = true
): [boolean, (loading: boolean) => void] {
  const [loading, setLoading] = useSessionState<boolean>(key, initial);
  const set = useCallback(
    (next: boolean) => {
      if (key !== null) {
        if (next && settled.has(key)) return;
        if (!next) settled.add(key);
      }
      setLoading(next);
    },
    [key, setLoading]
  );
  return [loading, set];
}
