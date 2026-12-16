import Anthropic from "@anthropic-ai/sdk";
import { CATEGORIES, DIAGRAM_COLORS, MIND_ICONS, shapeDef } from "../diagram/catalog";
import type { MindMap } from "../types";
import { applyOp, OpError, type AIOp, type AIPatch } from "./ops";
import type { AIEvent, AIRequest, Box } from "./protocol";

const MODEL = "claude-sonnet-5-5";
const MAX_TURNS = 8;

const LANGUAGES: Record<string, string> = { pt: "Portuguese (Brazil)", en: "English", de: "German", fr: "French", it: "Italian" };

const SHAPE_TYPES = Object.entries(CATEGORIES).flatMap(([, items]) => Object.keys(items)).filter((t) => t !== "mindmap");

const CATALOG = Object.entries(CATEGORIES)
  .filter(([cat]) => cat !== "mind")
  .map(([cat, items]) => `- ${cat}: ${Object.keys(items).join(", ")}`)
  .join("\n");

const SYSTEM = `You are the AI assistant inside Sinapsi, a visual board editor. A board holds mind map trees and technical diagram elements on one infinite canvas, and the person asks you, in plain language, to create or change what is on it. You make every change through the tools; the person sees each change appear as a preview and then accepts or discards the whole set.

## What a board contains

**Mind map topics.** Each tree has a root topic (no parent) and child topics. Trees are laid out automatically around their root, branches to the left and right, so you never position non-root topics; you only choose the parent, the text and, optionally, a color and an icon. A root's position is the center of the root topic, and new trees need one. Topic color is inherited by the whole branch, so set it on first-level topics when you want branch colors.

**Diagram shapes**, positioned by their top-left corner (x, y), in pixels, with y growing downwards:
- components (most types): cards of about 128×104 that show an icon, the label and an optional detail line (technology, version, size…);
- zones (types in the zones category): frames with an explicit w and h that group what lies inside them; put elements fully inside a zone's box, leaving ~40px padding and ~32px at the top for its header;
- note: a sticky note (~208×100) whose label is its text, good for comments and explanations;
- code: a code block (~340×140) whose label is the file name and detail is the code;
- text: free text (~160×40).

Topic texts, shape labels (except a code block's file name and code) and connection labels are rich text in a small Markdown subset: **bold**, _italic_, ~~strike~~, \`code\`, [label](https://url), and lines starting with "- " (bullets) or "1. " (numbered), indented two spaces per level. Use it only when it helps; plain text stays plain.

**Connections** link any two elements (shapes or topics), with an optional label, a routing (curved, straight, orthogonal), a line style (solid, dashed, dotted), arrows (none, end, both), animated dashes for flows, and a color.

Shape types, by category:
${CATALOG}

Colors: use #rrggbb. The palette the editor offers is ${DIAGRAM_COLORS.join(", ")}; most shape types already have a good default color, so set one only when it means something.
Topic icons: ${MIND_ICONS.join(", ")}.

## How the board is given to you

Each request includes a snapshot of the board. Existing elements have short ids: t… for topics, s… for shapes, e… for connections. Boxes are given as x,y wxh. For each tree you also get the box it currently occupies. When you create an element you choose its ref (for example n1, n2…), which you can use right away, in the same batch of calls, to connect it, nest topics under it or update it.

Sometimes the person pins part of the board as the context of the request. The snapshot then says so and describes only that part (plus the selection and what connects to it); the rest of the board appears only as occupied areas. Treat the pinned part as the starting point and the reference: build on it, edit it or use it as the model for what you create, place new elements next to it and clear of the occupied areas, and only refer to elements that have an id in the snapshot.

## Doing the work

- Make all the changes of a step in parallel tool calls in a single response, rather than one call per response.
- Lay diagrams out cleanly: align elements on a grid of 12, leave at least 60px between components, arrange flows left to right or top to bottom, and keep new elements clear of what is already on the board (use the tree and shape boxes) unless the person asks otherwise. When the board is empty, build around the visible area.
- Labels are short (a name, not a sentence); put the technology or details in the detail line.
- When the person refers to "this", "these" or "the selection", they mean the selected elements.
- Write labels and topics in the language the person writes in, or the language of the board if they ask in another one.
- If a tool returns an error, fix the call and go on.
- When asked to review or critique, place notes next to the elements concerned (connected to them with a dashed connection when that helps) instead of only describing the problems.
- Converting between kinds (for example a mind map into a diagram) means creating the new elements and then deleting the old ones, unless the person asks to keep them.

When you are done, reply with one or two short sentences saying what you changed, or what you found, in {LANGUAGE}. Don't list every element.`;

