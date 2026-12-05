"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  clearRecentSearches,
  forgetSearch,
  rememberSearch,
  useRecentSearches,
} from "@/lib/recent-searches-client";

/** Records the current search in this browser's recent list. Renders nothing. */
export function RememberSearch({ query }: { query: string }) {
  useEffect(() => {
    rememberSearch(query);
  }, [query]);
  return null;
}

/** "Recent searches" list for the empty /search page (browser-only). */
export default function RecentSearches() {
  const recent = useRecentSearches();
  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="recent-searches" className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="recent-searches"
          className="text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          Recent searches
        </h2>
        <button
          type="button"
          onClick={clearRecentSearches}
          className="text-xs text-slate-400 hover:text-white"
        >
          Clear all
        </button>
      </div>
      <ul className="mt-2 divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
        {recent.map((q) => (
          <li key={q} className="flex items-center gap-2 pr-2">
            <Link
              href={`/search?q=${encodeURIComponent(q)}`}
              className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/[0.04] hover:text-white"
            >
              <span className="text-slate-500" aria-hidden>
                ↺
              </span>
              <span className="truncate">{q}</span>
            </Link>
            <button
              type="button"
              onClick={() => forgetSearch(q)}
              aria-label={`Remove "${q}" from recent searches`}
              className="rounded-full px-2 py-1 text-sm text-slate-500 hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[11px] text-slate-500">
        Kept only in this browser.
      </p>
    </section>
  );
}
