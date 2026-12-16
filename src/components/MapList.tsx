"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "@/i18n/navigation";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { getTitle, saveNow, useMaps, useMapsStatus } from "@/lib/store";
import { useAI } from "@/lib/ai/client";
import { importHistory } from "@/lib/history";
import { parseBoard, parseHistory } from "@/lib/validate";
import { isTopic } from "@/lib/types";
import {
  instantiateTemplate,
  TEMPLATE_CATEGORIES,
  TEMPLATES,
  templatesIn,
  type TemplateCategory,
  type TemplateId,
} from "@/lib/diagram/templates";
import { instantiateMindTemplate, MIND_TEMPLATES, MIND_TEMPLATE_IDS, type MindTemplateId } from "@/lib/mindTemplates";
import { TechIcon } from "@/components/diagram/icons";
import BoardCard, { type BoardView } from "@/components/BoardCard";

/** Categories of the new-board chooser: every template, mind maps and diagrams alike, in one list. */
const CHOOSER_CATEGORIES = ["all", "mind", ...TEMPLATE_CATEGORIES] as const;
type ChooserCategory = (typeof CHOOSER_CATEGORIES)[number];

type Sort = "updated" | "created" | "name" | "manual";
const SORTS: Sort[] = ["updated", "created", "name", "manual"];
const VIEW_KEY = "sinapsi:boardView";
const SORT_KEY = "sinapsi:boardSort";
/** Steps from seconds up to years, each with the factor to the next unit. */
const RELATIVE_UNITS: [number, Intl.RelativeTimeFormatUnit][] = [
  [60, "second"],
  [60, "minute"],
  [24, "hour"],
  [7, "day"],
  [4.345, "week"],
  [12, "month"],
  [Infinity, "year"],
];

/** Current time, refreshed every minute; read only in the browser (the server snapshot is 0). */
let clock = 0;
const readClock = () => clock || (clock = Date.now());
function subscribeClock(onChange: () => void) {
  clock = Date.now();
  const id = setInterval(() => {
    clock = Date.now();
    onChange();
  }, 60_000);
  return () => clearInterval(id);
}

