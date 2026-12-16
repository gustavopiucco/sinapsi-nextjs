/**
 * Rich text for notes and free text: a small Markdown subset stored as the shape's label, so plain
 * labels stay valid and the AI, search and export keep reading text.
 *
 * Inline: **bold**, _italic_ (or *italic*), ~~strike~~, `code`, [label](url), \-escapes.
 * Lines: "- item" / "* item" (bullets), "1. item" (numbered), two spaces of indent per level.
 * Every other line is its own line of text, as in plain labels.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "bold" | "italic" | "strike"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] };

export type Line = { list?: "ul" | "ol"; depth: number; c: Inline[] };

const ESCAPABLE = "\\`*_~[]()#-.!";

/** Only web, mail and phone links; a bare domain becomes https. Anything else (javascript:…) is dropped. */
export function safeUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null;
  if (url.startsWith("#") || url.startsWith("/")) return url;
  return `https://${url}`;
}

/** Index of the next unescaped `delim` at or after `from` (skipping code spans), or -1. */
function findClose(s: string, from: number, delim: string): number {
  for (let j = from; j < s.length; j++) {
    const ch = s[j];
    if (ch === "\\") {
      j++;
      continue;
    }
    if (ch === "`" && delim !== "`") {
      const end = s.indexOf("`", j + 1);
      if (end < 0) return -1;
      j = end;
      continue;
    }
    if (s.startsWith(delim, j)) {
      // A single * must not be half of a **.
      if (delim === "*" && s[j + 1] === "*") {
        j++;
        continue;
      }
      return j;
    }
  }
  return -1;
}

