"use client";

import { useTranslations } from "next-intl";
import { useMaps, useMapsStatus } from "@/lib/store";
import { Link } from "@/i18n/navigation";
import Loading from "@/components/Loading";
import BoardEditor from "@/components/diagram/BoardEditor";

/** Loads the maps and opens one as a board (mind map trees + diagram elements on one canvas). */
export default function Editor({ mapId }: { mapId: string }) {
  const status = useMapsStatus();
  const exists = useMaps((s) => !!s.maps[mapId]);
  const t = useTranslations("editor");
  const tCommon = useTranslations("common");

  if (status === "idle" || status === "loading") {
    return <Loading />;
  }
  if (status === "error" || !exists) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 text-slate-600 dark:text-slate-400">
        <p>{status === "error" ? tCommon("loadError") : t("notFound")}</p>
        <Link href="/" className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900">
          {t("backToMaps")}
        </Link>
      </div>
    );
  }
  return <BoardEditor key={mapId} mapId={mapId} />;
}
