"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { PRESETS, type PresetId } from "@/lib/diagram/presets";
import { normalizeSearch, searchIcons, TechIcon, type IconEntry } from ".";

const input =
  "w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-sky-400 focus:bg-white dark:focus:bg-slate-900";

/**
 * Searchable grid of every icon: the glyphs, then the emojis. Besides their own words, glyphs are
 * found by the translated names of the presets that use them (e.g. "banco de dados" finds `database`).
 */
export function IconPicker({ value, onChange, noneLabel }: { value?: string; onChange: (icon: string | undefined) => void; noneLabel?: string }) {
  const t = useTranslations("diagram");
  const [query, setQuery] = useState("");
  const extra = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [id, p] of Object.entries(PRESETS)) out[p.icon] = normalizeSearch(`${out[p.icon] ?? ""} ${t(`shapes.${id as PresetId}`)}`);
    return out;
  }, [t]);
  const found = useMemo(() => searchIcons(query, extra), [query, extra]);
  const glyphs = found.filter((e) => e.kind === "glyph");
  const emojis = found.filter((e) => e.kind === "emoji");

  const cell = (e: IconEntry) => (
    <button
      key={e.value}
      type="button"
      title={e.kind === "glyph" ? e.value : e.words.split(" ").slice(0, 3).join(" ")}
      onClick={() => onChange(e.value)}
      className={`flex h-7 w-full min-w-0 items-center justify-center rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 ${
        value === e.value ? "bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300" : ""
      }`}
    >
      {e.kind === "glyph" ? <TechIcon name={e.value} className="h-4 w-4" /> : <span className="text-base leading-none">{e.value}</span>}
    </button>
  );
  const section = (label: string, entries: IconEntry[]) =>
    entries.length > 0 && (
      <>
        <p className="col-span-8 px-0.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
        {entries.map(cell)}
      </>
    );

  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchIcons")} className={`${input} mb-1.5`} />
      <div className="grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto overflow-x-hidden">
        {section(t("iconsSection"), glyphs)}
        {section(t("emojisSection"), emojis)}
        {found.length === 0 && <p className="col-span-8 py-2 text-center text-xs text-slate-400 dark:text-slate-500">{t("noResults")}</p>}
      </div>
      {noneLabel && value && (
        <button type="button" className="mt-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200" onClick={() => onChange(undefined)}>
          {noneLabel}
        </button>
      )}
    </div>
  );
}
