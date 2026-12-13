"use client";

import { useState } from "react";
import Link from "next/link";
import StoryImage from "@/components/StoryImage";
import OpinionTag from "@/components/OpinionTag";
import SaveButton from "@/components/SaveButton";
import { CATEGORY_META, type Category } from "@/lib/categories";
import { timeAgo } from "@/lib/format";
import { isOpinion } from "@/lib/compare";
import { useHideOpinion } from "@/lib/opinion-client";
import { useUrlParams } from "@/lib/url-state-client";
import { Highlight, substringPattern } from "@/lib/highlight";
import { LEAN_META, LEAN_ORDER, type Lean } from "@/lib/feeds";
import {
  CATEGORY_CHIPS,
  CategoryChipRow,
  LeanChipRow,
  catOf,
  type CategoryChip,
} from "@/components/FilterChipRows";

export type HistorySort = "newest" | "oldest" | "live";
const SORTS: { key: HistorySort; label: string; title: string }[] = [
  { key: "newest", label: "Newest read", title: "Most recently opened first" },
  { key: "oldest", label: "Oldest read", title: "Your earliest reads first" },
  {
    key: "live",
    label: "Still live first",
    title: "Reads still in the live feed (open in GlobeNews) first",
  },
];

export type HistoryItem = {
  link: string;
  title: string | null;
  source: string | null;
  category: string | null;
  viewedAt: string;
  // Resolved server-side against the live feed: in-app route while the story
  // is live, otherwise the source URL (external).
  href: string;
  external: boolean;
  imageUrl: string | null;
  /** Resolved server-side (live story, else roster name match, else unrated). */
  lean: Lean;
  // In-app article id while live (stored with a save), else null.
  storyId: string | null;
};

