"use client";

import { useTranslations } from "next-intl";

export default function Loading() {
  const t = useTranslations("common");
  return <div className="flex h-screen items-center justify-center text-slate-400 dark:text-slate-500">{t("loading")}</div>;
}
