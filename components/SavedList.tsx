"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import StoryImage from "@/components/StoryImage";
import OpinionTag from "@/components/OpinionTag";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CATEGORY_META, type Category } from "@/lib/categories";
import { timeAgo } from "@/lib/format";
import { isOpinion } from "@/lib/compare";
import { useHideOpinion } from "@/lib/opinion-client";
import { LEAN_META, LEAN_ORDER, type Lean } from "@/lib/feeds";
import { useUrlParams } from "@/lib/url-state-client";
import { Highlight, substringPattern } from "@/lib/highlight";
import {
  CATEGORY_CHIPS,
  CategoryChipRow,
  LeanChipRow,
  catOf,
  type CategoryChip,
} from "@/components/FilterChipRows";

export type SavedSort = "newest" | "oldest" | "live";
const SORTS: { key: SavedSort; label: string; title: string }[] = [
  { key: "newest", label: "Newest saved", title: "Most recently saved first" },
  { key: "oldest", label: "Oldest saved", title: "Your earliest saves first" },
  {
    key: "live",
    label: "Still live first",
    title: "Articles still in the live feed (open in GlobeNews) first",
  },
];

export type SavedItem = {
  link: string;
  title: string | null;
  source: string | null;
  category: string | null;
  imageUrl: string | null;
  savedAt: string;
  /** Resolved server-side (live story, else roster name match). */
  lean: Lean;
  // Resolved server-side against the live feed: in-app route when the story
  // is still live, otherwise the source URL (external).
  href: string;
  external: boolean;
};

