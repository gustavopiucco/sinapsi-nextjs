"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { contextOf, useAI } from "@/lib/ai/client";
import { useMaps } from "@/lib/store";
import { Markdown } from "./Markdown";
import type { AIImage, AIRequest } from "@/lib/ai/protocol";

/** What the board tells the AI besides the prompt. */
export type AIContext = () => Pick<AIRequest, "boxes" | "selection" | "view">;

/** Selection kind, to offer the matching quick actions. */
export type AISubject = "topic" | "shape" | "edge" | "board";

export const QUICK_ACTIONS = {
  topic: ["expand", "condense", "treeToDiagram"],
  shape: ["explain", "complete"],
  edge: ["explain"],
  board: ["review", "tidy", "toDiagram", "toMindMap"],
} as const satisfies Record<AISubject, readonly string[]>;

const ERROR_CODES = ["auth", "rate_limit", "overloaded", "api", "network", "refusal", "max_tokens", "unexpected"] as const;
const isErrorCode = (e: string): e is (typeof ERROR_CODES)[number] => (ERROR_CODES as readonly string[]).includes(e);

const MAX_IMAGES = 4;
const MAX_SIDE = 1568;

/** Reads an image file, scaled down to what the model uses anyway. */
async function readImage(file: File): Promise<AIImage & { url: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const png = file.type === "image/png" && scale === 1 && file.size < 3_000_000;
  const url = png ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.88);
  return { url, mediaType: png ? "image/png" : "image/jpeg", data: url.slice(url.indexOf(",") + 1) };
}

/** Runs a quick action (or any prompt) on the board. */
export function useRunAI(mapId: string, getContext: AIContext) {
  const locale = useLocale();
  return (prompt: string, images: AIImage[] = []) => useAI.getState().run(mapId, { ...getContext(), prompt, images, locale });
}

