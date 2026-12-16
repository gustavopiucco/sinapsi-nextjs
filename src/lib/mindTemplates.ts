import { TOPIC, type BoardNode } from "./types";

/**
 * Starter mind maps. Topic texts are translated under `home.mindTemplates.<id>.topics.<key>`;
 * the root's key is always "root".
 */
export interface MindTemplateTopic {
  key: string;
  icon?: string;
  children?: MindTemplateTopic[];
}

export interface MindTemplate {
  icon: string;
  /** Direct children of the root (the root itself is the "root" topic). */
  branches: MindTemplateTopic[];
}

const leaves = (...keys: string[]): MindTemplateTopic[] => keys.map((key) => ({ key }));

export const MIND_TEMPLATES = {
  roadmap: {
    icon: "rocket",
    branches: [
      { key: "q1", icon: "calendar", children: leaves("q1a", "q1b", "q1c") },
      { key: "q2", icon: "calendar", children: leaves("q2a", "q2b", "q2c") },
      { key: "q3", icon: "calendar", children: leaves("q3a", "q3b", "q3c") },
      { key: "q4", icon: "calendar", children: leaves("q4a", "q4b", "q4c") },
      { key: "goals", icon: "target", children: leaves("goalsA", "goalsB") },
      { key: "risks", icon: "shield", children: leaves("risksA", "risksB") },
    ],
  },
  study: {
    icon: "book",
    branches: [
      { key: "basics", icon: "lightbulb", children: leaves("basicsA", "basicsB", "basicsC") },
      { key: "resources", icon: "book", children: leaves("resourcesA", "resourcesB", "resourcesC") },
      { key: "practice", icon: "flask", children: leaves("practiceA", "practiceB", "practiceC") },
      { key: "schedule", icon: "calendar", children: leaves("scheduleA", "scheduleB", "scheduleC") },
      { key: "review", icon: "check", children: leaves("reviewA", "reviewB", "reviewC") },
    ],
  },
  brainstorm: {
    icon: "lightbulb",
    branches: [
      { key: "problem", icon: "bug", children: leaves("problemA", "problemB") },
      { key: "ideas", icon: "sparkles", children: leaves("ideasA", "ideasB", "ideasC") },
      { key: "audience", icon: "users", children: leaves("audienceA", "audienceB") },
      { key: "pros", icon: "check", children: leaves("prosA", "prosB") },
      { key: "cons", icon: "shield", children: leaves("consA", "consB") },
      { key: "next", icon: "rocket", children: leaves("nextA", "nextB") },
    ],
  },
  requirements: {
    icon: "fileCode",
    branches: [
      { key: "functional", icon: "check", children: leaves("functionalA", "functionalB", "functionalC", "functionalD") },
      { key: "nonFunctional", icon: "activity", children: leaves("nonFunctionalA", "nonFunctionalB", "nonFunctionalC", "nonFunctionalD") },
      { key: "security", icon: "shield", children: leaves("securityA", "securityB", "securityC") },
      { key: "integrations", icon: "plug", children: leaves("integrationsA", "integrationsB", "integrationsC") },
      { key: "constraints", icon: "clock", children: leaves("constraintsA", "constraintsB", "constraintsC") },
    ],
  },
  gameDesign: {
    icon: "gamepad",
    branches: [
      { key: "concept", icon: "lightbulb", children: leaves("conceptA", "conceptB", "conceptC") },
      { key: "mechanics", icon: "cog", children: leaves("mechanicsA", "mechanicsB", "mechanicsC") },
      { key: "world", icon: "globe", children: leaves("worldA", "worldB", "worldC") },
      { key: "art", icon: "sparkles", children: leaves("artA", "artB", "artC") },
      { key: "tech", icon: "code", children: leaves("techA", "techB", "techC") },
      { key: "business", icon: "wallet", children: leaves("businessA", "businessB", "businessC") },
    ],
  },
} satisfies Record<string, MindTemplate>;

export type MindTemplateId = keyof typeof MIND_TEMPLATES;
export const MIND_TEMPLATE_IDS = Object.keys(MIND_TEMPLATES) as MindTemplateId[];

/** Turns a template into fresh topics (root children alternate right/left), translating texts with `tr`. */
export function instantiateMindTemplate(
  id: MindTemplateId,
  tr: (key: string) => string,
  uid: () => string,
): { rootId: string; nodes: Record<string, BoardNode> } {
  const tpl: MindTemplate = MIND_TEMPLATES[id];
  const nodes: Record<string, BoardNode> = {};
  const add = (topic: MindTemplateTopic, parentId: string, side?: BoardNode["side"]): string => {
    const nid = uid();
    nodes[nid] = { id: nid, type: TOPIC, text: tr(topic.key), parentId, children: [], ...(side ? { side } : {}), ...(topic.icon ? { icon: topic.icon } : {}) };
    nodes[nid].children = (topic.children ?? []).map((c) => add(c, nid));
    return nid;
  };
  const rootId = uid();
  nodes[rootId] = { id: rootId, type: TOPIC, text: tr("root"), parentId: null, children: [], icon: tpl.icon, x: 0, y: 0 };
  nodes[rootId].children = tpl.branches.map((b, i) => add(b, rootId, i % 2 === 0 ? "right" : "left"));
  return { rootId, nodes };
}
