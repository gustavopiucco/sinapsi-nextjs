"use client";

import { useEffect, useLayoutEffect } from "react";
import { useTranslations } from "next-intl";
import { applyTheme, onSystemThemeChange, resolveTheme, storedTheme, THEME_KEY } from "@/lib/theme";

const DEFAULT_STYLE =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.75 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800";

/**
 * Switches between light and dark. Until the user picks one, the app follows the system theme
 * (and keeps following it live). The icon is chosen by CSS from `data-theme`, so the server
 * and client markup always match.
 *
 * `className` replaces the default button look (border, background, padding, colors).
 */
export default function ThemeToggle({ className = DEFAULT_STYLE }: { className?: string }) {
  const t = useTranslations("common");

  // Re-apply after React resets <html> attributes on the dev Strict Mode remount (no-op in production).
  useLayoutEffect(() => applyTheme(resolveTheme()), []);

  // With no explicit choice, follow OS changes as they happen.
  useEffect(
    () =>
      onSystemThemeChange((theme) => {
        if (!storedTheme()) applyTheme(theme);
      }),
    [],
  );

  const toggle = () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage unavailable: the switch still applies to this page.
    }
    applyTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t("theme")}
      title={t("theme")}
      className={`flex cursor-pointer items-center justify-center ${className}`}
    >
      {/* Moon in light mode (switch to dark), sun in dark mode (switch to light). */}
      <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 dark:hidden" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.6 6.6 0 0 0 10.6 10.6z" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden className="hidden h-4 w-4 dark:block" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    </button>
  );
}
