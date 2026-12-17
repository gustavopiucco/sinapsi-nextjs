"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createSearchIndex } from "@/lib/search";
import { getTitle, useMaps } from "@/lib/store";

/**
 * Quick board switcher: a modal listing the other boards (most recently edited first), filtered by
 * fuzzy search on the title. Enter or a click opens the chosen board in place of the current one.
 */
export function BoardSwitcher({ currentId, onClose }: { currentId: string; onClose: () => void }) {
  const t = useTranslations("editor");
  const tDefaults = useTranslations("defaults");
  const locale = useLocale();
  const router = useRouter();
  const maps = useMaps((s) => s.maps);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }), [locale]);

  const boards = useMemo(
    () =>
      Object.values(maps)
        .filter((m) => m.id !== currentId)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((m) => ({ id: m.id, title: getTitle(m, tDefaults("untitled")), updatedAt: m.updatedAt })),
    [maps, currentId, tDefaults],
  );
  const search = useMemo(() => createSearchIndex(boards, (b) => [{ text: b.title, weight: 1 }]), [boards]);
  // An empty query keeps every board, most recent first.
  const hits = useMemo(() => (query.trim() ? search(query).map((h) => h.item) : boards), [search, query, boards]);
  const current = hits[Math.min(active, hits.length - 1)];

  useEffect(() => {
    listRef.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const open = (id: string) => {
    onClose();
    router.push(`/map/${id}`);
  };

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
      if (current) open(current.id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-[12vh] dark:bg-black/60 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal aria-label={t("switchBoard")} className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="flex items-center gap-2 px-4">
          <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            autoFocus
            type="search"
            value={query}
            placeholder={t("switchPlaceholder")}
            aria-label={t("switchPlaceholder")}
            className="min-w-0 flex-1 bg-transparent py-3 text-sm text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <button className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label={t("switchClose")} title={`${t("switchClose")} (Esc)`} onClick={onClose}>
            ✕
          </button>
        </div>
        {hits.length > 0 ? (
          <ul ref={listRef} role="listbox" className="max-h-[60vh] overflow-y-auto border-t border-slate-200 dark:border-slate-700 py-1">
            {hits.map((b, i) => {
              const selected = b.id === current?.id;
              return (
                <li
                  key={b.id}
                  role="option"
                  aria-selected={selected}
                  className={`flex cursor-pointer items-center gap-3 px-4 py-2 ${selected ? "bg-sky-50 dark:bg-sky-950/50" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => open(b.id)}
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-slate-100">{b.title}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-400 dark:text-slate-500">{dateFmt.format(b.updatedAt)}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-t border-slate-200 dark:border-slate-700 px-4 py-3 text-sm text-slate-500">
            {query.trim() ? t("switchNoResults") : t("switchEmpty")}
          </p>
        )}
      </div>
    </div>
  );
}
