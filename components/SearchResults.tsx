"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LEAN_META, type Lean } from "@/lib/feeds";
import { CATEGORY_META, type Category } from "@/lib/categories";
import { REGIONS, regionOf } from "@/lib/regions";
import { storyPlace, timeAgo } from "@/lib/format";
import { isOpinion } from "@/lib/compare";
import OpinionTag from "@/components/OpinionTag";
import SaveButton from "@/components/SaveButton";
import CopyViewLink from "@/components/CopyViewLink";
import TrendingLeanBar from "@/components/TrendingLeanBar";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { supabaseEnabled } from "@/lib/supabase";
import { useHideOpinion } from "@/lib/opinion-client";
import { useUrlParams } from "@/lib/url-state-client";
import type { Story } from "@/lib/news";

type SourceFilter = "all" | "feeds" | "web";
// null while loading (stars stay hidden so they never flash the wrong state).
type SavedState = { userId: string | null; links: Set<string> } | null;
type Sort = "relevant" | "latest";
type TimeWindow = "any" | "24h" | "week";

const TIME_WINDOWS: { key: Exclude<TimeWindow, "any">; label: string; hours: number }[] = [
  { key: "24h", label: "Last 24 hours", hours: 24 },
  { key: "week", label: "This week", hours: 24 * 7 },
];

