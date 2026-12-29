"use client";

import { useCallback, useEffect, useState } from "react";

type State<T> = { server: T; value: T; history: { key: string; value: T }[] };

/**
 * Unpublished edits on top of what the server has.
 * `merge` puts new server data into the edits, `count` says how many changes wait for publishing.
 * Define both outside the component.
 */
export function useDraft<T>(
  server: T,
  merge: (cur: T, next: T, prev: T) => T,
  count: (value: T, server: T) => number,
) {
  const [stored, setState] = useState<State<T>>({ server, value: server, history: [] });
  let state = stored;
  if (stored.server !== server) {
    const on = (v: T) => merge(v, server, stored.server);
    state = count(stored.value, stored.server)
      ? { server, value: on(stored.value), history: stored.history.map((h) => ({ ...h, value: on(h.value) })) }
      : { server, value: server, history: [] };
    setState(state);
  }
  const changes = count(state.value, server);
  useUnsaved(changes > 0);

  /** Edits with the same non-empty key in a row (typing in one field) are undone together. */
  const change = useCallback((edit: (cur: T) => T, key = "") => {
    setState((s) => {
      const value = edit(s.value);
      if (value === s.value) return s;
      const same = key !== "" && s.history.at(-1)?.key === key;
      return { ...s, value, history: same ? s.history : [...s.history, { key, value: s.value }].slice(-50) };
    });
  }, []);
  const undo = useCallback(() => {
    setState((s) => ({ ...s, value: s.history.at(-1)?.value ?? s.server, history: s.history.slice(0, -1) }));
  }, []);
  const published = useCallback(() => setState((s) => ({ ...s, history: [] })), []);

  return { value: state.value, changes, change, undo, published };
}

let unsaved = 0;
/** True when leaving the tab of the panel would lose something. */
export const hasUnsaved = () => unsaved > 0;

/** Asks before closing the page while `on`. */
export function useUnsaved(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    unsaved++;
    window.addEventListener("beforeunload", warn);
    return () => {
      unsaved--;
      window.removeEventListener("beforeunload", warn);
    };
  }, [on]);
}
