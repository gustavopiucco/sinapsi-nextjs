"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { getTitle, isMindMap, useMaps, useMapsStatus } from "@/lib/store";
import {
  instantiateTemplate,
  TEMPLATE_CATEGORIES,
  TEMPLATES,
  templatesIn,
  type TemplateCategory,
  type TemplateId,
} from "@/lib/diagram/templates";
import { TechIcon } from "@/components/diagram/icons";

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
  const [category, setCategory] = useState<TemplateCategory | "all">("all");
  const tDiagram = useTranslations("diagram");
  const tWords = useTranslations("diagram.words") as unknown as (key: string) => string;

  const list = Object.values(maps).sort((a, b) => b.updatedAt - a.updatedAt);

  // With cacheComponents this page is kept (hidden) in an <Activity> while the editor is open,
  // so its state survives navigation: reset the chooser before leaving for a new board.
  const openNew = (id: string) => {
    setChoosing(false);
    setCategory("all");
    router.push(`/map/${id}`);
  };

  const createMap = () => {
    openNew(useMaps.getState().createMap(tDefaults("rootTopic")));
  };

  const createDiagram = (template: TemplateId) => {
    const content = instantiateTemplate(template, { shape: (type) => tDiagram(`shapes.${type}`), word: tWords }, () => crypto.randomUUID());
    const title = template === "blank" ? tDefaults("diagramTitle") : t(`templates.${template}.name`);
    openNew(useMaps.getState().createDiagram(title, content));
  };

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
      if (!isMindMap(data)) throw new Error("invalid");
      openNew(useMaps.getState().importMap(data));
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
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => {
            const title = getTitle(m, tDefaults("untitled"));
            const topics = Object.keys(m.nodes).length;
            const components = Object.keys(m.shapes ?? {}).length;
            const connections = Object.keys(m.edges ?? {}).length;
            const summary = [
              topics && t("topicsCount", { count: topics }),
              components && t("componentsCount", { count: components }),
              connections && t("connectionsCount", { count: connections }),
              t("edited", { date: dateFmt.format(m.updatedAt) }),
            ].filter(Boolean);
            return (
              <li
                key={m.id}
                className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm transition hover:shadow-md"
              >
                {renaming === m.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = new FormData(e.currentTarget).get("title")?.toString().trim();
                      if (value) useMaps.getState().renameMap(m.id, value);
                      setRenaming(null);
                    }}
                  >
                    <input
                      name="title"
                      autoFocus
                      defaultValue={title}
                      onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                      onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                      className="w-full rounded-md border border-sky-400 px-2 py-1 text-lg font-semibold outline-none"
                    />
                  </form>
                ) : (
                  <Link href={`/map/${m.id}`} className="truncate text-lg font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400">
                    {title}
                  </Link>
                )}
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{summary.join(" · ")}</p>
                <div className="mt-5 flex items-center gap-2 text-sm">
                  <Link href={`/map/${m.id}`} className="rounded-md bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700">
                    {t("open")}
                  </Link>
                  <button onClick={() => setRenaming(m.id)} className="rounded-md px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                    {t("rename")}
                  </button>
                  {confirmDelete === m.id ? (
                    <span className="ml-auto flex items-center gap-1">
                      <span className="text-slate-500 dark:text-slate-400">{t("deleteConfirm")}</span>
                      <button
                        onClick={() => {
                          useMaps.getState().deleteMap(m.id);
                          setConfirmDelete(null);
                        }}
                        className="rounded-md bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-700"
                      >
                        {t("yes")}
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className="rounded-md px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                        {t("no")}
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmDelete(m.id)}
                      className="ml-auto rounded-md px-3 py-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      {t("delete")}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {choosing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 dark:bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && setChoosing(false)}
          onKeyDown={(e) => e.key === "Escape" && setChoosing(false)}
        >
          <div role="dialog" aria-modal className="max-h-full w-full max-w-3xl overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t("chooserTitle")}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("chooserHint")}</p>
              </div>
              <button autoFocus className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" aria-label={t("cancel")} onClick={() => setChoosing(false)}>
                ✕
              </button>
            </div>

            <button
              onClick={createMap}
              className="flex w-full items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-left transition hover:border-sky-400 hover:bg-sky-50/50 dark:hover:bg-sky-950/30"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                <TechIcon name="lightbulb" className="h-6 w-6" />
              </span>
              <span>
                <span className="block font-semibold text-slate-900 dark:text-slate-100">{t("mindMap")}</span>
                <span className="block text-sm text-slate-500 dark:text-slate-400">{t("mindMapDesc")}</span>
              </span>
            </button>

            <h3 className="mt-6 font-semibold text-slate-900 dark:text-slate-100">{t("diagram")}</h3>
            <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t("diagramDesc")}</p>
            <div className="mb-4 flex flex-wrap gap-1.5" role="tablist">
              {(["all", ...TEMPLATE_CATEGORIES] as const).map((c) => (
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
              <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{templateCard("blank")}</div>
            )}
            {(category === "all" ? TEMPLATE_CATEGORIES : [category]).map((c) => (
              <section key={c} className="mb-5 last:mb-0">
                {category === "all" && (
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t(`categories.${c}`)}</h4>
                )}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{templatesIn(c).map(templateCard)}</div>
              </section>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
