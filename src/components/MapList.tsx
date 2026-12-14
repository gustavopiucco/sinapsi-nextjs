"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { getTitle, isMindMap, useMaps, useMapsStatus } from "@/lib/store";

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

  const list = Object.values(maps).sort((a, b) => b.updatedAt - a.updatedAt);

  const createMap = () => {
    const id = useMaps.getState().createMap(tDefaults("rootTopic"));
    router.push(`/map/${id}`);
  };

  const importFile = async (file: File) => {
    setError(null);
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!isMindMap(data)) throw new Error("invalid");
      const id = useMaps.getState().importMap(data);
      router.push(`/map/${id}`);
    } catch {
      setError(t("importError"));
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Sinapsi<span className="text-sky-500">.</span>
          </h1>
          <p className="mt-1 text-slate-500">{t("tagline")}</p>
        </div>
        <div className="flex gap-2">
          <LocaleSwitcher />
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("importJson")}
          </button>
          <button
            onClick={createMap}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            {t("newMap")}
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

      {error && <p className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {status === "error" ? (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{tCommon("loadError")}</p>
      ) : status !== "ready" ? (
        <p className="text-slate-400">{tCommon("loading")}</p>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 px-6 py-20 text-center">
          <p className="text-lg font-medium text-slate-700">{t("emptyTitle")}</p>
          <p className="mt-1 text-slate-500">{t("emptyText")}</p>
          <button
            onClick={createMap}
            className="mt-6 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
          >
            {t("createMap")}
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => {
            const title = getTitle(m, tDefaults("untitled"));
            const count = Object.keys(m.nodes).length;
            return (
              <li
                key={m.id}
                className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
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
                  <Link href={`/map/${m.id}`} className="truncate text-lg font-semibold text-slate-900 hover:text-sky-600">
                    {title}
                  </Link>
                )}
                <p className="mt-1 text-sm text-slate-500">
                  {t("summary", { count, date: dateFmt.format(m.updatedAt) })}
                </p>
                <div className="mt-5 flex items-center gap-2 text-sm">
                  <Link href={`/map/${m.id}`} className="rounded-md bg-slate-100 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-200">
                    {t("open")}
                  </Link>
                  <button onClick={() => setRenaming(m.id)} className="rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100">
                    {t("rename")}
                  </button>
                  {confirmDelete === m.id ? (
                    <span className="ml-auto flex items-center gap-1">
                      <span className="text-slate-500">{t("deleteConfirm")}</span>
                      <button
                        onClick={() => {
                          useMaps.getState().deleteMap(m.id);
                          setConfirmDelete(null);
                        }}
                        className="rounded-md bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-700"
                      >
                        {t("yes")}
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className="rounded-md px-2 py-1.5 text-slate-500 hover:bg-slate-100">
                        {t("no")}
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmDelete(m.id)}
                      className="ml-auto rounded-md px-3 py-1.5 text-red-600 hover:bg-red-50"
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
    </main>
  );
}
