import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SearchResults from "@/components/SearchResults";
import SearchBox from "@/components/SearchBox";
import { trendingTopics } from "@/lib/compare";
import { FEEDS } from "@/lib/feeds";
import { getAllStories } from "@/lib/news";
import { searchWeb, gnewsEnabled } from "@/lib/gnews";

export const revalidate = 600;

export const metadata = {
  title: "Search",
  description:
    "Search locations, sources, and articles across curated feeds and the wider web.",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const needle = query.toLowerCase();

  const [all, web] = await Promise.all([
    getAllStories(),
    query ? searchWeb(query) : Promise.resolve([]),
  ]);

  const rss = query
    ? all.filter((s) =>
        [s.title, s.summary, s.source, s.city, s.country, s.category]
          .filter(Boolean)
          .some((field) => field!.toLowerCase().includes(needle)),
      )
    : [];

  // Merge curated feeds with the wider web, de-duplicated by link.
  const seen = new Set(rss.map((s) => s.link));
  const results = [...rss, ...web.filter((w) => !seen.has(w.link))];

  return (
    <div className="min-h-screen text-slate-200">
      <SiteHeader />
      <main id="main-content" className="mx-auto max-w-4xl px-5 pb-24 pt-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
        >
          ← Back to Home
        </Link>

        <SearchBox
          key={query}
          initialQuery={query}
          words={trendingTopics(all, { limit: 400, minOutlets: 1, window: 200 })}
          outlets={FEEDS.map((f) => f.name)}
        />

        {query ? (
          <SearchResults
            results={results}
            query={query}
            webEnabled={gnewsEnabled}
          />
        ) : (
          <h1 className="font-display mt-8 text-2xl font-medium text-white">
            Search the hub
          </h1>
        )}
      </main>
    </div>
  );
}
