"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createUpload, finalizeUpload, saveLayout, deletePhoto } from "../actions";
import { preparePhoto } from "@/lib/client-resize";
import { imageUrl, HERO_SLOTS } from "@/lib/images";
import type { Placement } from "@/db/schema";

type Item = {
  id: string;
  widths: number[];
  ext: string;
  orientation: "portrait" | "landscape";
  placement: Placement;
  title: string;
  year: string;
  alt: string;
  camera: string;
  lens: string;
};

type UploadJob = { name: string; status: "czekam" | "przetwarzam" | "wysyłam" | "gotowe" | "błąd"; error?: string };

const SECTIONS: { key: Placement; title: string; hint: string }[] = [
  { key: "hero", title: "Nagłówek", hint: `Do ${HERO_SLOTS} zdjęć rozrzuconych wokół imienia.` },
  { key: "gallery", title: "Galeria", hint: "Duże zdjęcia pod nagłówkiem, w tej kolejności." },
  { key: "hidden", title: "Ukryte", hint: "Nie są widoczne na stronie." },
];

export default function PhotoManager({ initial }: { initial: Item[] }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>(initial);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [saving, startSaving] = useTransition();
  const dragId = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Keep local edits, but pick up photos added by uploads.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setItems((cur) => {
      const known = new Set(cur.map((i) => i.id));
      const ids = new Set(initial.map((i) => i.id));
      return [...cur.filter((i) => ids.has(i.id)), ...initial.filter((i) => !known.has(i.id))];
    });
  }

  const heroCount = items.filter((i) => i.placement === "hero").length;

  function update(next: Item[]) {
    setItems(next);
    setDirty(true);
    setMessage(null);
  }

  function edit(id: string, patch: Partial<Item>) {
    update(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function setPlacement(id: string, placement: Placement) {
    if (placement === "hero" && heroCount >= HERO_SLOTS && items.find((i) => i.id === id)?.placement !== "hero") {
      setMessage({ kind: "error", text: `Nagłówek mieści maksymalnie ${HERO_SLOTS} zdjęć.` });
      return;
    }
    const moved = items.find((i) => i.id === id)!;
    update([...items.filter((i) => i.id !== id), { ...moved, placement }]);
  }

  function move(id: string, dir: -1 | 1) {
    const it = items.find((i) => i.id === id)!;
    const same = items.filter((i) => i.placement === it.placement);
    const idx = same.findIndex((i) => i.id === id);
    const swap = same[idx + dir];
    if (!swap) return;
    const a = items.indexOf(it);
    const b = items.indexOf(swap);
    const next = [...items];
    [next[a], next[b]] = [next[b], next[a]];
    update(next);
  }

  function dropOn(targetId: string | null, placement: Placement) {
    const id = dragId.current;
    dragId.current = null;
    if (!id || id === targetId) return;
    const dragged = items.find((i) => i.id === id)!;
    if (placement === "hero" && dragged.placement !== "hero" && heroCount >= HERO_SLOTS) {
      setMessage({ kind: "error", text: `Nagłówek mieści maksymalnie ${HERO_SLOTS} zdjęć.` });
      return;
    }
    const rest = items.filter((i) => i.id !== id);
    const moved = { ...dragged, placement };
    const at = targetId ? rest.findIndex((i) => i.id === targetId) : -1;
    if (at === -1) rest.push(moved);
    else rest.splice(at, 0, moved);
    update(rest);
  }

  function save() {
    startSaving(async () => {
      const res = await saveLayout(
        items.map(({ id, placement, title, year, alt }) => ({ id, placement, title, year, alt })),
      );
      if ("error" in res && res.error) setMessage({ kind: "error", text: res.error });
      else {
        setDirty(false);
        setMessage({ kind: "ok", text: "Zapisano. Strona publiczna jest już zaktualizowana." });
      }
    });
  }

  async function remove(id: string) {
    if (!window.confirm("Usunąć to zdjęcie na stałe?")) return;
    await deletePhoto(id);
    setItems((cur) => cur.filter((i) => i.id !== id));
    router.refresh();
  }

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    if (dirty) {
      setMessage({ kind: "error", text: "Najpierw zapisz zmiany w kolejności, potem dodaj nowe zdjęcia." });
      return;
    }
    const base = jobs.length;
    setJobs((j) => [...j, ...list.map((f) => ({ name: f.name, status: "czekam" as const }))]);
    const setJob = (k: number, patch: Partial<UploadJob>) =>
      setJobs((j) => j.map((x, i) => (i === base + k ? { ...x, ...patch } : x)));

    for (const [k, file] of list.entries()) {
      try {
        setJob(k, { status: "przetwarzam" });
        const prep = await preparePhoto(file);
        setJob(k, { status: "wysyłam" });
        const { id, uploads } = await createUpload({
          ext: prep.ext,
          variants: prep.variants.map((v) => ({ width: v.width, size: v.blob.size })),
        });
        await Promise.all(
          uploads.map(async (u) => {
            const v = prep.variants.find((x) => x.width === u.width)!;
            const res = await fetch(u.url, { method: "PUT", body: v.blob, headers: { "Content-Type": u.contentType } });
            if (!res.ok) throw new Error(`Wysyłanie nie powiodło się (${res.status}).`);
          }),
        );
        await finalizeUpload({
          id,
          ext: prep.ext,
          widths: prep.variants.map((v) => v.width),
          width: prep.width,
          height: prep.height,
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 200),
          year: prep.year,
          camera: prep.camera.slice(0, 200),
          lens: prep.lens.slice(0, 200),
        });
        setJob(k, { status: "gotowe" });
      } catch (e) {
        setJob(k, { status: "błąd", error: e instanceof Error ? e.message : String(e) });
      }
    }
    router.refresh();
  }

  return (
    <div className="adm-stack">
      <div className="adm-bar">
        <h1>Zdjęcia</h1>
        <div className="adm-bar-actions">
          <button className="adm-btn" onClick={() => fileInput.current?.click()}>
            Dodaj zdjęcia
          </button>
          <button className="adm-btn adm-btn-primary" onClick={save} disabled={!dirty || saving}>
            {saving ? "Zapisywanie…" : dirty ? "Zapisz zmiany" : "Zapisano"}
          </button>
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/avif"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) upload(e.target.files);
          e.target.value = "";
        }}
      />
      <div
        className="adm-drop"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          upload(e.dataTransfer.files);
        }}
      >
        Przeciągnij tu zdjęcia albo użyj przycisku „Dodaj zdjęcia”. Zostaną zmniejszone w przeglądarce, a dane GPS usunięte.
      </div>

      {message && (
        <p className={message.kind === "ok" ? "adm-ok" : "adm-error"} role={message.kind === "ok" ? "status" : "alert"}>
          {message.text}
        </p>
      )}

      {jobs.length > 0 && (
        <ul className="adm-jobs" aria-label="Wysyłane zdjęcia">
          {jobs.map((j, i) => (
            <li key={i} data-status={j.status}>
              <span>{j.name}</span>
              <span>{j.status}{j.error ? `: ${j.error}` : ""}</span>
            </li>
          ))}
        </ul>
      )}

      {SECTIONS.map((sec) => {
        const list = items.filter((i) => i.placement === sec.key);
        return (
          <section
            key={sec.key}
            className="adm-section"
            onDragOver={(e) => dragId.current && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              dropOn(null, sec.key);
            }}
          >
            <header>
              <h2>
                {sec.title} <span className="adm-count">{sec.key === "hero" ? `${list.length} / ${HERO_SLOTS}` : list.length}</span>
              </h2>
              <p>{sec.hint}</p>
            </header>
            {list.length === 0 ? (
              <p className="adm-empty">Przeciągnij tu zdjęcie.</p>
            ) : (
              <ol className="adm-grid">
                {list.map((it, idx) => (
                  <li
                    key={it.id}
                    className="adm-photo"
                    draggable
                    onDragStart={(e) => {
                      dragId.current = it.id;
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => dragId.current && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      dropOn(it.id, sec.key);
                    }}
                  >
                    <div className="adm-thumb" data-o={it.orientation}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageUrl(it, it.widths[0])} alt="" loading="lazy" draggable={false} />
                      <span className="adm-num">{String(idx + 1).padStart(2, "0")}</span>
                    </div>
                    <label>
                      Tytuł
                      <input value={it.title} maxLength={200} onChange={(e) => edit(it.id, { title: e.target.value })} />
                    </label>
                    <label>
                      Rok
                      <input value={it.year} maxLength={20} inputMode="numeric" onChange={(e) => edit(it.id, { year: e.target.value })} />
                    </label>
                    <label>
                      Opis dla czytników ekranu
                      <input value={it.alt} maxLength={500} onChange={(e) => edit(it.id, { alt: e.target.value })} />
                    </label>
                    {(it.camera || it.lens) && <p className="adm-exif">{[it.camera, it.lens].filter(Boolean).join(" · ")}</p>}
                    <div className="adm-row">
                      <button className="adm-icon" aria-label="Przesuń wcześniej" onClick={() => move(it.id, -1)} disabled={idx === 0}>
                        ↑
                      </button>
                      <button className="adm-icon" aria-label="Przesuń później" onClick={() => move(it.id, 1)} disabled={idx === list.length - 1}>
                        ↓
                      </button>
                      <select
                        aria-label="Gdzie pokazać"
                        value={it.placement}
                        onChange={(e) => setPlacement(it.id, e.target.value as Placement)}
                      >
                        <option value="hero">Nagłówek</option>
                        <option value="gallery">Galeria</option>
                        <option value="hidden">Ukryte</option>
                      </select>
                      <button className="adm-icon adm-danger" aria-label="Usuń zdjęcie" onClick={() => remove(it.id)}>
                        ✕
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