// Highlight the searched text where it starts a word (so "us" marks "US" and
// "used" but not "because"). Multi-word queries also mark each word of 3+
// letters. Returns null when there's nothing to mark.
function highlightPattern(query: string): RegExp | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  const terms = [...new Set([q, ...words])].sort((a, b) => b.length - a.length);
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?<![\\p{L}\\p{N}])(${escaped.join("|")})`, "giu");
}

// Plain React text nodes and <mark>s: no HTML from the feed is ever injected.
function Highlight({ text, pattern }: { text: string; pattern: RegExp | null }) {
  if (!pattern) return <>{text}</>;
  // split() with one capture group puts the matches at the odd indexes.
  const parts = text.split(pattern);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className="rounded-sm bg-cyan-400/20 px-0.5 text-inherit"
          >
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function inWindow(s: Story, t: TimeWindow, now: number) {
  if (t === "any") return true;
  const h = (now - new Date(s.publishedAt).getTime()) / 3_600_000;
  // Unknown dates count as outside any window.
  return Number.isFinite(h) && h <= TIME_WINDOWS.find((w) => w.key === t)!.hours;
}

export default function SearchResults({
  results,
  query,
  webEnabled,
  now,
}: {
  results: Story[];
  query: string;
  webEnabled: boolean;
  /** Server time the results were gathered, so "Last 24 hours" is stable. */
  now: number;
}) {
  const [hideOpinion, setHideOpinion] = useHideOpinion();
  const [saved, setSaved] = useState<SavedState>(null);
  // Every filter lives in the URL (?time=&cat=&lean=&region=&src=&sort=) so a
  // narrowed search can be shared or bookmarked; the server never reads them,
  // so the page stays as cached as before. Unknown values fall back to "all".
  const [params, setParams] = useUrlParams();
  const urlTime = params.get("time");
  const time: TimeWindow =
    urlTime === "24h" || urlTime === "week" ? urlTime : "any";
  const urlCat = params.get("cat");
  const cat: Category | "all" =
    urlCat && Object.hasOwn(CATEGORY_META, urlCat) ? (urlCat as Category) : "all";
  const urlLean = params.get("lean");
  const lean: Lean | "all" =
    urlLean && Object.hasOwn(LEAN_META, urlLean) ? (urlLean as Lean) : "all";
  const urlRegion = params.get("region");
  const region: string =
    urlRegion && (REGIONS as readonly string[]).includes(urlRegion)
      ? urlRegion
      : "all";
  const urlSrc = params.get("src");
  const src: SourceFilter =
    urlSrc === "feeds" || urlSrc === "web" ? urlSrc : "all";
  const sort: Sort = params.get("sort") === "latest" ? "latest" : "relevant";
  const setTime = (t: TimeWindow) =>
    setParams({ time: t === "any" ? null : t });
  const setCat = (c: Category | "all") =>
    setParams({ cat: c === "all" ? null : c });
  const setLean = (l: Lean | "all") =>
    setParams({ lean: l === "all" ? null : l });
  const setRegion = (r: string) =>
    setParams({ region: r === "all" ? null : r });
  const setSrc = (v: SourceFilter) =>
    setParams({ src: v === "all" ? null : v });
  const setSort = (v: Sort) =>
    setParams({ sort: v === "latest" ? "latest" : null });
  const pattern = useMemo(() => highlightPattern(query), [query]);
  const opinionCount = useMemo(
    () => results.filter((r) => isOpinion(r)).length,
    [results],
  );

  // The page is cached for everyone, so the reader's saved links load once in
  // the browser. Bounded: readers with more saves than this just see "☆ Save"
  // on older ones, and saving again is a no-op (upsert ignores duplicates).
  useEffect(() => {
    if (!supabaseEnabled) return;
    let cancelled = false;
    (async () => {
      const sb = getBrowserSupabase();
      const { data: auth } = await sb.auth.getUser();
      const userId = auth.user?.id ?? null;
      const links = new Set<string>();
      if (userId) {
        const { data } = await sb
          .from("saved")
          .select("link")
          .eq("user_id", userId)
          .order("saved_at", { ascending: false })
          .limit(500);
        for (const row of data ?? []) links.add(row.link as string);
      }
      if (!cancelled) setSaved({ userId, links });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // An active filter from a shared link keeps its chip even when no result
  // has that value, so the reader can see why the list is empty.
  const cats = useMemo(() => {
    const present = new Set(results.map((r) => r.category));
    if (cat !== "all") present.add(cat);
    return [...present];
  }, [results, cat]);
  const leans = useMemo(() => {
    const present = new Set(results.map((r) => r.lean));
    if (lean !== "all") present.add(lean);
    return [...present];
  }, [results, lean]);
  const regions = useMemo(() => {
    const present = new Set(results.map((r) => regionOf(r.country)));
    if (region !== "all") present.add(region);
    return REGIONS.filter((r) => present.has(r));
  }, [results, region]);
  const hasWeb = results.some((r) => r.sourceId === "gnews");
  const hasFeeds = results.some((r) => r.sourceId !== "gnews");

  const filtered = useMemo(() => {
    let list = results.filter(
      (r) =>
        (cat === "all" || r.category === cat) &&
        (lean === "all" || r.lean === lean) &&
        (region === "all" || regionOf(r.country) === region) &&
        (!hideOpinion || !isOpinion(r)) &&
        inWindow(r, time, now) &&
        (src === "all" ||
          (src === "web" ? r.sourceId === "gnews" : r.sourceId !== "gnews")),
    );
    if (sort === "latest") {
      list = [...list].sort(
        (a, b) =>
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
      );
    }
    return list;
  }, [results, cat, lean, region, src, sort, hideOpinion, time, now]);

  // Lean mix of what the other filters leave, ignoring the lean chip itself, so
  // the bar keeps showing whose coverage the reader is choosing between.
  const mixLeans = useMemo(
    () =>
      results
        .filter(
          (r) =>
            (cat === "all" || r.category === cat) &&
            (region === "all" || regionOf(r.country) === region) &&
            (!hideOpinion || !isOpinion(r)) &&
            inWindow(r, time, now) &&
            (src === "all" ||
              (src === "web" ? r.sourceId === "gnews" : r.sourceId !== "gnews")),
        )
        .map((r) => r.lean),
    [results, cat, region, src, hideOpinion, time, now],
  );

  // Counts follow every other filter, so each chip says what tapping it shows.
  const timeCounts = useMemo(() => {
    const base = results.filter(
      (r) =>
        (cat === "all" || r.category === cat) &&
        (lean === "all" || r.lean === lean) &&
        (region === "all" || regionOf(r.country) === region) &&
        (!hideOpinion || !isOpinion(r)) &&
        (src === "all" ||
          (src === "web" ? r.sourceId === "gnews" : r.sourceId !== "gnews")),
    );
    return {
      any: base.length,
      "24h": base.filter((r) => inWindow(r, "24h", now)).length,
      week: base.filter((r) => inWindow(r, "week", now)).length,
    };
  }, [results, cat, lean, region, src, hideOpinion, now]);
  // Any URL filter on (Hide opinion is a cookie and stays as the reader set it).
  const chipFiltered =
    cat !== "all" ||
    lean !== "all" ||
    region !== "all" ||
    src !== "all" ||
    time !== "any";
  const clearFilters = () =>
    setParams({ cat: null, lean: null, region: null, src: null, time: null });
  // Only offer the row when a window would actually narrow things (or one is on).
  const showTime =
    time !== "any" ||
    timeCounts["24h"] < timeCounts.any ||
    timeCounts.week < timeCounts.any;

  return (
    <>
      <h1 className="font-display mt-8 text-2xl font-medium text-white">
        {filtered.length} result{filtered.length === 1 ? "" : "s"} for “{query}”
      </h1>
      {webEnabled && hasWeb && (
        <p className="mt-1 text-xs text-slate-500">
          Searching your curated feeds + the wider web 🌐
        </p>
      )}

      {results.length > 0 && (
        <div className="mt-4 space-y-2">
          {((hasWeb && hasFeeds) || src !== "all") && (
            <Facets>
              <Chip active={src === "all"} onClick={() => setSrc("all")}>
                All sources
              </Chip>
              <Chip active={src === "feeds"} onClick={() => setSrc("feeds")}>
                Trusted feeds
              </Chip>
              <Chip active={src === "web"} onClick={() => setSrc("web")}>
                🌐 Wider web
              </Chip>
            </Facets>
          )}
          {(cats.length > 1 || cat !== "all") && (
            <Facets>
              <Chip active={cat === "all"} onClick={() => setCat("all")}>
                All topics
              </Chip>
              {cats.map((c) => (
                <Chip
                  key={c}
                  active={cat === c}
                  color={CATEGORY_META[c]?.color}
                  onClick={() => setCat(c)}
                >
                  {CATEGORY_META[c]?.emoji} {CATEGORY_META[c]?.label ?? c}
                </Chip>
              ))}
            </Facets>
          )}
          {showTime && (
            <Facets>
              <Chip active={time === "any"} onClick={() => setTime("any")}>
                Any time · {timeCounts.any}
              </Chip>
              {TIME_WINDOWS.map((w) => (
                <Chip
                  key={w.key}
                  active={time === w.key}
                  onClick={() => setTime(w.key)}
                >
                  🕒 {w.label} · {timeCounts[w.key]}
                </Chip>
              ))}
            </Facets>
          )}
          {(regions.length > 1 || region !== "all") && (
            <Facets>
              <Chip active={region === "all"} onClick={() => setRegion("all")}>
                All regions
              </Chip>
              {regions.map((r) => (
                <Chip
                  key={r}
                  active={region === r}
                  onClick={() => setRegion(r)}
                >
                  🌍 {r}
                </Chip>
              ))}
            </Facets>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {leans.length > 1 || lean !== "all" ? (
              <Facets>
                <Chip active={lean === "all"} onClick={() => setLean("all")}>
                  Any lean
                </Chip>
                {leans.map((l) => (
                  <Chip
                    key={l}
                    active={lean === l}
                    color={LEAN_META[l].color}
                    onClick={() => setLean(l)}
                  >
                    {LEAN_META[l].label}
                  </Chip>
                ))}
              </Facets>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              {opinionCount > 0 && (
                <Chip
                  active={hideOpinion}
                  onClick={() => setHideOpinion(!hideOpinion)}
                  pressed={hideOpinion}
                  title={`${opinionCount} opinion piece${opinionCount === 1 ? "" : "s"} in these results`}
                >
                  {hideOpinion ? "✓ Opinion hidden" : "Hide opinion"}
                </Chip>
              )}
              <div className="flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-xs">
                <button
                  onClick={() => setSort("relevant")}
                  className={sortCls(sort === "relevant")}
                >
                  Relevant
                </button>
                <button
                  onClick={() => setSort("latest")}
                  className={sortCls(sort === "latest")}
                >
                  Latest
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mixLeans.length >= 2 && (
        <TrendingLeanBar
          leans={mixLeans}
          title="Whose coverage this is"
          caption={`lean mix of ${mixLeans.length} result${mixLeans.length === 1 ? "" : "s"}${
            lean !== "all" ? " (before the lean filter)" : ""
          }`}
          className="mt-4"
        />
      )}

      {results.length > 0 && (chipFiltered || sort === "latest") && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          {chipFiltered && (
            <>
              <span>
                Showing {filtered.length} of {results.length} results
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-300 transition hover:bg-white/[0.07]"
              >
                ✕ Clear filters
              </button>
            </>
          )}
          <CopyViewLink />
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="mt-6 text-slate-400">
          {results.length === 0
            ? "No stories matched. Try a country, city, source, or topic."
            : "No stories match these filters."}
          {results.length > 0 && time !== "any" && (
            <>
              {" "}
              <button
                type="button"
                onClick={() => setTime("any")}
                className="text-cyan-300 hover:underline"
              >
                Show any time
              </button>
            </>
          )}
          {results.length > 0 && chipFiltered && (
            <>
              {time !== "any" ? " or " : " "}
              <button
                type="button"
                onClick={clearFilters}
                className="text-cyan-300 hover:underline"
              >
                {time !== "any" ? "clear all filters" : "Clear filters"}
              </button>
            </>
          )}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((story) => (
            <ResultRow
              key={story.id}
              story={story}
              pattern={pattern}
              saved={saved}
              onSavedChange={(link, on) =>
                setSaved((prev) => {
                  if (!prev) return prev;
                  const links = new Set(prev.links);
                  if (on) links.add(link);
                  else links.delete(link);
                  return { ...prev, links };
                })
              }
            />
          ))}
        </ul>
      )}
    </>
  );
}

function sortCls(active: boolean) {
  return `rounded-full px-2.5 py-1 transition ${
    active ? "bg-white/10 text-white" : "text-slate-400 hover:text-slate-200"
  }`;
}

function Facets({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

function Chip({
  active,
  onClick,
  color,
  pressed,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  color?: string;
  pressed?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={pressed}
      title={title}
      className={`rounded-full border px-2.5 py-1 text-xs transition ${
        active
          ? "border-transparent bg-white/10 text-white"
          : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
      }`}
      style={
        active && color
          ? { boxShadow: `inset 0 0 0 1px ${color}66`, color }
          : undefined
      }
    >
      {children}
    </button>
  );
}

function ResultRow({
  story,
  pattern,
  saved,
  onSavedChange,
}: {
  story: Story;
  pattern: RegExp | null;
  saved: SavedState;
  // Keeps the page's saved set current, so a row that is filtered out and
  // back in shows the right star.
  onSavedChange: (link: string, saved: boolean) => void;
}) {
  const lean = LEAN_META[story.lean];
  return (
    <li className="relative">
      <Link
        href={`/article/${story.id}`}
        className="group block rounded-xl border border-white/10 bg-white/[0.02] p-4 transition hover:border-cyan-400/40 hover:bg-white/[0.05]"
      >
        <h2
          className={`font-display font-medium text-slate-100 group-hover:text-white ${
            saved ? "pr-20" : ""
          }`}
        >
          <Highlight text={story.title} pattern={pattern} />
        </h2>
        {story.summary && (
          <p className="mt-1 line-clamp-2 text-sm text-slate-400">
            <Highlight text={story.summary} pattern={pattern} />
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span className="font-medium text-slate-400">{story.source}</span>
          {story.sourceId === "gnews" ? (
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-slate-300">
              🌐 web
            </span>
          ) : (
            <span
              className="rounded-full px-1.5 py-0.5"
              style={{ color: lean.color, background: `${lean.color}1a` }}
            >
              {lean.label}
            </span>
          )}
          <OpinionTag story={story} />
          {storyPlace(story) && <span>· 📍 {storyPlace(story)}</span>}
          <span>· {timeAgo(story.publishedAt)}</span>
          <span className="aurora-text ml-auto font-medium">Read More →</span>
        </div>
      </Link>
      {/* Outside the link so the star doesn't open the article. */}
      {saved && (
        <div className="absolute right-4 top-4 text-[11px]">
          <SaveButton
            compact
            refresh={false}
            onChange={(on) => onSavedChange(story.link, on)}
            userId={saved.userId}
            initialSaved={saved.links.has(story.link)}
            story={{
              storyId: story.id,
              link: story.link,
              title: story.title,
              source: story.source,
              category: story.category,
              imageUrl: story.imageUrl,
            }}
          />
        </div>
      )}
    </li>
  );
}
