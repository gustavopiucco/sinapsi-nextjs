"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type MenuTile = { key: string; title: string; node: ReactNode; active?: boolean; onSelect: () => void };

export type MenuEntry =
  | { type: "header"; label: string; icon?: ReactNode }
  | { type: "tiles"; items: MenuTile[] }
  | { type: "item"; label: string; icon?: ReactNode; hint?: string; danger?: boolean; disabled?: boolean; checked?: boolean; onSelect: () => void }
  | { type: "chips"; title: string; items: { key: string; label: string; onSelect: () => void }[] }
  | { type: "sep" };

const MARGIN = 8;

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Right-click menu, positioned at `x`/`y` (px inside its offset parent) and kept inside it.
 * Keyboard: arrows move, Enter runs, Esc closes; typing a letter jumps to the item that starts with it
 * (and runs it when only one does).
 */
export function ContextMenu({ x, y, entries, onClose }: { x: number; y: number; entries: MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Open towards the free side when near the edges.
  useLayoutEffect(() => {
    const el = ref.current!;
    const parent = el.offsetParent as HTMLElement | null;
    const pw = parent?.clientWidth ?? window.innerWidth;
    const ph = parent?.clientHeight ?? window.innerHeight;
    const { offsetWidth: w, offsetHeight: h } = el;
    const left = x + w + MARGIN > pw ? Math.max(MARGIN, x - w) : x;
    const top = y + h + MARGIN > ph ? Math.max(MARGIN, Math.min(y - h, ph - h - MARGIN)) : y;
    setPos({ left, top });
    el.focus({ preventScroll: true });
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const close = () => onClose();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("wheel", close, true);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("wheel", close, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
    };
  }, [onClose]);

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  const buttons = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Keys stay in the menu: the board's shortcuts listen on window.
    e.stopPropagation();
    const list = buttons();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      list[(i + 1) % list.length]?.focus();
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      list[(i - 1 + list.length) % list.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      list[e.key === "Home" ? 0 : list.length - 1]?.focus();
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const k = normalize(e.key);
      const matches = list.filter((b) => b.dataset.label && normalize(b.dataset.label).startsWith(k));
      if (!matches.length) return;
      e.preventDefault();
      if (matches.length === 1) matches[0].click();
      else matches[(matches.indexOf(document.activeElement as HTMLButtonElement) + 1) % matches.length].focus();
    }
  };

  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      className="nodrag nowheel menu-pop absolute z-40 w-60 select-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1 text-sm shadow-xl outline-none backdrop-blur"
      style={pos ? { left: pos.left, top: pos.top } : { left: x, top: y, visibility: "hidden" }}
    >
      {entries.map((entry, i) => {
        switch (entry.type) {
          case "sep":
            return <div key={i} className="mx-2 my-1 h-px bg-slate-100 dark:bg-slate-800" />;
          case "header":
            return (
              <div key={i} className="flex items-center gap-2 px-2 pb-1 pt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {entry.icon}
                <span className="truncate">{entry.label}</span>
              </div>
            );
          case "tiles":
            return (
              <div key={i} className="flex flex-wrap gap-0.5 px-1 py-1">
                {entry.items.map((tile) => (
                  <button
                    key={tile.key}
                    type="button"
                    role="menuitem"
                    title={tile.title}
                    aria-label={tile.title}
                    onClick={() => run(tile.onSelect)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg outline-none hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:bg-slate-100 dark:focus-visible:bg-slate-800 focus-visible:ring-2 focus-visible:ring-sky-300 ${
                      tile.active ? "bg-slate-100 dark:bg-slate-800 ring-1 ring-slate-300 dark:ring-slate-600" : ""
                    }`}
                  >
                    {tile.node}
                  </button>
                ))}
              </div>
            );
          case "chips":
            return (
              <div key={i} className="px-2 pb-1.5 pt-1">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-violet-500 dark:text-violet-400">✦ {entry.title}</div>
                <div className="flex flex-wrap gap-1">
                  {entry.items.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      role="menuitem"
                      onClick={() => run(chip.onSelect)}
                      className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-400 outline-none hover:border-violet-300 dark:hover:border-violet-700 hover:text-violet-700 dark:hover:text-violet-300 focus-visible:border-violet-400 focus-visible:text-violet-700 dark:focus-visible:text-violet-300"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          case "item":
            return (
              <button
                key={i}
                type="button"
                role="menuitem"
                data-label={entry.label}
                disabled={entry.disabled}
                onClick={() => run(entry.onSelect)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none disabled:opacity-40 ${
                  entry.danger ? "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 focus-visible:bg-red-50 dark:focus-visible:bg-red-950/40" : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:bg-slate-100 dark:focus-visible:bg-slate-800"
                }`}
              >
                <span className="flex w-4 shrink-0 justify-center text-slate-400 dark:text-slate-500">{entry.checked ? "✓" : entry.icon}</span>
                <span className="flex-1 truncate">{entry.label}</span>
                {entry.hint && <kbd className="shrink-0 font-sans text-[11px] text-slate-400 dark:text-slate-500">{entry.hint}</kbd>}
              </button>
            );
        }
      })}
    </div>
  );
}