/** ⌘K bar: describe a change to the board, paste a long text or an image to turn into one. */
export function CommandBar({ mapId, subject, getContext }: { mapId: string; subject: AISubject; getContext: AIContext }) {
  const t = useTranslations("ai");
  const open = useAI((s) => s.open);
  const [text, setText] = useState("");
  const [images, setImages] = useState<(AIImage & { url: string })[]>([]);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const run = useRunAI(mapId, getContext);

  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  // Close on a click anywhere outside the bar (the toolbar's AI button toggles it on its own).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (boxRef.current?.contains(target) || target.closest?.("[data-ai-toggle]")) return;
      useAI.getState().closeBar();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);

  // Grow with the text, up to a limit.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text, open]);

  if (!open) return null;

  const addFiles = async (files: Iterable<File>) => {
    const list = [...files].filter((f) => f.type.startsWith("image/")).slice(0, MAX_IMAGES - images.length);
    const read = await Promise.all(list.map((f) => readImage(f).catch(() => null)));
    setImages((cur) => [...cur, ...read.filter((x) => x !== null)].slice(0, MAX_IMAGES));
  };

  const submit = (prompt = text.trim()) => {
    const p = prompt || (images.length ? t("imagePrompt") : "");
    if (!p) return;
    void run(p, images.map(({ mediaType, data }) => ({ mediaType, data })));
    setText("");
    setImages([]);
  };

  const close = () => useAI.getState().closeBar();

  return (
    <div className="pointer-events-none absolute inset-x-0 top-[76px] z-30 flex justify-center px-4">
      <div
        ref={boxRef}
        className="pointer-events-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-violet-200 dark:border-violet-800 bg-white/95 dark:bg-slate-900/95 shadow-2xl shadow-violet-500/10 backdrop-blur"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          void addFiles(e.dataTransfer.files);
        }}
      >
        <div className="flex items-start gap-2 p-3">
          <span className="mt-1.5 text-lg leading-none text-violet-500 dark:text-violet-400">✦</span>
          <textarea
            ref={ref}
            rows={1}
            value={text}
            placeholder={t("placeholder")}
            className="max-h-60 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[15px] text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const files = [...e.clipboardData.files];
              if (files.some((f) => f.type.startsWith("image/"))) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                close();
              }
            }}
          />
          <button
            type="button"
            title={t("attach")}
            className="mt-0.5 rounded-lg px-2 py-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300"
            onClick={() => fileRef.current?.click()}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <circle cx="9" cy="10" r="2" />
              <path d="m21 16-5-5-9 9" />
            </svg>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={!text.trim() && !images.length}
            className="mt-0.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-40"
            onClick={() => submit()}
          >
            {t("send")}
          </button>
        </div>

        {images.length > 0 && (
          <div className="flex gap-2 px-11 pb-3">
            {images.map((img, i) => (
              <div key={i} className="group relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" className="h-16 w-16 rounded-lg border border-slate-200 dark:border-slate-700 object-cover" />
                <button
                  type="button"
                  aria-label={t("removeImage")}
                  className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-[10px] text-white group-hover:flex"
                  onClick={() => setImages((cur) => cur.filter((_, j) => j !== i))}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <ContextChips mapId={mapId} />

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 px-3 py-2">
          {QUICK_ACTIONS[subject].map((key) => (
            <button
              key={key}
              type="button"
              className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400 hover:border-violet-300 dark:hover:border-violet-700 hover:text-violet-700 dark:hover:text-violet-300"
              onClick={() => submit(t(`actions.${key}.prompt`))}
            >
              {t(`actions.${key}.label`)}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-slate-400 dark:text-slate-500">{t("hint")}</span>
        </div>
      </div>
    </div>
  );
}

/** The elements pinned as the AI context, each removable: only they are sent to the AI. */
function ContextChips({ mapId }: { mapId: string }) {
  const t = useTranslations("ai");
  const map = useMaps((s) => s.maps[mapId]);
  const ids = contextOf(map, useAI((s) => s.context[mapId]));
  if (!map || !ids.length) return null;
  const { toggleContext, clearContext } = useAI.getState();
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-violet-100 dark:border-violet-900/60 bg-violet-50/60 dark:bg-violet-950/30 px-3 py-2">
      <span className="text-[11px] font-medium text-violet-600 dark:text-violet-400" title={t("contextHint")}>
        {t("contextTitle")}
      </span>
      {ids.map((id) => {
        const topic = map.nodes[id];
        const label = topic ? topic.text : map.shapes?.[id]?.label || map.shapes?.[id]?.type || "";
        return (
          <span key={id} className="inline-flex max-w-48 items-center gap-1 rounded-full border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 py-0.5 pl-2.5 pr-1 text-xs text-slate-700 dark:text-slate-300">
            <span className="truncate">
              {label}
              {topic && topic.children.length > 0 && <span className="text-slate-400 dark:text-slate-500"> +{t("contextBranch")}</span>}
            </span>
            <button
              type="button"
              aria-label={t("contextRemove")}
              title={t("contextRemove")}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              onClick={() => toggleContext(mapId, id)}
            >
              ✕
            </button>
          </span>
        );
      })}
      <button type="button" className="ml-auto text-[11px] text-slate-400 dark:text-slate-500 hover:text-violet-600 dark:hover:text-violet-400" onClick={() => clearContext(mapId)}>
        {t("contextClear")}
      </button>
    </div>
  );
}

/** Quick AI actions for the selected element, shown under its inspector. */
export function QuickActions({ mapId, subject, getContext }: { mapId: string; subject: AISubject; getContext: AIContext }) {
  const t = useTranslations("ai");
  const run = useRunAI(mapId, getContext);
  return (
    <div className="mt-2 w-72 rounded-xl border border-violet-100 dark:border-violet-900 bg-white/95 dark:bg-slate-900/95 p-3 shadow-lg backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-violet-500 dark:text-violet-400">✦ {t("title")}</span>
        <button type="button" className="text-[11px] text-slate-400 dark:text-slate-500 hover:text-violet-600 dark:hover:text-violet-400" onClick={() => useAI.getState().openBar()}>
          {t("askMore")} ⌘K
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_ACTIONS[subject].map((key) => (
          <button
            key={key}
            type="button"
            className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400 hover:border-violet-300 dark:hover:border-violet-700 hover:text-violet-700 dark:hover:text-violet-300"
            onClick={() => void run(t(`actions.${key}.prompt`))}
          >
            {t(`actions.${key}.label`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** While the AI works and after: what changed, and accept / discard. */
export function ReviewBar() {
  const t = useTranslations("ai");
  const status = useAI((s) => s.status);
  const d = useAI((s) => s.diff);
  const message = useAI((s) => s.message);
  const error = useAI((s) => s.error);
  const renamed = useAI((s) => !!s.preview && s.preview.title !== s.base?.title);
  if (status === "idle") return null;
  const { stop, accept, discard } = useAI.getState();
  const changes = d.added.size + d.changed.size + d.removed.size + (renamed ? 1 : 0);
  const running = status === "running";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center px-4">
      <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white/95 dark:bg-slate-900/95 p-3 shadow-2xl shadow-violet-500/10 backdrop-blur">
        <div className="flex items-center gap-3">
          {running ? (
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-violet-200 dark:border-violet-800 border-t-violet-600" />
          ) : (
            <span className="text-lg leading-none text-violet-500 dark:text-violet-400">✦</span>
          )}
          <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{running ? t("working") : changes ? t("reviewTitle") : t("doneTitle")}</span>
          <span className="flex gap-2 font-mono text-xs">
            {d.added.size > 0 && <span className="text-emerald-600 dark:text-emerald-400">+{d.added.size}</span>}
            {d.changed.size > 0 && <span className="text-amber-600 dark:text-amber-400">~{d.changed.size}</span>}
            {d.removed.size > 0 && <span className="text-red-600 dark:text-red-400">−{d.removed.size}</span>}
          </span>
          <div className="ml-auto flex gap-1.5">
            {running ? (
              <button type="button" className="rounded-lg px-3 py-1.5 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={stop}>
                {t("stop")}
              </button>
            ) : changes ? (
              <>
                <button type="button" className="rounded-lg px-3 py-1.5 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" title="Esc" onClick={discard}>
                  {t("discard")}
                </button>
                <button type="button" className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700" title="Enter" onClick={accept}>
                  {t("accept")}
                </button>
              </>
            ) : (
              <button type="button" className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700" onClick={discard}>
                {t("ok")}
              </button>
            )}
          </div>
        </div>
        {message && <Markdown text={message} className="max-h-[50vh] overflow-y-auto pr-1" />}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{t(`errors.${isErrorCode(error) ? error : "unexpected"}`)}</p>}
      </div>
    </div>
  );
}
