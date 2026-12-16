/**
 * Client-side fuzzy search over the board's elements.
 *
 * Text is compared accent- and case-insensitively. Every word of the query must match some field
 * of an item (AND), in the best of these ways, scored from strongest to weakest:
 *   1. substring (bonus at the start of the text / of a word, and when it covers a whole word);
 *   2. subsequence: the letters in order, with gaps ("pgsql" → "PostgreSQL"), favouring consecutive
 *      runs and word starts, and rejecting matches spread too far apart;
 *   3. one typo (insert, delete, substitute or swap two letters) against a word, for words of 4+ letters.
 * Each field has a weight (the title counts more than the detail or the type name).
 */

/** Matched character ranges in the original text: [start, end) pairs. */
export type Ranges = [number, number][];

export interface SearchField {
  text: string;
  /** Relative importance (title 1, secondary fields lower). */
  weight: number;
}

export interface SearchHit<T> {
  item: T;
  score: number;
  /** Matched ranges per field index (only fields that matched). */
  ranges: Record<number, Ranges>;
}

/** Normalized text with, for each normalized char, the index of the original char it came from. */
interface Normalized {
  text: string;
  map: number[];
}

const MARKS = /\p{M}/gu;
const WORD = /[\p{L}\p{N}]/u;

function normalize(s: string): Normalized {
  let text = "";
  const map: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const n = s[i].normalize("NFD").replace(MARKS, "").toLowerCase();
    for (const c of n) {
      text += c;
      map.push(i);
    }
  }
  return { text, map };
}

const normalizeQuery = (s: string) => s.normalize("NFD").replace(MARKS, "").toLowerCase();

const isWordStart = (t: string, i: number) => i === 0 || (!WORD.test(t[i - 1]) && WORD.test(t[i])) || (t[i - 1] >= "0" && t[i - 1] <= "9") !== (t[i] >= "0" && t[i] <= "9");

const isWordEnd = (t: string, i: number) => i >= t.length || !WORD.test(t[i]);

interface TokenMatch {
  score: number;
  /** Ranges in normalized-text indices. */
  ranges: Ranges;
}

function substringMatch(t: string, q: string): TokenMatch | null {
  let best: TokenMatch | null = null;
  for (let i = t.indexOf(q); i !== -1; i = t.indexOf(q, i + 1)) {
    let score = 100;
    if (i === 0) score += 25;
    else if (isWordStart(t, i)) score += 15;
    if (isWordEnd(t, i + q.length)) score += isWordStart(t, i) ? 15 : 5;
    if (!best || score > best.score) best = { score, ranges: [[i, i + q.length]] };
    if (i === 0) break;
  }
  return best;
}

/** Letters of `q` in order inside `t`, from the best starting point; null when too scattered. */
function subsequenceMatch(t: string, q: string): TokenMatch | null {
  if (q.length < 2) return null;
  let best: TokenMatch | null = null;
  for (let start = t.indexOf(q[0]); start !== -1; start = t.indexOf(q[0], start + 1)) {
    const positions: number[] = [];
    let ti = start;
    for (let qi = 0; qi < q.length; qi++) {
      // Prefer the next occurrence at a word start, if it isn't much farther than the nearest one.
      const near = t.indexOf(q[qi], ti);
      if (near === -1) {
        positions.length = 0;
        break;
      }
      let pos = near;
      if (qi > 0 && near !== ti && !isWordStart(t, near)) {
        for (let k = near + 1; k < Math.min(t.length, near + 12); k++) {
          if (t[k] === q[qi] && isWordStart(t, k)) {
            pos = k;
            break;
          }
        }
      }
      positions.push(pos);
      ti = pos + 1;
    }
    if (!positions.length) break;
    const span = positions[positions.length - 1] - positions[0] + 1;
    if (span > q.length * 3 + 3) continue;
    let score = 30;
    const ranges: Ranges = [];
    for (let k = 0; k < positions.length; k++) {
      const p = positions[k];
      if (k > 0 && p === positions[k - 1] + 1) {
        score += 6;
        ranges[ranges.length - 1][1] = p + 1;
      } else {
        ranges.push([p, p + 1]);
        if (isWordStart(t, p)) score += 5;
      }
    }
    // Two letters scattered anywhere match almost everything: only accept initials ("lb" → "Load balancer").
    if (q.length === 2 && ranges.some(([a]) => !isWordStart(t, a))) continue;
    score -= (span - q.length) * 1.5;
    if (positions[0] === 0) score += 8;
    score = Math.min(score, 85);
    if (!best || score > best.score) best = { score, ranges };
  }
  return best;
}

/** Optimal string alignment distance, capped: returns max + 1 as soon as it is exceeded. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** One typo against a word of the text (or the start of a word, for a query still being typed). */
function typoMatch(t: string, q: string): TokenMatch | null {
  if (q.length < 4) return null;
  let best: TokenMatch | null = null;
  const words = /[\p{L}\p{N}]+/gu;
  for (let m = words.exec(t); m; m = words.exec(t)) {
    const w = m[0];
    const whole = editDistance(q, w, 1) <= 1;
    const prefix = !whole && w.length > q.length && editDistance(q, w.slice(0, q.length), 1) <= 1;
    if (!whole && !prefix) continue;
    const score = whole ? 45 : 35;
    if (!best || score > best.score) best = { score, ranges: [[m.index, m.index + (whole ? w.length : q.length)]] };
  }
  return best;
}

function matchToken(t: string, q: string): TokenMatch | null {
  return substringMatch(t, q) ?? subsequenceMatch(t, q) ?? typoMatch(t, q);
}

/** Merges overlapping ranges and maps them from normalized to original indices. */
function toOriginal(ranges: Ranges, map: number[]): Ranges {
  const sorted = ranges.map(([a, b]) => [map[a], map[b - 1] + 1] as [number, number]).sort((x, y) => x[0] - y[0]);
  const out: Ranges = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([...r]);
  }
  return out;
}

/** A search index: fields are normalized once, then any number of queries run against it. */
export function createSearchIndex<T>(items: T[], fields: (item: T) => SearchField[]) {
  const entries = items.map((item) => ({ item, fields: fields(item).map((f) => ({ ...f, norm: normalize(f.text) })) }));
  return (query: string, limit = 50): SearchHit<T>[] => {
    const tokens = normalizeQuery(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const hits: SearchHit<T>[] = [];
    for (const entry of entries) {
      let total = 0;
      const ranges: Record<number, Ranges> = {};
      let ok = true;
      for (const q of tokens) {
        let best: { score: number; field: number; match: TokenMatch } | null = null;
        entry.fields.forEach((f, i) => {
          if (!f.norm.text) return;
          const m = matchToken(f.norm.text, q);
          if (m && (!best || m.score * f.weight > best.score)) best = { score: m.score * f.weight, field: i, match: m };
        });
        if (!best) {
          ok = false;
          break;
        }
        const { score, field, match } = best as { score: number; field: number; match: TokenMatch };
        total += score;
        (ranges[field] ??= []).push(...match.ranges);
      }
      if (!ok) continue;
      // Whole query found as typed (several words in a row) and short titles rank higher.
      const whole = normalizeQuery(query).trim();
      if (tokens.length > 1 && entry.fields[0]?.norm.text.includes(whole)) total += 40;
      total -= Math.min(10, (entry.fields[0]?.norm.text.length ?? 0) / 20);
      const mapped: Record<number, Ranges> = {};
      for (const [i, r] of Object.entries(ranges)) mapped[+i] = toOriginal(r, entry.fields[+i].norm.map);
      hits.push({ item: entry.item, score: total, ranges: mapped });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  };
}