const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const push = (node: Inline) => {
    if (text) out.push({ t: "text", v: text });
    text = "";
    out.push(node);
  };
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "\\" && i + 1 < s.length && ESCAPABLE.includes(s[i + 1])) {
      text += s[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      const end = s.indexOf("`", i + 1);
      if (end > i + 1) {
        push({ t: "code", v: s.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    const pair = s.startsWith("**", i) ? "**" : s.startsWith("~~", i) ? "~~" : null;
    if (pair) {
      const end = findClose(s, i + 2, pair);
      if (end > i + 2) {
        push({ t: pair === "**" ? "bold" : "strike", c: parseInline(s.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if ((ch === "_" && !isWord(s[i - 1])) || (ch === "*" && s[i + 1] !== "*")) {
      const end = findClose(s, i + 1, ch);
      if (end > i + 1 && !(ch === "_" && isWord(s[end + 1]))) {
        push({ t: "italic", c: parseInline(s.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "[") {
      const mid = findClose(s, i + 1, "](");
      if (mid > i) {
        const end = s.indexOf(")", mid + 2);
        const href = end > mid + 2 ? safeUrl(s.slice(mid + 2, end)) : null;
        if (href) {
          push({ t: "link", href, c: parseInline(s.slice(i + 1, mid)) });
          i = end + 1;
          continue;
        }
      }
    }
    text += ch;
    i++;
  }
  if (text) out.push({ t: "text", v: text });
  return out;
}

export function parse(md: string): Line[] {
  return md.split("\n").map((raw) => {
    const m = /^( *)(?:([-*])|(\d+)\.) (.*)$/.exec(raw);
    if (m) return { list: m[2] ? "ul" : "ol", depth: Math.floor(m[1].length / 2), c: parseInline(m[4]) };
    return { depth: 0, c: parseInline(raw) };
  });
}

const plainInline = (c: Inline[]): string => c.map((n) => (n.t === "text" || n.t === "code" ? n.v : plainInline(n.c))).join("");

/** The text without any markup (for search, titles and menus). */
export const plainText = (md: string) =>
  parse(md)
    .map((l) => plainInline(l.c))
    .join("\n");

// ---- HTML (for the editor's contentEditable) ----

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inlineHtml(c: Inline[]): string {
  return c
    .map((n) => {
      switch (n.t) {
        case "text":
          return escapeHtml(n.v);
        case "code":
          return `<code>${escapeHtml(n.v)}</code>`;
        case "bold":
          return `<b>${inlineHtml(n.c)}</b>`;
        case "italic":
          return `<i>${inlineHtml(n.c)}</i>`;
        case "strike":
          return `<s>${inlineHtml(n.c)}</s>`;
        case "link":
          return `<a href="${escapeHtml(n.href)}">${inlineHtml(n.c)}</a>`;
      }
    })
    .join("");
}

/** Markdown → editor HTML: a <div> per line, lists as (nested) <ul>/<ol>. */
export function toHtml(md: string): string {
  let html = "";
  // Open lists, innermost last.
  const open: ("ul" | "ol")[] = [];
  const closeTo = (depth: number) => {
    while (open.length > depth) html += `</li></${open.pop()}>`;
  };
  for (const line of parse(md)) {
    if (!line.list) {
      closeTo(0);
      html += `<div>${inlineHtml(line.c) || "<br>"}</div>`;
      continue;
    }
    const depth = Math.min(line.depth, open.length);
    closeTo(depth + 1);
    if (open.length === depth + 1 && open[depth] !== line.list) closeTo(depth);
    if (open.length === depth + 1) html += "</li><li>";
    else {
      open.push(line.list);
      html += `<${line.list}><li>`;
    }
    html += inlineHtml(line.c) || "<br>";
  }
  closeTo(0);
  return html;
}

// ---- DOM → Markdown (what the editor saves) ----

const escapeMd = (s: string) => s.replace(/[\\`*_~[\]]/g, (c) => `\\${c}`);

function marksOf(el: HTMLElement) {
  const tag = el.tagName;
  const st = el.style;
  return {
    bold: tag === "B" || tag === "STRONG" || st.fontWeight === "bold" || Number(st.fontWeight) >= 600,
    italic: tag === "I" || tag === "EM" || st.fontStyle === "italic",
    strike: tag === "S" || tag === "STRIKE" || tag === "DEL" || st.textDecoration.includes("line-through") || st.textDecorationLine.includes("line-through"),
  };
}

export function fromDom(root: HTMLElement): string {
  const lines: string[] = [];
  let cur: string | null = null;
  const add = (s: string) => {
    cur = (cur ?? "") + s;
  };
  /** Whether `cur` is a list item (its marker must stay unescaped). */
  let listLine = false;
  const flush = () => {
    // A plain line that would read as a list item keeps its text.
    if (cur !== null) lines.push(listLine ? cur : cur.replace(/^( *)([-*]) /, "$1\\$2 ").replace(/^( *)(\d+)\. /, "$1$2\\. "));
    cur = null;
    listLine = false;
  };

  /** Inline content of `node` as Markdown, with line breaks and blocks handled by the caller's walk. */
  const inline = (node: Node, inCode: boolean): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      const v = (node.textContent ?? "").replace(/ /g, " ").replace(/​/g, "");
      return inCode ? v : escapeMd(v);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as HTMLElement;
    const inner = () => [...el.childNodes].map((c) => inline(c, inCode || el.tagName === "CODE")).join("");
    if (el.tagName === "BR") return "\n";
    if (el.tagName === "CODE" && !inCode) {
      const v = (el.textContent ?? "").replace(/ /g, " ").replace(/`/g, "");
      return v ? `\`${v}\`` : "";
    }
    let s = inner();
    if (inCode || !s.trim()) return s;
    if (el.tagName === "A") {
      const href = safeUrl(el.getAttribute("href") ?? "");
      if (href) s = `[${s}](${href.replace(/\)/g, "%29")})`;
    }
    const m = marksOf(el);
    // Keep surrounding spaces outside the markers.
    const wrap = (d: string) => {
      const [, lead, body, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
      s = `${lead}${d}${body}${d}${trail}`;
    };
    if (m.strike) wrap("~~");
    if (m.italic) wrap("_");
    if (m.bold) wrap("**");
    return s;
  };

  const BLOCK = new Set(["DIV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"]);

  const walk = (node: Node, depth: number) => {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      add(inline(node, false));
      return;
    }
    const el = node as HTMLElement;
    const tag = el.tagName;
    if (tag === "BR") {
      if (cur === null) cur = "";
      flush();
    } else if (tag === "UL" || tag === "OL") {
      // A block that only wraps the list (Chrome does that) adds no line of its own.
      if (cur) flush();
      else cur = null;
      let n = 0;
      for (const li of el.children) {
        if (li.tagName !== "LI") {
          walk(li, depth);
          continue;
        }
        n++;
        flush();
        cur = `${"  ".repeat(depth)}${tag === "UL" ? "-" : `${n}.`} `;
        listLine = true;
        for (const c of li.childNodes) {
          if (c.nodeType === Node.ELEMENT_NODE && ["UL", "OL"].includes((c as HTMLElement).tagName)) walk(c, depth + 1);
          else if (c.nodeType === Node.ELEMENT_NODE && (c as HTMLElement).tagName === "BR" && c === li.lastChild) continue;
          else walk(c, depth);
        }
        flush();
      }
    } else if (BLOCK.has(tag)) {
      // Inside a list item that has only its marker so far, the block's text joins the item.
      if (listLine && cur !== null && /^ *(?:-|\d+\.) $/.test(cur)) {
        for (const c of el.childNodes) walk(c, depth);
        return;
      }
      if (cur) flush();
      cur = "";
      for (const c of el.childNodes) walk(c, depth);
      flush();
    } else if (el.querySelector("br, div, p, ul, ol")) {
      // Marks spanning several lines (rare): keep the lines, drop the marks.
      for (const c of el.childNodes) walk(c, depth);
    } else add(inline(el, false));
  };

  for (const c of root.childNodes) walk(c, 0);
  flush();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  while (lines.length && !lines[0].trim()) lines.shift();
  return lines.join("\n");
}
