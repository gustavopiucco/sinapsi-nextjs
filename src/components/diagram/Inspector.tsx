"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CATEGORY_IDS, DIAGRAM_COLORS, isShapeType, MIND_ICONS, shapeDef, shapeIdsOf } from "@/lib/diagram/catalog";
import { BRANCH_COLORS } from "@/lib/colors";
import type { DiagramEdge, DiagramShape, EdgeArrow, EdgeRouting, EdgeStyle, MindNode } from "@/lib/types";
import { TechIcon } from "./icons";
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
      <button type="button" onClick={() => onChange(undefined)} className={`ml-1 text-xs ${value ? "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200" : "font-semibold text-slate-800 dark:text-slate-200"}`}>
        {autoLabel}
      </button>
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
  shape: DiagramShape;
  onChange: (patch: Partial<DiagramShape>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("diagram");
  const ti = useTranslations("diagram.inspector");
  const def = shapeDef(shape.type);
  const typeName = isShapeType(shape.type) ? t(`shapes.${shape.type}`) : shape.type;
  const sameKind = CATEGORY_IDS.map((cat) => ({ cat, ids: shapeIdsOf(cat).filter((id) => shapeDef(id).kind === def.kind) })).filter((g) => g.ids.length);

  return (
    <Card>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ color: shape.color ?? def.color, background: `color-mix(in srgb, ${shape.color ?? def.color} 13%, white)` }}>
          <TechIcon name={def.icon} className="h-[18px] w-[18px]" />
        </span>
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{typeName}</span>
      </div>

      {def.kind === "code" ? (
        <>
          <Field label={ti("fileName")}>
            <input className={`${input} font-mono`} value={shape.label} onChange={(e) => onChange({ label: e.target.value })} />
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
              <RichTextEditor key={shape.id} value={shape.label} placeholder={def.kind === "note" ? t("defaults.note") : undefined} onChange={(label) => onChange({ label })} />
            </RichField>
          ) : (
            <RichField label={ti("label")}>
              <RichTextEditor key={shape.id} compact value={shape.label} onChange={(label) => onChange({ label })} />
            </RichField>
          )}
          {(def.kind === "component" || def.kind === "zone") && (
            <Field label={ti("detail")}>
              <input
                className={`${input} font-mono text-xs`}
                placeholder={def.kind === "zone" ? "10.0.0.0/16" : "PostgreSQL 16 · t3.large"}
                value={shape.detail ?? ""}
                onChange={(e) => onChange({ detail: e.target.value || undefined })}
              />
            </Field>
          )}
          {(def.kind === "component" || def.kind === "zone") && (
            <Field label={ti("type")}>
              <select className={input} value={shape.type} onChange={(e) => onChange({ type: e.target.value })}>
                {!isShapeType(shape.type) && <option value={shape.type}>{shape.type}</option>}
                {sameKind.map(({ cat, ids }) => (
                  <optgroup key={cat} label={t(`categories.${cat}`)}>
                    {ids.map((id) => (
                      <option key={id} value={id}>
                        {t(`shapes.${id}`)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
          )}
        </>
      )}

      <Field label={ti("color")}>
        <Colors value={shape.color} auto={def.color} onChange={(color) => onChange({ color })} autoLabel={ti("auto")} />
      </Field>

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
      <Field label={ti("color")}>
        <Colors value={edge.color} auto={DEFAULT_EDGE_COLOR} onChange={(color) => onChange({ color })} autoLabel={ti("auto")} />
      </Field>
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
  onAddChild,
  onAddSibling,
  onToggleCollapse,
  onDelete,
}: {
  node: MindNode;
  /** Color the topic currently shows (inherited from its branch unless overridden). */
  color: string;
  onText: (text: string) => void;
  onIcon: (icon: string | undefined) => void;
  onColor: (color: string | undefined) => void;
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
      <Field label={te("icon")}>
        <div className="grid grid-cols-9 gap-0.5">
          {MIND_ICONS.map((name) => (
            <button
              key={name}
              type="button"
              title={name}
              onClick={() => onIcon(node.icon === name ? undefined : name)}
              className={`flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                node.icon === name ? "bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300" : ""
              }`}
            >
              <TechIcon name={name} className="h-4 w-4" />
            </button>
          ))}
        </div>
        {node.icon && (
          <button type="button" className="mt-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200" onClick={() => onIcon(undefined)}>
            {te("noIcon")}
          </button>
        )}
      </Field>
      <Field label={ti("color")}>
        <Colors value={node.color} auto={color} onChange={onColor} autoLabel={ti("auto")} palette={isRoot ? ["#1e293b", ...BRANCH_COLORS] : BRANCH_COLORS} />
      </Field>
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