export default function SavedList({
  userId,
  items,
  moreHref = null,
  total,
  initialLean = null,
  initialCategory = null,
  initialQuery = null,
  sort = "newest",
  maxLimit = 1200,
  initialLiveOnly = false,
}: {
  userId: string;
  items: SavedItem[];
  /** "Load more" link (same page, bigger limit); null when all are shown. */
  moreHref?: string | null;
  /** Everything the reader has saved (not just the loaded page). */
  total?: number;
  /** `?lean=` / `?cat=` from the page URL (unvalidated). */
  initialLean?: string | null;
  initialCategory?: string | null;
  /** `?q=` search text from the page URL. */
  initialQuery?: string | null;
  /** Server-applied order (`?sort=`); chips link to the other orders. */
  sort?: SavedSort;
  /** Largest `?n=` the page accepts; "Search all saved" asks for it. */
  maxLimit?: number;
  /** `?live=1`: only articles still in the live feed. */
  initialLiveOnly?: boolean;
}) {
  // Removals are tracked as a set (not a copy of `items`) so "Load more",
  // which re-renders the page with more items, keeps this list in step
  // without losing the reader's filters.
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const rows = items.filter((r) => !removed.has(r.link));
  const [pending, setPending] = useState<Set<string>>(new Set());
  // Same remembered "Hide opinion" choice as the rest of the site.
  const [hideOpinion, setHideOpinion] = useHideOpinion();
  const asStory = (r: SavedItem) => ({ link: r.link, title: r.title ?? "" });
  // Chip choices start from the URL (the page is per-request, so the server
  // hands them over and there's no unfiltered flash) and are written back
  // with replaceState, so refreshes, shared links and "Load more" keep them.
  const [, setParams] = useUrlParams();
  const [lean, setLeanState] = useState<Lean | "all">(
    () => LEAN_ORDER.find((l) => l === initialLean) ?? "all",
  );
  const [category, setCategoryState] = useState<CategoryChip | "all">(
    () => CATEGORY_CHIPS.find((c) => c === initialCategory) ?? "all",
  );
  // Search box: matches headline or outlet name over the loaded rows. Kept
  // in the URL as ?q= like the chips, so it survives Load more and refresh.
  const [query, setQueryState] = useState(() =>
    (initialQuery ?? "").slice(0, 100),
  );
  const setQuery = (v: string) => {
    setQueryState(v);
    setParams({ q: v.trim() ? v : null });
  };
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  // Mark the searched words in each row, wherever they matched.
  const mark = substringPattern(query);
  const queryOk = (r: SavedItem) => {
    if (terms.length === 0) return true;
    const hay = `${r.title ?? ""} ${r.source ?? ""}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };
  // "Live only": hide saves that have left the live feed (they open at the
  // source instead). Kept in the URL as ?live=1 like the chips.
  const [liveOnly, setLiveOnlyState] = useState(initialLiveOnly);
  const setLiveOnly = (v: boolean) => {
    setLiveOnlyState(v);
    setParams({ live: v ? "1" : null });
  };
  const setLean = (v: Lean | "all") => {
    setLeanState(v);
    setParams({ lean: v === "all" ? null : v });
  };
  const setCategory = (v: CategoryChip | "all") => {
    setCategoryState(v);
    setParams({ cat: v === "all" ? null : v });
  };
  const clearFilters = () => {
    setLeanState("all");
    setCategoryState("all");
    setQueryState("");
    setLiveOnlyState(false);
    setParams({ lean: null, cat: null, q: null, live: null });
  };
  // Sort chips are links: "oldest" changes which rows the server loads.
  // They keep the chip filters and start back at the first page.
  const sortHref = (key: SavedSort) => {
    const q = new URLSearchParams();
    if (key !== "newest") q.set("sort", key);
    if (lean !== "all") q.set("lean", lean);
    if (category !== "all") q.set("cat", category);
    if (terms.length) q.set("q", query);
    if (liveOnly) q.set("live", "1");
    const str = q.toString();
    return `/saved${str ? `?${str}` : ""}`;
  };
  const liveCount = rows.filter((r) => !r.external).length;
  // "Load more" re-renders the page with a bigger limit; carry the chips
  // and the search text. `n` overrides the limit (used by "Search all").
  const withFilters = (href: string, n?: number) => {
    const [path, qs = ""] = href.split("?");
    const q = new URLSearchParams(qs);
    if (n) q.set("n", String(n));
    if (lean !== "all") q.set("lean", lean);
    if (category !== "all") q.set("cat", category);
    if (terms.length) q.set("q", query);
    if (liveOnly) q.set("live", "1");
    return `${path}?${q.toString()}`;
  };
  const moreLink = moreHref ? withFilters(moreHref) : null;
  // A search only sees loaded rows; when more saves exist, offer to load
  // them all (up to the page's `maxLimit`) so the search covers everything.
  const searchAllLink =
    moreHref && (terms.length || liveOnly)
      ? withFilters(moreHref, maxLimit)
      : null;
  const opinionCount = rows.filter((r) => isOpinion(asStory(r))).length;
  // Chip counts follow the opinion choice and the search box.
  const opinionOk = hideOpinion
    ? rows.filter((r) => !isOpinion(asStory(r)))
    : rows;
  const liveOk = (r: SavedItem) => !liveOnly || !r.external;
  const afterOpinion = opinionOk.filter(queryOk).filter(liveOk);
  const leanOk = (r: SavedItem) => lean === "all" || r.lean === lean;
  const catOk = (r: SavedItem) => category === "all" || catOf(r) === category;
  // Each chip row's counts follow the opinion choice and the other row, so
  // the numbers always match what tapping the chip would show.
  const leanCounts = new Map<Lean, number>();
  for (const r of afterOpinion.filter(catOk))
    leanCounts.set(r.lean, (leanCounts.get(r.lean) ?? 0) + 1);
  const catCounts = new Map<Category | "other", number>();
  for (const r of afterOpinion.filter(leanOk))
    catCounts.set(catOf(r), (catCounts.get(catOf(r)) ?? 0) + 1);
  const leans = LEAN_ORDER.filter((l) => leanCounts.has(l) || l === lean);
  const cats = CATEGORY_CHIPS.filter((c) => catCounts.has(c) || c === category);
  const showLeanRow = new Set(rows.map((r) => r.lean)).size > 1;
  const showCatRow = new Set(rows.map(catOf)).size > 1;
  const visible = afterOpinion.filter((r) => leanOk(r) && catOk(r));
  const filtered =
    lean !== "all" || category !== "all" || terms.length > 0 || liveOnly;
  // Only worth offering when the loaded saves mix live and gone articles.
  const liveToggleShown =
    liveOnly || (liveCount > 0 && liveCount < rows.length);
  const savedTotal = Math.max(rows.length, (total ?? 0) - removed.size);

  // "Undo" for a few seconds after removing one save. The delete returns
  // the removed row, so undo puts back exactly that row (same story_id and
  // saved_at, so it returns to its old place in the list).
  const [undo, setUndo] = useState<{
    link: string;
    title: string;
    row: Record<string, unknown>;
  } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );
  function showUndo(next: typeof undo) {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(next);
    setUndoError(false);
    if (next) undoTimer.current = setTimeout(() => setUndo(null), 8000);
  }

  function unremove(link: string) {
    setRemoved((s) => {
      const next = new Set(s);
      next.delete(link);
      return next;
    });
  }

  async function remove(link: string) {
    if (pending.has(link)) return;
    const title = rows.find((r) => r.link === link)?.title ?? "Article";
    setPending((p) => new Set(p).add(link));
    setRemoved((s) => new Set(s).add(link));
    const { data, error } = await getBrowserSupabase()
      .from("saved")
      .delete()
      .eq("user_id", userId)
      .eq("link", link)
      .select("story_id,link,title,source,category,image_url,saved_at");
    if (error)
      // Roll back so the list matches the DB.
      unremove(link);
    else if (data?.[0]) showUndo({ link, title, row: data[0] });
    setPending((p) => {
      const next = new Set(p);
      next.delete(link);
      return next;
    });
  }

  async function undoRemove() {
    if (!undo || undoBusy) return;
    setUndoBusy(true);
    // Upsert so a re-save from another tab in the meantime isn't an error.
    const { error } = await getBrowserSupabase()
      .from("saved")
      .upsert(
        { ...undo.row, user_id: userId },
        { onConflict: "user_id,link", ignoreDuplicates: true },
      );
    setUndoBusy(false);
    if (error) {
      // Keep the toast up so the reader can retry.
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndoError(true);
      return;
    }
    unremove(undo.link);
    showUndo(null);
  }

  // Bulk clean-up: saves that have left the live feed (they only open at the
  // source now). Acts on the loaded rows only, behind a confirm step.
  const goneLinks = rows.filter((r) => r.external).map((r) => r.link);
  const [confirmGone, setConfirmGone] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState(false);
  async function removeGone() {
    if (bulkBusy || goneLinks.length === 0) return;
    setBulkBusy(true);
    setBulkError(false);
    const sb = getBrowserSupabase();
    const done: string[] = [];
    let failed = false;
    // Batches keep the request URL short (links can be long).
    for (let i = 0; i < goneLinks.length; i += 40) {
      const batch = goneLinks.slice(i, i + 40);
      const { error } = await sb
        .from("saved")
        .delete()
        .eq("user_id", userId)
        .in("link", batch);
      if (error) {
        failed = true;
        break;
      }
      done.push(...batch);
    }
    setRemoved((s) => new Set([...s, ...done]));
    setBulkError(failed);
    setConfirmGone(false);
    setBulkBusy(false);
  }

  const undoToast = undo && (
    <div
      role="status"
      className="fixed inset-x-0 bottom-5 z-50 flex justify-center px-4"
    >
      <div className="glass flex max-w-md items-center gap-3 rounded-full border border-white/15 px-4 py-2 text-sm text-slate-200 shadow-lg">
        <span className="min-w-0 truncate">
          {undoError ? "Couldn't restore it. " : "Removed "}
          {!undoError && (
            <span className="text-slate-400">&ldquo;{undo.title}&rdquo;</span>
          )}
        </span>
        <button
          type="button"
          onClick={undoRemove}
          disabled={undoBusy}
          className="shrink-0 font-medium text-cyan-300 hover:text-cyan-200 disabled:opacity-50"
        >
          {undoBusy ? "Restoring…" : undoError ? "Try again" : "Undo"}
        </button>
        <button
          type="button"
          onClick={() => showUndo(null)}
          aria-label="Dismiss"
          className="shrink-0 text-slate-500 hover:text-slate-300"
        >
          ✕
        </button>
      </div>
    </div>
  );

  if (rows.length === 0)
    return (
      <>
        <p className="glass mt-8 rounded-2xl p-10 text-center text-slate-400">
          Nothing saved yet — tap <span className="text-slate-200">☆ Save</span>{" "}
          on any article and it&apos;ll wait for you here.
        </p>
        {undoToast}
      </>
    );

  return (
    <>
      {rows.length > 1 && (
        <div
          className="mt-6 flex flex-wrap items-center gap-1.5 text-xs"
          role="group"
          aria-label="Sort saved articles"
        >
          <span className="mr-1 text-slate-500">Sort:</span>
          {SORTS.map((o) => {
            const active = sort === o.key;
            return (
              <Link
                key={o.key}
                href={sortHref(o.key)}
                scroll={false}
                aria-current={active ? "true" : undefined}
                title={o.title}
                className={`rounded-full border px-2.5 py-1 transition ${
                  active
                    ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                }`}
              >
                {o.key === "live" ? `${o.label} · ${liveCount}` : o.label}
              </Link>
            );
          })}
        </div>
      )}
      {rows.length > 1 && (
        <div className="mt-3">
          <label htmlFor="saved-search" className="sr-only">
            Search your saved articles
          </label>
          <input
            id="saved-search"
            type="search"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Search your saved articles (headline or outlet)"
            className="w-full rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none sm:max-w-md"
          />
        </div>
      )}
      {(opinionCount > 0 || hideOpinion || liveToggleShown) && (
        <div
          className={`${rows.length > 1 ? "mt-3" : "mt-6"} flex flex-wrap items-center gap-2 text-xs`}
        >
          {liveToggleShown && (
            <button
              type="button"
              onClick={() => setLiveOnly(!liveOnly)}
              aria-pressed={liveOnly}
              title="Only show saved articles still in the live feed (they open in GlobeNews)"
              className={`rounded-full border px-2.5 py-1 transition ${
                liveOnly
                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
              }`}
            >
              {liveOnly ? "✓ Live only" : "Live only"} · {liveCount}
            </button>
          )}
          {(opinionCount > 0 || hideOpinion) && (
            <button
              type="button"
              onClick={() => setHideOpinion(!hideOpinion)}
              aria-pressed={hideOpinion}
              title={`${opinionCount} saved opinion piece${opinionCount === 1 ? "" : "s"}`}
              className={`rounded-full border px-2.5 py-1 transition ${
                hideOpinion
                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
              }`}
            >
              {hideOpinion ? "✓ Opinion hidden" : "Hide opinion"}
            </button>
          )}
          {hideOpinion && opinionCount > 0 && (
            <span className="text-slate-500">
              {opinionCount} opinion piece{opinionCount === 1 ? "" : "s"} hidden
            </span>
          )}
        </div>
      )}
      {goneLinks.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {confirmGone ? (
            <>
              <span className="text-slate-300">
                Remove {goneLinks.length} saved article
                {goneLinks.length === 1 ? "" : "s"} no longer in the live feed
                {moreLink ? " (from the loaded list)" : ""}? This can&apos;t be
                undone.
              </span>
              <button
                type="button"
                onClick={removeGone}
                disabled={bulkBusy}
                className="rounded-full border border-rose-400/40 bg-rose-400/10 px-2.5 py-1 text-rose-200 transition hover:bg-rose-400/20 disabled:opacity-50"
              >
                {bulkBusy ? "Removing…" : "Yes, remove"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmGone(false)}
                disabled={bulkBusy}
                className="rounded-full border border-white/10 px-2.5 py-1 text-slate-300 transition hover:border-white/25 disabled:opacity-50"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmGone(true)}
              title="Saved articles that have left the live feed only open at the source"
              className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300"
            >
              Remove {goneLinks.length} no-longer-live save
              {goneLinks.length === 1 ? "" : "s"}
            </button>
          )}
          {bulkError && (
            <span role="alert" className="text-rose-300">
              Some couldn&apos;t be removed. Try again.
            </span>
          )}
        </div>
      )}
      {showLeanRow && (
        <LeanChipRow
          leans={leans}
          value={lean}
          counts={leanCounts}
          allCount={afterOpinion.filter(catOk).length}
          onChange={setLean}
        />
      )}
      {showCatRow && (
        <CategoryChipRow
          categories={cats}
          value={category}
          counts={catCounts}
          allCount={afterOpinion.filter(leanOk).length}
          onChange={setCategory}
        />
      )}
      {filtered && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          Showing {visible.length} of {opinionOk.length} loaded
          {searchAllLink && visible.length > 0 && (
            <Link
              href={searchAllLink}
              scroll={false}
              className="rounded-full border border-white/10 px-2 py-0.5 text-cyan-300 transition hover:border-white/25"
            >
              Search all {Math.min(savedTotal, maxLimit)} saved
            </Link>
          )}
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-full border border-white/10 px-2 py-0.5 text-slate-300 transition hover:border-white/25"
          >
            ✕ Clear filters
          </button>
        </p>
      )}
      {visible.length === 0 && filtered ? (
        <p className="glass mt-6 rounded-2xl p-8 text-center text-slate-400">
          No saved articles match{" "}
          {terms.length ? <>&ldquo;{query.trim()}&rdquo;</> : "these filters"}
          {liveOnly ? " still in the live feed" : ""}
          {hideOpinion ? " (opinion hidden)" : ""}
          {searchAllLink ? ` in the ${rows.length} loaded articles` : ""}.{" "}
          {searchAllLink ? (
            <>
              <Link
                href={searchAllLink}
                scroll={false}
                className="text-cyan-300 underline-offset-2 hover:underline"
              >
                Search all {Math.min(savedTotal, maxLimit)} saved
              </Link>{" "}
              or{" "}
            </>
          ) : null}
          <button
            type="button"
            onClick={clearFilters}
            className="text-cyan-300 underline-offset-2 hover:underline"
          >
            {searchAllLink ? "clear filters" : "Clear filters"}
          </button>
        </p>
      ) : visible.length === 0 ? (
        <p className="glass mt-6 rounded-2xl p-8 text-center text-slate-400">
          Everything you&apos;ve saved is opinion.{" "}
          <button
            type="button"
            onClick={() => setHideOpinion(false)}
            className="text-cyan-300 underline-offset-2 hover:underline"
          >
            Show opinion
          </button>
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {visible.map((r) => {
            const cat = r.category
              ? CATEGORY_META[r.category as Category]
              : null;
            return (
              <li key={r.link} className="group relative">
                <Link
                  href={r.href}
                  target={r.external ? "_blank" : undefined}
                  rel={r.external ? "noopener noreferrer" : undefined}
                  className="glass flex items-center gap-4 rounded-2xl p-3 pr-12 transition hover:-translate-y-0.5 hover:border-white/25"
                >
                  <div className="relative hidden h-16 w-24 shrink-0 overflow-hidden rounded-lg sm:block">
                    <StoryImage
                      src={r.imageUrl ?? undefined}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display line-clamp-2 font-medium text-[#ece8e1] group-hover:text-white">
                      <Highlight text={r.title ?? ""} pattern={mark} />
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      {cat && (
                        <span
                          className="rounded-full px-1.5 py-0.5 font-medium"
                          style={{
                            color: cat.color,
                            background: `${cat.color}1a`,
                          }}
                        >
                          {cat.emoji} {cat.label}
                        </span>
                      )}
                      <span className="font-medium text-slate-300">
                        <Highlight text={r.source ?? ""} pattern={mark} />
                      </span>
                      <span
                        className="rounded-full px-1.5 py-0.5"
                        style={{
                          color: LEAN_META[r.lean].color,
                          background: `${LEAN_META[r.lean].color}1a`,
                        }}
                      >
                        {LEAN_META[r.lean].label}
                      </span>
                      <OpinionTag
                        story={{ link: r.link, title: r.title ?? "" }}
                      />
                      <span>· saved {timeAgo(r.savedAt)}</span>
                      {r.external && (
                        <span className="text-slate-500">· source ↗</span>
                      )}
                    </div>
                  </div>
                </Link>
                <button
                  onClick={() => remove(r.link)}
                  disabled={pending.has(r.link)}
                  aria-label={`Remove "${r.title}" from saved`}
                  title="Remove from saved"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/10 px-2 py-0.5 text-xs text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300 disabled:opacity-50"
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {undoToast}
      {(moreLink || savedTotal > rows.length) && (
        <div className="mt-6 text-center">
          <p className="mb-2 text-xs text-slate-500">
            Showing {rows.length} of {savedTotal} saved
          </p>
          {moreLink && (
            <Link
              href={moreLink}
              scroll={false}
              className="inline-flex rounded-full border border-white/15 px-5 py-2 text-sm text-slate-200 transition hover:border-cyan-400/50 hover:bg-white/[0.06]"
            >
              Load more saved articles
            </Link>
          )}
        </div>
      )}
    </>
  );
}
