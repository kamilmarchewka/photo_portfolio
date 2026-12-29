"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSession, saveLayout, deletePhoto } from "../actions";
import { imageUrl, HERO_SLOTS } from "@/lib/images";
import { PLACEMENTS } from "@/lib/placements";
import type { Placement } from "@/db/schema";
import AddPhotos from "./AddPhotos";
import { Cross, dropFiles, Notice, PickFiles, PublishBar, SessionSelect, type Message, type SessionOption } from "./shared";
import { useDraft } from "./use-draft";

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
  sessionId: string | null;
};

/** Keeps the edits, drops photos deleted on the server and appends new ones. */
function merge(cur: Item[], next: Item[], prev: Item[]) {
  const ids = new Set(next.map((i) => i.id));
  const known = new Set(prev.map((i) => i.id));
  return [...cur.filter((i) => ids.has(i.id)), ...next.filter((i) => !known.has(i.id))];
}

/** Every edited photo is one change, and so is a new order within a section. */
function countChanges(value: Item[], server: Item[]) {
  if (value === server) return 0;
  const before = new Map(server.map((i) => [i.id, i]));
  const after = new Map(value.map((i) => [i.id, i]));
  let n = 0;
  for (const i of value) {
    const b = before.get(i.id);
    if (
      b &&
      (b.placement !== i.placement ||
        b.sessionId !== i.sessionId ||
        b.title !== i.title.trim() ||
        b.year !== i.year.trim() ||
        b.alt !== i.alt.trim())
    )
      n++;
  }
  for (const { key } of PLACEMENTS) {
    const stayed = (list: Item[]) =>
      list.filter((i) => before.get(i.id)?.placement === key && after.get(i.id)?.placement === key).map((i) => i.id);
    if (stayed(value).join() !== stayed(server).join()) n++;
  }
  return n;
}

