// Shared search-term highlighting for result lists (/search, /saved,
// /history, /topic). Plain React text nodes and <mark>s: no HTML from a feed is ever
// injected.

const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// /search: highlight the searched text where it starts a word (so "us" marks
// "US" and "used" but not "because"). Multi-word queries also mark each word
// of 3+ letters. Returns null when there's nothing to mark.
export function highlightPattern(query: string): RegExp | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  const terms = [...new Set([q, ...words])].sort((a, b) => b.length - a.length);
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(${terms.map(escapeRe).join("|")})`,
    "giu",
  );
}

// /saved and /history: their search boxes match every word anywhere in the
// headline or outlet name, so mark each word wherever it appears, matching
// exactly what made the row show up. Returns null when there's nothing to mark.
export function substringPattern(query: string): RegExp | null {
  const terms = [
    ...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean)),
  ].sort((a, b) => b.length - a.length);
  if (terms.length === 0) return null;
  return new RegExp(`(${terms.map(escapeRe).join("|")})`, "giu");
}

// /topic/[word]: a topic is a whole headline word (see topicKeywords in
// lib/compare.ts, which splits on anything but a-z0-9), so mark it only as a
// whole word: "iran" marks "Iran" and "Iran's" but not "Iranian".
export function wholeWordPattern(word: string): RegExp | null {
  const w = word.trim().toLowerCase();
  if (!w) return null;
  return new RegExp(`(?<![a-z0-9])(${escapeRe(w)})(?![a-z0-9])`, "gi");
}

export function Highlight({
  text,
  pattern,
}: {
  text: string;
  pattern: RegExp | null;
}) {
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