export default function MapList() {
  const t = useTranslations("home");
  const tDefaults = useTranslations("defaults");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  // Formatted in the browser (list renders only after loading), so the user's own time zone is used.
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }), [locale]);
  const status = useMapsStatus();
  const maps = useMaps((s) => s.maps);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  /** Category shown in the new-board chooser: the mind map templates are one of them. */
  const [category, setCategory] = useState<ChooserCategory>("all");
  /** The chooser's "create with AI" step: what to ask for (null while choosing a template). */
  const [aiPrompt, setAiPrompt] = useState<string | null>(null);
  const tDiagram = useTranslations("diagram");
  const tWords = useTranslations("diagram.words") as unknown as (key: string) => string;
  const tMind = useTranslations("home.mindTemplates") as unknown as (key: string) => string;

  const [query, setQuery] = useState("");
  const [sort, setSortState] = useState<Sort>(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(SORT_KEY) : null;
    return SORTS.includes(saved as Sort) ? (saved as Sort) : "updated";
  });
  const setSort = (s: Sort) => {
    setSortState(s);
    localStorage.setItem(SORT_KEY, s);
  };
  // Drag and drop: the board being dragged and the order previewed while it moves.
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  // Read on the client only: the list (and its toolbar) renders once the boards have loaded.
  const [view, setView] = useState<BoardView>(() => (typeof window !== "undefined" && localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"));
  const changeView = (v: BoardView) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };
  const rtf = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }), [locale]);
  // "Edited 5 minutes ago" stays current while the page is open.
  const now = useSyncExternalStore(subscribeClock, readClock, () => 0);
  const relative = (at: number) => {
    let delta = (at - Math.max(now, at)) / 1000;
    for (const [size, unit] of RELATIVE_UNITS) {
      if (Math.abs(delta) < size) return rtf.format(Math.round(delta), unit);
      delta /= size;
    }
    return dateFmt.format(at);
  };

  const list = Object.values(maps);
  const needle = query.trim().toLocaleLowerCase(locale);
  const sorted = list
    .filter((m) => !needle || getTitle(m, tDefaults("untitled")).toLocaleLowerCase(locale).includes(needle))
    .sort((a, b) =>
      sort === "name"
        ? getTitle(a, "").localeCompare(getTitle(b, ""), locale, { sensitivity: "base", numeric: true })
        : sort === "created"
          ? b.createdAt - a.createdAt
          : sort === "manual"
            ? // Boards never placed (new ones) come first, newest first; then the custom order.
              (a.position ?? -Infinity) - (b.position ?? -Infinity) || b.createdAt - a.createdAt
            : b.updatedAt - a.updatedAt,
    );
  const shown = dragOrder ? dragOrder.map((id) => maps[id]).filter(Boolean) : sorted;
  // Reordering needs the whole list in view: not while searching.
  const canDrag = !needle;

  const dragOver = (overId: string) => {
    if (!dragId || overId === dragId) return;
    const order = (dragOrder ?? sorted.map((m) => m.id)).filter((id) => id !== dragId);
    const at = order.indexOf(overId);
    const from = (dragOrder ?? sorted.map((m) => m.id)).indexOf(dragId);
    // Moving down drops after the hovered board, moving up before it.
    order.splice(from <= at ? at + 1 : at, 0, dragId);
    setDragOrder(order);
  };
  const endDrag = () => {
    setDragId(null);
    setDragOrder(null);
  };
  const drop = () => {
    if (dragOrder) {
      useMaps.getState().reorderMaps(dragOrder);
      setSort("manual");
    }
    endDrag();
  };

  // With cacheComponents this page is kept (hidden) in an <Activity> while the editor is open,
  // so its state survives navigation: reset the chooser before leaving for a new board.
  const closeChooser = () => {
    setChoosing(false);
    setCategory("all");
    setAiPrompt(null);
  };
  const openNew = (id: string) => {
    closeChooser();
    router.push(`/map/${id}`);
  };

  const createMap = (template?: MindTemplateId) => {
    const tree = template && instantiateMindTemplate(template, (key) => tMind(`${template}.topics.${key}`), () => crypto.randomUUID());
    openNew(useMaps.getState().createMap(tDefaults("rootTopic"), tree));
  };

  const mindCard = (id: MindTemplateId) => (
    <button
      key={id}
      onClick={() => createMap(id)}
      className="flex flex-col items-start rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-left transition hover:border-sky-400 hover:bg-sky-50/50 dark:hover:bg-sky-950/30"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
        <TechIcon name={MIND_TEMPLATES[id].icon} className="h-5 w-5" />
      </span>
      <span className="mt-3 font-semibold text-slate-900 dark:text-slate-100">{t(`mindTemplates.${id}.name`)}</span>
      <span className="mt-0.5 text-sm leading-snug text-slate-500 dark:text-slate-400">{t(`mindTemplates.${id}.desc`)}</span>
    </button>
  );

  const createDiagram = (template: TemplateId) => {
    const content = instantiateTemplate(template, { shape: (type) => tDiagram(`shapes.${type}`), word: tWords }, () => crypto.randomUUID());
    const title = template === "blank" ? t("newBoard") : t(`templates.${template}.name`);
    openNew(useMaps.getState().createDiagram(title, content));
  };

  /** A blank board that the editor fills by running the request as soon as it opens. */
  const createWithAI = () => {
    const prompt = aiPrompt?.trim();
    if (!prompt) return;
    const id = useMaps.getState().createDiagram(t("newBoard"));
    useAI.getState().queue(id, t("aiCreatePrompt", { prompt }));
    openNew(id);
  };

  const aiCard = (
    <button
      onClick={() => setAiPrompt("")}
      className="flex flex-col items-start rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/40 dark:bg-violet-950/20 p-4 text-left transition hover:border-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-600 text-lg text-white">✦</span>
      <span className="mt-3 font-semibold text-slate-900 dark:text-slate-100">{t("aiCreate")}</span>
      <span className="mt-0.5 text-sm leading-snug text-slate-500 dark:text-slate-400">{t("aiCreateDesc")}</span>
    </button>
  );

  const templateCard = (id: TemplateId) => (
    <button
      key={id}
      onClick={() => createDiagram(id)}
      className="flex flex-col items-start rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-left transition hover:border-violet-400 hover:bg-violet-50/50 dark:hover:bg-violet-950/30"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-400">
        <TechIcon name={TEMPLATES[id].icon} className="h-5 w-5" />
      </span>
      <span className="mt-3 font-semibold text-slate-900 dark:text-slate-100">{t(`templates.${id}.name`)}</span>
      <span className="mt-0.5 text-sm leading-snug text-slate-500 dark:text-slate-400">{t(`templates.${id}.desc`)}</span>
    </button>
  );

  const importFile = async (file: File) => {
    setError(null);
    try {
      const data: unknown = JSON.parse(await file.text());
      // Files exported by older versions are converted to the current format.
      const board = parseBoard(data);
      if (!board) throw new Error("invalid");
      // A file exported with its edit history carries it next to the board; an invalid one is skipped.
      const saved = parseHistory((data as { history?: unknown }).history);
      const { id, history } = useMaps.getState().importMap(board, saved ?? undefined);
      if (history) {
        // The server keeps history only for boards it has: save the board first.
        await saveNow();
        importHistory(id, history);
      }
      openNew(id);
    } catch {
      setError(t("importError"));
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Sinapsi<span className="text-sky-500">.</span>
          </h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">{t("tagline")}</p>
        </div>
        <div className="flex gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {t("importJson")}
          </button>
          <button
            onClick={() => {
              setAiPrompt("");
              setChoosing(true);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700"
          >
            <span aria-hidden>✦</span>
            {t("aiCreate")}
          </button>
          <button
            onClick={() => setChoosing(true)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
          >
            {t.rich("newMap", {
              brand: (chunks) => (
                <span className="font-semibold">
                  {chunks}
                  <span className="text-sky-400 dark:text-sky-600">.</span>
                </span>
              ),
            })}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {error && <p className="mb-6 rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">{error}</p>}

      {status === "error" ? (
        <p className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">{tCommon("loadError")}</p>
      ) : status !== "ready" ? (
        <p className="text-slate-400 dark:text-slate-500">{tCommon("loading")}</p>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 px-6 py-20 text-center">
          <p className="text-lg font-medium text-slate-700 dark:text-slate-300">{t("emptyTitle")}</p>
          <p className="mt-1 text-slate-500 dark:text-slate-400">{t("emptyText")}</p>
          <button
            onClick={() => setChoosing(true)}
            className="mt-6 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
          >
            {t("createMap")}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden>
                <circle cx="9" cy="9" r="5.5" />
                <path d="m13.5 13.5 3.5 3.5" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search")}
                aria-label={t("search")}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label={t("sortBy")}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 outline-none focus:border-sky-400"
            >
              <option value="updated">{t("sortUpdated")}</option>
              <option value="created">{t("sortCreated")}</option>
              <option value="name">{t("sortName")}</option>
              <option value="manual">{t("sortManual")}</option>
            </select>
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5" role="group">
              {(["grid", "list"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => changeView(v)}
                  aria-pressed={view === v}
                  aria-label={t(v === "grid" ? "viewGrid" : "viewList")}
                  title={t(v === "grid" ? "viewGrid" : "viewList")}
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition ${
                    view === v ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100" : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden>
                    {v === "grid" ? (
                      <path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z" />
                    ) : (
                      <path d="M3 4h3v3H3zM8 4.75h9v1.5H8zM3 8.5h3v3H3zM8 9.25h9v1.5H8zM3 13h3v3H3zM8 13.75h9v1.5H8z" />
                    )}
                  </svg>
                </button>
              ))}
            </div>
            <span className="ml-auto text-sm text-slate-400 dark:text-slate-500">{t("boardsCount", { count: list.length })}</span>
          </div>

          {shown.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 px-6 py-12 text-center text-slate-500 dark:text-slate-400">
              {t("noResults", { query: query.trim() })}
            </p>
          ) : (
            <ul
              className={view === "grid" ? "grid gap-5 sm:grid-cols-2 lg:grid-cols-3" : "flex flex-col gap-1"}
              onDragOver={(e) => dragId && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                drop();
              }}
            >
              {view === "grid" && !query.trim() && (
                <li>
                  <button
                    onClick={() => setChoosing(true)}
                    className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 transition hover:border-sky-400 hover:bg-sky-50/50 hover:text-sky-600 dark:hover:bg-sky-950/20 dark:hover:text-sky-400"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-2xl leading-none">+</span>
                    <span className="text-sm font-medium">{t("newBoard")}</span>
                  </button>
                </li>
              )}
              {shown.map((m) => {
                const title = getTitle(m, tDefaults("untitled"));
                const all = Object.values(m.nodes);
                const topics = all.filter(isTopic).length;
                const components = all.length - topics;
                const connections = Object.keys(m.edges ?? {}).length;
                const stats = [
                  topics && t("topicsCount", { count: topics }),
                  components && t("componentsCount", { count: components }),
                  connections && t("connectionsCount", { count: connections }),
                ].filter((x): x is string => !!x);
                return (
                  <BoardCard
                    key={m.id}
                    map={m}
                    title={title}
                    view={view}
                    stats={stats}
                    edited={t("edited", { date: relative(m.updatedAt) })}
                    draggable={canDrag && renaming !== m.id}
                    dragging={dragId === m.id}
                    dragHint={t("dragHint")}
                    onDragStart={() => setDragId(m.id)}
                    onDragOver={() => dragOver(m.id)}
                    onDragEnd={endDrag}
                    editedFull={dateFmt.format(m.updatedAt)}
                    renaming={renaming === m.id}
                    onRenameStart={() => setRenaming(m.id)}
                    onRename={(value) => {
                      if (value && value !== title) useMaps.getState().renameMap(m.id, value);
                      setRenaming(null);
                    }}
                    onDuplicate={() => useMaps.getState().importMap({ ...m, title: t("copyOf", { title }) })}
                    onDelete={() => setConfirmDelete(m.id)}
                  />
                );
              })}
            </ul>
          )}
        </>
      )}

      {confirmDelete && maps[confirmDelete] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 dark:bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && setConfirmDelete(null)}
          onKeyDown={(e) => e.key === "Escape" && setConfirmDelete(null)}
        >
          <div role="alertdialog" aria-modal className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t("deleteTitle", { title: getTitle(maps[confirmDelete], tDefaults("untitled")) })}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("deleteText")}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                autoFocus
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t("cancelDelete")}
              </button>
              <button
                onClick={() => {
                  useMaps.getState().deleteMap(confirmDelete);
                  setConfirmDelete(null);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                {t("delete")}
              </button>
            </div>
          </div>
        </div>
      )}

      {choosing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 dark:bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && closeChooser()}
          onKeyDown={(e) => e.key === "Escape" && closeChooser()}
        >
          <div role="dialog" aria-modal className="max-h-full w-full max-w-3xl overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
            {aiPrompt !== null ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createWithAI();
                }}
              >
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-slate-100">
                      <span className="text-violet-500 dark:text-violet-400">✦</span>
                      {t("aiCreateTitle")}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("aiCreateHint")}</p>
                  </div>
                  <button type="button" className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" aria-label={t("cancel")} onClick={closeChooser}>
                    ✕
                  </button>
                </div>
                <textarea
                  autoFocus
                  rows={5}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      createWithAI();
                    }
                  }}
                  placeholder={t("aiCreatePlaceholder")}
                  aria-label={t("aiCreateTitle")}
                  className="w-full resize-y rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20"
                />
                <div className="mt-4 flex justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setAiPrompt(null)}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    ← {t("aiCreateBack")}
                  </button>
                  <button
                    type="submit"
                    disabled={!aiPrompt.trim()}
                    className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {t("aiCreateSubmit")}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t("chooserTitle")}</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("chooserHint")}</p>
                  </div>
                  <button autoFocus className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" aria-label={t("cancel")} onClick={closeChooser}>
                    ✕
                  </button>
                </div>

                <div className="mb-4 flex flex-wrap gap-1.5" role="tablist">
                  {CHOOSER_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      role="tab"
                      aria-selected={category === c}
                      onClick={() => setCategory(c)}
                      className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                        category === c ? "bg-violet-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {t(`categories.${c}`)}
                    </button>
                  ))}
                </div>

                {category === "all" && (
                  <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {templateCard("blank")}
                    {aiCard}
                  </div>
                )}
                {(category === "all" ? CHOOSER_CATEGORIES.slice(1) : [category]).map((c) => (
                  <section key={c} className="mb-5 last:mb-0">
                    {category === "all" && (
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t(`categories.${c}`)}</h4>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {c === "mind" ? MIND_TEMPLATE_IDS.map(mindCard) : templatesIn(c as TemplateCategory).map(templateCard)}
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
