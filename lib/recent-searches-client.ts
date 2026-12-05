"use client";

// The reader's last few searches, kept only in this browser (localStorage),
// so the empty /search page can offer them again. No account needed and
// nothing leaves the device.
import { useSyncExternalStore } from "react";

const KEY = "gn_recent_searches";
const EVENT = "gn-recent-searches-change";
export const MAX_RECENT = 5;
const EMPTY: string[] = [];

let cachedRaw: string | null = null;
let cachedList: string[] = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// Returns the same array until storage changes, as useSyncExternalStore needs.
function snapshot(): string[] {
  const raw = readRaw();
  if (raw === cachedRaw) return cachedList;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedList = Array.isArray(parsed)
      ? parsed.filter((q): q is string => typeof q === "string").slice(0, MAX_RECENT)
      : EMPTY;
  } catch {
    cachedList = EMPTY;
  }
  return cachedList;
}

function write(list: string[]) {
  try {
    if (list.length) window.localStorage.setItem(KEY, JSON.stringify(list));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode or blocked storage: just don't remember.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Recent searches, newest first; empty during server render. */
export function useRecentSearches(): string[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Put a search at the front (case-insensitive de-dupe), keeping the last 5. */
export function rememberSearch(query: string) {
  const q = query.trim().slice(0, 120);
  if (!q) return;
  const lower = q.toLowerCase();
  write([q, ...snapshot().filter((s) => s.toLowerCase() !== lower)].slice(0, MAX_RECENT));
}

export function forgetSearch(query: string) {
  write(snapshot().filter((s) => s !== query));
}

export function clearRecentSearches() {
  write([]);
}
