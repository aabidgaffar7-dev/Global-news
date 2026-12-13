"use client";

import {
  CATEGORY_META,
  DISPLAY_CATEGORIES,
  type Category,
} from "@/lib/categories";
import { LEAN_META, type Lean } from "@/lib/feeds";

// Shared lean and category chip rows for the reader's own lists (/saved,
// /history). The lists own the filtering and counting; these only render.

/** Category chip order: the site's category cards, then the "world"
 * fallback bucket, then anything uncategorized as "Other". */
export const CATEGORY_CHIPS = [...DISPLAY_CATEGORIES, "world", "other"] as const;
export type CategoryChip = (typeof CATEGORY_CHIPS)[number];
export const catOf = (r: { category: string | null }): Category | "other" =>
  r.category && r.category in CATEGORY_META ? (r.category as Category) : "other";

const chipClass = (active: boolean) =>
  `rounded-full border px-2.5 py-1 transition ${
    active
      ? "border-transparent bg-white/10 text-white"
      : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
  }`;
const activeStyle = (color: string | undefined, active: boolean) =>
  color && active ? { color, background: `${color}1f` } : undefined;

export function LeanChipRow({
  leans,
  value,
  counts,
  allCount,
  onChange,
}: {
  /** Leans to show a chip for, in order. */
  leans: Lean[];
  value: Lean | "all";
  counts: Map<Lean, number>;
  /** Count shown on the "All leans" chip. */
  allCount: number;
  onChange: (v: Lean | "all") => void;
}) {
  return (
    <div
      className="mt-3 flex flex-wrap gap-1.5 text-xs"
      role="group"
      aria-label="Filter by outlet lean"
    >
      {(["all", ...leans] as const).map((l) => {
        const active = value === l;
        const meta = l === "all" ? null : LEAN_META[l];
        return (
          <button
            key={l}
            type="button"
            onClick={() => onChange(l)}
            aria-pressed={active}
            className={chipClass(active)}
            style={activeStyle(meta?.color, active)}
          >
            {l === "all"
              ? `All leans · ${allCount}`
              : `${LEAN_META[l].label} · ${counts.get(l) ?? 0}`}
          </button>
        );
      })}
    </div>
  );
}

export function CategoryChipRow({
  categories,
  value,
  counts,
  allCount,
  onChange,
}: {
  /** Categories to show a chip for, in order. */
  categories: readonly CategoryChip[];
  value: CategoryChip | "all";
  counts: Map<Category | "other", number>;
  /** Count shown on the "All categories" chip. */
  allCount: number;
  onChange: (v: CategoryChip | "all") => void;
}) {
  return (
    <div
      className="mt-3 flex flex-wrap gap-1.5 text-xs"
      role="group"
      aria-label="Filter by category"
    >
      {(["all", ...categories] as const).map((c) => {
        const active = value === c;
        const meta = c === "all" || c === "other" ? null : CATEGORY_META[c];
        return (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-pressed={active}
            className={chipClass(active)}
            style={activeStyle(meta?.color, active)}
          >
            {c === "all"
              ? `All categories · ${allCount}`
              : `${meta ? `${meta.emoji} ${meta.label}` : "Other"} · ${counts.get(c) ?? 0}`}
          </button>
        );
      })}
    </div>
  );
}
