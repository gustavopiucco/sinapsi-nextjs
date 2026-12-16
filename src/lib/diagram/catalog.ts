import { TOPIC } from "../types";

/**
 * Catalog of the elements that can be placed on a tech diagram.
 * Names are translated under `diagram.shapes.<id>` and categories under `diagram.categories.<id>`.
 */

/**
 * How an element is drawn: a mind map topic, a component card, a zone that frames others, a sticky note, a code
 * block or free text. The palette's "mindmap" entry creates topics (nodes of type TOPIC).
 */
export type ShapeKind = "topic" | "component" | "zone" | "note" | "code" | "text";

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
  electronics: {
    microcontroller: { icon: "mcu", color: "#0f766e" },
    pcb: { icon: "pcb", color: "#15803d" },
    resistor: { icon: "resistor", color: "#b45309" },
    capacitor: { icon: "capacitor", color: "#0369a1" },
    inductor: { icon: "inductor", color: "#7c3aed" },
    diode: { icon: "diode", color: "#334155" },
    led: { icon: "led", color: "#dc2626" },
    transistor: { icon: "transistor", color: "#4338ca" },
    battery: { icon: "battery", color: "#16a34a" },
    powerSupply: { icon: "power", color: "#ea580c" },
    ground: { icon: "ground", color: "#475569" },
    antenna: { icon: "antenna", color: "#0891b2" },
    motor: { icon: "motor", color: "#c2410c" },
    relay: { icon: "relay", color: "#9333ea" },
    oscilloscope: { icon: "scope", color: "#0d9488" },
  },
  marketing: {
    campaign: { icon: "megaphone", color: "#e11d48" },
    socialMedia: { icon: "share", color: "#2563eb" },
    seo: { icon: "search", color: "#16a34a" },
    ads: { icon: "ad", color: "#f59e0b" },
    newsletter: { icon: "newsletter", color: "#0284c7" },
    landingPage: { icon: "layout", color: "#7c3aed" },
    funnel: { icon: "funnel", color: "#db2777" },
    lead: { icon: "userPlus", color: "#0d9488" },
    audience: { icon: "target", color: "#dc2626" },
    brand: { icon: "award", color: "#ca8a04" },
    content: { icon: "pen", color: "#475569" },
    event: { icon: "calendar", color: "#ea580c" },
    kpi: { icon: "gauge", color: "#0891b2" },
    influencer: { icon: "star", color: "#d946ef" },
  },
  finance: {
    budget: { icon: "wallet", color: "#059669" },
    revenue: { icon: "trendUp", color: "#16a34a" },
    expense: { icon: "trendDown", color: "#dc2626" },
    profit: { icon: "dollar", color: "#15803d" },
    cashFlow: { icon: "cashflow", color: "#0891b2" },
    invoice: { icon: "invoice", color: "#475569" },
    bank: { icon: "bank", color: "#1e40af" },
    investment: { icon: "sprout", color: "#65a30d" },
    forecast: { icon: "forecast", color: "#7c3aed" },
    loan: { icon: "percent", color: "#c2410c" },
    currency: { icon: "coins", color: "#ca8a04" },
    pricing: { icon: "tag", color: "#db2777" },
    risk: { icon: "risk", color: "#f59e0b" },
  },
  accounting: {
    ledger: { icon: "book", color: "#1e40af" },
    journalEntry: { icon: "docEdit", color: "#475569" },
    tAccount: { icon: "tAccount", color: "#334155" },
    balanceSheet: { icon: "scale", color: "#0f766e" },
    incomeStatement: { icon: "report", color: "#16a34a" },
    chartOfAccounts: { icon: "listTree", color: "#4338ca" },
    receivable: { icon: "inbox", color: "#059669" },
    payable: { icon: "outbox", color: "#dc2626" },
    receipt: { icon: "receipt", color: "#64748b" },
    tax: { icon: "taxDoc", color: "#b45309" },
    payroll: { icon: "payroll", color: "#0284c7" },
    audit: { icon: "audit", color: "#9333ea" },
    reconciliation: { icon: "checks", color: "#16a34a" },
    fixedAssets: { icon: "factory", color: "#57534e" },
    periodClose: { icon: "calendarCheck", color: "#e11d48" },
  },
  gameEngine: {
    gameEngine: { icon: "engine", color: "#4338ca" },
    gameLoop: { icon: "loop", color: "#4338ca" },
    ecs: { icon: "ecs", color: "#7c3aed" },
    entity: { icon: "entity", color: "#7c3aed" },
    gameScene: { icon: "scene", color: "#0891b2" },
    sceneGraph: { icon: "sceneGraph", color: "#0891b2" },
    prefab: { icon: "prefab", color: "#0d9488" },
    scripting: { icon: "scroll", color: "#ca8a04" },
    gameEvents: { icon: "eventBus", color: "#db2777" },
    stateMachine: { icon: "fsm", color: "#9333ea" },
    inputSystem: { icon: "inputs", color: "#475569" },
    jobSystem: { icon: "jobs", color: "#ea580c" },
    memoryPool: { icon: "memPool", color: "#dc2626" },
    saveSystem: { icon: "save", color: "#2563eb" },
    profiler: { icon: "profiler", color: "#e11d48" },
  },
  gameRendering: {
    renderPipeline: { icon: "renderPipe", color: "#2563eb" },
    renderPass: { icon: "renderPass", color: "#2563eb" },
    commandBuffer: { icon: "cmdBuffer", color: "#334155" },
    graphicsApi: { icon: "gfxApi", color: "#65a30d" },
    shader: { icon: "shader", color: "#9333ea" },
    computeShader: { icon: "computeShader", color: "#7c3aed" },
    material: { icon: "material", color: "#db2777" },
    gameCamera: { icon: "camera", color: "#475569" },
    lighting: { icon: "light", color: "#f59e0b" },
    shadows: { icon: "shadow", color: "#334155" },
    gBuffer: { icon: "gbuffer", color: "#0891b2" },
    renderTarget: { icon: "renderTarget", color: "#0284c7" },
    postProcessing: { icon: "postFx", color: "#d946ef" },
    rayTracing: { icon: "rayTrace", color: "#ea580c" },
    culling: { icon: "culling", color: "#16a34a" },
    lod: { icon: "lod", color: "#0d9488" },
    particles: { icon: "particles", color: "#f97316" },
    skybox: { icon: "skybox", color: "#0ea5e9" },
    upscaling: { icon: "upscale", color: "#65a30d" },
  },
  gameAssets: {
    model3d: { icon: "cube", color: "#ea580c" },
    mesh: { icon: "mesh", color: "#c2410c" },
    texture: { icon: "texture", color: "#db2777" },
    sprite: { icon: "sprite", color: "#16a34a" },
    spriteAtlas: { icon: "atlas", color: "#15803d" },
    tilemap: { icon: "tilemap", color: "#65a30d" },
    skeleton: { icon: "skeleton", color: "#57534e" },
    animationClip: { icon: "animClip", color: "#9333ea" },
    gameFont: { icon: "font", color: "#334155" },
    levelMap: { icon: "level", color: "#0891b2" },
    terrain: { icon: "terrain", color: "#15803d" },
    levelEditor: { icon: "layout", color: "#4338ca" },
    assetPipeline: { icon: "assetPipe", color: "#2563eb" },
    assetBundle: { icon: "assetBundle", color: "#b45309" },
  },
  gameplay: {
    physics: { icon: "physics", color: "#2563eb" },
    collision: { icon: "collision", color: "#dc2626" },
    rigidBody: { icon: "rigidBody", color: "#1e40af" },
    navMesh: { icon: "navmesh", color: "#16a34a" },
    pathfinding: { icon: "path", color: "#0d9488" },
    behaviorTree: { icon: "btree", color: "#9333ea" },
    npc: { icon: "npc", color: "#7c3aed" },
    animator: { icon: "animator", color: "#d946ef" },
    hud: { icon: "hud", color: "#0284c7" },
    inventory: { icon: "inventory", color: "#b45309" },
    quest: { icon: "quest", color: "#ca8a04" },
    dialogue: { icon: "dialogue", color: "#0891b2" },
    procGen: { icon: "dice", color: "#e11d48" },
  },
  gameAudio: {
    audioEngine: { icon: "speaker", color: "#0d9488" },
    audioMixer: { icon: "mixer", color: "#0891b2" },
    spatialAudio: { icon: "spatial", color: "#7c3aed" },
    music: { icon: "music", color: "#db2777" },
    audioClip: { icon: "waveform", color: "#0284c7" },
  },
  gameNetwork: {
    netPipeline: { icon: "netcode", color: "#6366f1" },
    gameServer: { icon: "gameServer", color: "#ea580c" },
    matchmaking: { icon: "matchmaking", color: "#db2777" },
    lobby: { icon: "lobby", color: "#0891b2" },
    relayServer: { icon: "relayNode", color: "#8b5cf6" },
    peerToPeer: { icon: "p2p", color: "#6366f1" },
    replication: { icon: "replication", color: "#2563eb" },
    clientPrediction: { icon: "prediction", color: "#0d9488" },
    lagCompensation: { icon: "lagComp", color: "#f59e0b" },
    rollback: { icon: "rollback", color: "#dc2626" },
    tickRate: { icon: "tick", color: "#475569" },
    stateSnapshot: { icon: "snapshot", color: "#0284c7" },
    rpc: { icon: "rpc", color: "#7c3aed" },
    serialization: { icon: "packet", color: "#334155" },
    antiCheat: { icon: "antiCheat", color: "#b91c1c" },
    voiceChat: { icon: "mic", color: "#16a34a" },
  },
  gameLiveOps: {
    gameConsole: { icon: "console", color: "#1e293b" },
    gamePc: { icon: "desktop", color: "#0ea5e9" },
    handheld: { icon: "handheld", color: "#dc2626" },
    vrHeadset: { icon: "vr", color: "#7c3aed" },
    gameController: { icon: "gamepad", color: "#475569" },
    gameStore: { icon: "store", color: "#2563eb" },
    inAppPurchase: { icon: "iap", color: "#059669" },
    leaderboard: { icon: "leaderboard", color: "#ca8a04" },
    achievements: { icon: "award", color: "#f59e0b" },
    liveOps: { icon: "liveOps", color: "#e11d48" },
    gameTelemetry: { icon: "chart", color: "#0891b2" },
    patching: { icon: "patch", color: "#ea580c" },
    crashReporting: { icon: "crash", color: "#dc2626" },
    mods: { icon: "puzzle", color: "#16a34a" },
  },
  zones: {
    zone: { icon: "frame", color: "#64748b" },
    cloud: { icon: "cloud", color: "#0284c7" },
    region: { icon: "pin", color: "#0891b2" },
    vpc: { icon: "network", color: "#7c3aed" },
    subnet: { icon: "subnet", color: "#16a34a" },
    cluster: { icon: "helm", color: "#2563eb" },
    datacenter: { icon: "building", color: "#475569" },
    gameWorld: { icon: "terrain", color: "#15803d" },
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
const KIND_BY_TYPE: Partial<Record<ShapeType, ShapeKind>> = { note: "note", code: "code", text: "text", mindmap: "topic" };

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

/** Definition of a node type (TOPIC included); unknown types (e.g. from a newer file) fall back to a generic component. */
export function shapeDef(type: string): ShapeDef {
  if (type === TOPIC) return SHAPES.mindmap;
  return isShapeType(type) ? SHAPES[type] : { icon: "grid", color: "#64748b", kind: "component" };
}

/** The node type a palette entry creates: TOPIC for the mind map entry, the entry itself otherwise. */
export const nodeTypeOf = (type: string) => (type === TOPIC || shapeDef(type).kind === "topic" ? TOPIC : type);

/** The palette entry that stands for a node type (the mind map entry for topics). */
export const paletteTypeOf = (type: string): string => (type === TOPIC ? "mindmap" : type);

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
  "mcu",
  "battery",
  "megaphone",
  "funnel",
  "calendar",
  "star",
  "wallet",
  "trendUp",
  "dollar",
  "bank",
  "scale",
  "book",
  "gamepad",
  "cube",
  "shader",
  "sprite",
];
