"use client";

import { useTranslations } from "next-intl";
import { memo, useEffect, useRef, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { useEditor, useMaps } from "@/lib/store";
import type { Side } from "@/lib/types";

export type MindNodeData = {
  mapId: string;
  text: string;
  depth: number;
  side: Side | "center";
  color: string;
  childCount: number;
  collapsed: boolean;
};

export type MindFlowNode = Node<MindNodeData, "mind">;

const hiddenHandle = { opacity: 0, pointerEvents: "none" as const, width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0 };

function NodeEditor({ mapId, id, initial, seed, className }: { mapId: string; id: string; initial: string; seed?: string; className: string }) {
  const [value, setValue] = useState(seed ?? initial);
  const newTopic = useTranslations("defaults")("newTopic");
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  // A freshly created node stays hidden until React Flow measures it, and hidden
  // elements can't take focus, so retry for a few frames.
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
    <div className="grid">
      <span aria-hidden className={`invisible col-start-1 row-start-1 whitespace-pre-wrap break-words ${className}`}>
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
        className={`nodrag nopan nowheel col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent outline-none ${className}`}
      />
    </div>
  );
}

function MindNodeViewInner({ id, data }: NodeProps<MindFlowNode>) {
  const { mapId, text, depth, side, color, childCount, collapsed } = data;
  const selected = useEditor((s) => s.selectedId === id);
  const editing = useEditor((s) => (s.editing?.id === id ? s.editing : null));
  const isRoot = depth === 0;
  const t = useTranslations("editor");

  const textClass = isRoot ? "text-lg font-semibold leading-snug" : depth === 1 ? "text-[15px] font-medium leading-snug" : "text-sm leading-snug";

  const boxStyle: React.CSSProperties = isRoot
    ? { background: color, color: "#fff" }
    : depth === 1
      ? { background: color, color: "#fff" }
      : { background: "#fff", color: "#1e293b", borderColor: color };

  const boxClass = isRoot
    ? "rounded-2xl px-6 py-3 shadow-md"
    : depth === 1
      ? "rounded-xl px-4 py-2 shadow-sm"
      : "rounded-lg border-2 px-3 py-1.5";

  const outer = side === "left" ? "left" : "right";

  return (
    <div className="group relative">
      <div
        className={`${boxClass} max-w-[300px] min-w-[48px] transition-shadow ${selected ? "ring-2 ring-sky-500 ring-offset-2" : ""}`}
        style={boxStyle}
      >
        {editing ? (
          <NodeEditor mapId={mapId} id={id} initial={text} seed={editing.seed} className={textClass} />
        ) : (
          <div className={`whitespace-pre-wrap break-words ${textClass}`}>{text || " "}</div>
        )}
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
          className={`nodrag absolute top-1/2 z-10 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-white px-1 text-[10px] font-bold leading-none transition-opacity ${
            collapsed ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          } ${outer === "right" ? "-right-3 translate-x-1/2" : "-left-3 -translate-x-1/2"}`}
          style={{ borderColor: color, color }}
        >
          {collapsed ? childCount : "−"}
        </button>
      )}

      <Handle type="source" id="sr" position={Position.Right} isConnectable={false} style={hiddenHandle} />
      <Handle type="source" id="sl" position={Position.Left} isConnectable={false} style={hiddenHandle} />
      <Handle type="target" id="tl" position={Position.Left} isConnectable={false} style={hiddenHandle} />
      <Handle type="target" id="tr" position={Position.Right} isConnectable={false} style={hiddenHandle} />
    </div>
  );
}

export const MindNodeView = memo(MindNodeViewInner);
