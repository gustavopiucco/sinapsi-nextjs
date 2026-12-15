"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { LOCALE_NAMES, routing } from "@/i18n/routing";
import Flag from "@/components/Flag";

type Locale = (typeof routing.locales)[number];

export default function LocaleSwitcher({ className = "" }: { className?: string }) {
  const t = useTranslations("common");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  // Close when clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const openMenu = () => {
    setActive(routing.locales.indexOf(locale));
    setOpen(true);
  };

  const choose = (next: Locale) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (next !== locale) startTransition(() => router.replace(pathname, { locale: next }));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Keep these keys away from global shortcuts (e.g. the map editor).
    e.stopPropagation();
    const n = routing.locales.length;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % n);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + n) % n);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(routing.locales[active]);
    } else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${t("language")}: ${LOCALE_NAMES[locale]}`}
        title={`${t("language")}: ${LOCALE_NAMES[locale]}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={pending}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className={`flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 ${className}`}
      >
        <Flag locale={locale} />
        <svg viewBox="0 0 12 12" aria-hidden className={`h-3 w-3 text-slate-400 dark:text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("language")}
          aria-activedescendant={`${listId}-${routing.locales[active]}`}
          className="absolute right-0 top-full z-20 mt-1 min-w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1 shadow-lg"
        >
          {routing.locales.map((l, i) => (
            <li
              key={l}
              id={`${listId}-${l}`}
              role="option"
              aria-selected={l === locale}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(l)}
              className={`flex cursor-pointer items-center gap-2 whitespace-nowrap px-3 py-1.5 text-sm ${
                i === active ? "bg-slate-100 dark:bg-slate-800" : ""
              } ${l === locale ? "font-medium text-slate-900 dark:text-slate-100" : "text-slate-700 dark:text-slate-300"}`}
            >
              <Flag locale={l} />
              <span className="flex-1">{LOCALE_NAMES[l]}</span>
              {l === locale && (
                <svg viewBox="0 0 12 12" aria-hidden className="h-3 w-3 text-sky-500">
                  <path d="M2.5 6.5 5 9l4.5-5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
