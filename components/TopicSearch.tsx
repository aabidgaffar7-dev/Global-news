"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Suggestion = { word: string; outlets: number };

const MAX_SHOWN = 6;

// Jump to /topic/[word] for any word, not just the trending ones. As the
// reader types, suggest current headline words (prefix matches first, then
// words containing the text), most-covered first. The list comes from the
// cached page, so this stays fully client-side.
export default function TopicSearch({
  suggestions = [],
}: {
  /** Current headline words with how many outlets use them. */
  suggestions?: Suggestion[];
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const typed = value.trim().toLowerCase().split(/\s+/)[0] ?? "";
  const matches =
    typed.length === 0
      ? []
      : [
          ...suggestions.filter((s) => s.word.startsWith(typed)),
          ...suggestions.filter(
            (s) => !s.word.startsWith(typed) && s.word.includes(typed),
          ),
        ]
          .slice(0, MAX_SHOWN);
  const showList = open && matches.length > 0;

  function go(word: string) {
    if (!/^[\p{L}\p{N}]{2,40}$/u.test(word)) {
      setError(true);
      return;
    }
    setError(false);
    setOpen(false);
    router.push(`/topic/${encodeURIComponent(word)}`);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    go(showList && active >= 0 ? matches[active].word : typed);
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
    } else if (e.key === "Escape") {
      if (showList) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else setValue("");
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 max-w-md" role="search">
      <label htmlFor="topic-search" className="sr-only">
        Look up a topic
      </label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            id="topic-search"
            type="text"
            role="combobox"
            aria-expanded={showList}
            aria-controls="topic-suggestions"
            aria-autocomplete="list"
            aria-activedescendant={
              showList && active >= 0 ? `topic-sugg-${active}` : undefined
            }
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            // Delay so a tap on a suggestion lands before the list closes.
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKeyDown}
            placeholder="Look up any word, e.g. election"
            className="w-full rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/30 focus:outline-none"
          />
          {showList && (
            <ul
              id="topic-suggestions"
              role="listbox"
              aria-label="Topic suggestions"
              className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0a16]/95 py-1 text-sm shadow-2xl backdrop-blur-xl"
            >
              {matches.map((s, i) => (
                <li
                  key={s.word}
                  id={`topic-sugg-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => {
                    // Keep focus in the input; navigate on press.
                    e.preventDefault();
                    go(s.word);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-1.5 capitalize ${
                    i === active
                      ? "bg-white/10 text-white"
                      : "text-slate-300 hover:bg-white/[0.06]"
                  }`}
                >
                  <span>{s.word}</span>
                  <span className="text-[11px] normal-case text-slate-500">
                    {s.outlets} outlet{s.outlets === 1 ? "" : "s"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="submit"
          className="rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/20"
        >
          Go
        </button>
      </div>
      {error && (
        <p className="mt-2 text-xs text-amber-400">
          Enter a single word (letters or numbers, 2+ characters).
        </p>
      )}
    </form>
  );
}
