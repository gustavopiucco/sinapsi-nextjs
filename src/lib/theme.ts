export type Theme = "light" | "dark";

/** localStorage key holding the user's explicit choice. No key = follow the system. */
export const THEME_KEY = "theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Runs in <head> before the first paint (see the root layout): applies the stored choice,
 * or the system preference when there is none. Keep it in sync with `resolveTheme`.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("${DARK_QUERY}").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export function storedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  return matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

export function resolveTheme(): Theme {
  return storedTheme() ?? systemTheme();
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Listens for OS theme changes; `cb` gets the new system theme. Returns the unsubscribe. */
export function onSystemThemeChange(cb: (theme: Theme) => void) {
  const mq = matchMedia(DARK_QUERY);
  const listener = () => cb(mq.matches ? "dark" : "light");
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}
