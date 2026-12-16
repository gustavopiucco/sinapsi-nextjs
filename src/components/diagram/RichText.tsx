"use client";

import { useTranslations } from "next-intl";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fromDom, parse, safeUrl, toHtml, type Inline } from "@/lib/richtext";

// ---- View ----

const CODE = "rounded bg-slate-900/10 dark:bg-white/10 px-1 py-px font-mono text-[0.85em] font-normal";
const LINK = "nodrag underline underline-offset-2";
const LINK_COLOR = "text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300";

function renderInline(c: Inline[], linkClass: string): ReactNode[] {
  return c.map((n, i) => {
    switch (n.t) {
      case "text":
        return <Fragment key={i}>{n.v}</Fragment>;
      case "code":
        return (
          <code key={i} className={CODE}>
            {n.v}
          </code>
        );
      case "bold":
        return <strong key={i}>{renderInline(n.c, linkClass)}</strong>;
      case "italic":
        return <em key={i}>{renderInline(n.c, linkClass)}</em>;
      case "strike":
        return <s key={i}>{renderInline(n.c, linkClass)}</s>;
      case "link":
        return (
          <a
            key={i}
            href={n.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {renderInline(n.c, linkClass)}
          </a>
        );
    }
  });
}

/**
 * Shows a rich text label (see lib/richtext). `inheritLinks` keeps links in the text's own color
 * (for text on colored backgrounds).
 */
export function RichTextView({ value, className = "", inheritLinks = false }: { value: string; className?: string; inheritLinks?: boolean }) {
  const lines = parse(value);
  const linkClass = inheritLinks ? LINK : `${LINK} ${LINK_COLOR}`;
  // Running number of each ordered list level.
  const counters: number[] = [];
  return (
    <div className={`wrap-anywhere ${className}`}>
      {lines.map((line, i) => {
        if (!line.list) {
          counters.length = 0;
          return <div key={i}>{line.c.length ? renderInline(line.c, linkClass) : <br />}</div>;
        }
        counters.length = line.depth + 1;
        const n = line.list === "ol" ? (counters[line.depth] = (counters[line.depth] ?? 0) + 1) : 0;
        if (line.list === "ul") counters[line.depth] = 0;
        return (
          <div key={i} className="flex gap-1.5" style={{ paddingLeft: `${line.depth * 1.1}em` }}>
            <span className="shrink-0 select-none opacity-70">{line.list === "ol" ? `${n}.` : line.depth % 2 ? "◦" : "•"}</span>
            <span className="min-w-0 text-left">{line.c.length ? renderInline(line.c, linkClass) : <br />}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---- Editor ----

type Mark = "bold" | "italic" | "strike" | "code" | "link" | "ul" | "ol";

const EDITOR_STYLE =
  "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul_ul]:list-[circle] " +
  "[&_a]:text-sky-600 dark:[&_a]:text-sky-400 [&_a]:underline [&_a]:underline-offset-2 " +
  "[&_code]:rounded [&_code]:bg-slate-900/10 dark:[&_code]:bg-white/10 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.85em]";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The selection's range, if it lies inside `root`. */
function selectionIn(root: HTMLElement) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return null;
  const r = sel.getRangeAt(0);
  return root.contains(r.commonAncestorContainer) ? r : null;
}

/** The nearest `tag` element around the caret, inside `root`. */
function closestIn(root: HTMLElement, tag: string) {
  let n: Node | null = selectionIn(root)?.startContainer ?? null;
  while (n && n !== root) {
    if (n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === tag) return n as HTMLElement;
    n = n.parentNode;
  }
  return null;
}

function ToolButton({ active, title, onClick, children }: { active?: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      // Keep the focus (and the selection) in the text.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-7 min-w-[26px] items-center justify-center rounded-md px-1 text-[13px] ${
        active ? "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300" : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * contentEditable editor for a rich text label, with a toolbar (bold, italic, strike, code, link,
 * lists). It reads and writes the Markdown subset of lib/richtext; `onChange` gets it on every edit.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  compact = false,
}: {
  value: string;
  onChange: (md: string) => void;
  placeholder?: string;
  /** Smaller box, for names and short labels. */
  compact?: boolean;
}) {
  const t = useTranslations("diagram.inspector.rich");
  const ref = useRef<HTMLDivElement>(null);
  const emitted = useRef<string | null>(null);
  const saved = useRef<Range | null>(null);
  const [active, setActive] = useState<Set<Mark>>(new Set());
  const [empty, setEmpty] = useState(!value);
  const [link, setLink] = useState<{ url: string; editing: boolean } | null>(null);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";

  // Load the value, unless it is the one this editor just wrote (that would reset the caret).
  useLayoutEffect(() => {
    const el = ref.current!;
    if (value === emitted.current) return;
    el.innerHTML = toHtml(value);
    emitted.current = value;
    setEmpty(!value);
  }, [value]);

  useEffect(() => {
    document.execCommand("defaultParagraphSeparator", false, "div");
    document.execCommand("styleWithCSS", false, "false");
  }, []);

  const emit = useCallback(() => {
    const md = fromDom(ref.current!);
    setEmpty(!md && !ref.current!.querySelector("li"));
    if (md === emitted.current) return;
    emitted.current = md;
    onChange(md);
  }, [onChange]);

  const rangeIn = () => selectionIn(ref.current!);
  const closest = (tag: string) => closestIn(ref.current!, tag);

  // Toolbar state follows the caret.
  useEffect(() => {
    const update = () => {
      const root = ref.current;
      if (!root || !selectionIn(root)) return;
      const on = new Set<Mark>();
      const q = (cmd: string) => {
        try {
          return document.queryCommandState(cmd);
        } catch {
          return false;
        }
      };
      if (q("bold")) on.add("bold");
      if (q("italic")) on.add("italic");
      if (q("strikeThrough")) on.add("strike");
      if (q("insertUnorderedList")) on.add("ul");
      if (q("insertOrderedList")) on.add("ol");
      if (closestIn(root, "CODE")) on.add("code");
      if (closestIn(root, "A")) on.add("link");
      setActive(on);
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  const exec = (cmd: string, arg?: string) => {
    ref.current!.focus();
    document.execCommand(cmd, false, arg);
    emit();
  };

  const toggleCode = () => {
    const code = closest("CODE");
    const sel = window.getSelection()!;
    if (code) {
      const r = document.createRange();
      r.selectNode(code);
      sel.removeAllRanges();
      sel.addRange(r);
      exec("insertHTML", escapeHtml(code.textContent ?? ""));
      return;
    }
    const r = rangeIn();
    if (!r || r.collapsed) return;
    exec("insertHTML", `<code>${escapeHtml(r.toString())}</code>&#8203;`);
  };

  const openLink = () => {
    const r = rangeIn();
    if (!r) return;
    saved.current = r.cloneRange();
    const a = closest("A");
    setLink({ url: a?.getAttribute("href") ?? "", editing: true });
  };

  const restore = () => {
    const sel = window.getSelection()!;
    ref.current!.focus();
    if (saved.current) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
  };

  const applyLink = (raw: string) => {
    setLink(null);
    restore();
    const a = closest("A");
    if (a) {
      // Edit or remove the whole link the caret is in.
      const r = document.createRange();
      r.selectNodeContents(a);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
    }
    const url = safeUrl(raw);
    if (!url) {
      if (a) exec("unlink");
      return;
    }
    const r = rangeIn();
    if (r?.collapsed) exec("insertHTML", `<a href="${escapeHtml(url).replace(/"/g, "&quot;")}">${escapeHtml(raw.trim())}</a>&#8203;`);
    else exec("createLink", url);
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:border-sky-400 focus-within:bg-white dark:focus-within:bg-slate-900">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 dark:border-slate-700 p-1">
        <ToolButton title={`${t("bold")} (${mod}B)`} active={active.has("bold")} onClick={() => exec("bold")}>
          <b>B</b>
        </ToolButton>
        <ToolButton title={`${t("italic")} (${mod}I)`} active={active.has("italic")} onClick={() => exec("italic")}>
          <i className="font-serif">I</i>
        </ToolButton>
        <ToolButton title={`${t("strike")} (${mod}⇧X)`} active={active.has("strike")} onClick={() => exec("strikeThrough")}>
          <s>S</s>
        </ToolButton>
        <ToolButton title={`${t("code")} (${mod}E)`} active={active.has("code")} onClick={toggleCode}>
          <span className="font-mono text-[12px]">{"</>"}</span>
        </ToolButton>
        <ToolButton title={`${t("link")} (${mod}K)`} active={active.has("link")} onClick={openLink}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
            <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
          </svg>
        </ToolButton>
        <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <ToolButton title={t("bulletList")} active={active.has("ul")} onClick={() => exec("insertUnorderedList")}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M9 6h11M9 12h11M9 18h11" />
            <circle cx="4.5" cy="6" r="1" fill="currentColor" />
            <circle cx="4.5" cy="12" r="1" fill="currentColor" />
            <circle cx="4.5" cy="18" r="1" fill="currentColor" />
          </svg>
        </ToolButton>
        <ToolButton title={t("numberedList")} active={active.has("ol")} onClick={() => exec("insertOrderedList")}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M10 6h10M10 12h10M10 18h10" />
            <text x="2.5" y="8.5" fontSize="7" fill="currentColor" stroke="none" fontWeight="600">1</text>
            <text x="2.5" y="14.5" fontSize="7" fill="currentColor" stroke="none" fontWeight="600">2</text>
            <text x="2.5" y="20.5" fontSize="7" fill="currentColor" stroke="none" fontWeight="600">3</text>
          </svg>
        </ToolButton>
        <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <ToolButton
          title={t("clear")}
          onClick={() => {
            exec("removeFormat");
            exec("unlink");
          }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 5h12M12 5l-3 14M4 20l16-16" />
          </svg>
        </ToolButton>
      </div>

      {link?.editing && (
        <form
          className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-700 p-1"
          onSubmit={(e) => {
            e.preventDefault();
            applyLink(link.url);
          }}
        >
          <input
            autoFocus
            className="min-w-0 flex-1 rounded-md bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-800 dark:text-slate-200 outline-none ring-1 ring-slate-200 dark:ring-slate-700 focus:ring-sky-400"
            placeholder={t("linkPlaceholder")}
            value={link.url}
            onChange={(e) => setLink({ url: e.target.value, editing: true })}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") {
                e.preventDefault();
                setLink(null);
                restore();
              }
            }}
          />
          <button type="submit" className="rounded-md bg-sky-600 px-2 py-1 text-xs font-medium text-white hover:bg-sky-700">
            {t("apply")}
          </button>
          {active.has("link") && (
            <button type="button" className="rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" onClick={() => applyLink("")}>
              {t("removeLink")}
            </button>
          )}
        </form>
      )}

      <div className="relative">
        {empty && placeholder && <div className="pointer-events-none absolute left-2.5 top-1.5 text-sm text-slate-400 dark:text-slate-500">{placeholder}</div>}
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline
          spellCheck={false}
          className={`max-h-80 ${compact ? "min-h-9" : "min-h-24"} overflow-y-auto wrap-anywhere px-2.5 py-1.5 text-sm leading-snug text-slate-800 dark:text-slate-200 outline-none select-text ${EDITOR_STYLE}`}
          onInput={emit}
          onBlur={emit}
          onPaste={(e) => {
            // Only plain text comes in: no foreign styles or markup.
            e.preventDefault();
            exec("insertText", e.clipboardData.getData("text/plain"));
          }}
          onClick={(e) => {
            const a = (e.target as Element).closest("a");
            if (a && (e.metaKey || e.ctrlKey)) window.open(a.href, "_blank", "noopener,noreferrer");
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
            const key = e.key.toLowerCase();
            const run = (fn: () => void) => {
              e.preventDefault();
              fn();
            };
            if (key === "b" && !e.shiftKey) run(() => exec("bold"));
            else if (key === "i" && !e.shiftKey) run(() => exec("italic"));
            else if (key === "u") e.preventDefault(); // no underline in the format
            else if (key === "x" && e.shiftKey) run(() => exec("strikeThrough"));
            else if (key === "e" && !e.shiftKey) run(toggleCode);
            else if (key === "k" && !e.shiftKey) run(openLink);
          }}
        />
      </div>
    </div>
  );
}
