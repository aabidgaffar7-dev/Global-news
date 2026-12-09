import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import HistoryList, {
  type HistoryItem,
  type HistorySort,
} from "@/components/HistoryList";
import { getUser, getServerSupabase } from "@/lib/supabase-server";
import { getAllStories } from "@/lib/news";
import { FEEDS, type Lean } from "@/lib/feeds";

export const dynamic = "force-dynamic";

export const metadata = { title: "Reading history" };

// "Load more" grows the limit in the URL (?n=120, ?n=180, ...) rather than
// paging by offset, same as /saved, so new reads never shift the pages.
const PAGE = 60;
const MAX = 1200;

type Row = {
  link: string;
  title: string | null;
  source: string | null;
  category: string | null;
  viewed_at: string;
};

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    n?: string;
    cat?: string;
    lean?: string;
    sort?: string;
    live?: string;
  }>;
}) {
  const { q, n, cat, lean, sort: sortParam, live: liveParam } = await searchParams;
  // "oldest" flips the viewed_at order server-side, so Load more pages
  // through the earliest reads first (same pattern as /saved).
  const sort: HistorySort =
    sortParam === "oldest" || sortParam === "live" ? sortParam : "newest";
  const asked = Math.floor(Number(n));
  const limit = Number.isFinite(asked)
    ? Math.min(MAX, Math.max(PAGE, Math.ceil(asked / PAGE) * PAGE))
    : PAGE;
  const user = await getUser();
  if (!user) redirect("/login");

  const sb = await getServerSupabase();
  // One extra row tells us whether there's more to load; the head-only
  // count lets the page say "Showing 60 of 240 reads".
  const [{ data }, { count }] = await Promise.all([
    sb
      .from("reading_history")
      .select("link,title,source,category,viewed_at")
      .eq("user_id", user.id)
      .order("viewed_at", { ascending: sort === "oldest" })
      .limit(limit + 1),
    sb
      .from("reading_history")
      .select("link", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);
  const hasMore = (data?.length ?? 0) > limit && limit < MAX;
  const rows = ((data ?? []) as Row[]).slice(0, limit);

  // Map reads still in the live feed back to their in-app article page (+ image).
  const stories = await getAllStories();
  const live = new Map(stories.map((s) => [s.link, s]));
  // Lean, same rule as /saved: the live story's lean, else the outlet name
  // matched against the rated roster, else honestly "unrated".
  const leanByName = new Map(
    FEEDS.map((f) => [f.name.toLowerCase(), f.lean] as const),
  );
  const mapped: HistoryItem[] = rows.map((r) => {
    const s = live.get(r.link);
    return {
      link: r.link,
      title: r.title,
      source: r.source,
      category: r.category,
      viewedAt: r.viewed_at,
      href: s ? `/article/${s.id}` : r.link || "/",
      external: !s,
      imageUrl: s?.imageUrl ?? null,
      lean:
        s?.lean ??
        leanByName.get((r.source ?? "").toLowerCase()) ??
        ("unrated" as Lean),
      storyId: s?.id ?? null,
    };
  });

  // "Still live first": reads still in the live feed (readable in-app, with
  // discussion) float up, newest read first within each group. This reorders
  // the loaded page; Load more brings in older reads (same as /saved).
  const items =
    sort === "live"
      ? [...mapped.filter((i) => !i.external), ...mapped.filter((i) => i.external)]
      : mapped;

  // Which of these reads the reader already saved: one query for the page.
  // Resilient if the `saved` table is missing (stars just start empty).
  const savedLinks: string[] = [];
  if (rows.length > 0) {
    const { data: savedRows } = await sb
      .from("saved")
      .select("link")
      .eq("user_id", user.id)
      .in(
        "link",
        rows.map((r) => r.link),
      );
    for (const row of savedRows ?? []) savedLinks.push(row.link as string);
  }

  const moreQuery = new URLSearchParams({ n: String(limit + PAGE) });
  if (sort !== "newest") moreQuery.set("sort", sort);

  return (
    <div className="min-h-screen text-slate-200">
      <SiteHeader />
      <main id="main-content" className="mx-auto max-w-4xl px-5 pb-24 pt-8">
        <Link
          href="/account"
          className="inline-flex items-center gap-1 text-sm text-slate-400 transition hover:text-white"
        >
          ← Back to Account
        </Link>

        <h1 className="font-display mt-6 text-3xl font-medium text-[#ece8e1] sm:text-4xl">
          Reading <span className="aurora-text italic">history</span>
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {sort === "live"
            ? "Everything you've opened, reads still in the live feed first."
            : `Everything you've opened, ${sort === "oldest" ? "oldest" : "newest"} first.`}
        </p>

        <HistoryList
          items={items}
          userId={user.id}
          savedLinks={savedLinks}
          initialQuery={typeof q === "string" ? q : null}
          initialCategory={typeof cat === "string" ? cat : null}
          initialLean={typeof lean === "string" ? lean : null}
          total={Math.max(count ?? 0, rows.length)}
          moreHref={hasMore ? `/history?${moreQuery}` : null}
          sort={sort}
          initialLiveOnly={liveParam === "1"}
          maxLimit={MAX}
        />
      </main>
    </div>
  );
}
