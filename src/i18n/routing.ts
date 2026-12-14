import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["pt", "en", "it", "fr", "de"],
  defaultLocale: "pt",
});

export const LOCALE_NAMES: Record<(typeof routing.locales)[number], string> = {
  pt: "Português",
  en: "English",
  it: "Italiano",
  fr: "Français",
  de: "Deutsch",
};
