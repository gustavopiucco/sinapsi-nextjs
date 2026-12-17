"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createSearchIndex, type Ranges } from "@/lib/search";
import { TechIcon } from "@/components/icons";

/** Something on the board that can be found: a mind map topic or a diagram element. */
export interface SearchItem {
  id: string;
  title: string;
  /** Secondary text (technology, code body…). */
  detail?: string;
  /** Element type name (or "Topic"), also searchable. */
  typeName: string;
  icon?: string;
  color?: string;
}

/** Characters of the detail shown around its first match. */
const SNIPPET = 60;

/** Text with the matched ranges in bold; `from` offsets the ranges (for snippets). */
function Highlight({ text, ranges = [], from = 0 }: { text: string; ranges?: Ranges; from?: number }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [a0, b0] of ranges) {
    const a = Math.max(0, a0 - from);
    const b = Math.min(text.length, b0 - from);
    if (b <= at || a >= b) continue;
    if (a > at) parts.push(text.slice(at, a));
    parts.push(
      <mark key={a} className="rounded-sm bg-amber-200/70 px-px text-inherit dark:bg-amber-500/30">
        {text.slice(Math.max(a, at), b)}
      </mark>,
    );
    at = b;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

/** One line of the detail around its first match, with "…" where it was cut. */
function Snippet({ text, ranges }: { text: string; ranges?: Ranges }) {
  // One space per whitespace char (not collapsed), so the ranges keep pointing at the same characters.
  const flat = text.replace(/\s/g, " ");
  const first = ranges?.length ? ranges[0][0] : 0;
  const start = Math.max(0, first - 20);
  const slice = flat.slice(start, start + SNIPPET);
  return (
    <>
      {start > 0 && "…"}
      <Highlight text={slice} ranges={ranges} from={start} />
      {start + SNIPPET < flat.length && "…"}
    </>
  );
}

/**
 * Search box: finds topics and elements by fuzzy matching their text. Moving through the results
 * shows each one (`onActive`); Enter or a click picks it (`onPick`) and closes the box.
 */
export function BoardSearch({
  items,
  onActive,
  onPick,
  onClose,
}: {
  items: SearchItem[];
  onActive: (id: string | null) => void;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("search");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const search = useMemo(
    () =>
      createSearchIndex(items, (it) => [
        { text: it.title, weight: 1 },
        { text: it.detail ?? "", weight: 0.75 },
        { text: it.typeName, weight: 0.45 },
      ]),
    [items],
  );
  const hits = useMemo(() => search(query), [search, query]);
  const current = hits[Math.min(active, hits.length - 1)];
  const currentId = current?.item.id ?? null;

  useEffect(() => {
    onActive(currentId);
  }, [currentId, onActive]);
  useEffect(() => () => onActive(null), [onActive]);
  useEffect(() => {
    listRef.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) {
      e.preventDefault();
      if (hits.length) setActive((i) => (Math.min(i, hits.length - 1) + 1) % hits.length);
    } else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) {
      e.preventDefault();
      if (hits.length) setActive((i) => (Math.min(i, hits.length - 1) - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (current) onPick(current.item.id);
    }
  };

  return (
    <div
      className="w-[min(26rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2 px-3">
        <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          autoFocus
          type="search"
          value={query}
          placeholder={t("placeholder")}
          aria-label={t("placeholder")}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {query && (
          <span className="shrink-0 text-xs tabular-nums text-slate-400">
            {hits.length ? t("count", { current: Math.min(active, hits.length - 1) + 1, total: hits.length }) : t("none")}
          </span>
        )}
        <button className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label={t("close")} title={`${t("close")} (Esc)`} onClick={onClose}>
          ✕
        </button>
      </div>
      {hits.length > 0 && (
        <ul ref={listRef} role="listbox" className="max-h-80 overflow-y-auto border-t border-slate-200 dark:border-slate-700 py-1">
          {hits.map((h, i) => {
            const it = h.item;
            const selected = it.id === currentId;
            return (
              <li
                key={it.id}
                role="option"
                aria-selected={selected}
                className={`flex cursor-pointer items-start gap-2.5 px-3 py-1.5 ${selected ? "bg-sky-50 dark:bg-sky-950/50" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => onPick(it.id)}
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded" style={{ color: it.color }}>
                  {it.icon ? <TechIcon name={it.icon} className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-current" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-900 dark:text-slate-100">
                    {it.title ? <Highlight text={it.title} ranges={h.ranges[0]} /> : <span className="italic text-slate-400">{t("untitled")}</span>}
                  </span>
                  {it.detail && h.ranges[1] && (
                    <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                      <Snippet text={it.detail} ranges={h.ranges[1]} />
                    </span>
                  )}
                </span>
                <span className="mt-0.5 shrink-0 text-xs text-slate-400 dark:text-slate-500">
                  <Highlight text={it.typeName} ranges={h.ranges[2]} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {query && !hits.length && <p className="border-t border-slate-200 dark:border-slate-700 px-3 py-3 text-sm text-slate-500">{t("empty")}</p>}
    </div>
  );
}
