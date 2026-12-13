"use client";

import { useMemo, useSyncExternalStore } from "react";

// The account favorites API accepts event IDs only. Keep venue saves in this
// browser and synchronize the directory, map and detail page across tabs.
const key = "hmghadam:favorite-venues";
const change = "hmghadam:favorite-venues-changed";
const empty = () => "[]";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(change, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(change, listener);
  };
}

function snapshot() {
  try { return localStorage.getItem(key) ?? empty(); } catch { return empty(); }
}

function readIds(value: string): Set<string> {
  try {
    const ids: unknown = JSON.parse(value);
    if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === "string"));
  } catch { /* Ignore corrupt preferences. */ }
  return new Set();
}

export function useVenueFavorites() {
  const raw = useSyncExternalStore(subscribe, snapshot, empty);
  return useMemo(() => readIds(raw), [raw]);
}

export function toggleVenueFavorite(id: string) {
  const ids = readIds(snapshot());
  if (ids.has(id)) ids.delete(id);
  else ids.add(id);
  try {
    localStorage.setItem(key, JSON.stringify([...ids]));
    window.dispatchEvent(new Event(change));
    return true;
  } catch { return false; }
}
