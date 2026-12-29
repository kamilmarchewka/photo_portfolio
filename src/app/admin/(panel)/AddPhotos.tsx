"use client";

import { useState } from "react";
import { createSession } from "../actions";
import { HERO_SLOTS } from "@/lib/images";
import { photoCount } from "@/lib/sessions";
import { PLACEMENTS } from "@/lib/placements";
import { uploadAll, type UploadJob, type UploadStatus } from "@/lib/upload-client";
import type { Placement } from "@/db/schema";
import { Cross, dropFiles, Notice, PickFiles, SessionSelect, type Message, type SessionOption } from "./shared";
import { useUnsaved } from "./use-draft";

type Row = { key: string; file: File; url: string; job: UploadJob | null };
const PROGRESS: Record<UploadStatus, number> = { czekam: 0, przetwarzam: 35, wysyłam: 70, gotowe: 100, błąd: 0 };

let nextKey = 0;
const toRows = (files: File[]): Row[] =>
  files.map((file) => ({ key: String(nextKey++), file, url: URL.createObjectURL(file), job: null }));

/** The chosen files with settings shared by all of them. Nothing is sent before the button is pressed. */
export default function AddPhotos({
  files,
  sessions,
  heroFree,
  placement: startPlacement,
  sessionId: startSession = null,
  onClose,
}: {
  files: File[];
  sessions: SessionOption[];
  /** Free places at the top of the home page. */
  heroFree: number;
  placement: Placement;
  sessionId?: string | null;
  /** `added` is false when cancelled. */
  onClose: (added: boolean, placement: Placement) => void;
}) {
  const [rows, setRows] = useState(() => toRows(files));
  const [placement, setPlacement] = useState<Placement>(
    startPlacement === "hero" && files.length > heroFree ? "gallery" : startPlacement,
  );
  const [sessionId, setSessionId] = useState(startSession);
  const [year, setYear] = useState("");
  const [sending, setSending] = useState(false);
  const [added, setAdded] = useState(0);
  const [message, setMessage] = useState<Message>(null);
  useUnsaved(sending);

  const free = heroFree - (placement === "hero" ? added : 0);
  const tooMany = placement === "hero" && rows.length > free;
  const add = (more: File[]) => !sending && setRows((r) => [...r, ...toRows(more)]);

  function close(done: boolean) {
    rows.forEach((r) => URL.revokeObjectURL(r.url));
    onClose(done, placement);
  }

  async function newSession() {
    const title = window.prompt("Tytuł nowej sesji:");
    if (!title?.trim()) return;
    const res = await createSession(title);
    if (res.session) setSessionId(res.session.id);
    else setMessage({ kind: "error", text: res.error });
  }

  async function send() {
    setSending(true);
    setMessage(null);
    const batch = rows.map((r) => ({ ...r, job: { status: "czekam" } as UploadJob }));
    setRows(batch);
    const failed = await uploadAll(
      batch.map((r) => r.file),
      { placement, sessionId, year },
      (k, job) => setRows((cur) => cur.map((r) => (r.key === batch[k].key ? { ...r, job } : r))),
    );
    setSending(false);
    if (!failed) return close(true);
    // Keep only what still has to be sent, so that a retry does not add anything twice.
    setAdded((n) => n + batch.length - failed);
    setRows((cur) => cur.filter((r) => r.job?.status !== "gotowe"));
    setMessage({ kind: "error", text: `Nie udało się dodać: ${photoCount(failed)}. Pozostałe są już na miejscu.` });
  }

  return (
    <div className="adm-page" {...dropFiles(add)}>
      <div className="adm-bar">
        <h1>{rows.length ? `Dodajesz ${photoCount(rows.length)}` : "Dodaj zdjęcia"}</h1>
        <button className="adm-btn" onClick={() => close(added > 0)} disabled={sending}>
          <Cross /> {added ? "Zamknij" : "Anuluj"}
        </button>
      </div>
      <Notice message={message} />
      <div className="adm-add">
        <div>
          <ul className="adm-files">
            {rows.map((r) => (
              <li key={r.key} data-wait={!!r.job && r.job.status !== "gotowe"}>
                <div className="adm-file">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.url} alt="" />
                  {r.job && <span className="adm-progress" style={{ width: `${PROGRESS[r.job.status]}%` }} />}
                  {!sending && (
                    <button className="adm-icon" aria-label={`Nie dodawaj ${r.file.name}`} onClick={() => {
                      URL.revokeObjectURL(r.url);
                      setRows((cur) => cur.filter((x) => x.key !== r.key));
                    }}>
                      <Cross />
                    </button>
                  )}
                </div>
                <div className="adm-file-name">
                  <span title={r.file.name}>{r.file.name}</span>
                  {r.job && <span className={r.job.status === "błąd" ? "adm-error" : undefined}>{r.job.status}</span>}
                </div>
                {r.job?.error && <p className="adm-error">{r.job.error}</p>}
              </li>
            ))}
          </ul>
          {!sending && (
            <div className="adm-drop">
              <b>Upuść tu {rows.length ? "więcej zdjęć" : "zdjęcia"}</b>
              <span>albo wybierz je z dysku</span>
              <PickFiles onFiles={add}>Wybierz pliki</PickFiles>
            </div>
          )}
        </div>
        <fieldset className="adm-fields" disabled={sending}>
          <h2>Ustaw dla wszystkich</h2>
          <div className="adm-field">
            <span id="add-where">Gdzie pokazać</span>
            <div className="adm-tabs" role="group" aria-labelledby="add-where">
              {PLACEMENTS.map((p) => (
                <button type="button" key={p.key} aria-pressed={placement === p.key} onClick={() => setPlacement(p.key)}>
                  {p.label}
                </button>
              ))}
            </div>
            {tooMany ? (
              <p className="adm-error" role="alert">
                Na starcie mieści się {HERO_SLOTS} zdjęć, a wolne miejsca: {Math.max(0, free)}.
              </p>
            ) : (
              <p>{PLACEMENTS.find((p) => p.key === placement)!.hint}</p>
            )}
          </div>
          <label>
            Sesja
            <SessionSelect value={sessionId} none="Bez sesji" sessions={sessions} onChange={setSessionId} onCreate={newSession} />
          </label>
          <label>
            Rok
            <input value={year} maxLength={20} inputMode="numeric" placeholder="Z danych zdjęcia" onChange={(e) => setYear(e.target.value)} />
          </label>
          <p>Tytuły możesz wpisać później. Zdjęcia są zmniejszane, a dane o miejscu (GPS) usuwane.</p>
          <button type="button" className="adm-btn adm-btn-acc adm-btn-big" onClick={send} disabled={!rows.length || tooMany || sending}>
            {sending
              ? `Dodawanie… ${rows.filter((r) => r.job?.status === "gotowe").length} / ${rows.length}`
              : added
                ? "Spróbuj ponownie"
                : `Dodaj ${photoCount(rows.length)}`}
          </button>
        </fieldset>
      </div>
    </div>
  );
}
