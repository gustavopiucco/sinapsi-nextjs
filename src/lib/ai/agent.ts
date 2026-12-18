import Anthropic from "@anthropic-ai/sdk";
import { ICON_NAMES, isIcon } from "../../components/icons";
import { DIAGRAM_COLORS, ELEMENT_TYPES } from "../diagram/catalog";
import { computeLayout, type LayoutBox } from "../layout";
import { isZone, type Size } from "../nodes";
import { isTopic, TOPIC, type BoardNode, type MindMap } from "../types";
import { applyOp, OpError, type AIOp, type AIPatch } from "./ops";
import type { AIEvent, AIRequest, Box } from "./protocol";

const MODEL = "claude-sonnet-5-5";
const MAX_TURNS = 8;

const LANGUAGES: Record<string, string> = { pt: "Portuguese (Brazil)", en: "English", de: "German", fr: "French", it: "Italian" };


const SYSTEM = `You are the AI assistant inside Sinapsi, a visual board editor. A board holds mind map trees and technical diagram elements on one infinite canvas, and the person asks you, in plain language, to create or change what is on it. You make every change through the tools; the person sees each change appear as a preview and then accepts or discards the whole set.

## What a board contains

**Everything is an element**, of one type: \`topic\` (a mind map topic) or a diagram type. Any element can be the parent of others, whatever their types (only zones are never children). An element without a parent is a **root**, placed freely on the board; its descendants are laid out automatically around it as a mind map tree, branches to the left and right, so you never position children: you only choose their parent. So a mind map can grow out of a component, and a topic can have notes, code blocks or components as children (for longer texts, details or a small diagram of that branch).

A topic root's x,y is the center of the topic; any other root's x,y is its top-left corner, in pixels, with y growing downwards. A topic's color is inherited by its whole branch, so set it on first-level topics when you want branch colors; another element's color is only its own look. By default a root topic and its direct children are boxes filled with that color with white text, and deeper topics are outlined with it; each topic can also have a look of its own, never inherited: fill (solid or outline), bg (background), ink (text color) and border (outline color). Leave these out unless asked for a particular look.

Types:
- topic: a mind map topic, sized by its text, with an optional icon;
- component: a card (128 wide and about 104 tall by default) that shows an icon, the label and an optional detail line (technology, version, size…). Every kind of thing (a server, a database, a user, a budget, a shader…) is a component: you choose the icon and the color that fit it. A component can also have a background color (bg), an icon tile color (iconBg) and its own size (w = width, h = minimum height), when the look matters;
- zone: a frame with an explicit w and h that groups what lies inside it (a cloud, a VPC, a subnet, a cluster, a department…), with an icon and a color in its header; put elements fully inside a zone's box, leaving ~40px padding and ~32px at the top for its header;
- note: a sticky note (~208×100) whose label is its text, good for comments, explanations and longer texts;
- code: a code block (~340×140) whose label is the file name and detail is the code;
- text: free text (~160×40).
Any element or topic can also have its own size (w = width, h = minimum height; a zone's w and h are its exact size); without one it takes its type's default size and grows with its content.

Topic texts, element labels and detail lines (except a code block's file name and code) and connection labels are rich text in a small Markdown subset: **bold**, _italic_, ~~strike~~, \`code\`, [label](https://url), and lines starting with "- " (bullets) or "1. " (numbered), indented two spaces per level. Use it only when it helps; plain text stays plain.

**Connections** link any two elements, with an optional label, a routing (curved, straight, orthogonal), a line style (solid, dashed, dotted), arrows (none, end, both), animated dashes for flows, and a color. A parent and its children are already linked by the tree: connections are for other relations.

Colors: use #rrggbb. The palette the editor offers is ${DIAGRAM_COLORS.join(", ")}. Give each component and zone an icon and a color that suit it, using the same color for things of the same kind; leave bg and iconBg out unless asked for a particular look.
Icons (for components, zones and topics): ${ICON_NAMES.join(", ")}. An icon can also be a single emoji (for example 🚀), when it fits better than a drawn icon or the person asks for emojis.

## How the board is given to you

Each request includes a snapshot of the board. Existing elements have short ids: t… for topics, s… for other elements, e… for connections. Elements are listed as trees, children indented under their parent. Boxes are given as x,y wxh. For each tree you also get the box it currently occupies. When you create an element you choose its ref (for example n1, n2…), which you can use right away, in the same batch of calls, to connect it, nest topics under it or update it.

Sometimes the person pins part of the board as the context of the request. The snapshot then says so and describes only that part (plus the selection and what connects to it); the rest of the board appears only as occupied areas. Treat the pinned part as the starting point and the reference: build on it, edit it or use it as the model for what you create, place new elements next to it and clear of the occupied areas, and only refer to elements that have an id in the snapshot.

## Doing the work

- Make all the changes of a step in parallel tool calls in a single response, rather than one call per response.
- Lay diagrams out cleanly: align elements on a grid of 12, leave at least 60px between components, arrange flows left to right or top to bottom, and keep new elements clear of what is already on the board (use the tree and element boxes) unless the person asks otherwise. When the board is empty, build around the visible area.
- Labels are short (a name, not a sentence); put the technology or details in the detail line.
- When the person refers to "this", "these" or "the selection", they mean the selected elements.
- Write labels and topics in the language the person writes in, or the language of the board if they ask in another one.
- If a tool returns an error, fix the call and go on.
- Creating or updating an element returns its estimated box (x,y wxh) after the change and, for an element in a tree, the box its whole tree now occupies. Boxes are estimates (the real size depends on the rendered text), and a later call in the same batch can still shift a tree's children. Use them to place what you create next clear of what is already there. When a change makes an element overlap another one it didn't overlap before, the result ends with a warning listing them: fix it in your next step (move the root, or change the parent, side or index), unless the overlap is intended (for example, an element placed fully inside a zone, which is never reported).
- The snapshot gives the box that all the content of the board spans. "To the right of", "below" or "next to" the board, or a part of it, means outside that box (or that part's box), leaving at least 80px.
- When asked to review or critique, place notes next to the elements concerned (connected to them with a dashed connection when that helps) instead of only describing the problems.
- **Change what is there instead of rebuilding it.** When the person asks to reorganize, rearrange, tidy, fix, improve, extend or convert what is on the board, keep the existing elements, with their ids, children and connections, and change them in place: edit their text, update their type, regroup them under another parent, move them to the other side or to another place among their siblings, and move the roots. Delete only what the request removes or what is truly redundant, and add only what is missing. Recreate elements only when the person asks for something new or explicitly asks to start over.
- To change what an element is (a topic into a note or a component, a component into a topic…), update its type: it keeps its id, text, children and connections. Turning a mind map into a laid-out diagram means retyping its elements and making the ones that need a place of their own free roots (parent null with x,y), not recreating them.
- To hang an element under another one, give it a parent (add_shape's parent, or update's parent); update with parent null and x,y makes it a free root again. In a tree you never position elements: you choose their parent, the side of a root they hang on (side, for its direct children) and their order among their siblings (index).
- To move roots, use update's x,y for one, or move to shift several at once by the same amount (moving a zone doesn't move what lies inside it: include those roots too).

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
    description: "Adds a mind map topic: a child of any existing element, or the root of a new tree (parent null, with x and y).",
    input_schema: {
      type: "object",
      properties: {
        ref: str("Id you choose for the new topic, unique on the board (e.g. n1)."),
        parent: { type: ["string", "null"], description: "Id or ref of the parent element (a topic or any other element); null starts a new tree." },
        text: str("Topic text."),
        x: num("New trees only: center of the root topic."),
        y: num("New trees only: center of the root topic."),
        color: str("Optional #rrggbb color (inherited by the branch)."),
        icon: str("Optional icon name, from the list of icons, or a single emoji."),
        fill: { type: "string", enum: ["solid", "outline"], description: "Optional: a box filled with the color, or only outlined (default: by depth)." },
        bg: str("Optional #rrggbb background of this topic only."),
        ink: str("Optional #rrggbb text color of this topic only."),
        border: str("Optional #rrggbb outline color of this topic only."),
      },
      required: ["ref", "parent", "text"],
      additionalProperties: false,
    },
  },
  {
    name: "add_shape",
    description:
      "Adds a diagram element: a component, a zone, a note, a code block or free text. Placed freely at x,y, or, with a parent, as a child of any element (laid out in its tree; zones can't be children).",
    input_schema: {
      type: "object",
      properties: {
        ref: str("Id you choose for the new element, unique on the board (e.g. n1)."),
        type: { type: "string", enum: ELEMENT_TYPES },
        label: str("Name of the element; the text of a note or of free text; the file name of a code block."),
        icon: str("Components and zones: icon name, from the list of icons, or a single emoji."),
        detail: str("Optional secondary line (technology, version, CIDR…), or the code of a code block."),
        parent: str("Optional id or ref of the parent element: the new element goes in its tree, and x/y are not used."),
        x: num("Free elements: left edge."),
        y: num("Free elements: top edge."),
        w: num("Zones: width. Other elements: optional width (default: the type's)."),
        h: num("Zones: height. Other elements: optional minimum height."),
        color: str("#rrggbb: a component's icon, a zone's frame, a note's paper, free text's ink."),
        bg: str("Components and zones: optional #rrggbb background."),
        iconBg: str("Components: optional #rrggbb background of the icon tile (default: a light tint of color)."),
      },
      required: ["ref", "type", "label"],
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
      "Changes an existing element or connection. Only the given fields change. `type` turns an element into another type (topic included), keeping its text, children and connections. `parent` moves an element (with its subtree) under another element; parent null with x and y makes it a free root. x/y move a root (and its tree). `side` and `index` place an element in its tree. color, icon, bg, iconBg, fill, ink or border null resets it.",
    input_schema: {
      type: "object",
      properties: {
        id: str("Id or ref of the element."),
        text: str("New text or label."),
        detail: str("Diagram elements: new detail line or code."),
        type: { type: "string", enum: [TOPIC, ...ELEMENT_TYPES], description: "New type." },
        color: { type: ["string", "null"], description: "#rrggbb, or null for the default." },
        icon: { type: ["string", "null"], description: "Icon name from the list or a single emoji, or null for the default (none on a topic)." },
        bg: { type: ["string", "null"], description: "Components, zones and topics: #rrggbb background, or null for the default." },
        fill: { type: ["string", "null"], enum: ["solid", "outline", null], description: "Topics: a box filled with its color, or only outlined; null for the default of its depth." },
        ink: { type: ["string", "null"], description: "Topics: #rrggbb text color, or null for the default." },
        border: { type: ["string", "null"], description: "Topics: #rrggbb outline color, or null for the default." },
        iconBg: { type: ["string", "null"], description: "Components: #rrggbb icon tile background, or null for the default." },
        x: num("Roots: a topic's center, another element's left edge."),
        y: num("Roots: a topic's center, another element's top edge."),
        w: num("Zones: width. Other elements and topics: width."),
        h: num("Zones: height. Other elements and topics: minimum height."),
        parent: { type: ["string", "null"], description: "Id or ref of the new parent element, or null (with x and y) to make it a free root." },
        side: { type: "string", enum: ["left", "right"], description: "Direct children of a root: the side of the root it hangs on." },
        index: { type: "integer", description: "Elements with a parent: position among the siblings (on the same side, under a root), 0 = first." },
        ...EDGE_PROPS,
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "delete",
    description: "Deletes elements. Deleting an element deletes its subtree; connections touching deleted elements go too.",
    input_schema: {
      type: "object",
      properties: { ids: { type: "array", items: { type: "string" }, description: "Ids or refs." } },
      required: ["ids"],
      additionalProperties: false,
    },
  },
  {
    name: "move",
    description: "Shifts roots (each with its whole tree) by the same amount, to rearrange the board without recreating anything. Elements in a tree are placed by their parent, side and index instead.",
    input_schema: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "string" }, description: "Ids or refs of roots." },
        dx: num("Horizontal shift in pixels (positive = right)."),
        dy: num("Vertical shift in pixels (positive = down)."),
      },
      required: ["ids", "dx", "dy"],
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

/** Roots of the board: elements without a parent. */
const rootsOf = (map: MindMap) => Object.values(map.nodes).filter((n) => !n.parentId || !map.nodes[n.parentId]);

/**
 * What the AI sees when the person pinned a context: the pinned elements, with their subtrees and
 * a zone's contents, and the selected elements themselves. Null when nothing (still on the board)
 * is pinned.
 */
function scopeOf(req: AIRequest): Set<string> | null {
  const { map, boxes } = req;
  const pinned = req.context.filter((id) => map.nodes[id]);
  if (!pinned.length) return null;
  const scope = new Set<string>();
  const addTree = (id: string) => {
    const n = map.nodes[id];
    if (!n || scope.has(id)) return;
    scope.add(id);
    for (const c of n.children) addTree(c);
  };
  /** `deep`: with the element's subtree and, for a zone, the trees inside it. */
  const add = (id: string, deep: boolean) => {
    const n = map.nodes[id];
    if (n) {
      if (!deep) return void scope.add(id);
      addTree(id);
      const zone = boxes[id];
      if (isZone(n) && zone) for (const r of rootsOf(map)) if (r.id !== id && boxes[r.id] && inBox(boxes[r.id], zone)) addTree(r.id);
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
      "The person pinned part of the board as the context of this request: only that part (with an element's subtree, a zone's contents and the selection) is described below, and the rest only as occupied areas.",
    );
  }

  const roots = rootsOf(map);
  const alias = (n: BoardNode) => ids.alias(n.id, isTopic(n) ? "t" : "s");
  const zones = roots.filter((n) => isZone(n) && boxes[n.id]);
  /** The zone a root lies in, if any. */
  const zoneOf = (n: BoardNode) => {
    const b = boxes[n.id];
    return b ? zones.find((z) => z.id !== n.id && inBox(b, boxes[z.id])) : undefined;
  };
  const describe = (n: BoardNode) => {
    const root = !n.parentId || !map.nodes[n.parentId];
    const zone = root ? zoneOf(n) : undefined;
    const parts = [
      alias(n),
      n.type,
      quote(n.text),
      n.detail && `detail=${quote(n.detail, n.type === "code" ? 600 : 200)}`,
      root && (isTopic(n) ? `center=${round(n.x ?? 0)},${round(n.y ?? 0)}` : boxes[n.id] && `box=${fmtBox(boxes[n.id])}`),
      n.color && `color=${n.color}`,
      n.icon && `icon=${n.icon}`,
      n.bg && `bg=${n.bg}`,
      n.iconBg && `iconBg=${n.iconBg}`,
      n.fill && `fill=${n.fill}`,
      n.ink && `ink=${n.ink}`,
      n.border && `border=${n.border}`,
      !root && n.side && !map.nodes[n.parentId!]?.parentId && `side=${n.side}`,
      n.collapsed && "collapsed",
      zone && (ids.has(ids.short(zone.id)) ? `in=${ids.short(zone.id)}` : `in zone ${quote(zone.text, 60)}`),
    ];
    return parts.filter(Boolean).join(" ");
  };
  // Zones first, so the elements inside them can refer to them.
  for (const z of zones) if (shown(z.id)) alias(z);
  const walk = (id: string, depth: number, out: string[]) => {
    const n = map.nodes[id];
    if (!n) return;
    out.push(`${"  ".repeat(depth)}- ${describe(n)}`);
    for (const c of n.children) if (shown(c)) walk(c, depth + 1, out);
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
  /** Ancestors of an element, from its root, as text. */
  const pathOf = (id: string) => {
    const path: string[] = [];
    for (let n = map.nodes[map.nodes[id]?.parentId ?? ""]; n; n = map.nodes[n.parentId ?? ""]) path.unshift(quote(n.text, 60));
    return path.join(" > ");
  };

  // Each tree (or, with a context, each branch in it): its top, then its subtree indented.
  const tops = scope ? Object.values(map.nodes).filter((n) => scope.has(n.id) && !(n.parentId && scope.has(n.parentId))) : roots;
  if (tops.length) {
    lines.push("", scope ? "Elements in the context (children indented under their parent):" : "Elements (children indented under their parent):");
    // Zones first, then trees, then lone elements.
    const order = (n: BoardNode) => (isZone(n) ? 0 : n.children.length ? 1 : 2);
    for (const top of [...tops].sort((a, b) => order(a) - order(b))) {
      const out: string[] = [];
      walk(top.id, 0, out);
      const isRoot = !top.parentId || !map.nodes[top.parentId];
      if (!isRoot) {
        const area = treeArea(rootOf(top.id));
        lines.push(`under ${pathOf(top.id)}, in a tree occupying ${area ? fmtBox(area) : "?"}:`);
      } else if (top.children.length && !top.collapsed) {
        const area = treeArea(top.id);
        if (area) lines.push(`tree occupying ${fmtBox(area)}:`);
      }
      lines.push(...out);
    }
  }

  // With a context, connections touching it are kept; their far end is described briefly.
  const edges = Object.values(map.edges ?? {}).filter((e) => shown(e.source) || shown(e.target));
  const outside: string[] = [];
  const aliasOutside = (id: string) => {
    if (shown(id) || ids.has(ids.short(id))) return;
    const n = map.nodes[id];
    if (n) outside.push(`- ${alias(n)} ${n.type} ${quote(n.text, 80)}${boxes[id] ? ` box=${fmtBox(boxes[id])}` : ""}`);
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
    for (const r of roots) {
      const members = Object.keys(map.nodes).filter((id) => rootOf(id) === r.id);
      const hiddenHere = members.filter((id) => !described(id)).length;
      hidden += hiddenHere;
      if (hiddenHere && !members.some((id) => scope.has(id))) {
        const area = treeArea(r.id);
        if (area) areas.push(area);
      }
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

  if (!roots.length) lines.push("", "The board is empty.");
  const content = union(Object.keys(map.nodes).flatMap((id) => (boxes[id] ? [boxes[id]] : [])));
  if (content) lines.push("", `Board content spans: ${fmtBox(content)} (everything on the board lies inside this box)`);
  lines.push(`Visible area: ${fmtBox(req.view)}`);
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

const optIcon = (v: unknown) => {
  const icon = optStr(v, "icon");
  if (icon !== undefined && !isIcon(icon)) throw new OpError(`unknown icon "${icon}": use a name from the list of icons or a single emoji`);
  return icon;
};

function toOp(name: string, input: Record<string, unknown>, ids: Ids): AIOp {
  switch (name) {
    case "add_topic": {
      const parentId = input.parent == null ? null : ids.real(input.parent);
      const node: BoardNode = {
        id: "",
        type: TOPIC,
        text: optStr(input.text, "text") ?? "",
        parentId,
        children: [],
        color: optStr(input.color, "color"),
        icon: optIcon(input.icon),
        fill: optStr(input.fill, "fill") as BoardNode["fill"],
        bg: optStr(input.bg, "bg"),
        ink: optStr(input.ink, "ink"),
        border: optStr(input.border, "border"),
      };
      if (parentId === null) Object.assign(node, { x: optNum(input.x, "x") ?? 0, y: optNum(input.y, "y") ?? 0 });
      node.id = ids.create(input.ref);
      return { op: "add_node", node: clean(node) };
    }
    case "add_shape": {
      const parentId = input.parent == null ? null : ids.real(input.parent);
      const type = optStr(input.type, "type") ?? "";
      if (parentId === null && (input.x === undefined || input.y === undefined)) throw new OpError("x and y are required without a parent");
      const node: BoardNode = {
        id: "",
        type,
        text: optStr(input.label, "label") ?? "",
        detail: optStr(input.detail, "detail") || undefined,
        parentId,
        children: [],
        x: parentId ? undefined : optNum(input.x, "x"),
        y: parentId ? undefined : optNum(input.y, "y"),
        w: optNum(input.w, "w"),
        h: optNum(input.h, "h"),
        color: optStr(input.color, "color"),
        icon: optIcon(input.icon),
        bg: optStr(input.bg, "bg"),
        iconBg: optStr(input.iconBg, "iconBg"),
      };
      node.id = ids.create(input.ref);
      return { op: "add_node", node: clean(node) };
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
      patch.text = optStr(input.text, "text");
      patch.detail = optStr(input.detail, "detail");
      patch.type = optStr(input.type, "type");
      if (input.color !== undefined) patch.color = input.color === null ? null : optStr(input.color, "color");
      if (input.icon !== undefined) patch.icon = input.icon === null ? null : optIcon(input.icon);
      if (input.bg !== undefined) patch.bg = input.bg === null ? null : optStr(input.bg, "bg");
      if (input.iconBg !== undefined) patch.iconBg = input.iconBg === null ? null : optStr(input.iconBg, "iconBg");
      if (input.fill !== undefined) patch.fill = input.fill === null ? null : (optStr(input.fill, "fill") as AIPatch["fill"]);
      if (input.ink !== undefined) patch.ink = input.ink === null ? null : optStr(input.ink, "ink");
      if (input.border !== undefined) patch.border = input.border === null ? null : optStr(input.border, "border");
      for (const k of ["x", "y", "w", "h"] as const) patch[k] = optNum(input[k], k);
      if (input.parent !== undefined) patch.parentId = input.parent === null ? null : ids.real(input.parent);
      patch.side = optStr(input.side, "side") as AIPatch["side"];
      patch.index = optNum(input.index, "index");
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
    case "move": {
      if (!Array.isArray(input.ids) || !input.ids.length) throw new OpError("ids must be a non-empty array");
      return { op: "move", ids: input.ids.map((r) => ids.real(r)), dx: optNum(input.dx, "dx") ?? 0, dy: optNum(input.dy, "dy") ?? 0 };
    }
    case "rename_board":
      return { op: "rename_board", title: optStr(input.title, "title") ?? "" };
    default:
      throw new OpError(`unknown tool ${name}`);
  }
}

/** Drops undefined fields, so a node sent to the browser looks as it will be saved. */
function clean(node: BoardNode): BoardNode {
  const out = { ...node };
  for (const k of Object.keys(out) as (keyof BoardNode)[]) if (out[k] === undefined) delete out[k];
  return out;
}

// ---- Tool results ----

/** The root of the tree an element is in. */
function rootIdOf(board: MindMap, id: string): string {
  let root = id;
  for (let i = 0; board.nodes[root]?.parentId && board.nodes[board.nodes[root].parentId!] && i < 10000; i++) {
    root = board.nodes[root].parentId!;
  }
  return root;
}

/** The members of a root's tree that the layout placed (collapsed branches are left out). */
function treeMembers(board: MindMap, layout: Record<string, LayoutBox>, rootId: string): string[] {
  const members: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id) || !layout[id]) return;
    seen.add(id);
    members.push(id);
    for (const c of board.nodes[id]?.children ?? []) visit(c);
  };
  visit(rootId);
  return members;
}

const intersects = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Pairs "member|other" of a tree's elements overlapping elements outside the tree. Lying fully
 * inside a zone (or a zone fully inside another) is grouping, not overlapping.
 */
function overlaps(board: MindMap, layout: Record<string, LayoutBox>, members: string[]): Map<string, [string, string]> {
  const inTree = new Set(members);
  const out = new Map<string, [string, string]>();
  for (const id of members) {
    const a = layout[id];
    for (const [other, b] of Object.entries(layout)) {
      if (inTree.has(other) || !intersects(a, b)) continue;
      if ((isZone(board.nodes[id]) || isZone(board.nodes[other])) && (inBox(a, b) || inBox(b, a))) continue;
      out.set(`${id}|${other}`, [id, other]);
    }
  }
  return out;
}

const MAX_OVERLAPS = 6;

/**
 * What a created, updated or moved element tells the AI: its estimated box and, in a tree, the
 * tree's box, so it can place what comes next without the browser having measured anything yet;
 * plus a warning for each element its tree now overlaps that it didn't overlap before the change.
 */
function placedResult(before: MindMap, board: MindMap, sizes: Record<string, Size>, id: string, ids: Ids): string {
  const layout = computeLayout(board, sizes);
  const box = layout[id];
  if (!box) return "ok (not shown: a parent is collapsed)";
  const root = rootIdOf(board, id);
  const members = treeMembers(board, layout, root);
  let out = `ok, box ${fmtBox(box)}`;
  if (root !== id || board.nodes[id].children.length) {
    const tree = union(members.map((m) => layout[m]));
    if (tree) out += `; its tree now occupies ${fmtBox(tree)}`;
  }

  const prevLayout = computeLayout(before, sizes);
  // Before the change: the element's old tree and the tree it is in now (a new child's tree).
  const prevMembers = new Set(treeMembers(before, prevLayout, rootIdOf(before, id)));
  if (before.nodes[root]) for (const m of treeMembers(before, prevLayout, root)) prevMembers.add(m);
  const prev = overlaps(before, prevLayout, [...prevMembers]);
  const fresh = [...overlaps(board, layout, members)].filter(([key]) => !prev.has(key)).map(([, pair]) => pair);
  if (!fresh.length) return out;

  const name = (nid: string) => {
    const n = board.nodes[nid];
    return `${ids.alias(nid, isTopic(n) ? "t" : "s")} ${quote(n.text, 40)}`;
  };
  const list = fresh.slice(0, MAX_OVERLAPS).map(([mine, other]) => {
    const who = mine === id ? "" : `its tree's ${name(mine)} `;
    return `${who}overlaps ${name(other)} at ${fmtBox(layout[other])}`;
  });
  const more = fresh.length > MAX_OVERLAPS ? `; and ${fresh.length - MAX_OVERLAPS} more` : "";
  return `${out}\nWarning: ${list.join("; ")}${more}. Move it (or its tree) clear of them, unless the overlap is intended.`;
}

