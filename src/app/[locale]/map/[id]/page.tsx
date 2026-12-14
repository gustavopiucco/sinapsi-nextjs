import { Suspense } from "react";
import type { Locale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import Editor from "@/components/editor/Editor";
import Loading from "@/components/Loading";

async function MapRoute({ params }: { params: PageProps<"/[locale]/map/[id]">["params"] }) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  return <Editor mapId={id} />;
}

export default function MapPage({ params }: PageProps<"/[locale]/map/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <MapRoute params={params} />
    </Suspense>
  );
}
