"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Suggestion = { word: string; outlets: number };
type Option =
  | { kind: "word"; label: string; outlets: number }
  | { kind: "outlet"; label: string };

const MAX_SHOWN = 7;
const MAX_OUTLETS = 2;

// The /search box. Still a plain GET form (works without JS), but as the
// reader types it suggests current headline words (prefix matches first,
// then words containing the text, most-covered first) and matching outlet
// names. Both lists come from the page, so nothing is fetched while typing.
export default function SearchBox({
  initialQuery = "",
  words = [],
  outlets = [],
}: {
  initialQuery?: string;
  /** Current headline words with how many outlets use them. */
  words?: Suggestion[];
  /** Outlet names on the roster. */
  outlets?: string[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const typed = value.trim().toLowerCase();
  const single = typed.length > 0 && !/\s/.test(typed);

  const outletMatches: Option[] =
    typed.length < 2
      ? []
      : outlets
          .filter((name) => {
            const n = name.toLowerCase();
            return n !== typed && n.includes(typed);
          })
          .sort(
            (a, b) =>
              Number(!a.toLowerCase().startsWith(typed)) -
                Number(!b.toLowerCase().startsWith(typed)) ||
              a.localeCompare(b),
          )
          .slice(0, MAX_OUTLETS)
          .map((label) => ({ kind: "outlet", label }));

  const wordMatches: Option[] = single
    ? [
        ...words.filter((s) => s.word.startsWith(typed) && s.word !== typed),
        ...words.filter(
          (s) => !s.word.startsWith(typed) && s.word.includes(typed),
        ),
      ]
        .slice(0, MAX_SHOWN - outletMatches.length)
        .map((s) => ({ kind: "word", label: s.word, outlets: s.outlets }))
    : [];

  const matches = [...wordMatches, ...outletMatches];
  const showList = open && matches.length > 0;

  function go(q: string) {
    const query = q.trim();
    if (!query) return;
    setOpen(false);
    setActive(-1);
    setValue(query);
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && matches.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % matches.length);
    } else if (e.key === "ArrowUp" && matches.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? matches.length - 1 : i - 1));
    } else if (e.key === "Enter" && showList && active >= 0) {
      e.preventDefault();
      go(matches[active].label);
    } else if (e.key === "Escape") {
      if (showList) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else setValue("");
    }
  }

  return (
    <form
      action="/search"
      role="search"
      className="relative mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        go(value);
      }}
    >
      <label htmlFor="site-search" className="sr-only">
        Search
      </label>
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-5 py-3 focus-within:border-cyan-400/40">
        <span className="text-slate-500" aria-hidden>
          🔍
        </span>
        <input
          id="site-search"
          type="text"
          name="q"
          role="combobox"
          aria-expanded={showList}
          aria-controls="search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={
            showList && active >= 0 ? `search-sugg-${active}` : undefined
          }
          autoComplete="off"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          // Delay so a tap on a suggestion lands before the list closes.
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          placeholder="Search locations, news sources, articles..."
          className="w-full bg-transparent text-sm text-slate-200 outline-none placeholder:text-slate-500"
        />
      </div>
      {showList && (
        <ul
          id="search-suggestions"
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0a16]/95 py-1 text-sm shadow-2xl backdrop-blur-xl"
        >
          {matches.map((s, i) => (
            <li
              key={`${s.kind}-${s.label}`}
              id={`search-sugg-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                // Keep focus in the input; search on press.
                e.preventDefault();
                go(s.label);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-1.5 ${
                i === active
                  ? "bg-white/10 text-white"
                  : "text-slate-300 hover:bg-white/[0.06]"
              }`}
            >
              <span className={s.kind === "word" ? "capitalize" : undefined}>
                {s.label}
              </span>
              <span className="text-[11px] text-slate-500">
                {s.kind === "word"
                  ? `in headlines · ${s.outlets} outlet${s.outlets === 1 ? "" : "s"}`
                  : "outlet"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