/** Changes after which a measured size no longer holds (text, look, size or depth in its tree). */
const RESIZING: (keyof AIPatch)[] = ["text", "detail", "type", "icon", "w", "h", "parentId"];

// ---- The loop ----

/**
 * Runs Claude on the request, applying each tool call to a server copy of the board (so errors go
 * back to Claude) and emitting the accepted changes as they happen.
 */
export async function runBoardAgent(req: AIRequest, emit: (e: AIEvent) => void, signal: AbortSignal) {
  const client = new Anthropic();
  const ids = new Ids();
  let board = req.map;
  // Measured sizes of what the browser rendered; new elements, and those whose size a change makes
  // stale, fall back to their estimate.
  const sizes: Record<string, Size> = {};
  for (const [id, b] of Object.entries(req.boxes)) sizes[id] = { w: b.w, h: b.h };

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
        const op = toOp(block.name, input, ids);
        const before = board;
        board = applyOp(board, op).map;
        emit({ type: "op", op });
        let content = "ok";
        if (op.op === "connect") content = `ok, connection ${ids.alias(op.edge.id, "e")}`;
        else if (op.op === "add_node") content = placedResult(before, board, sizes, op.node.id, ids);
        else if (op.op === "update" && board.nodes[op.id]) {
          if (RESIZING.some((k) => k in op.patch)) delete sizes[op.id];
          content = placedResult(before, board, sizes, op.id, ids);
        } else if (op.op === "move") {
          content = op.ids.map((id) => `${ids.short(id)}: ${placedResult(before, board, sizes, id, ids)}`).join("\n");
        }
        results.set(block.id, { type: "tool_result", tool_use_id: block.id, content });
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