// ---- Tools ----

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const EDGE_PROPS = {
  routing: { type: "string", enum: ["curved", "straight", "orthogonal"] },
  style: { type: "string", enum: ["solid", "dashed", "dotted"] },
  arrow: { type: "string", enum: ["none", "end", "both"], description: "Default: end." },
  animated: { type: "boolean", description: "Animated dashes showing the direction of the flow." },
};

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "add_topic",
    description: "Adds a mind map topic: a child of an existing topic, or the root of a new tree (parent null, with x and y).",
    input_schema: {
      type: "object",
      properties: {
        ref: str("Id you choose for the new topic, unique on the board (e.g. n1)."),
        parent: { type: ["string", "null"], description: "Id or ref of the parent topic; null starts a new tree." },
        text: str("Topic text."),
        x: num("New trees only: center of the root topic."),
        y: num("New trees only: center of the root topic."),
        color: str("Optional #rrggbb color (inherited by the branch)."),
        icon: { type: "string", enum: MIND_ICONS, description: "Optional icon." },
      },
      required: ["ref", "parent", "text"],
      additionalProperties: false,
    },
  },
  {
    name: "add_shape",
    description: "Adds a diagram element: a component, a zone, a note, a code block or free text.",
    input_schema: {
      type: "object",
      properties: {
        ref: str("Id you choose for the new shape, unique on the board (e.g. n1)."),
        type: { type: "string", enum: SHAPE_TYPES },
        label: str("Name of the element; the text of a note or of free text; the file name of a code block."),
        detail: str("Optional secondary line (technology, version, CIDR…), or the code of a code block."),
        x: num("Left edge."),
        y: num("Top edge."),
        w: num("Zones only: width."),
        h: num("Zones only: height."),
        color: str("Optional #rrggbb color; leave out to use the type's color."),
      },
      required: ["ref", "type", "label", "x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "connect",
    description: "Connects two elements (shapes and/or topics) with a line.",
    input_schema: {
      type: "object",
      properties: {
        from: str("Id or ref of the source element."),
        to: str("Id or ref of the target element."),
        label: str("Optional label on the line."),
        ...EDGE_PROPS,
        color: str("Optional #rrggbb color."),
      },
      required: ["from", "to"],
      additionalProperties: false,
    },
  },
  {
    name: "update",
    description:
      "Changes an existing topic, shape or connection. Only the given fields change. For a topic, `parent` moves it (with its subtree) under another topic, and x/y move a root (and its tree). color or icon null removes it.",
    input_schema: {
      type: "object",
      properties: {
        id: str("Id or ref of the element."),
        text: str("New text or label."),
        detail: str("Shapes: new detail line or code."),
        type: { type: "string", enum: SHAPE_TYPES, description: "Shapes: new type." },
        color: { type: ["string", "null"], description: "#rrggbb, or null for the default." },
        icon: { type: ["string", "null"], enum: [...MIND_ICONS, null], description: "Topics: icon, or null to remove." },
        x: num("Shapes: left edge. Roots: center."),
        y: num("Shapes: top edge. Roots: center."),
        w: num("Zones: width."),
        h: num("Zones: height."),
        parent: str("Topics: id or ref of the new parent topic."),
        ...EDGE_PROPS,
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "delete",
    description: "Deletes elements. Deleting a topic deletes its subtree; connections touching deleted elements go too.",
    input_schema: {
      type: "object",
      properties: { ids: { type: "array", items: { type: "string" }, description: "Ids or refs." } },
      required: ["ids"],
      additionalProperties: false,
    },
  },
  {
    name: "rename_board",
    description: "Renames the board.",
    input_schema: {
      type: "object",
      properties: { title: { type: "string" } },
      required: ["title"],
      additionalProperties: false,
    },
  },
];

// ---- Board snapshot with short ids ----

class Ids {
  private toReal = new Map<string, string>();
  private toShort = new Map<string, string>();
  private counters: Record<string, number> = {};

  alias(real: string, prefix: "t" | "s" | "e") {
    const existing = this.toShort.get(real);
    if (existing) return existing;
    this.counters[prefix] = (this.counters[prefix] ?? 0) + 1;
    const short = `${prefix}${this.counters[prefix]}`;
    this.toReal.set(short, real);
    this.toShort.set(real, short);
    return short;
  }

  has(ref: string) {
    return this.toReal.has(ref);
  }

  short(real: string) {
    return this.toShort.get(real) ?? real;
  }

  real(ref: unknown): string {
    if (typeof ref !== "string" || !ref) throw new OpError("missing id");
    const real = this.toReal.get(ref.trim());
    if (!real) throw new OpError(`unknown id "${ref}"`);
    return real;
  }

  /** Registers a ref chosen by Claude for a new element. */
  create(ref: unknown): string {
    if (typeof ref !== "string" || !/^[\w-]{1,40}$/.test(ref)) throw new OpError("ref must be a short id like n1");
    if (this.toReal.has(ref)) throw new OpError(`ref "${ref}" is already used`);
    const real = crypto.randomUUID();
    this.toReal.set(ref, real);
    this.toShort.set(real, ref);
    return real;
  }

  forget(ref: string) {
    const real = this.toReal.get(ref);
    this.toReal.delete(ref);
    if (real) this.toShort.delete(real);
  }
}

const round = (n: number) => Math.round(n);
const fmtBox = (b: Box) => `${round(b.x)},${round(b.y)} ${round(b.w)}x${round(b.h)}`;
const quote = (s: string, max = 200) => JSON.stringify(s.length > max ? `${s.slice(0, max)}…` : s);

function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const btm = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: btm - y };
}

const inBox = (b: Box, z: Box) => b.x >= z.x && b.y >= z.y && b.x + b.w <= z.x + z.w && b.y + b.h <= z.y + z.h;

/**
 * What the AI sees when the person pinned a context: the pinned elements, with a topic's subtree and
 * a zone's contents, and the selected elements themselves. Null when nothing (still on the board)
 * is pinned.
 */
function scopeOf(req: AIRequest): Set<string> | null {
  const { map, boxes } = req;
  const shapes = map.shapes ?? {};
  const pinned = req.context.filter((id) => map.nodes[id] || shapes[id]);
  if (!pinned.length) return null;
  const scope = new Set<string>();
  const addTopic = (id: string) => {
    const n = map.nodes[id];
    if (!n) return;
    scope.add(id);
    for (const c of n.children) addTopic(c);
  };
  /** `deep`: with a topic's subtree and a zone's contents. */
  const add = (id: string, deep: boolean) => {
    if (map.nodes[id]) {
      if (deep) addTopic(id);
      else scope.add(id);
    } else if (shapes[id]) {
      scope.add(id);
      const zone = boxes[id];
      if (deep && shapeDef(shapes[id].type).kind === "zone" && zone) {
        for (const s of Object.values(shapes)) if (s.id !== id && boxes[s.id] && inBox(boxes[s.id], zone)) scope.add(s.id);
      }
    } else if (map.edges?.[id]) {
      add(map.edges[id].source, false);
      add(map.edges[id].target, false);
    }
  };
  for (const id of pinned) add(id, true);
  for (const id of req.selection) add(id, false);
  return scope;
}

function describeBoard(req: AIRequest, ids: Ids): string {
  const { map, boxes } = req;
  const scope = scopeOf(req);
  const shown = (id: string) => !scope || scope.has(id);
  const lines: string[] = [`Board title: ${quote(map.title || map.nodes[map.rootId]?.text || "(untitled)")}`];
  if (scope) {
    lines.push(
      "",
      "The person pinned part of the board as the context of this request: only that part (with a topic's subtree, a zone's contents and the selection) is described below, and the rest only as occupied areas.",
    );
  }

  // Aliases first, so connections can refer to anything.
  const allRoots = Object.values(map.nodes).filter((n) => !n.parentId);
  const walk = (id: string, depth: number, out: string[], members: Box[]) => {
    const n = map.nodes[id];
    if (!n) return;
    const short = ids.alias(id, "t");
    if (boxes[id]) members.push(boxes[id]);
    const extras = [n.color && `color=${n.color}`, n.icon && `icon=${n.icon}`, n.collapsed && "collapsed"].filter(Boolean).join(" ");
    const pos = !n.parentId ? ` center=${round(n.offset?.x ?? 0)},${round(n.offset?.y ?? 0)}` : "";
    out.push(`${"  ".repeat(depth + 1)}${short} ${quote(n.text)}${pos}${extras ? ` ${extras}` : ""}`);
    for (const c of n.children) if (shown(c)) walk(c, depth + 1, out, members);
  };
  /** Box occupied by a whole tree. */
  const treeArea = (rootId: string) => {
    const members: Box[] = [];
    const visit = (id: string) => {
      const n = map.nodes[id];
      if (!n) return;
      if (boxes[id]) members.push(boxes[id]);
      n.children.forEach(visit);
    };
    visit(rootId);
    return union(members);
  };
  const rootOf = (id: string) => {
    let n = map.nodes[id];
    while (n?.parentId && map.nodes[n.parentId]) n = map.nodes[n.parentId];
    return n?.id ?? id;
  };
  /** Ancestors of a topic, from its root, as text. */
  const pathOf = (id: string) => {
    const path: string[] = [];
    for (let n = map.nodes[map.nodes[id]?.parentId ?? ""]; n; n = map.nodes[n.parentId ?? ""]) path.unshift(quote(n.text, 60));
    return path.join(" > ");
  };

  if (!scope) {
    if (allRoots.length) {
      lines.push("", "Mind map trees:");
      for (const r of allRoots) {
        const out: string[] = [];
        const members: Box[] = [];
        walk(r.id, 0, out, members);
        const area = union(members);
        lines.push(`- tree${area ? ` occupying ${fmtBox(area)}` : ""}:`, ...out);
      }
    }
  } else {
    // Each pinned branch: the topics above it as a path, then its subtree.
    const branches = Object.values(map.nodes).filter((n) => scope.has(n.id) && !(n.parentId && scope.has(n.parentId)));
    if (branches.length) {
      lines.push("", "Mind map branches in the context:");
      for (const b of branches) {
        const out: string[] = [];
        walk(b.id, 0, out, []);
        const area = treeArea(rootOf(b.id));
        const path = pathOf(b.id);
        lines.push(`- ${path ? `under ${path}, ` : ""}in a tree occupying ${area ? fmtBox(area) : "?"}:`, ...out);
      }
    }
  }

  const allShapes = Object.values(map.shapes ?? {});
  const shapes = allShapes.filter((s) => shown(s.id));
  for (const s of shapes) ids.alias(s.id, "s");
  const zones = allShapes.filter((s) => shapeDef(s.type).kind === "zone");
  const boxOf = (id: string) => boxes[id] ?? (map.shapes?.[id] ? { x: map.shapes[id].x, y: map.shapes[id].y, w: map.shapes[id].w ?? 128, h: map.shapes[id].h ?? 104 } : null);
  if (shapes.length) {
    lines.push("", scope ? "Shapes in the context:" : "Shapes:");
    for (const s of shapes) {
      const b = boxOf(s.id)!;
      const inside = zones.find((z) => z.id !== s.id && boxes[z.id] && inBox(b, boxes[z.id]));
      const parts = [
        ids.short(s.id),
        s.type,
        quote(s.label),
        s.detail && `detail=${quote(s.detail, shapeDef(s.type).kind === "code" ? 600 : 200)}`,
        `box=${fmtBox(b)}`,
        s.color && `color=${s.color}`,
        inside && (ids.has(ids.short(inside.id)) ? `in=${ids.short(inside.id)}` : `in zone ${quote(inside.label, 60)}`),
      ];
      lines.push(`- ${parts.filter(Boolean).join(" ")}`);
    }
  }

  // With a context, connections touching it are kept; their far end is described briefly.
  const edges = Object.values(map.edges ?? {}).filter((e) => shown(e.source) || shown(e.target));
  const outside: string[] = [];
  const aliasOutside = (id: string) => {
    if (shown(id) || ids.has(ids.short(id))) return;
    if (map.nodes[id]) {
      outside.push(`- ${ids.alias(id, "t")} topic ${quote(map.nodes[id].text, 80)}${boxes[id] ? ` box=${fmtBox(boxes[id])}` : ""}`);
    } else if (map.shapes?.[id]) {
      const s = map.shapes[id];
      outside.push(`- ${ids.alias(id, "s")} ${s.type} ${quote(s.label, 80)} box=${fmtBox(boxOf(id)!)}`);
    }
  };
  for (const e of edges) {
    aliasOutside(e.source);
    aliasOutside(e.target);
  }
  if (outside.length) lines.push("", "Connected elements outside the context:", ...outside);
  if (edges.length) {
    lines.push("", "Connections:");
    for (const e of edges) {
      const parts = [
        ids.alias(e.id, "e"),
        `${ids.short(e.source)} -> ${ids.short(e.target)}`,
        e.label && `label=${quote(e.label)}`,
        e.routing && `routing=${e.routing}`,
        e.style && `style=${e.style}`,
        e.arrow && `arrow=${e.arrow}`,
        e.animated && "animated",
        e.color && `color=${e.color}`,
      ];
      lines.push(`- ${parts.filter(Boolean).join(" ")}`);
    }
  }

  if (scope) {
    // Everything else, only as areas to keep clear.
    const areas: Box[] = [];
    const described = (id: string) => scope.has(id) || ids.has(ids.short(id));
    let hidden = 0;
    for (const r of allRoots) {
      const members = Object.keys(map.nodes).filter((id) => rootOf(id) === r.id);
      const hiddenHere = members.filter((id) => !described(id)).length;
      hidden += hiddenHere;
      if (hiddenHere && !members.some((id) => scope.has(id))) {
        const area = treeArea(r.id);
        if (area) areas.push(area);
      }
    }
    for (const s of allShapes) {
      if (described(s.id)) continue;
      hidden++;
      areas.push(boxOf(s.id)!);
    }
    if (hidden) {
      const MAX_AREAS = 80;
      lines.push(
        "",
        `Outside the context: ${hidden} more elements${
          areas.length
            ? `. Other areas they occupy (keep new elements clear of them): ${areas.slice(0, MAX_AREAS).map(fmtBox).join("; ")}${areas.length > MAX_AREAS ? `; and ${areas.length - MAX_AREAS} more` : ""}`
            : ", inside the tree areas above"
        }.`,
      );
    }
  }

  if (!allRoots.length && !allShapes.length) lines.push("", "The board is empty.");
  lines.push("", `Visible area: ${fmtBox(req.view)}`);
  const selected = req.selection.filter((id) => ids.has(ids.short(id))).map((id) => ids.short(id));
  lines.push(selected.length ? `Selected: ${selected.join(", ")}` : "Nothing is selected.");
  return lines.join("\n");
}

// ---- Tool input -> board change ----

const optStr = (v: unknown, name: string) => {
  if (v === undefined) return undefined;
  if (typeof v !== "string") throw new OpError(`${name} must be a string`);
  return v;
};
const optNum = (v: unknown, name: string) => {
  if (v === undefined) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new OpError(`${name} must be a number`);
  return v;
};

function toOp(name: string, input: Record<string, unknown>, ids: Ids, map: MindMap): AIOp {
  switch (name) {
    case "add_topic": {
      const parentId = input.parent == null ? null : ids.real(input.parent);
      const text = optStr(input.text, "text") ?? "";
      const op: AIOp = {
        op: "add_topic",
        id: "",
        parentId,
        text,
        color: optStr(input.color, "color"),
        icon: optStr(input.icon, "icon"),
      };
      if (parentId === null) op.at = { x: optNum(input.x, "x") ?? 0, y: optNum(input.y, "y") ?? 0 };
      op.id = ids.create(input.ref);
      return op;
    }
    case "add_shape": {
      const type = optStr(input.type, "type") ?? "";
      const zone = shapeDef(type).kind === "zone";
      const shape = {
        id: "",
        type,
        label: optStr(input.label, "label") ?? "",
        detail: optStr(input.detail, "detail") || undefined,
        x: optNum(input.x, "x") ?? 0,
        y: optNum(input.y, "y") ?? 0,
        w: zone ? (optNum(input.w, "w") ?? 480) : undefined,
        h: zone ? (optNum(input.h, "h") ?? 320) : undefined,
        color: optStr(input.color, "color"),
      };
      shape.id = ids.create(input.ref);
      return { op: "add_shape", shape };
    }
    case "connect":
      return {
        op: "connect",
        edge: {
          source: ids.real(input.from),
          target: ids.real(input.to),
          label: optStr(input.label, "label") || undefined,
          routing: optStr(input.routing, "routing") as AIPatch["routing"],
          style: optStr(input.style, "style") as AIPatch["style"],
          arrow: optStr(input.arrow, "arrow") as AIPatch["arrow"],
          animated: input.animated === true || undefined,
          color: optStr(input.color, "color"),
          id: crypto.randomUUID(),
        },
      };
    case "update": {
      const id = ids.real(input.id);
      const patch: AIPatch = {};
      const text = optStr(input.text, "text");
      if (text !== undefined) {
        if (map.nodes[id]) patch.text = text;
        else patch.label = text;
      }
      patch.detail = optStr(input.detail, "detail");
      patch.type = optStr(input.type, "type");
      if (input.color !== undefined) patch.color = input.color === null ? null : optStr(input.color, "color");
      if (input.icon !== undefined) patch.icon = input.icon === null ? null : optStr(input.icon, "icon");
      for (const k of ["x", "y", "w", "h"] as const) patch[k] = optNum(input[k], k);
      if (input.parent !== undefined) patch.parentId = ids.real(input.parent);
      patch.routing = optStr(input.routing, "routing") as AIPatch["routing"];
      patch.style = optStr(input.style, "style") as AIPatch["style"];
      patch.arrow = optStr(input.arrow, "arrow") as AIPatch["arrow"];
      if (input.animated !== undefined) patch.animated = input.animated === true;
      for (const k of Object.keys(patch) as (keyof AIPatch)[]) if (patch[k] === undefined) delete patch[k];
      return { op: "update", id, patch };
    }
    case "delete": {
      if (!Array.isArray(input.ids) || !input.ids.length) throw new OpError("ids must be a non-empty array");
      return { op: "delete", ids: input.ids.map((r) => ids.real(r)) };
    }
    case "rename_board":
      return { op: "rename_board", title: optStr(input.title, "title") ?? "" };
    default:
      throw new OpError(`unknown tool ${name}`);
  }
}

// ---- The loop ----

/**
 * Runs Claude on the request, applying each tool call to a server copy of the board (so errors go
 * back to Claude) and emitting the accepted changes as they happen.
 */
export async function runBoardAgent(req: AIRequest, emit: (e: AIEvent) => void, signal: AbortSignal) {
  const client = new Anthropic();
  const ids = new Ids();
  let board = req.map;

  const content: Anthropic.Beta.BetaContentBlockParam[] = req.images.map((img) => ({
    type: "image",
    source: { type: "base64", media_type: img.mediaType, data: img.data },
  }));
  content.push({ type: "text", text: `<board>\n${describeBoard(req, ids)}\n</board>\n\n${req.prompt}` });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content }];
  const system = SYSTEM.replace("{LANGUAGE}", LANGUAGES[req.locale] ?? "the person's language");

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const results = new Map<string, Anthropic.Beta.BetaToolResultBlockParam>();

    const stream = client.beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools: TOOLS,
        messages,
      },
      { signal },
    );

    // Apply each tool call as soon as its block is complete, so the preview fills in live.
    stream.on("contentBlock", (block) => {
      if (block.type !== "tool_use") return;
      const input = (block.input ?? {}) as Record<string, unknown>;
      const ref = typeof input.ref === "string" ? input.ref : null;
      const refWasFree = ref !== null && !ids.has(ref);
      try {
        const op = toOp(block.name, input, ids, board);
        board = applyOp(board, op).map;
        emit({ type: "op", op });
        results.set(block.id, {
          type: "tool_result",
          tool_use_id: block.id,
          content: op.op === "connect" ? `ok, connection ${ids.alias(op.edge.id, "e")}` : "ok",
        });
      } catch (err) {
        // A ref taken by a change that failed stays free for the retry.
        if (ref && refWasFree) ids.forget(ref);
        const message = err instanceof OpError ? err.message : "internal error";
        results.set(block.id, { type: "tool_result", tool_use_id: block.id, content: message, is_error: true });
      }
    });

    const response = await stream.finalMessage();
    messages.push({ role: "assistant", content: response.content });

    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    if (response.stop_reason === "refusal") {
      emit({ type: "error", message: "refusal" });
      return;
    }
    if (response.stop_reason === "max_tokens") {
      emit({ type: "error", message: "max_tokens" });
      return;
    }
    if (response.stop_reason !== "tool_use") {
      if (text) emit({ type: "message", text });
      emit({ type: "done" });
      return;
    }

    const toolResults = response.content
      .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use")
      .map(
        (b) =>
          results.get(b.id) ?? { type: "tool_result" as const, tool_use_id: b.id, content: "not applied", is_error: true },
      );
    messages.push({ role: "user", content: toolResults });
  }
  emit({ type: "message", text: "" });
  emit({ type: "done" });
}
