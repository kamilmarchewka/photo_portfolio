"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSession, deleteSession, saveSessions } from "../../actions";
import { imageUrl } from "@/lib/images";
import { MIN_SESSION_PHOTOS, photoCount, sessionPath } from "@/lib/sessions";
import type { Placement } from "@/db/schema";
import AddPhotos from "../AddPhotos";
import { Cross, dropFiles, Notice, PickFiles, PublishBar, type Message } from "../shared";
import { useDraft } from "../use-draft";

type Shot = { id: string; widths: number[]; ext: string; title: string; orientation: "portrait" | "landscape"; placement: Placement };
type Item = { id: string; slug: string; title: string; year: string; description: string; photos: Shot[] };

/** Keeps the edits, drops what was deleted on the server and appends new sessions and photos. */
function merge(cur: Item[], next: Item[], prev: Item[]) {
  const old = new Map(prev.map((s) => [s.id, s]));
  const kept = cur.flatMap((s) => {
    const now = next.find((x) => x.id === s.id);
    if (!now) return [];
    const ids = new Set(now.photos.map((p) => p.id));
    const known = new Set(old.get(s.id)?.photos.map((p) => p.id));
    return [{ ...s, photos: [...s.photos.filter((p) => ids.has(p.id)), ...now.photos.filter((p) => !known.has(p.id))] }];
  });
  return [...kept, ...next.filter((s) => !old.has(s.id))];
}

/** Every edited session is one change, and so is a new order of the sessions. */
function countChanges(value: Item[], server: Item[]) {
  if (value === server) return 0;
  const before = new Map(server.map((s) => [s.id, s]));
  const ids = (list: { id: string }[]) => list.map((x) => x.id).join();
  let n = ids(value) === ids(server) ? 0 : 1;
  for (const s of value) {
    const b = before.get(s.id);
    if (
      b &&
      (b.title !== s.title.trim() ||
        b.year !== s.year.trim() ||
        b.description !== s.description.trim() ||
        ids(b.photos) !== ids(s.photos))
    )
      n++;
  }
  return n;
}

