"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { adaptInk, isDark } from "@/lib/colors";
import { COMPONENT_WIDTH, iconOf, shapeDef } from "@/lib/diagram/catalog";
import type { BoardNode } from "@/lib/types";
import { TechIcon } from "./icons";
import { RichTextView } from "./RichText";

export type ConnectStart = (sourceId: string, e: React.PointerEvent) => void;

/** `color` at `pct`% over the surface (white, or slate in dark mode) or transparent, for tinted backgrounds. */
export const tint = (color: string, pct: number, base = "var(--surface)") => `color-mix(in srgb, ${color} ${pct}%, ${base})`;

/** Auto-sized text editor used inside shapes and edge labels. */
export function InlineText({
  initial,
  multiline = false,
  className = "",
  placeholder,
  onDone,
}: {
  initial: string;
  multiline?: boolean;
  className?: string;
  placeholder?: string;
  /** Called once with the new text, or null when cancelled. Enter saves and Shift+Enter breaks the line; with `multiline` (code), Enter breaks it and ⌘/Ctrl+Enter saves. */
  onDone: (text: string | null) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, []);
  const finish = (text: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(text);
  };
  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)]">
      <span aria-hidden className={`invisible col-start-1 row-start-1 whitespace-pre-wrap wrap-anywhere ${className}`}>
        {(value || placeholder || "") + " "}
      </span>
      <textarea
        ref={ref}
        value={value}
        rows={1}
        cols={1}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => finish(value)}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            finish(null);
          } else if (e.key === "Enter" && (multiline ? e.metaKey || e.ctrlKey : !e.shiftKey)) {
            e.preventDefault();
            finish(value);
          }
        }}
        className={`nodrag nowheel col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent outline-none select-text wrap-anywhere ${className}`}
      />
    </div>
  );
}

// ---- Tiny syntax highlighter for code blocks ----

