import type { DiagramEdge, DiagramShape } from "../types";
import type { ShapeType } from "./catalog";

/**
 * Starter diagrams. Labels starting with "@" are translated (`diagram.words.<key>`);
 * a missing label means "the translated name of the shape type".
 */
export interface TemplateShape {
  id: string;
  type: ShapeType;
  x: number;
  y: number;
  w?: number;
  h?: number;
  label?: string;
  detail?: string;
  color?: string;
}

type EdgeOpts = Partial<Pick<DiagramEdge, "routing" | "style" | "arrow" | "animated" | "color">>;
export type TemplateEdge = [source: string, target: string, label?: string, opts?: EdgeOpts];

export const TEMPLATE_CATEGORIES = ["software", "networks", "electronics", "marketing", "finance", "accounting"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface DiagramTemplate {
  icon: string;
  /** Group shown in the "new" chooser; the blank template has none. */
  category?: TemplateCategory;
  shapes: TemplateShape[];
  edges: TemplateEdge[];
}

const flow: EdgeOpts = { animated: true };
const dashed: EdgeOpts = { style: "dashed" };

export const TEMPLATES = {
  blank: { icon: "frame", shapes: [], edges: [] },

  webApp: {
    category: "software",
    icon: "browser",
    shapes: [
      { id: "cloud", type: "cloud", x: 400, y: -110, w: 920, h: 550, label: "@cloudProvider" },
      { id: "vpc", type: "vpc", x: 430, y: -60, w: 870, h: 470, detail: "10.0.0.0/16" },
      { id: "pub", type: "subnet", x: 650, y: -10, w: 200, h: 390, label: "@publicSubnet", detail: "10.0.1.0/24" },
      { id: "priv", type: "subnet", x: 870, y: -10, w: 410, h: 390, label: "@privateSubnet", detail: "10.0.2.0/24", color: "#ea580c" },
      { id: "users", type: "users", x: 0, y: 140 },
      { id: "dns", type: "dns", x: 220, y: -80 },
      { id: "cdn", type: "cdn", x: 220, y: 140 },
      { id: "lb", type: "loadBalancer", x: 460, y: 140, detail: "HTTPS :443" },
      { id: "web1", type: "server", x: 680, y: 40, label: "web-1", detail: "nginx + app" },
      { id: "web2", type: "server", x: 680, y: 240, label: "web-2", detail: "nginx + app" },
      { id: "cache", type: "cache", x: 900, y: 40, detail: "Redis" },
      { id: "db", type: "database", x: 900, y: 240, label: "@primary", detail: "PostgreSQL" },
      { id: "replica", type: "database", x: 1120, y: 240, label: "@replica", detail: "PostgreSQL" },
    ],
    edges: [
      ["users", "dns", "DNS", dashed],
      ["users", "cdn", "HTTPS", flow],
      ["cdn", "lb", undefined, flow],
      ["lb", "web1"],
      ["lb", "web2"],
      ["web1", "cache", "GET/SET"],
      ["web1", "db"],
      ["web2", "db", "SQL"],
      ["web2", "cache"],
      ["db", "replica", "@replication", { ...dashed, animated: true }],
    ],
  },

  microservices: {
    category: "software",
    icon: "grid",
    shapes: [
      { id: "cluster", type: "cluster", x: 450, y: -40, w: 440, h: 580 },
      { id: "mobile", type: "mobile", x: 0, y: 100 },
      { id: "web", type: "browser", x: 0, y: 300 },
      { id: "gw", type: "apiGateway", x: 240, y: 200 },
      { id: "auth", type: "auth", x: 480, y: 0, label: "auth-svc", detail: "Go · gRPC" },
      { id: "orders", type: "service", x: 480, y: 200, label: "orders-svc", detail: "Node.js" },
      { id: "payments", type: "service", x: 480, y: 400, label: "payments-svc", detail: "Java" },
      { id: "bus", type: "stream", x: 720, y: 300, label: "@eventBus", detail: "Kafka" },
      { id: "authDb", type: "database", x: 960, y: 0, label: "users-db", detail: "PostgreSQL" },
      { id: "ordersDb", type: "database", x: 960, y: 200, label: "orders-db", detail: "MongoDB" },
      { id: "paymentsDb", type: "database", x: 960, y: 400, label: "payments-db", detail: "PostgreSQL" },
      { id: "mon", type: "monitoring", x: 720, y: -200, detail: "Prometheus + Grafana" },
    ],
    edges: [
      ["mobile", "gw", "HTTPS"],
      ["web", "gw", "HTTPS"],
      ["gw", "auth", "JWT"],
      ["gw", "orders", "REST"],
      ["gw", "payments", "REST"],
      ["orders", "bus", "@publish", flow],
      ["bus", "payments", "@consume", flow],
      ["auth", "authDb"],
      ["orders", "ordersDb"],
      ["payments", "paymentsDb"],
      ["mon", "cluster", "@metrics", dashed],
    ],
  },

  cicd: {
    category: "software",
    icon: "workflow",
    shapes: [
      { id: "ci", type: "zone", x: 410, y: 40, w: 700, h: 200, label: "@ciPipeline", color: "#2563eb" },
      { id: "dev", type: "user", x: 0, y: 90, label: "@developer" },
      { id: "repo", type: "repo", x: 220, y: 90, detail: "main" },
      { id: "build", type: "build", x: 440, y: 90 },
      { id: "test", type: "test", x: 660, y: 90, detail: "unit · e2e" },
      { id: "img", type: "registry", x: 880, y: 90, detail: "docker" },
      { id: "deploy", type: "deploy", x: 1160, y: 90 },
      { id: "staging", type: "kubernetes", x: 1380, y: -20, label: "@staging" },
      { id: "prod", type: "kubernetes", x: 1380, y: 200, label: "@production" },
      { id: "mon", type: "monitoring", x: 1600, y: 90 },
      { id: "alert", type: "alert", x: 1600, y: 300, label: "@onCall" },
    ],
    edges: [
      ["dev", "repo", "git push", flow],
      ["repo", "build", "webhook", flow],
      ["build", "test", undefined, flow],
      ["test", "img", "docker push", flow],
      ["img", "deploy", undefined, flow],
      ["deploy", "staging", "auto"],
      ["deploy", "prod", "@approval", dashed],
      ["staging", "mon", undefined, dashed],
      ["prod", "mon", undefined, dashed],
      ["mon", "alert"],
    ],
  },

  kubernetes: {
    category: "software",
    icon: "helm",
    shapes: [
      { id: "cluster", type: "cluster", x: 400, y: -60, w: 900, h: 540 },
      { id: "ns", type: "zone", x: 640, y: -10, w: 440, h: 450, label: "namespace: app", color: "#0891b2" },
      { id: "users", type: "users", x: 0, y: 160 },
      { id: "lb", type: "loadBalancer", x: 210, y: 160 },
      { id: "ingress", type: "apiGateway", x: 430, y: 160, label: "Ingress", detail: "nginx" },
      { id: "front", type: "service", x: 670, y: 40, label: "frontend", detail: "Service" },
      { id: "back", type: "service", x: 670, y: 290, label: "backend", detail: "Service" },
      { id: "frontPods", type: "container", x: 900, y: 40, label: "frontend ×3", detail: "Deployment" },
      { id: "backPods", type: "container", x: 900, y: 290, label: "backend ×3", detail: "Deployment · HPA" },
      { id: "secrets", type: "secrets", x: 1140, y: 165, detail: "Secret" },
      { id: "prom", type: "monitoring", x: 1140, y: 40, detail: "Prometheus" },
      { id: "db", type: "database", x: 1400, y: 290, detail: "@managed" },
      { id: "registry", type: "registry", x: 900, y: -260 },
    ],
    edges: [
      ["users", "lb", "HTTPS", flow],
      ["lb", "ingress", undefined, flow],
      ["ingress", "front", "/"],
      ["ingress", "back", "/api"],
      ["front", "frontPods"],
      ["back", "backPods"],
      ["backPods", "secrets", undefined, dashed],
      ["backPods", "db", "TCP 5432"],
      ["prom", "frontPods", "scrape", dashed],
      ["registry", "frontPods", "pull", { ...dashed, routing: "orthogonal" }],
    ],
  },

  network: {
    category: "networks",
    icon: "router",
    shapes: [
      { id: "office", type: "datacenter", x: 620, y: -40, w: 500, h: 600, label: "@office", detail: "192.168.0.0/16" },
      { id: "internet", type: "internet", x: 0, y: 200 },
      { id: "fw", type: "firewall", x: 220, y: 200, detail: "NGFW" },
      { id: "router", type: "router", x: 430, y: 200, detail: "BGP" },
      { id: "switch", type: "switch", x: 660, y: 200, detail: "L3 · 48p" },
      { id: "srv", type: "server", x: 920, y: 0, label: "@fileServer", detail: "VLAN 30" },
      { id: "pcs", type: "desktop", x: 920, y: 200, label: "@workstations", detail: "VLAN 10" },
      { id: "wifi", type: "wifi", x: 920, y: 400, detail: "VLAN 20" },
      { id: "vpn", type: "vpn", x: 220, y: 420, detail: "IPsec" },
      { id: "remote", type: "users", x: 0, y: 420, label: "@remoteUsers" },
    ],
    edges: [
      ["internet", "fw", "WAN"],
      ["fw", "router"],
      ["router", "switch", "trunk"],
      ["switch", "srv", undefined, { routing: "orthogonal" }],
      ["switch", "pcs"],
      ["switch", "wifi", undefined, { routing: "orthogonal" }],
      ["remote", "vpn", undefined, dashed],
      ["vpn", "fw", "@tunnel", { ...dashed, animated: true }],
    ],
  },

  iotBoard: {
    category: "electronics",
    icon: "mcu",
    shapes: [
      { id: "board", type: "zone", x: 190, y: -50, w: 880, h: 600, label: "@mainBoard", color: "#15803d" },
      { id: "battery", type: "battery", x: 0, y: 0, detail: "Li-ion 3.7 V" },
      { id: "reg", type: "powerSupply", x: 220, y: 0, label: "@regulator", detail: "LDO 3.3 V" },
      { id: "cap", type: "capacitor", x: 440, y: 0, detail: "10 µF" },
      { id: "sensor", type: "iot", x: 220, y: 200, label: "@tempSensor", detail: "I²C" },
      { id: "mcu", type: "microcontroller", x: 440, y: 200, detail: "ESP32" },
      { id: "res", type: "resistor", x: 660, y: 200, detail: "220 Ω" },
      { id: "led", type: "led", x: 880, y: 200, detail: "GPIO 2" },
      { id: "gnd", type: "ground", x: 220, y: 400, label: "GND" },
      { id: "ant", type: "antenna", x: 440, y: 400, label: "Wi-Fi", detail: "2.4 GHz" },
      { id: "relay", type: "relay", x: 660, y: 400, detail: "5 V" },
      { id: "motor", type: "motor", x: 880, y: 400, label: "@fan", detail: "DC 12 V" },
      { id: "scope", type: "oscilloscope", x: 1160, y: 200, label: "@debug" },
    ],
    edges: [
      ["battery", "reg", "3.7 V", flow],
      ["reg", "cap", "@decoupling", dashed],
      ["reg", "mcu", "3.3 V", flow],
      ["sensor", "mcu", "I²C", flow],
      ["mcu", "res", "GPIO"],
      ["res", "led"],
      ["mcu", "gnd", undefined, dashed],
      ["mcu", "ant", "RF", dashed],
      ["mcu", "relay", "GPIO 5"],
      ["relay", "motor"],
      ["scope", "led", "@probe", dashed],
    ],
  },

  marketingFunnel: {
    category: "marketing",
    icon: "funnel",
    shapes: [
      { id: "channels", type: "zone", x: 210, y: -50, w: 200, h: 830, label: "@channels", color: "#db2777" },
      { id: "persona", type: "audience", x: 0, y: 60, label: "@persona" },
      { id: "campaign", type: "campaign", x: 0, y: 300, label: "@launchCampaign", detail: "Q3" },
      { id: "brand", type: "brand", x: 0, y: 540, detail: "@guidelines" },
      { id: "social", type: "socialMedia", x: 240, y: 0, detail: "Instagram · LinkedIn" },
      { id: "ads", type: "ads", x: 240, y: 200, detail: "Search · Display" },
      { id: "seo", type: "seo", x: 240, y: 400, detail: "Blog" },
      { id: "infl", type: "influencer", x: 240, y: 600 },
      { id: "lp", type: "landingPage", x: 520, y: 300, detail: "/launch" },
      { id: "lead", type: "lead", x: 740, y: 300, detail: "CRM" },
      { id: "funnel", type: "funnel", x: 960, y: 300, label: "@salesFunnel", detail: "TOFU → BOFU" },
      { id: "mail", type: "newsletter", x: 960, y: 520, detail: "@nurturing" },
      { id: "kpi", type: "kpi", x: 1180, y: 300, detail: "CAC · CTR · ROI" },
    ],
    edges: [
      ["persona", "campaign", undefined, dashed],
      ["brand", "campaign", undefined, dashed],
      ["campaign", "social"],
      ["campaign", "ads"],
      ["campaign", "seo"],
      ["campaign", "infl"],
      ["social", "lp", undefined, flow],
      ["ads", "lp", undefined, flow],
      ["seo", "lp", undefined, flow],
      ["infl", "lp", undefined, flow],
      ["lp", "lead", "@conversion", flow],
      ["lead", "funnel", undefined, flow],
      ["lead", "mail"],
      ["mail", "funnel", undefined, dashed],
      ["funnel", "kpi"],
    ],
  },

  financialPlan: {
    category: "finance",
    icon: "wallet",
    shapes: [
      { id: "treasury", type: "zone", x: 210, y: 50, w: 470, h: 430, label: "@treasury", color: "#059669" },
      { id: "revenue", type: "revenue", x: 0, y: 0, detail: "MRR" },
      { id: "invoice", type: "invoice", x: 0, y: 200, detail: "net 30" },
      { id: "expense", type: "expense", x: 0, y: 400, detail: "OPEX" },
      { id: "bank", type: "bank", x: 240, y: 100, detail: "@operatingAccount" },
      { id: "cash", type: "cashFlow", x: 480, y: 100 },
      { id: "fx", type: "currency", x: 480, y: 300, detail: "BRL · USD" },
      { id: "budget", type: "budget", x: 480, y: -160, detail: "2027" },
      { id: "forecast", type: "forecast", x: 740, y: -160, detail: "12m" },
      { id: "profit", type: "profit", x: 740, y: 100, detail: "EBITDA" },
      { id: "risk", type: "risk", x: 740, y: 300, detail: "@scenarios" },
      { id: "invest", type: "investment", x: 980, y: 0, detail: "CAPEX" },
      { id: "loan", type: "loan", x: 980, y: 220, detail: "12% p.a." },
    ],
    edges: [
      ["revenue", "bank", "@inflow", flow],
      ["invoice", "bank"],
      ["bank", "expense", "@outflow", flow],
      ["bank", "cash"],
      ["budget", "cash", "@target", dashed],
      ["budget", "forecast", "@actualVsPlanned", dashed],
      ["cash", "forecast"],
      ["cash", "profit"],
      ["fx", "risk"],
      ["risk", "profit", undefined, dashed],
      ["profit", "invest"],
      ["loan", "invest", "@funding", dashed],
    ],
  },

  monthClose: {
    category: "accounting",
    icon: "book",
    shapes: [
      { id: "cycle", type: "zone", x: 470, y: 50, w: 700, h: 630, label: "@closingCycle", color: "#1e40af" },
      { id: "docs", type: "receipt", x: 0, y: 0, detail: "@sourceDocs" },
      { id: "ar", type: "receivable", x: 0, y: 200 },
      { id: "ap", type: "payable", x: 0, y: 400 },
      { id: "payroll", type: "payroll", x: 0, y: 600 },
      { id: "assets", type: "fixedAssets", x: 260, y: 560 },
      { id: "journal", type: "journalEntry", x: 260, y: 300, detail: "@doubleEntry" },
      { id: "coa", type: "chartOfAccounts", x: 500, y: -140 },
      { id: "taccount", type: "tAccount", x: 500, y: 100, detail: "D | C" },
      { id: "ledger", type: "ledger", x: 500, y: 300 },
      { id: "recon", type: "reconciliation", x: 740, y: 300, detail: "@bankStatement" },
      { id: "tax", type: "tax", x: 740, y: 520, detail: "@taxProvision" },
      { id: "close", type: "periodClose", x: 980, y: 300 },
      { id: "bs", type: "balanceSheet", x: 1220, y: 180 },
      { id: "is", type: "incomeStatement", x: 1220, y: 420 },
      { id: "audit", type: "audit", x: 1460, y: 300, detail: "@external" },
    ],
    edges: [
      ["docs", "journal"],
      ["ar", "journal"],
      ["ap", "journal"],
      ["payroll", "journal"],
      ["assets", "journal", "@depreciation", dashed],
      ["coa", "taccount", "@structure", dashed],
      ["journal", "ledger", "@posting", flow],
      ["ledger", "taccount", undefined, dashed],
      ["ledger", "recon", undefined, flow],
      ["recon", "close", undefined, flow],
      ["tax", "close"],
      ["close", "bs"],
      ["close", "is"],
      ["bs", "audit", undefined, dashed],
      ["is", "audit", undefined, dashed],
    ],
  },
} satisfies Record<string, DiagramTemplate>;

export type TemplateId = keyof typeof TEMPLATES;
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

/** Template ids of a category, in declaration order. */
export const templatesIn = (category: TemplateCategory): TemplateId[] =>
  TEMPLATE_IDS.filter((id) => (TEMPLATES[id] as DiagramTemplate).category === category);

/** Turns a template into fresh shapes and edges, translating labels with `tr`. */
export function instantiateTemplate(
  id: TemplateId,
  tr: { shape: (type: ShapeType) => string; word: (key: string) => string },
  uid: () => string,
): { shapes: Record<string, DiagramShape>; edges: Record<string, DiagramEdge> } {
  const tpl: DiagramTemplate = TEMPLATES[id];
  const ids = new Map(tpl.shapes.map((s) => [s.id, uid()]));
  const text = (s: string | undefined) => (s?.startsWith("@") ? tr.word(s.slice(1)) : s);
  const shapes: Record<string, DiagramShape> = {};
  for (const s of tpl.shapes) {
    const nid = ids.get(s.id)!;
    shapes[nid] = { ...s, id: nid, label: text(s.label) ?? tr.shape(s.type), detail: text(s.detail) };
    if (shapes[nid].detail === undefined) delete shapes[nid].detail;
  }
  const edges: Record<string, DiagramEdge> = {};
  for (const [source, target, label, opts] of tpl.edges) {
    if (!ids.has(source) || !ids.has(target)) continue;
    const eid = uid();
    edges[eid] = { id: eid, source: ids.get(source)!, target: ids.get(target)!, ...opts, ...(label ? { label: text(label) } : {}) };
  }
  return { shapes, edges };
}
