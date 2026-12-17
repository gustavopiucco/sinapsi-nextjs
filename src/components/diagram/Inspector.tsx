"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { DIAGRAM_COLORS, iconOf, isNodeType, MIN_SIZE, shapeDef } from "@/lib/diagram/catalog";
import { PRESETS, type PresetId } from "@/lib/diagram/presets";
import { BRANCH_COLORS } from "@/lib/colors";
import type { BoardNode, DiagramEdge, EdgeArrow, EdgeRouting, EdgeStyle } from "@/lib/types";
import { ICON_NAMES, TechIcon } from "./icons";
import { RichTextEditor } from "./RichText";
import { DEFAULT_EDGE_COLOR } from "./DiagramEdges";

const input =
  "w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-sky-400 focus:bg-white dark:focus:bg-slate-900";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</span>
      {children}
    </label>
  );
}

/** A field around a rich text editor: a <div>, since a <label> would forward clicks in the text to the toolbar's first button. */
function RichField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</span>
      {children}
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode; title: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`flex flex-1 items-center justify-center rounded-md px-2 py-1 text-xs ${
            value === o.value ? "bg-white dark:bg-slate-900 font-medium text-slate-900 dark:text-slate-100 shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Colors({
  value,
  auto,
  onChange,
  autoLabel,
  palette = DIAGRAM_COLORS,
}: {
  value?: string;
  auto: string;
  onChange: (c: string | undefined) => void;
  autoLabel: string;
  palette?: string[];
}) {
  const customLabel = useTranslations("diagram.inspector")("customColor");
  const current = value ?? auto;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {palette.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`h-5 w-5 rounded-full ${current === c ? "ring-2 ring-slate-400 dark:ring-slate-500 ring-offset-1" : ""}`}
          style={{ background: c }}
        />
      ))}
      <label
        title={customLabel}
        className={`relative h-5 w-5 cursor-pointer overflow-hidden rounded-full ${value && !palette.includes(value) ? "ring-2 ring-slate-400 dark:ring-slate-500 ring-offset-1" : ""}`}
        style={{ background: value && !palette.includes(value) ? value : "conic-gradient(#ef4444, #f59e0b, #22c55e, #06b6d4, #6366f1, #d946ef, #ef4444)" }}
      >
        <input
          type="color"
          className="absolute inset-0 cursor-pointer opacity-0"
          value={/^#[0-9a-f]{6}$/i.test(current) ? current : "#888888"}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <button type="button" onClick={() => onChange(undefined)} className={`ml-1 text-xs ${value ? "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200" : "font-semibold text-slate-800 dark:text-slate-200"}`}>
        {autoLabel}
      </button>
    </div>
  );
}

/** Light backgrounds (and two dark ones) offered for cards, icon tiles and zones. */
const BACKGROUNDS = ["#ffffff", "#f1f5f9", "#dbeafe", "#cffafe", "#dcfce7", "#fef9c3", "#ffedd5", "#fee2e2", "#fce7f3", "#f3e8ff", "#334155", "#0f172a"];

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Searchable grid of every icon. Besides its name, an icon is found by the translated names of the
 * presets that use it (e.g. "banco de dados" finds `database`).
 */
function IconPicker({ value, onChange, noneLabel }: { value?: string; onChange: (icon: string | undefined) => void; noneLabel?: string }) {
  const t = useTranslations("diagram");
  const [query, setQuery] = useState("");
  const words = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [id, p] of Object.entries(PRESETS)) out[p.icon] = `${out[p.icon] ?? ""} ${t(`shapes.${id as PresetId}`)}`;
    return Object.fromEntries(ICON_NAMES.map((name) => [name, normalize(`${name} ${out[name] ?? ""}`)]));
  }, [t]);
  const q = normalize(query.trim());
  const icons = q ? ICON_NAMES.filter((name) => q.split(/\s+/).every((w) => words[name].includes(w))) : ICON_NAMES;
  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchIcons")} className={`${input} mb-1.5 py-1 text-xs`} />
      <div className="grid max-h-40 grid-cols-8 gap-0.5 overflow-y-auto">
        {icons.map((name) => (
          <button
            key={name}
            type="button"
            title={name}
            onClick={() => onChange(name)}
            className={`flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 ${
              value === name ? "bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300" : ""
            }`}
          >
            <TechIcon name={name} className="h-4 w-4" />
          </button>
        ))}
        {icons.length === 0 && <p className="col-span-8 py-2 text-center text-xs text-slate-400 dark:text-slate-500">{t("noResults")}</p>}
      </div>
      {noneLabel && value && (
        <button type="button" className="mt-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200" onClick={() => onChange(undefined)}>
          {noneLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Width and height of an element, saved when the field is left or Enter is pressed (not on every
 * keystroke, so "300" never passes through 3 and 30). Empty means automatic; values below `min` are raised to it.
 */
function SizeFields({
  w,
  h,
  min,
  onChange,
  autoLabel,
}: {
  w?: number;
  h?: number;
  min: { w: number; h: number };
  onChange: (patch: { w?: number; h?: number }) => void;
  autoLabel: string;
}) {
  const ti = useTranslations("diagram.inspector");
  const [draft, setDraft] = useState<{ w?: string; h?: string }>({});
  const commit = (key: "w" | "h") => {
    const raw = draft[key];
    if (raw === undefined) return;
    setDraft((d) => ({ ...d, [key]: undefined }));
    const n = Math.round(Number(raw));
    onChange({ [key]: raw.trim() && Number.isFinite(n) ? Math.max(min[key], n) : undefined });
  };
  const field = (key: "w" | "h", label: string, value?: number) => (
    <label className="flex flex-1 items-center gap-1.5">
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <input
        type="number"
        min={min[key]}
        className={`${input} py-1`}
        placeholder={autoLabel}
        value={draft[key] ?? value ?? ""}
        onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
        onBlur={() => commit(key)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(key);
          else if (e.key === "Escape") setDraft((d) => ({ ...d, [key]: undefined }));
        }}
      />
    </label>
  );
  return (
    <div className="flex gap-2">
      {field("w", ti("width"), w)}
      {field("h", ti("height"), h)}
    </div>
  );
}

const svgIcon = (d: string) => (
  <svg viewBox="0 0 24 16" className="h-3.5 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
    <path d={d} />
  </svg>
);

const Card = ({ children }: { children: ReactNode }) => (
  <div className="flex max-h-[calc(100vh-7rem)] w-72 flex-col gap-3.5 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-4 shadow-lg backdrop-blur">{children}</div>
);

export function ShapeInspector({
  shape,
  onChange,
  onDuplicate,
  onDelete,
}: {
  shape: BoardNode;
  onChange: (patch: Partial<BoardNode>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("diagram");
  const ti = useTranslations("diagram.inspector");
  const def = shapeDef(shape.type);
  const typeName = isNodeType(shape.type) ? t(`shapes.${shape.type}`) : shape.type;
  const color = shape.color ?? def.color;
  const component = def.kind === "component";
  const zone = def.kind === "zone";

  return (
    <Card>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ color, background: shape.iconBg ?? `color-mix(in srgb, ${color} 13%, white)` }}>
          <TechIcon name={iconOf(shape)} className="h-[18px] w-[18px]" />
        </span>
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{typeName}</span>
      </div>

      {def.kind === "code" ? (
        <>
          <Field label={ti("fileName")}>
            <input className={`${input} font-mono`} value={shape.text} onChange={(e) => onChange({ text: e.target.value })} />
          </Field>
          <Field label={ti("code")}>
            <textarea
              className={`${input} min-h-40 resize-y font-mono text-xs leading-relaxed`}
              spellCheck={false}
              value={shape.detail ?? ""}
              onChange={(e) => onChange({ detail: e.target.value })}
            />
          </Field>
        </>
      ) : (
        <>
          {def.kind === "note" || def.kind === "text" ? (
            <RichField label={ti("text")}>
              <RichTextEditor key={shape.id} value={shape.text} placeholder={def.kind === "note" ? t("defaults.note") : undefined} onChange={(text) => onChange({ text })} />
            </RichField>
          ) : (
            <RichField label={ti("label")}>
              <RichTextEditor key={shape.id} compact value={shape.text} onChange={(text) => onChange({ text })} />
            </RichField>
          )}
          {(component || zone) && (
            <RichField label={ti("description")}>
              <RichTextEditor
                key={shape.id}
                compact
                value={shape.detail ?? ""}
                onChange={(detail) => onChange({ detail: detail || undefined })}
              />
            </RichField>
          )}
        </>
      )}

      {(component || zone) && (
        <RichField label={ti("icon")}>
          <IconPicker value={iconOf(shape)} onChange={(icon) => onChange({ icon })} />
        </RichField>
      )}

      <RichField label={component ? ti("iconColor") : ti("color")}>
        <Colors value={shape.color} auto={def.color} onChange={(color) => onChange({ color })} autoLabel={ti("auto")} />
      </RichField>
      {component && (
        <RichField label={ti("iconBackground")}>
          <Colors value={shape.iconBg} auto="" palette={BACKGROUNDS} onChange={(iconBg) => onChange({ iconBg })} autoLabel={ti("auto")} />
        </RichField>
      )}
      {(component || zone) && (
        <RichField label={ti("background")}>
          <Colors value={shape.bg} auto="" palette={BACKGROUNDS} onChange={(bg) => onChange({ bg })} autoLabel={ti("auto")} />
        </RichField>
      )}
      <RichField label={ti("size")}>
        <SizeFields
          key={shape.id}
          w={shape.w}
          h={shape.h}
          min={MIN_SIZE[def.kind]}
          autoLabel={ti("auto")}
          // A zone always has a size: emptying a field keeps the current value.
          onChange={(patch) => onChange(zone ? { w: patch.w ?? shape.w, h: patch.h ?? shape.h } : patch)}
        />
      </RichField>

      <div className="flex gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <button type="button" onClick={onDuplicate} className="flex-1 rounded-lg px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" title="⌘/Ctrl + D">
          {ti("duplicate")}
        </button>
        <button type="button" onClick={onDelete} className="flex-1 rounded-lg px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40" title="Delete">
          {ti("delete")}
        </button>
      </div>
    </Card>
  );
}

export function EdgeInspector({
  edge,
  sourceLabel,
  targetLabel,
  onChange,
  onDelete,
}: {
  edge: DiagramEdge;
  sourceLabel: string;
  targetLabel: string;
  onChange: (patch: Partial<DiagramEdge>) => void;
  onDelete: () => void;
}) {
  const ti = useTranslations("diagram.inspector");
  return (
    <Card>
      <div>
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ti("connection")}</div>
        <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
          {sourceLabel} → {targetLabel}
        </div>
      </div>
      <RichField label={ti("label")}>
        <RichTextEditor key={edge.id} compact placeholder="HTTPS · gRPC · TCP 5432" value={edge.label ?? ""} onChange={(label) => onChange({ label: label || undefined })} />
      </RichField>
      <Field label={ti("routing")}>
        <Segmented<EdgeRouting>
          value={edge.routing ?? "curved"}
          onChange={(routing) => onChange({ routing })}
          options={[
            { value: "curved", title: ti("curved"), label: svgIcon("M2 13C10 13 14 3 22 3") },
            { value: "straight", title: ti("straight"), label: svgIcon("M2 13 22 3") },
            { value: "orthogonal", title: ti("orthogonal"), label: svgIcon("M2 13h10V3h10") },
          ]}
        />
      </Field>
      <Field label={ti("line")}>
        <Segmented<EdgeStyle>
          value={edge.style ?? "solid"}
          onChange={(style) => onChange({ style })}
          options={[
            { value: "solid", title: ti("solid"), label: svgIcon("M2 8h20") },
            { value: "dashed", title: ti("dashed"), label: svgIcon("M2 8h5M10 8h5M18 8h4") },
            { value: "dotted", title: ti("dotted"), label: svgIcon("M2 8h.5M7 8h.5M12 8h.5M17 8h.5M22 8h.5") },
          ]}
        />
      </Field>
      <Field label={ti("arrow")}>
        <Segmented<EdgeArrow>
          value={edge.arrow ?? "end"}
          onChange={(arrow) => onChange({ arrow })}
          options={[
            { value: "none", title: ti("none"), label: svgIcon("M2 8h20") },
            { value: "end", title: ti("end"), label: svgIcon("M2 8h19M16 4l5 4-5 4") },
            { value: "both", title: ti("both"), label: svgIcon("M3 8h18M8 4 3 8l5 4M16 4l5 4-5 4") },
          ]}
        />
      </Field>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300">
        <span>
          {ti("animated")}
          <span className="block text-xs text-slate-400 dark:text-slate-500">{ti("animatedHint")}</span>
        </span>
        <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={!!edge.animated} onChange={(e) => onChange({ animated: e.target.checked || undefined })} />
      </label>
      <RichField label={ti("color")}>
        <Colors value={edge.color} auto={DEFAULT_EDGE_COLOR} onChange={(color) => onChange({ color })} autoLabel={ti("auto")} />
      </RichField>
      <div className="flex gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <button type="button" onClick={() => onChange({ source: edge.target, target: edge.source })} className="flex-1 rounded-lg px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
          {ti("reverse")}
        </button>
        <button type="button" onClick={onDelete} className="flex-1 rounded-lg px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40">
          {ti("delete")}
        </button>
      </div>
    </Card>
  );
}

/** Panel for a mind map topic on the board. */
export function NodeInspector({
  node,
  color,
  onText,
  onIcon,
  onColor,
  onSize,
  onAddChild,
  onAddSibling,
  onToggleCollapse,
  onDelete,
}: {
  node: BoardNode;
  /** Color the topic currently shows (inherited from its branch unless overridden). */
  color: string;
  onText: (text: string) => void;
  onIcon: (icon: string | undefined) => void;
  onColor: (color: string | undefined) => void;
  onSize: (patch: { w?: number; h?: number }) => void;
  onAddChild: () => void;
  onAddSibling: () => void;
  onToggleCollapse: () => void;
  onDelete: () => void;
}) {
  const ti = useTranslations("diagram.inspector");
  const te = useTranslations("editor");
  const isRoot = !node.parentId;
  const btn = "flex-1 rounded-lg px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800";
  return (
    <Card>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: color }}>
          <TechIcon name={node.icon ?? "lightbulb"} className="h-[18px] w-[18px]" />
        </span>
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{isRoot ? ti("rootTopic") : ti("topic")}</span>
      </div>
      <RichField label={ti("text")}>
        <RichTextEditor key={node.id} value={node.text} onChange={onText} />
      </RichField>
      <div className="flex gap-2">
        <button type="button" className={`${btn} bg-slate-50 dark:bg-slate-800`} title={te("addChildTitle")} onClick={onAddChild}>
          {te("addChild")}
        </button>
        {!isRoot && (
          <button type="button" className={`${btn} bg-slate-50 dark:bg-slate-800`} title={te("addSiblingTitle")} onClick={onAddSibling}>
            {te("addSibling")}
          </button>
        )}
      </div>
      <RichField label={te("icon")}>
        <IconPicker value={node.icon} onChange={onIcon} noneLabel={te("noIcon")} />
      </RichField>
      <RichField label={ti("color")}>
        <Colors value={node.color} auto={color} onChange={onColor} autoLabel={ti("auto")} palette={isRoot ? ["#1e293b", ...BRANCH_COLORS] : BRANCH_COLORS} />
      </RichField>
      <RichField label={ti("size")}>
        <SizeFields key={node.id} w={node.w} h={node.h} min={MIN_SIZE.topic} autoLabel={ti("auto")} onChange={onSize} />
      </RichField>
      <div className="flex gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        {node.children.length > 0 && (
          <button type="button" className={btn} onClick={onToggleCollapse}>
            {node.collapsed ? te("expand") : te("collapse")}
          </button>
        )}
        <button type="button" onClick={onDelete} className="flex-1 rounded-lg px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40">
          {isRoot ? ti("deleteTree") : ti("delete")}
        </button>
      </div>
    </Card>
  );
}