const TOKEN =
  /(\/\/.*|(?<![\w"'#])#(?![0-9a-fA-F]{3,6}\b).*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(\d+(?:\.\d+)?)\b|\b(const|let|var|function|return|if|else|for|while|import|from|export|default|class|new|async|await|def|fn|pub|struct|type|interface|package|func|go|try|catch|throw|true|false|null|None|True|False|self|this|in|of|as|with|yield|SELECT|FROM|WHERE|JOIN|INSERT|UPDATE|DELETE|CREATE|TABLE|apiVersion|kind|metadata|spec|resource|module|provider|variable|output)\b/g;

function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    const i = m.index!;
    if (i > last) out.push(code.slice(last, i));
    const cls = m[1] ? "text-slate-500 dark:text-slate-400 italic" : m[2] ? "text-emerald-300" : m[3] ? "text-amber-300" : "text-sky-300";
    out.push(
      <span key={i} className={cls}>
        {m[0]}
      </span>,
    );
    last = i + m[0].length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

// ---- Connection handles ----

const HANDLE_POS = {
  top: "left-1/2 -top-1.5 -translate-x-1/2",
  right: "-right-1.5 top-1/2 -translate-y-1/2",
  bottom: "left-1/2 -bottom-1.5 -translate-x-1/2",
  left: "-left-1.5 top-1/2 -translate-y-1/2",
};
type HandleSide = keyof typeof HANDLE_POS;
const ALL_SIDES: HandleSide[] = ["top", "right", "bottom", "left"];

/** Dots on the sides of an element (inside a `group`): drag one to draw a connection. */
export function Handles({
  id,
  visible,
  onConnectStart,
  title,
  sides = ALL_SIDES,
}: {
  id: string;
  visible: boolean;
  onConnectStart: ConnectStart;
  title: string;
  sides?: HandleSide[];
}) {
  return (
    <>
      {sides.map((side) => HANDLE_POS[side]).map((pos) => (
        <span
          key={pos}
          title={title}
          onPointerDown={(e) => onConnectStart(id, e)}
          className={`nodrag edit-only absolute z-10 h-3 w-3 cursor-crosshair rounded-full border-2 border-white bg-sky-500 shadow transition-opacity hover:scale-125 ${pos} ${
            visible ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
        />
      ))}
    </>
  );
}

/** The square in the bottom-right corner of a zone or component: drag it to resize the element. */
function ResizeHandle({ id, selected, color, onResizeStart }: { id: string; selected: boolean; color: string; onResizeStart: (id: string, e: React.PointerEvent) => void }) {
  return (
    <span
      onPointerDown={(e) => onResizeStart(id, e)}
      className={`nodrag edit-only pointer-events-auto absolute -bottom-1.5 -right-1.5 z-10 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white shadow ${
        selected ? "opacity-100" : "opacity-0 hover:opacity-100"
      }`}
      style={{ background: color }}
    />
  );
}

// ---- Shapes ----

export type ShapeViewProps = {
  shape: BoardNode;
  selected: boolean;
  /** Highlighted as the drop target of a connection being drawn. */
  targeted: boolean;
  editing: boolean;
  typeName: string;
  placeholders: { note: string; code: string };
  connectTitle: string;
  onConnectStart: ConnectStart;
  onEditDone: (id: string, patch: Partial<BoardNode> | null) => void;
  onResizeStart?: (id: string, e: React.PointerEvent) => void;
};

function ShapeViewInner(p: ShapeViewProps) {
  const { shape, selected, targeted, editing } = p;
  const def = shapeDef(shape.type);
  const color = adaptInk(shape.color ?? def.color);
  const icon = iconOf(shape);
  const ring = selected ? "ring-2 ring-sky-500 ring-offset-2" : targeted ? "ring-2 ring-sky-300 ring-offset-2" : "";
  const done = (patch: Partial<BoardNode> | null) => p.onEditDone(shape.id, patch);

  if (def.kind === "zone") {
    return (
      <div className="pointer-events-none relative" style={{ width: shape.w, height: shape.h }}>
        <div
          className={`absolute inset-0 rounded-2xl border-2 border-dashed ${ring}`}
          style={{ borderColor: tint(color, 70), background: shape.bg ?? tint(color, 5, "transparent") }}
        />
        {/* Only the border strips and the header grab the zone; its inside lets the canvas pan. */}
        <div className="pointer-events-auto absolute inset-x-0 -top-1 h-3" />
        <div className="pointer-events-auto absolute inset-x-0 -bottom-1 h-3" />
        <div className="pointer-events-auto absolute inset-y-0 -left-1 w-3" />
        <div className="pointer-events-auto absolute inset-y-0 -right-1 w-3" />
        <div
          className="pointer-events-auto absolute -top-3.5 left-4 flex max-w-[calc(100%-2rem)] items-center overflow-hidden gap-1.5 rounded-full border bg-white dark:bg-slate-900 px-2.5 py-1 shadow-sm"
          style={{ borderColor: tint(color, 45), color }}
        >
          <TechIcon name={icon} className="h-3.5 w-3.5 shrink-0" />
          {editing ? (
            <div className="min-w-24">
              <InlineText initial={shape.text} className="text-xs font-semibold" onDone={(t) => done(t === null ? null : { text: t.trim() || p.typeName })} />
            </div>
          ) : (
            <RichTextView value={shape.text} className="shrink-0 whitespace-nowrap text-xs font-semibold" />
          )}
          {shape.detail && !editing && <RichTextView value={shape.detail} className="min-w-0 truncate whitespace-nowrap text-[10.5px] text-slate-500 dark:text-slate-400 [&>*]:truncate" />}
        </div>
        {p.onResizeStart && <ResizeHandle id={shape.id} selected={selected} color={color} onResizeStart={p.onResizeStart} />}
      </div>
    );
  }

  if (def.kind === "note") {
    return (
      <div className="group relative">
        <div
          className={`w-52 min-h-24 rounded-md p-3 text-sm leading-snug text-slate-800 dark:text-slate-200 shadow-md ${ring}`}
          style={{ background: tint(color, 28), borderTop: `4px solid ${tint(color, 80)}` }}
        >
          {editing ? (
            <InlineText initial={shape.text} placeholder={p.placeholders.note} className="text-sm leading-snug" onDone={(t) => done(t === null ? null : { text: t })} />
          ) : shape.text ? (
            <RichTextView value={shape.text} />
          ) : (
            <div className="text-slate-400 dark:text-slate-500">{p.placeholders.note}</div>
          )}
        </div>
        <Handles id={shape.id} visible={selected} onConnectStart={p.onConnectStart} title={p.connectTitle} />
      </div>
    );
  }

  if (def.kind === "code") {
    const code = shape.detail ?? "";
    return (
      <div className="group relative">
        <div className={`w-[340px] overflow-hidden rounded-xl bg-slate-900 shadow-lg ${ring}`} style={{ borderTop: `3px solid ${shape.color ?? "#38bdf8"}` }}>
          <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            <span className="ml-2 truncate font-mono text-[11px] text-slate-400">{shape.text}</span>
          </div>
          <div className="px-3 py-2.5 font-mono text-[12px] leading-relaxed text-slate-100">
            {editing ? (
              <InlineText initial={code} multiline placeholder={p.placeholders.code} className="font-mono text-[12px] leading-relaxed text-slate-100" onDone={(t) => done(t === null ? null : { detail: t })} />
            ) : (
              <pre className="whitespace-pre-wrap break-all">{code ? highlight(code) : <span className="text-slate-500">{p.placeholders.code}</span>}</pre>
            )}
          </div>
        </div>
        <Handles id={shape.id} visible={selected} onConnectStart={p.onConnectStart} title={p.connectTitle} />
      </div>
    );
  }

  if (def.kind === "text") {
    return (
      <div className="group relative">
        <div className={`min-w-16 max-w-[420px] rounded-md px-2 py-1 text-xl font-bold leading-snug ${ring}`} style={{ color }}>
          {editing ? (
            <InlineText initial={shape.text} className="text-xl font-bold leading-snug" onDone={(t) => done(t === null ? null : { text: t.trim() || p.typeName })} />
          ) : (
            <RichTextView value={shape.text} />
          )}
        </div>
        <Handles id={shape.id} visible={selected} onConnectStart={p.onConnectStart} title={p.connectTitle} />
      </div>
    );
  }

  // A component: a card with an icon, the label and an optional description. A background of its own sets the
  // text to dark or light ink, whatever the theme.
  const bg = shape.bg;
  const ink = bg === undefined ? null : isDark(bg) ? "light" : "dark";
  return (
    <div className="group relative">
      <div
        className={`flex flex-col items-center justify-center rounded-2xl border px-2 pb-2.5 pt-3 shadow-sm transition-shadow hover:shadow-md ${
          ink ? "border-black/10" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        } ${ring}`}
        style={{ width: shape.w ?? COMPONENT_WIDTH, minHeight: shape.h, background: bg }}
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: shape.iconBg ?? tint(color, 13), color }}>
          <TechIcon name={icon} className="h-6 w-6" />
        </div>
        <div
          className={`mt-2 w-full text-center text-[13px] font-semibold leading-tight ${
            ink === "light" ? "text-white" : ink === "dark" ? "text-slate-800" : "text-slate-800 dark:text-slate-200"
          }`}
        >
          {editing ? (
            <InlineText initial={shape.text} className="text-center text-[13px] font-semibold leading-tight" onDone={(t) => done(t === null ? null : { text: t.trim() || p.typeName })} />
          ) : (
            <RichTextView value={shape.text} />
          )}
        </div>
        {shape.detail && (
          <RichTextView
            value={shape.detail}
            className={`mt-0.5 w-full text-center text-[10.5px] leading-tight ${
              ink === "light" ? "text-white/75" : ink === "dark" ? "text-slate-600" : "text-slate-500 dark:text-slate-400"
            }`}
          />
        )}
      </div>
      <Handles id={shape.id} visible={selected} onConnectStart={p.onConnectStart} title={p.connectTitle} />
      {p.onResizeStart && <ResizeHandle id={shape.id} selected={selected} color={color} onResizeStart={p.onResizeStart} />}
    </div>
  );
}

export const ShapeView = memo(ShapeViewInner);