export default function SessionManager({ initial, heroFree }: { initial: Item[]; heroFree: number }) {
  const router = useRouter();
  const draft = useDraft(initial, merge, countChanges);
  const items = draft.value;
  const [openId, setOpenId] = useState<string | null>(null);
  const [shotId, setShotId] = useState<string | null>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, startBusy] = useTransition();
  const drag = useRef<{ kind: "photo" | "session"; id: string } | null>(null);
  const editor = useRef<HTMLElement>(null);

  const open = items.find((s) => s.id === openId) ?? items[0];
  const k = open ? items.indexOf(open) : -1;
  const at = open?.photos.findIndex((p) => p.id === shotId) ?? -1;
  const shot = open?.photos[at];

  function change(edit: (cur: Item[]) => Item[], key?: string) {
    setMessage(null);
    draft.change(edit, key);
  }
  const edit = (patch: Partial<Item>, key?: string) =>
    change((cur) => cur.map((s) => (s.id === open.id ? { ...s, ...patch } : s)), key);

  function moveSession(id: string, to: number) {
    change((cur) => {
      const s = cur.find((x) => x.id === id)!;
      const rest = cur.filter((x) => x.id !== id);
      rest.splice(to, 0, s);
      return rest;
    });
  }

  function movePhoto(id: string, to: number) {
    const photo = open.photos.find((p) => p.id === id);
    if (!photo || open.photos[to]?.id === id) return;
    const rest = open.photos.filter((p) => p.id !== id);
    rest.splice(to, 0, photo);
    edit({ photos: rest });
  }

  function show(id: string) {
    setOpenId(id);
    setShotId(null);
    // On a phone the list sits above the editor.
    if (window.matchMedia("(max-width: 900px)").matches) editor.current?.scrollIntoView({ behavior: "smooth" });
  }

  function create(e: React.FormEvent) {
    e.preventDefault();
    startBusy(async () => {
      const res = await createSession(newTitle ?? "");
      if (!res.session) return setMessage({ kind: "error", text: res.error });
      setNewTitle(null);
      setOpenId(res.session.id);
      setShotId(null);
      setMessage({ kind: "ok", text: `Sesja „${res.session.title}” jest gotowa. Dodaj do niej zdjęcia.` });
    });
  }

  function publish() {
    startBusy(async () => {
      const res = await saveSessions(
        items.map(({ id, title, year, description, photos }) => ({ id, title, year, description, photoIds: photos.map((p) => p.id) })),
      );
      if ("error" in res) return setMessage({ kind: "error", text: res.error ?? "Nie udało się zapisać." });
      draft.published();
      setMessage({ kind: "ok", text: "Opublikowano. Strona jest już zaktualizowana." });
    });
  }

  function remove() {
    if (!window.confirm(`Usunąć sesję „${open.title}”? Zdjęcia zostaną w bibliotece, ale podstrona zniknie. Tego nie da się cofnąć.`)) return;
    startBusy(async () => {
      await deleteSession(open.id);
      setOpenId(null);
      setMessage(null);
    });
  }

  if (files && open) {
    return (
      <AddPhotos
        files={files}
        sessions={items}
        heroFree={heroFree}
        placement="hidden"
        sessionId={open.id}
        onClose={(added) => {
          setFiles(null);
          if (!added) return;
          setMessage({ kind: "ok", text: "Zdjęcia są dodane." });
          router.refresh();
        }}
      />
    );
  }

  const pick = (f: File[]) => {
    if (!f.length) return;
    setMessage(null);
    setFiles(f);
  };

  return (
    <div className="adm-sessions">
      <div className="adm-list">
        <h1>Sesje</h1>
        {newTitle === null ? (
          <button className="adm-btn adm-btn-primary" onClick={() => setNewTitle("")}>
            Nowa sesja
          </button>
        ) : (
          <form className="adm-new" onSubmit={create}>
            <label>
              Tytuł nowej sesji
              <input value={newTitle} maxLength={200} required autoFocus onChange={(e) => setNewTitle(e.target.value)} />
            </label>
            <button className="adm-btn adm-btn-primary" disabled={busy}>
              Utwórz
            </button>
            <button type="button" className="adm-btn" onClick={() => setNewTitle(null)}>
              Anuluj
            </button>
          </form>
        )}
        <ol>
          {items.map((s, i) => {
            const cover = s.photos[0];
            return (
              <li
                key={s.id}
                onDragOver={(e) => drag.current?.kind === "session" && e.preventDefault()}
                onDrop={(e) => {
                  if (drag.current?.kind !== "session") return;
                  e.preventDefault();
                  if (drag.current.id !== s.id) moveSession(drag.current.id, i);
                  drag.current = null;
                }}
              >
                <button
                  className="adm-list-item"
                  aria-current={s === open}
                  draggable
                  onClick={() => show(s.id)}
                  onDragStart={(e) => {
                    drag.current = { kind: "session", id: s.id };
                    e.dataTransfer.setData("text/plain", s.id);
                  }}
                  onDragEnd={() => (drag.current = null)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover ? <img src={imageUrl(cover, cover.widths[0])} alt="" draggable={false} /> : <i />}
                  <span>
                    <b>{s.title || "Bez tytułu"}</b>
                    {s.photos.length < MIN_SESSION_PHOTOS && "Szkic, "}
                    {photoCount(s.photos.length)}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {!open ? (
        <section className="adm-editor">
          <Notice message={message} />
          <p className="adm-hint">Nie ma jeszcze żadnej sesji. Sesja to podstrona, którą otwiera zdjęcie ze strony głównej.</p>
        </section>
      ) : (
        <section className="adm-editor" ref={editor} aria-label={`Sesja ${open.title}`} {...dropFiles(pick)}>
          <Notice message={message} />
          {open.photos.length < MIN_SESSION_PHOTOS ? (
            <p className="adm-error">Szkic: podstrona pojawi się, gdy sesja będzie miała co najmniej 2 zdjęcia.</p>
          ) : (
            <p>
              <a className="adm-btn" href={sessionPath(open.slug)} target="_blank" rel="noreferrer">
                Zobacz sesję ↗
              </a>
            </p>
          )}
          <label className="adm-title">
            Tytuł
            <input value={open.title} maxLength={200} onChange={(e) => edit({ title: e.target.value }, `title:${open.id}`)} />
          </label>
          <div className="adm-pair">
            <label>
              Rok
              <input value={open.year} maxLength={20} onChange={(e) => edit({ year: e.target.value }, `year:${open.id}`)} />
            </label>
            <label>
              Opis
              <textarea rows={2} value={open.description} maxLength={2000} onChange={(e) => edit({ description: e.target.value }, `description:${open.id}`)} />
            </label>
          </div>

          <ol className="adm-wall adm-wall-small">
            {open.photos.map((p, i) => (
              <li
                key={p.id}
                style={{ "--r": p.orientation === "landscape" ? 1.5 : 2 / 3 } as React.CSSProperties}
                onDragOver={(e) => drag.current?.kind === "photo" && e.preventDefault()}
                onDrop={(e) => {
                  if (drag.current?.kind !== "photo") return;
                  e.preventDefault();
                  e.stopPropagation();
                  movePhoto(drag.current.id, i);
                  drag.current = null;
                }}
              >
                <button
                  className="adm-photo"
                  draggable
                  aria-pressed={p.id === shotId}
                  aria-label={`${i + 1}. ${p.title || "Zdjęcie bez tytułu"}`}
                  onClick={() => setShotId(p.id === shotId ? null : p.id)}
                  onDragStart={(e) => {
                    drag.current = { kind: "photo", id: p.id };
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", p.id);
                  }}
                  onDragEnd={() => (drag.current = null)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageUrl(p, p.widths[0])} alt="" loading="lazy" draggable={false} />
                  {i === 0 && <span className="adm-tag">Okładka</span>}
                </button>
              </li>
            ))}
            <li className="adm-wall-end">
              <PickFiles onFiles={pick} className="adm-drop">
                Dodaj lub upuść zdjęcia do tej sesji
              </PickFiles>
            </li>
          </ol>

          {shot ? (
            <div className="adm-shot">
              <b>{shot.title || "Bez tytułu"}</b>
              <button className="adm-btn" onClick={() => movePhoto(shot.id, 0)} disabled={at === 0}>
                Ustaw jako okładkę
              </button>
              <button className="adm-icon" aria-label="Przesuń wcześniej" onClick={() => movePhoto(shot.id, at - 1)} disabled={at === 0}>
                ←
              </button>
              <button className="adm-icon" aria-label="Przesuń później" onClick={() => movePhoto(shot.id, at + 1)} disabled={at === open.photos.length - 1}>
                →
              </button>
              <button
                className="adm-btn"
                title="Zdjęcie zostanie w zakładce Zdjęcia"
                onClick={() => {
                  edit({ photos: open.photos.filter((p) => p.id !== shot.id) });
                  setShotId(null);
                }}
              >
                <Cross /> Wyjmij z sesji
              </button>
            </div>
          ) : (
            open.photos.length > 0 && <p className="adm-hint">Kliknij zdjęcie, żeby zmienić jego miejsce, ustawić je jako okładkę albo wyjąć z sesji.<span className="adm-mouse"> Kolejność zmienisz też przeciąganiem.</span></p>
          )}

          <div className="adm-foot">
            <span>
              Sesja {k + 1} z {items.length}
            </span>
            <button className="adm-icon" aria-label="Przesuń sesję wcześniej" onClick={() => moveSession(open.id, k - 1)} disabled={k === 0}>
              ↑
            </button>
            <button className="adm-icon" aria-label="Przesuń sesję później" onClick={() => moveSession(open.id, k + 1)} disabled={k === items.length - 1}>
              ↓
            </button>
            <button className="adm-btn adm-danger" onClick={remove} disabled={busy}>
              Usuń sesję
            </button>
          </div>
        </section>
      )}
      <PublishBar changes={draft.changes} busy={busy && draft.changes > 0} onUndo={draft.undo} onPublish={publish} />
    </div>
  );
}
