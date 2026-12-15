import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("notFound");

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Sinapsi<span className="text-sky-500">.</span>
      </p>
      <h1 className="mt-8 text-7xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        404<span className="text-sky-500">.</span>
      </h1>
      <p className="mt-4 text-lg font-medium text-slate-700 dark:text-slate-300">{t("title")}</p>
      <p className="mt-1 max-w-md text-slate-500 dark:text-slate-400">{t("description")}</p>
      <Link
        href="/"
        className="mt-8 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
      >
        {t("backHome")}
      </Link>
    </main>
  );
}
