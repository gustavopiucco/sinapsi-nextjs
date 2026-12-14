import { Suspense } from "react";
import Editor from "@/components/editor/Editor";

async function MapRoute({ params }: { params: PageProps<"/map/[id]">["params"] }) {
  const { id } = await params;
  return <Editor mapId={id} />;
}

export default function MapPage({ params }: PageProps<"/map/[id]">) {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center text-slate-400">Carregando…</div>}>
      <MapRoute params={params} />
    </Suspense>
  );
}
