"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { LOCALE_NAMES, routing } from "@/i18n/routing";

export default function LocaleSwitcher({ className = "" }: { className?: string }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <select
      aria-label={t("language")}
      title={t("language")}
      value={locale}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value as typeof locale;
        startTransition(() => router.replace(pathname, { locale: next }));
      }}
      className={`cursor-pointer rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-700 hover:bg-slate-50 ${className}`}
    >
      {routing.locales.map((l) => (
        <option key={l} value={l}>
          {LOCALE_NAMES[l]}
        </option>
      ))}
    </select>
  );
}