export default function PhotoManager({ initial, sessions }: { initial: Item[]; sessions: SessionOption[] }) {
  const router = useRouter();
  const draft = useDraft(initial, merge, countChanges);
  const items = draft.value;
  const [tab, setTab] = useState<Placement>("gallery");
  const [selected, setSelected] = useState<string | null>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, startBusy] = useTransition();
  const dragId = useRef<string | null>(null);

  const list = items.filter((i) => i.placement === tab);
  const photo = items.find((i) => i.id === selected);
  const place = photo ? items.filter((i) => i.placement === photo.placement).indexOf(photo) : -1;
  const count = (p: Placement) => items.filter((i) => i.placement === p).length;
  const titles = new Map(sessions.map((s) => [s.id, s.title]));

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  function change(edit: (cur: Item[]) => Item[], key?: string) {
    setMessage(null);
    draft.change(edit, key);
  }
  const edit = (id: string, patch: Partial<Item>, key?: string) =>
    change((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)), key);

  /** False (and a message) when the photo would not fit at the top of the page. */
  function fits(it: Item, placement: Placement) {
    if (placement !== "hero" || it.placement === "hero" || count("hero") < HERO_SLOTS) return true;
    setMessage({ kind: "error", text: `Na starcie mieści się ${HERO_SLOTS} zdjęć. Najpierw przenieś stamtąd któreś zdjęcie.` });
    return false;
  }

  function setPlacement(it: Item, placement: Placement) {
    if (it.placement === placement || !fits(it, placement)) return;
    change((cur) => [...cur.filter((i) => i.id !== it.id), { ...it, placement }]);
    setTab(placement);
  }

  /** Puts a photo in the place of another one of the same section. */
  function moveTo(id: string, targetId: string) {
    if (id === targetId) return;
    change((cur) => {
      const it = cur.find((i) => i.id === id)!;
      const target = cur.findIndex((i) => i.id === targetId);
      const rest = cur.filter((i) => i.id !== id);
      rest.splice(target, 0, it);
      return rest;
    });
  }

  function step(it: Item, dir: -1 | 1) {
    const next = items.filter((i) => i.placement === it.placement)[place + dir];
    if (next) moveTo(it.id, next.id);
  }

  async function newSession(it: Item) {
    const title = window.prompt("Tytuł nowej sesji:", it.title);
    if (!title?.trim()) return;
    const res = await createSession(title);
    if (!res.session) return setMessage({ kind: "error", text: res.error });
    edit(it.id, { sessionId: res.session.id });
    setMessage({ kind: "ok", text: `Sesja „${res.session.title}” jest gotowa. Pojawi się na stronie, gdy będzie miała co najmniej 2 zdjęcia.` });
  }

  function publish() {
    startBusy(async () => {
      const res = await saveLayout(
        items.map(({ id, placement, title, year, alt, sessionId }) => ({ id, placement, title, year, alt, sessionId })),
      );
      if ("error" in res) return setMessage({ kind: "error", text: res.error ?? "Nie udało się zapisać." });
      draft.published();
      setMessage({ kind: "ok", text: "Opublikowano. Strona jest już zaktualizowana." });
    });
  }

  async function remove(it: Item) {
    if (!window.confirm("Usunąć to zdjęcie na stałe? Tego nie da się cofnąć.")) return;
    await deletePhoto(it.id);
    setSelected(null);
    router.refresh();
  }

  if (files) {
    return (
      <AddPhotos
        files={files}
        sessions={sessions}
        heroFree={HERO_SLOTS - count("hero")}
        placement={tab}
        onClose={(added, placement) => {
          setFiles(null);
          if (!added) return;
          setTab(placement);
          setMessage({ kind: "ok", text: "Zdjęcia są dodane i widoczne na stronie zgodnie z ustawieniem." });
          router.refresh();
        }}
      />
    );
  }

  const pick = (f: File[]) => {
    if (!f.length) return;
    setSelected(null);
    setMessage(null);
    setFiles(f);
  };

  return (
    <div className="adm-page" data-open={!!photo} {...dropFiles(pick)}>
      <div className="adm-bar">
        <h1>Zdjęcia</h1>
        <PickFiles onFiles={pick} className="adm-btn adm-btn-primary">
          Dodaj zdjęcia
        </PickFiles>
      </div>
      <div className="adm-bar">
        <div className="adm-tabs" role="group" aria-label="Miejsce na stronie">
          {PLACEMENTS.map((p) => (
            <button
              key={p.key}
              aria-pressed={tab === p.key}
              onClick={() => setTab(p.key)}
              onDragOver={(e) => dragId.current && e.preventDefault()}
              onDrop={(e) => {
                const it = items.find((i) => i.id === dragId.current);
                dragId.current = null;
                if (!it) return;
                e.preventDefault();
                e.stopPropagation();
                setPlacement(it, p.key);
              }}
            >
              {p.label} {p.key === "hero" ? `${count("hero")} / ${HERO_SLOTS}` : count(p.key)}
            </button>
          ))}
        </div>
        <span className="adm-hint adm-mouse">Przeciągnij, żeby zmienić kolejność</span>
      </div>
      <p className="adm-hint">{PLACEMENTS.find((p) => p.key === tab)!.hint}</p>
      <Notice message={message} />

      <ol className="adm-wall">
        {list.map((it, k) => {
          const r = it.orientation === "landscape" ? 1.5 : 2 / 3;
          return (
            <li
              key={it.id}
              style={{ "--r": r } as React.CSSProperties}
              onDragOver={(e) => dragId.current && e.preventDefault()}
              onDrop={(e) => {
                if (!dragId.current) return;
                e.preventDefault();
                e.stopPropagation();
                moveTo(dragId.current, it.id);
                dragId.current = null;
              }}
            >
              <button
                className="adm-photo"
                draggable
                aria-pressed={selected === it.id}
                aria-label={`${k + 1}. ${it.title || "Zdjęcie bez tytułu"}`}
                onClick={() => setSelected(selected === it.id ? null : it.id)}
                onDragStart={(e) => {
                  dragId.current = it.id;
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", it.id);
                }}
                onDragEnd={() => (dragId.current = null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl(it, it.widths[0])} alt="" loading="lazy" draggable={false} />
                {it.sessionId && titles.has(it.sessionId) && <span className="adm-tag">{titles.get(it.sessionId)}</span>}
              </button>
            </li>
          );
        })}
        <li className="adm-wall-end">
          <PickFiles onFiles={pick} className="adm-drop">
            {list.length ? "Dodaj lub upuść zdjęcia" : "Upuść tu zdjęcia albo kliknij, żeby je wybrać"}
          </PickFiles>
        </li>
      </ol>

      {photo && (
        <aside className="adm-panel" aria-label="Wybrane zdjęcie">
          <div className="adm-panel-top">
            <b>{photo.title || "Bez tytułu"}</b>
            <button className="adm-icon" aria-label="Zamknij" onClick={() => setSelected(null)}>
              <Cross />
            </button>
          </div>
          <div className="adm-fields">
            <div className="adm-preview">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(photo, photo.widths[0])} alt="" />
            </div>
            <label>
              Tytuł
              <input value={photo.title} maxLength={200} onChange={(e) => edit(photo.id, { title: e.target.value }, `title:${photo.id}`)} />
            </label>
            <label>
              Rok
              <input value={photo.year} maxLength={20} inputMode="numeric" onChange={(e) => edit(photo.id, { year: e.target.value }, `year:${photo.id}`)} />
            </label>
            <label>
              Gdzie pokazać
              <select value={photo.placement} onChange={(e) => setPlacement(photo, e.target.value as Placement)}>
                {PLACEMENTS.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Po kliknięciu otwiera sesję
              <SessionSelect
                value={photo.sessionId}
                none="Nie, tylko powiększenie"
                sessions={sessions}
                onChange={(sessionId) => edit(photo.id, { sessionId })}
                onCreate={() => newSession(photo)}
              />
            </label>
            <label>
              Opis dla niewidomych
              <input value={photo.alt} maxLength={500} placeholder="Co widać na zdjęciu" onChange={(e) => edit(photo.id, { alt: e.target.value }, `alt:${photo.id}`)} />
            </label>
            <div className="adm-order">
              <span>
                Miejsce {place + 1} z {count(photo.placement)}
              </span>
              <button className="adm-icon" aria-label="Przesuń wcześniej" onClick={() => step(photo, -1)} disabled={place === 0}>
                ←
              </button>
              <button className="adm-icon" aria-label="Przesuń później" onClick={() => step(photo, 1)} disabled={place === count(photo.placement) - 1}>
                →
              </button>
            </div>
            {(photo.camera || photo.lens) && <p>{[photo.camera, photo.lens].filter(Boolean).join(", ")}</p>}
            <button className="adm-btn adm-danger" onClick={() => remove(photo)}>
              Usuń zdjęcie
            </button>
          </div>
        </aside>
      )}
      <PublishBar changes={draft.changes} busy={busy} onUndo={draft.undo} onPublish={publish} />
    </div>
  );
}
