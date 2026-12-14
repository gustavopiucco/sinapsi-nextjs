/**
 * Catalog of the elements that can be placed on a tech diagram.
 * Names are translated under `diagram.shapes.<id>` and categories under `diagram.categories.<id>`.
 */

/**
 * How an element is drawn: a component card, a zone that frames others, a sticky note, a code block or free text.
 * "tree" is the palette entry that starts a new mind map tree (stored as topics, not as a shape).
 */
export type ShapeKind = "component" | "zone" | "note" | "code" | "text" | "tree";

export interface ShapeDef {
  icon: string;
  color: string;
  kind: ShapeKind;
}

export const CATEGORIES = {
  mind: {
    mindmap: { icon: "lightbulb", color: "#1e293b" },
  },
  clients: {
    user: { icon: "user", color: "#475569" },
    users: { icon: "users", color: "#475569" },
    browser: { icon: "browser", color: "#0ea5e9" },
    mobile: { icon: "mobile", color: "#0ea5e9" },
    desktop: { icon: "desktop", color: "#0ea5e9" },
    iot: { icon: "sensor", color: "#06b6d4" },
  },
  network: {
    internet: { icon: "globe", color: "#6366f1" },
    dns: { icon: "signpost", color: "#6366f1" },
    cdn: { icon: "zap", color: "#8b5cf6" },
    loadBalancer: { icon: "balancer", color: "#8b5cf6" },
    apiGateway: { icon: "gateway", color: "#8b5cf6" },
    firewall: { icon: "firewall", color: "#dc2626" },
    router: { icon: "router", color: "#6366f1" },
    switch: { icon: "switch", color: "#6366f1" },
    vpn: { icon: "vpn", color: "#7c3aed" },
    wifi: { icon: "wifi", color: "#6366f1" },
  },
  compute: {
    server: { icon: "server", color: "#ea580c" },
    vm: { icon: "vm", color: "#ea580c" },
    container: { icon: "container", color: "#0284c7" },
    kubernetes: { icon: "helm", color: "#2563eb" },
    function: { icon: "lambda", color: "#f59e0b" },
    service: { icon: "grid", color: "#f97316" },
    worker: { icon: "cog", color: "#d97706" },
    gpu: { icon: "chip", color: "#65a30d" },
  },
  data: {
    database: { icon: "database", color: "#2563eb" },
    cache: { icon: "memory", color: "#dc2626" },
    queue: { icon: "queue", color: "#db2777" },
    stream: { icon: "stream", color: "#9333ea" },
    storage: { icon: "disk", color: "#16a34a" },
    bucket: { icon: "bucket", color: "#16a34a" },
    search: { icon: "search", color: "#ca8a04" },
    analytics: { icon: "chart", color: "#0891b2" },
  },
  devops: {
    git: { icon: "branch", color: "#ea580c" },
    repo: { icon: "repo", color: "#334155" },
    pipeline: { icon: "workflow", color: "#2563eb" },
    build: { icon: "wrench", color: "#64748b" },
    deploy: { icon: "rocket", color: "#e11d48" },
    registry: { icon: "package", color: "#0284c7" },
    monitoring: { icon: "activity", color: "#16a34a" },
    logs: { icon: "logs", color: "#64748b" },
    alert: { icon: "bell", color: "#f59e0b" },
    secrets: { icon: "key", color: "#ca8a04" },
    iac: { icon: "layers", color: "#7c3aed" },
    terminal: { icon: "terminal", color: "#0f172a" },
  },
  software: {
    api: { icon: "plug", color: "#0d9488" },
    module: { icon: "braces", color: "#0d9488" },
    sourceFile: { icon: "fileCode", color: "#475569" },
    test: { icon: "flask", color: "#16a34a" },
    bug: { icon: "bug", color: "#dc2626" },
    ai: { icon: "sparkles", color: "#9333ea" },
    auth: { icon: "shield", color: "#0f766e" },
    email: { icon: "mail", color: "#0284c7" },
    payment: { icon: "card", color: "#059669" },
  },
  zones: {
    zone: { icon: "frame", color: "#64748b" },
    cloud: { icon: "cloud", color: "#0284c7" },
    region: { icon: "pin", color: "#0891b2" },
    vpc: { icon: "network", color: "#7c3aed" },
    subnet: { icon: "subnet", color: "#16a34a" },
    cluster: { icon: "helm", color: "#2563eb" },
    datacenter: { icon: "building", color: "#475569" },
  },
  annotations: {
    note: { icon: "note", color: "#eab308" },
    code: { icon: "code", color: "#0f172a" },
    text: { icon: "text", color: "#334155" },
  },
} as const;

export type CategoryId = keyof typeof CATEGORIES;
export type ShapeType = { [C in CategoryId]: keyof (typeof CATEGORIES)[C] }[CategoryId];

const KIND_BY_CATEGORY: Partial<Record<CategoryId, ShapeKind>> = { zones: "zone" };
const KIND_BY_TYPE: Partial<Record<ShapeType, ShapeKind>> = { note: "note", code: "code", text: "text", mindmap: "tree" };

export const SHAPES = Object.fromEntries(
  (Object.entries(CATEGORIES) as [CategoryId, Record<string, { icon: string; color: string }>][]).flatMap(([cat, items]) =>
    Object.entries(items).map(([id, def]) => [
      id,
      { ...def, kind: KIND_BY_TYPE[id as ShapeType] ?? KIND_BY_CATEGORY[cat] ?? "component" },
    ]),
  ),
) as Record<ShapeType, ShapeDef>;

export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];
export const shapeIdsOf = (cat: CategoryId) => Object.keys(CATEGORIES[cat]) as ShapeType[];

export const isShapeType = (t: string): t is ShapeType => t in SHAPES;

/** Definition of a shape type; unknown types (e.g. from a newer file) fall back to a generic component. */
export function shapeDef(type: string): ShapeDef {
  return isShapeType(type) ? SHAPES[type] : { icon: "grid", color: "#64748b", kind: "component" };
}

/** Default size of a newly created zone. */
export const ZONE_SIZE = { w: 480, h: 320 };

/** Colors offered for diagram elements and connections. */
export const DIAGRAM_COLORS = [
  "#475569",
  "#2563eb",
  "#0891b2",
  "#16a34a",
  "#ca8a04",
  "#ea580c",
  "#dc2626",
  "#db2777",
  "#9333ea",
];

/** Icons offered for mind map nodes (same glyphs as the diagram components). */
export const MIND_ICONS = [
  "lightbulb",
  "target",
  "check",
  "clock",
  "bug",
  "sparkles",
  "rocket",
  "code",
  "terminal",
  "braces",
  "fileCode",
  "branch",
  "workflow",
  "flask",
  "server",
  "database",
  "cloud",
  "container",
  "helm",
  "lambda",
  "globe",
  "network",
  "shield",
  "key",
  "plug",
  "queue",
  "memory",
  "activity",
  "chart",
  "layers",
  "users",
  "mobile",
  "browser",
  "package",
  "cog",
  "zap",
];
