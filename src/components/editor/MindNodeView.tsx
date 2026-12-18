"use client";

import { useTranslations } from "next-intl";
import { memo, useEffect, useRef, useState } from "react";
import { useEditor, useMaps } from "@/lib/store";
import type { Side, TopicFill } from "@/lib/types";
import { topicLook } from "@/lib/colors";
import { TechIcon } from "@/components/icons";
import { RichTextView } from "@/components/diagram/RichText";

export type MindNodeProps = {
  id: string;
  mapId: string;
  text: string;
  icon?: string;
  depth: number;
  side: Side | "center";
  /** Branch color (inherited): the default fill or outline of the box. */
  color: string;
  /** The topic's own look, when it has one (see `topicLook`). */
  fill?: TopicFill;
  bg?: string;
  ink?: string;
  border?: string;
  childCount: number;
  collapsed: boolean;
  /** Own width and minimum height (the content is centered vertically); without them, the box fits its text. */
  w?: number;
  h?: number;
};

function NodeEditor({ mapId, id, initial, seed, className }: { mapId: string; id: string; initial: string; seed?: string; className: string }) {
  const [value, setValue] = useState(seed ?? initial);
  const newTopic = useTranslations("defaults")("newTopic");
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  // The canvas may still be hidden (before its first fit), and hidden elements
  // can't take focus, so retry for a few frames.
  useEffect(() => {
    let frame = 0;
    let tries = 0;
    const tryFocus = () => {
      const el = ref.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (document.activeElement === el) {
        if (seed !== undefined) el.setSelectionRange(el.value.length, el.value.length);
        else el.select();
      } else if (tries++ < 20) {
        frame = requestAnimationFrame(tryFocus);
      }
    };
    tryFocus();
    return () => cancelAnimationFrame(frame);
  }, [seed]);

  const commit = (text: string | null) => {
    if (done.current) return;
    done.current = true;
    if (text !== null) {
      const trimmed = text.trim();
      if (trimmed && trimmed !== initial) useMaps.getState().updateText(mapId, id, trimmed);
    }
    useEditor.getState().stopEdit();
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <span aria-hidden className={`invisible col-start-1 row-start-1 whitespace-pre-wrap wrap-anywhere ${className}`}>
        {value + " "}
      </span>
      <textarea
        ref={ref}
        value={value}
        rows={1}
        cols={1}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => commit(value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commit(value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            commit(null);
          } else if (e.key === "Tab") {
            e.preventDefault();
            commit(value);
            const newId = useMaps.getState().addChild(mapId, id, newTopic);
            if (newId) useEditor.getState().startEdit(newId);
          }
        }}
        className={`nodrag nowheel col-start-1 select-text row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent outline-none wrap-anywhere ${className}`}
      />
    </div>
  );
}

function MindNodeViewInner({ id, mapId, text, icon, depth, side, color, fill, bg, ink, border, childCount, collapsed, w, h }: MindNodeProps) {
  const selected = useEditor((s) => s.selectedId === id);
  const editing = useEditor((s) => (s.editing?.id === id ? s.editing : null));
  const isRoot = depth === 0;
  const t = useTranslations("editor");

  const textClass = isRoot ? "text-lg font-semibold leading-snug" : depth === 1 ? "text-[15px] font-medium leading-snug" : "text-sm leading-snug";

  const look = topicLook({ fill, bg, ink, border }, depth, color);
  const boxStyle: React.CSSProperties = { background: look.bg, color: look.ink, borderColor: look.border ?? "transparent" };

  // Every box has a 2px border (transparent without an outline), so its size doesn't depend on its look.
  const boxClass = `border-2 ${isRoot ? "rounded-2xl px-[22px] py-2.5 shadow-md" : depth === 1 ? "rounded-xl px-3.5 py-1.5 shadow-sm" : "rounded-lg px-3 py-1.5"}`;

  const outer = side === "left" ? "left" : "right";

  return (
    <div className="group relative">
      <div
        className={`${boxClass} flex flex-col justify-center transition-shadow ${w === undefined ? "max-w-[300px] min-w-[48px]" : ""} ${selected ? "ring-2 ring-sky-500 ring-offset-2" : ""}`}
        style={{ ...boxStyle, width: w, minHeight: h }}
      >
        <div className="flex items-start gap-2">
          {icon && <TechIcon name={icon} className={`shrink-0 ${isRoot ? "mt-0.5 h-6 w-6" : depth === 1 ? "mt-0.5 h-[18px] w-[18px]" : "mt-0.5 h-4 w-4"}`} style={look.plain ? { color: look.accent } : undefined} />}
          <div className="min-w-0 flex-1">
            {editing ? (
              <NodeEditor mapId={mapId} id={id} initial={text} seed={editing.seed} className={textClass} />
            ) : (
              <RichTextView value={text || " "} className={textClass} inheritLinks={!look.plain} />
            )}
          </div>
        </div>
      </div>

      {!isRoot && childCount > 0 && (
        <button
          type="button"
          title={collapsed ? t("expand") : t("collapse")}
          onClick={(e) => {
            e.stopPropagation();
            useMaps.getState().toggleCollapse(mapId, id);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className={`nodrag absolute top-1/2 z-10 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-white dark:bg-slate-900 px-1 text-[10px] font-bold leading-none transition-opacity ${
            collapsed ? "opacity-100" : "edit-only opacity-0 group-hover:opacity-100"
          } ${outer === "right" ? "-right-3 translate-x-1/2" : "-left-3 -translate-x-1/2"}`}
          style={{ borderColor: color, color }}
        >
          {collapsed ? childCount : "−"}
        </button>
      )}
    </div>
  );
}

export const MindNodeView = memo(MindNodeViewInner);
