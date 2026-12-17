import { memo, type SVGProps } from "react";
import { EMOJI_GROUPS } from "./emojis";
import { GLYPHS } from "./glyphs";
import { GLYPH_KEYWORDS } from "./keywords";

/**
 * The one place for icons. A node's `icon` is either the name of a glyph (./glyphs, drawn as
 * strokes in the current color) or an emoji (drawn as is). The picker (./IconPicker) lists the
 * glyphs and the emojis of ./emojis, found by the words of ./keywords and ./emojis.
 */

/** Names of every glyph. */
export const ICON_NAMES = Object.keys(GLYPHS);

export const isGlyph = (value: string) => Object.hasOwn(GLYPHS, value);

const PICTOGRAPH = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]️?⃣)/u;
const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter() : null;

/** Whether `value` is a single emoji (with its modifiers, ZWJ sequences and flags included). */
export function isEmoji(value: string): boolean {
  if (!value || value.length > 32 || !PICTOGRAPH.test(value)) return false;
  if (!graphemes) return true;
  const it = graphemes.segment(value)[Symbol.iterator]();
  return !it.next().done && !!it.next().done;
}

/** Whether a node can have `value` as its icon. */
export const isIcon = (value: string) => isGlyph(value) || isEmoji(value);

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

/** Draws an icon: a glyph (an unknown name falls back to `grid`) or an emoji, in a 24×24 box. */
export const TechIcon = memo(function TechIcon({ name, ...props }: { name: string } & SVGProps<SVGSVGElement>) {
  const emoji = !isGlyph(name) && isEmoji(name);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {emoji ? (
        <text x="12" y="12.5" fontSize="20" textAnchor="middle" dominantBaseline="central" stroke="none" fill="currentColor" fontFamily={EMOJI_FONT}>
          {name}
        </text>
      ) : (
        (GLYPHS[name] ?? GLYPHS.grid)
      )}
    </svg>
  );
});

// ---- Search ----

export interface IconEntry {
  /** What goes in a node's `icon`: a glyph name or the emoji. */
  value: string;
  kind: "glyph" | "emoji";
  /** Normalized search words. */
  words: string;
}

/** Lower case, without accents, so "Ícone" finds "icone". */
export const normalizeSearch = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** "trendUp" → "trend up". */
const splitName = (name: string) => name.replace(/([a-z])([A-Z0-9])/g, "$1 $2");

/** Every icon of the picker: the glyphs, then the emojis by group. */
export const ICON_ENTRIES: IconEntry[] = [
  ...ICON_NAMES.map((name): IconEntry => ({ value: name, kind: "glyph", words: normalizeSearch(`${name} ${splitName(name)} ${GLYPH_KEYWORDS[name] ?? ""}`) })),
  ...EMOJI_GROUPS.flatMap(([group, emojis]) =>
    emojis.map(([emoji, words]): IconEntry => ({ value: emoji, kind: "emoji", words: normalizeSearch(`${words} ${group} emoji`) })),
  ),
];

/**
 * The icons matching `query`: every word of it must appear in an icon's words (`extra` adds words
 * to glyphs, e.g. the translated names of the presets that use them). Exact words come first, then
 * words that start with the query, then the rest, each keeping the picker's order.
 */
export function searchIcons(query: string, extra?: Record<string, string>): IconEntry[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return ICON_ENTRIES;
  const scored: [number, IconEntry][] = [];
  for (const entry of ICON_ENTRIES) {
    if (entry.value === query.trim()) {
      scored.push([-1, entry]);
      continue;
    }
    const text = extra?.[entry.value] ? `${entry.words} ${extra[entry.value]}` : entry.words;
    if (!terms.every((t) => text.includes(t))) continue;
    const words = ` ${text} `;
    const score = terms.reduce((s, t) => s + (words.includes(` ${t} `) ? 0 : words.includes(` ${t}`) ? 1 : 2), 0);
    scored.push([score, entry]);
  }
  return scored.sort((a, b) => a[0] - b[0]).map(([, e]) => e);
}
