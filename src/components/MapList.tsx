"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getTitle, isMindMap, useMaps } from "@/lib/store";
import { useHydrated } from "@/lib/useHydrated";

const dateFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function MapList() {
  const hydrated = useHydrated();
  const maps = useMaps((s) => s.maps);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = Object.values(maps).sort((a, b) => b.updatedAt - a.updatedAt);

  const createMap = () => {
    const id = useMaps.getState().createMap();
    router.push(`/map/${id}`);
  };

  const importFile = async (file: File) => {
    setError(null);
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!isMindMap(data)) throw new Error("invalid");
      const id = useMaps.getState().importMap(data);
      router.push(`/map/${id}`);
    } catch {
      setError("Não foi possível importar: o arquivo não é um mapa do Sinapsi válido.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Sinapsi<span className="text-sky-500">.</span>
          </h1>
          <p className="mt-1 text-slate-500">Mapas mentais infinitos para organizar suas ideias.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Importar JSON
          </button>
          <button
            onClick={createMap}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            + Novo mapa
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {error && <p className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {!hydrated ? (
        <p className="text-slate-400">Carregando…</p>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 px-6 py-20 text-center">
          <p className="text-lg font-medium text-slate-700">Nenhum mapa ainda</p>
          <p className="mt-1 text-slate-500">Crie seu primeiro mapa mental para começar.</p>
          <button
            onClick={createMap}
            className="mt-6 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
          >
            + Criar mapa
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => {
            const title = getTitle(m);
            const count = Object.keys(m.nodes).length;
            return (
              <li
                key={m.id}
                className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
              >
                {renaming === m.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = new FormData(e.currentTarget).get("title")?.toString().trim();
                      if (value) useMaps.getState().renameMap(m.id, value);
                      setRenaming(null);
                    }}
                  >
                    <input
                      name="title"
                      autoFocus
                      defaultValue={title}
                      onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                      onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                      className="w-full rounded-md border border-sky-400 px-2 py-1 text-lg font-semibold outline-none"
                    />
                  </form>
                ) : (
                  <Link href={`/map/${m.id}`} className="truncate text-lg font-semibold text-slate-900 hover:text-sky-600">
                    {title}
                  </Link>
                )}
                <p className="mt-1 text-sm text-slate-500">
                  {count} {count === 1 ? "tópico" : "tópicos"} · editado {dateFmt.format(m.updatedAt)}
                </p>
                <div className="mt-5 flex items-center gap-2 text-sm">
                  <Link href={`/map/${m.id}`} className="rounded-md bg-slate-100 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-200">
                    Abrir
                  </Link>
                  <button onClick={() => setRenaming(m.id)} className="rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100">
                    Renomear
                  </button>
                  {confirmDelete === m.id ? (
                    <span className="ml-auto flex items-center gap-1">
                      <span className="text-slate-500">Excluir?</span>
                      <button
                        onClick={() => {
                          useMaps.getState().deleteMap(m.id);
                          setConfirmDelete(null);
                        }}
                        className="rounded-md bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-700"
                      >
                        Sim
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className="rounded-md px-2 py-1.5 text-slate-500 hover:bg-slate-100">
                        Não
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmDelete(m.id)}
                      className="ml-auto rounded-md px-3 py-1.5 text-red-600 hover:bg-red-50"
                    >
                      Excluir
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