export default function HistoryList({
  items,
  userId,
  savedLinks,
  initialQuery = null,
  initialCategory = null,
  initialLean = null,
  moreHref = null,
  total,
  maxLimit = 1200,
  sort = "newest",
  initialLiveOnly = false,
}: {
  items: HistoryItem[];
  userId: string;
  /** Links from this list the reader has already saved. */
  savedLinks: string[];
  /** `?q=` search text from the page URL. */
  initialQuery?: string | null;
  /** `?cat=` from the page URL (unvalidated). */
  initialCategory?: string | null;
  /** `?lean=` from the page URL (unvalidated). */
  initialLean?: string | null;
  /** "Load more" link (same page, bigger limit); null when all are shown. */
  moreHref?: string | null;
  /** Every read in the reader's history (not just the loaded page). */
  total?: number;
  /** Largest `?n=` the page accepts; "Search all" asks for it. */
  maxLimit?: number;
  /** Server-applied order (`?sort=`); chips link to the other order. */
  sort?: HistorySort;
  /** `?live=1`: only reads still in the live feed. */
  initialLiveOnly?: boolean;
}) {
  const saved = new Set(savedLinks);
  // Same remembered "Hide opinion" choice as the rest of the site.
  const [hideOpinion, setHideOpinion] = useHideOpinion();
  const asStory = (r: HistoryItem) => ({ link: r.link, title: r.title ?? "" });
  // Search box: every word must appear in the headline or outlet name. Kept
  // in the URL as ?q= (same pattern as /saved) so refreshes and shared links
  // keep it; the page is per-request, so the server hands it over and there's
  // no unfiltered flash.
  const [, setParams] = useUrlParams();
  const [query, setQueryState] = useState(() =>
    (initialQuery ?? "").slice(0, 100),
  );
  const setQuery = (v: string) => {
    setQueryState(v);
    setParams({ q: v.trim() ? v : null });
  };
  // Category chips: kept in the URL as ?cat= like /saved, so the filtered
  // view survives Load more, refreshes and shared links.
  const [category, setCategoryState] = useState<CategoryChip | "all">(
    () => CATEGORY_CHIPS.find((c) => c === initialCategory) ?? "all",
  );
  const setCategory = (v: CategoryChip | "all") => {
    setCategoryState(v);
    setParams({ cat: v === "all" ? null : v });
  };
  // Lean chips: same rules and URL key (?lean=) as /saved.
  const [lean, setLeanState] = useState<Lean | "all">(
    () => LEAN_ORDER.find((l) => l === initialLean) ?? "all",
  );
  const setLean = (v: Lean | "all") => {
    setLeanState(v);
    setParams({ lean: v === "all" ? null : v });
  };
  // "Live only": hide reads that have left the live feed (they open at the
  // source instead). Kept in the URL as ?live=1 like the chips.
  const [liveOnly, setLiveOnlyState] = useState(initialLiveOnly);
  const setLiveOnly = (v: boolean) => {
    setLiveOnlyState(v);
    setParams({ live: v ? "1" : null });
  };
  const clearFilters = () => {
    setQueryState("");
    setCategoryState("all");
    setLeanState("all");
    setLiveOnlyState(false);
    setParams({ q: null, cat: null, lean: null, live: null });
  };
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  // Mark the searched words in each row, wherever they matched.
  const mark = substringPattern(query);
  const queryOk = (r: HistoryItem) => {
    if (terms.length === 0) return true;
    const hay = `${r.title ?? ""} ${r.source ?? ""}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };
  const opinionCount = items.filter((r) => isOpinion(asStory(r))).length;
  const opinionOk = hideOpinion
    ? items.filter((r) => !isOpinion(asStory(r)))
    : items;
  const liveOk = (r: HistoryItem) => !liveOnly || !r.external;
  const afterQuery = opinionOk.filter(queryOk).filter(liveOk);
  const leanOk = (r: HistoryItem) => lean === "all" || r.lean === lean;
  const catOk = (r: HistoryItem) => category === "all" || catOf(r) === category;
  // Each chip row's counts follow Hide opinion, the search box and the other
  // row, so every number matches what tapping the chip would show.
  const leanCounts = new Map<Lean, number>();
  for (const r of afterQuery.filter(catOk))
    leanCounts.set(r.lean, (leanCounts.get(r.lean) ?? 0) + 1);
  const catCounts = new Map<Category | "other", number>();
  for (const r of afterQuery.filter(leanOk))
    catCounts.set(catOf(r), (catCounts.get(catOf(r)) ?? 0) + 1);
  const leans = LEAN_ORDER.filter((l) => leanCounts.has(l) || l === lean);
  const showLeanRow = new Set(items.map((r) => r.lean)).size > 1;
  const cats = CATEGORY_CHIPS.filter((c) => catCounts.has(c) || c === category);
  const showCatRow = new Set(items.map(catOf)).size > 1;
  const visible = afterQuery.filter((r) => leanOk(r) && catOk(r));
  const chipFiltered = category !== "all" || lean !== "all" || liveOnly;
  const filtered = terms.length > 0 || chipFiltered;
  // "Load more" re-renders the page with a bigger limit; carry the search
  // text. `n` overrides the limit (used by "Search all").
  const withQuery = (href: string, n?: number) => {
    const [path, qs = ""] = href.split("?");
    const p = new URLSearchParams(qs);
    if (n) p.set("n", String(n));
    if (terms.length) p.set("q", query);
    if (category !== "all") p.set("cat", category);
    if (lean !== "all") p.set("lean", lean);
    if (liveOnly) p.set("live", "1");
    return `${path}?${p.toString()}`;
  };
  const moreLink = moreHref ? withQuery(moreHref) : null;
  // Sort chips are links: the order changes which rows the server loads.
  // They keep the search and chip filters and start back at the first page.
  const sortHref = (key: HistorySort) => {
    const p = new URLSearchParams();
    if (key !== "newest") p.set("sort", key);
    if (terms.length) p.set("q", query);
    if (category !== "all") p.set("cat", category);
    if (lean !== "all") p.set("lean", lean);
    if (liveOnly) p.set("live", "1");
    const str = p.toString();
    return `/history${str ? `?${str}` : ""}`;
  };
  // A search only sees loaded rows; when more history exists, offer to load
  // it all (up to `maxLimit`) so the search covers everything.
  const liveCount = items.filter((r) => !r.external).length;
  // Only worth offering when the loaded reads mix live and gone articles.
  const liveToggleShown =
    liveOnly || (liveCount > 0 && liveCount < items.length);
  const searchAllLink =
    moreHref && filtered ? withQuery(moreHref, maxLimit) : null;
  const historyTotal = Math.max(items.length, total ?? 0);
  const searchAllLabel = `${terms.length ? "Search" : "Load"} all ${Math.min(historyTotal, maxLimit)} reads`;

  if (items.length === 0)
    return (
      <p className="glass mt-8 rounded-2xl p-10 text-center text-slate-400">
        Nothing here yet — articles you read will show up here.
      </p>
    );

  return (
    <>
      {items.length > 1 && (
        <div
          className="mt-6 flex flex-wrap items-center gap-1.5 text-xs"
          role="group"
          aria-label="Sort reading history"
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
      {items.length > 1 && (
        <div className="mt-3">
          <label htmlFor="history-search" className="sr-only">
            Search your reading history
          </label>
          <input
            id="history-search"
            type="search"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Search your reading history (headline or outlet)"
            className="w-full rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none sm:max-w-md"
          />
        </div>
      )}
      {(opinionCount > 0 || hideOpinion || liveToggleShown) && (
        <div
          className={`${items.length > 1 ? "mt-3" : "mt-6"} flex flex-wrap items-center gap-2 text-xs`}
        >
          {liveToggleShown && (
            <button
              type="button"
              onClick={() => setLiveOnly(!liveOnly)}
              aria-pressed={liveOnly}
              title="Only show reads still in the live feed (they open in GlobeNews)"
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
              title={`${opinionCount} opinion piece${opinionCount === 1 ? "" : "s"} in your history`}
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
      {showLeanRow && (
        <LeanChipRow
          leans={leans}
          value={lean}
          counts={leanCounts}
          allCount={afterQuery.filter(catOk).length}
          onChange={setLean}
        />
      )}
      {showCatRow && (
        <CategoryChipRow
          categories={cats}
          value={category}
          counts={catCounts}
          allCount={afterQuery.filter(leanOk).length}
          onChange={setCategory}
        />
      )}
      {filtered && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {visible.length} of {opinionOk.length}{" "}
          {opinionOk.length === 1 ? "read matches" : "reads match"}
          {searchAllLink && visible.length > 0 && (
            <Link
              href={searchAllLink}
              scroll={false}
              className="rounded-full border border-white/10 px-2 py-0.5 text-cyan-300 transition hover:border-white/25"
            >
              {searchAllLabel}
            </Link>
          )}
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-full border border-white/10 px-2 py-0.5 text-slate-300 transition hover:border-white/25"
          >
            {chipFiltered ? "✕ Clear filters" : "✕ Clear search"}
          </button>
        </p>
      )}
      {visible.length === 0 && filtered ? (
        <p className="glass mt-6 rounded-2xl p-8 text-center text-slate-400">
          Nothing in your{" "}
          {searchAllLink ? `${items.length} loaded reads` : "history"} matches{" "}
          {terms.length ? <>&ldquo;{query.trim()}&rdquo;</> : "these filters"}
          {terms.length && chipFiltered ? " with these filters" : ""}
          {hideOpinion ? " (opinion hidden)" : ""}.{" "}
          {searchAllLink ? (
            <>
              <Link
                href={searchAllLink}
                scroll={false}
                className="text-cyan-300 underline-offset-2 hover:underline"
              >
                {searchAllLabel}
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
          Everything in your recent history is opinion.{" "}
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
              <li key={r.link} className="relative">
                <Link
                  href={r.href}
                  target={r.external ? "_blank" : undefined}
                  rel={r.external ? "noopener noreferrer" : undefined}
                  className="group glass flex items-center gap-4 rounded-2xl p-3 pr-20 transition hover:-translate-y-0.5 hover:border-white/25"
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
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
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
                      <span>· read {timeAgo(r.viewedAt)}</span>
                      <OpinionTag story={asStory(r)} />
                      {r.external && (
                        <span className="text-slate-500">· source ↗</span>
                      )}
                    </div>
                  </div>
                </Link>
                {/* Outside the link so the star doesn't open the article. */}
                <div className="absolute right-3 top-3 text-[11px]">
                  <SaveButton
                    compact
                    refresh={false}
                    userId={userId}
                    initialSaved={saved.has(r.link)}
                    story={{
                      storyId: r.storyId,
                      link: r.link,
                      title: r.title ?? "",
                      source: r.source ?? "",
                      category: r.category ?? "",
                      imageUrl: r.imageUrl ?? undefined,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(moreLink || historyTotal > items.length) && (
        <div className="mt-6 text-center">
          <p className="mb-2 text-xs text-slate-500">
            Showing {items.length} of {historyTotal} reads
          </p>
          {moreLink && (
            <Link
              href={moreLink}
              scroll={false}
              className="inline-flex rounded-full border border-white/15 px-5 py-2 text-sm text-slate-200 transition hover:border-cyan-400/50 hover:bg-white/[0.06]"
            >
              Load more history
            </Link>
          )}
        </div>
      )}
    </>
  );
}
