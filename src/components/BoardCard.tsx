"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import BoardPreview from "@/components/BoardPreview";
import type { MindMap } from "@/lib/types";

export type BoardView = "grid" | "list";

interface Props {
  map: MindMap;
  title: string;
  view: BoardView;
  /** Counts and last edit, already formatted. */
  stats: string[];
  edited: string;
  editedFull: string;
  renaming: boolean;
  onRenameStart: () => void;
  onRename: (title: string | null) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Drag and drop reordering (handled by the list). */
  draggable: boolean;
  dragging: boolean;
  dragHint: string;
  onDragStart: () => void;
  onDragOver: () => void;
  onDragEnd: () => void;
}

function DotsIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden>
      <circle cx="4" cy="10" r="1.6" />
      <circle cx="10" cy="10" r="1.6" />
      <circle cx="16" cy="10" r="1.6" />
    </svg>
  );
}

/** One board of the home list: a thumbnail of its content, its title and an actions menu. */
export default function BoardCard(p: Props) {
  const t = useTranslations("home");
  const [menu, setMenu] = useState(false);
  const href = `/map/${p.map.id}`;
  const grid = p.view === "grid";

  const action = (label: string, run: () => void, danger = false) => (
    <button
      role="menuitem"
      onClick={() => {
        setMenu(false);
        run();
      }}
      className={`block w-full rounded-md px-3 py-1.5 text-left text-sm ${
        danger ? "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40" : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
      }`}
    >
      {label}
    </button>
  );

  const titleEl = p.renaming ? (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        p.onRename(new FormData(e.currentTarget).get("title")?.toString().trim() || null);
      }}
    >
      <input
        name="title"
        autoFocus
        defaultValue={p.title}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => e.currentTarget.form?.requestSubmit()}
        onKeyDown={(e) => e.key === "Escape" && p.onRename(null)}
        aria-label={t("rename")}
        className="w-full rounded-md border border-sky-400 bg-white dark:bg-slate-950 px-2 py-0.5 font-semibold text-slate-900 dark:text-slate-100 outline-none"
      />
    </form>
  ) : (
    <Link href={href} className="block truncate font-semibold text-slate-900 dark:text-slate-100 after:absolute after:inset-0 after:rounded-2xl" title={p.title}>
      {p.title}
    </Link>
  );

  const menuEl = (
    <div className="relative z-10 shrink-0">
      <button
        onClick={() => setMenu((v) => !v)}
        aria-label={t("moreActions")}
        aria-haspopup="menu"
        aria-expanded={menu}
        className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${
          menu ? "bg-slate-100 dark:bg-slate-800" : "sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        }`}
      >
        <DotsIcon />
      </button>
      {menu && (
        <>
          <div className="fixed inset-0" onClick={() => setMenu(false)} />
          <div
            role="menu"
            onKeyDown={(e) => e.key === "Escape" && setMenu(false)}
            className="absolute right-0 top-9 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-xl"
          >
            <Link role="menuitem" href={href} className="block rounded-md px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
              {t("open")}
            </Link>
            {action(t("rename"), p.onRenameStart)}
            {action(t("duplicate"), p.onDuplicate)}
            <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
            {action(t("delete"), p.onDelete, true)}
          </div>
        </>
      )}
    </div>
  );

  const preview = (
    <div
      className={`overflow-hidden bg-slate-50 dark:bg-slate-950 bg-[radial-gradient(var(--canvas-dot)_1px,transparent_1px)] [background-size:14px_14px] ${
        grid ? "aspect-[16/10] rounded-t-2xl border-b border-slate-200 dark:border-slate-800 p-3" : "aspect-[16/10] w-28 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 p-1 sm:w-36"
      }`}
    >
      <div className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]">
        <BoardPreview map={p.map} emptyLabel={t("emptyBoard")} />
      </div>
    </div>
  );

  // The whole card is the drag handle (its link covers it, so the drag starts there and bubbles up).
  const dnd = {
    draggable: p.draggable,
    title: p.draggable ? p.dragHint : undefined,
    onDragStart: (e: React.DragEvent<HTMLLIElement>) => {
      if (!p.draggable) return e.preventDefault();
      setMenu(false);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", p.map.id);
      const r = e.currentTarget.getBoundingClientRect();
      e.dataTransfer.setDragImage(e.currentTarget, e.clientX - r.left, e.clientY - r.top);
      p.onDragStart();
    },
    onDragEnter: p.onDragOver,
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      p.onDragOver();
    },
    onDragEnd: p.onDragEnd,
  };
  const dragClass = p.dragging ? " opacity-40" : "";

  const meta = (
    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
      <span title={p.editedFull}>{p.edited}</span>
      {p.stats.length > 0 && <span className="text-slate-400 dark:text-slate-500"> · {p.stats.join(" · ")}</span>}
    </p>
  );

  return grid ? (
    <li {...dnd} className={`group relative flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg dark:hover:border-slate-700 has-[[aria-expanded=true]]:z-20${dragClass}`}>
      {preview}
      <div className="flex items-start gap-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          {titleEl}
          {meta}
        </div>
        {menuEl}
      </div>
    </li>
  ) : (
    <li {...dnd} className={`group relative flex items-center gap-4 rounded-xl border border-transparent px-3 py-2.5 transition hover:border-slate-200 hover:bg-white hover:shadow-sm dark:hover:border-slate-800 dark:hover:bg-slate-900 has-[[aria-expanded=true]]:z-20${dragClass}`}>
      {preview}
      <div className="min-w-0 flex-1">
        {titleEl}
        {meta}
      </div>
      {menuEl}
    </li>
  );
}
