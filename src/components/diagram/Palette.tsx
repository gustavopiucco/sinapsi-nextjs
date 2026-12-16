"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { adaptInk } from "@/lib/colors";
import { CATEGORY_IDS, shapeDef, shapeIdsOf, type CategoryId, type ShapeType } from "@/lib/diagram/catalog";
import { TechIcon } from "./icons";
import { tint } from "./ShapeView";

export const DRAG_MIME = "application/x-sinapsi-shape";

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Categories and their shapes whose (translated or raw) name matches `query`. */
function useFiltered(query: string, exclude: CategoryId[] = [], accept?: (type: ShapeType) => boolean) {
  const t = useTranslations("diagram");
  const q = normalize(query.trim());
  return CATEGORY_IDS.filter((c) => !exclude.includes(c))
    .map((cat) => ({
      cat,
      items: shapeIdsOf(cat).filter((id) => (!accept || accept(id)) && (!q || normalize(`${t(`shapes.${id}`)} ${id}`).includes(q))),
    }))
    .filter((g) => g.items.length);
}

function Tile({ type, onPick, draggable }: { type: ShapeType; onPick: (t: ShapeType) => void; draggable?: boolean }) {
  const t = useTranslations("diagram");
  const def = shapeDef(type);
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_MIME, type);
        e.dataTransfer.effectAllowed = "copy";
      }}
      onClick={() => onPick(type)}
      title={t(`shapes.${type}`)}
      className="flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-center hover:bg-slate-100 dark:hover:bg-slate-800 active:cursor-grabbing"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: tint(adaptInk(def.color), 13), color: adaptInk(def.color) }}>
        <TechIcon name={def.icon} className="h-[18px] w-[18px]" />
      </span>
      <span className="line-clamp-2 text-[10.5px] leading-tight text-slate-600 dark:text-slate-400">{t(`shapes.${type}`)}</span>
    </button>
  );
}

/** Sidebar with every component, grouped by category: click to add at the center, or drag onto the canvas. */
export function Palette({ onPick }: { onPick: (type: ShapeType) => void }) {
  const t = useTranslations("diagram");
  const [query, setQuery] = useState("");
  const groups = useFiltered(query);
  return (
    <div className="flex h-full w-60 flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-sm backdrop-blur">
      <div className="border-b border-slate-100 dark:border-slate-800 p-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm outline-none focus:border-sky-400 focus:bg-white dark:focus:bg-slate-900"
        />
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {groups.length === 0 && <p className="px-2 py-6 text-center text-sm text-slate-400 dark:text-slate-500">{t("noResults")}</p>}
        {groups.map(({ cat, items }) => (
          <section key={cat}>
            <h3 className="sticky top-0 z-[1] bg-white/95 dark:bg-slate-900/95 px-1 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {t(`categories.${cat}`)}
            </h3>
            <div className="grid grid-cols-3 gap-0.5">
              {items.map((id) => (
                <Tile key={id} type={id} onPick={onPick} draggable />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * Small searchable picker shown where a new connection was dropped on empty canvas (or on double click).
 * `accept` limits the types offered (e.g. when changing an element's type).
 */
export function QuickAdd({
  x,
  y,
  onPick,
  onClose,
  accept,
}: {
  x: number;
  y: number;
  onPick: (type: ShapeType) => void;
  onClose: () => void;
  accept?: (type: ShapeType) => boolean;
}) {
  const t = useTranslations("diagram");
  const [query, setQuery] = useState("");
  const groups = useFiltered(query, [], accept);
  const ref = useRef<HTMLDivElement>(null);
  const first = groups[0]?.items[0];

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="absolute z-30 flex max-h-80 w-72 flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl"
      // Keep the popover (288×320) inside the canvas.
      style={{ left: `min(${x}px, calc(100% - 300px))`, top: `min(${y}px, calc(100% - 332px))` }}
    >
      <div className="border-b border-slate-100 dark:border-slate-800 p-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") onClose();
            if (e.key === "Enter" && first) {
              // Without this, the Enter also lands in the text field of the element just created.
              e.preventDefault();
              onPick(first);
            }
          }}
          placeholder={t("quickAdd")}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm outline-none focus:border-sky-400 focus:bg-white dark:focus:bg-slate-900"
        />
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {groups.length === 0 && <p className="px-2 py-4 text-center text-sm text-slate-400 dark:text-slate-500">{t("noResults")}</p>}
        {groups.map(({ cat, items }) => (
          <section key={cat}>
            <h3 className="px-1 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t(`categories.${cat}`)}</h3>
            <div className="grid grid-cols-4 gap-0.5">
              {items.map((id) => (
                <Tile key={id} type={id} onPick={onPick} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
