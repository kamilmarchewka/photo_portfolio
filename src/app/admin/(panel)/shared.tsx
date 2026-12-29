"use client";

import { useRef } from "react";
import { plural } from "@/lib/placements";

export type Message = { kind: "ok" | "error"; text: string } | null;
export type SessionOption = { id: string; title: string };

export const Cross = () => (
  <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M3 3l12 12M15 3 3 15" />
  </svg>
);

export function Notice({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <p className={message.kind === "ok" ? "adm-ok" : "adm-error"} role={message.kind === "ok" ? "status" : "alert"}>
      {message.text}
    </p>
  );
}

/** Undo and publish; shown only while something waits for publishing. */
export function PublishBar({ changes, busy, onUndo, onPublish }: { changes: number; busy: boolean; onUndo: () => void; onPublish: () => void }) {
  if (!changes && !busy) return null;
  return (
    <div className="adm-publish">
      <button className="adm-btn" onClick={onUndo} disabled={busy}>
        Cofnij
      </button>
      <button className="adm-btn adm-btn-acc" onClick={onPublish} disabled={busy}>
        {busy ? "Publikowanie…" : `Opublikuj ${plural(changes, "zmianę", "zmiany", "zmian")}`}
      </button>
    </div>
  );
}

/** A button that opens the file picker. */
export function PickFiles({ onFiles, className = "adm-btn", children }: { onFiles: (f: File[]) => void; className?: string; children: React.ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/avif"
        multiple
        hidden
        onChange={(e) => {
          onFiles(imagesOf(e.target.files));
          e.target.value = "";
        }}
      />
    </>
  );
}

const imagesOf = (list: FileList | null) => [...(list ?? [])].filter((f) => f.type.startsWith("image/"));

/** Makes an element accept image files dropped from the computer. */
export function dropFiles(onFiles: (f: File[]) => void) {
  return {
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes("Files")) e.preventDefault();
    },
    onDrop: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      onFiles(imagesOf(e.dataTransfer.files));
    },
  };
}

/** Picks a session, or creates one on the spot. */
export function SessionSelect({
  value,
  none,
  sessions,
  disabled,
  onChange,
  onCreate,
}: {
  value: string | null;
  /** Label of the empty choice. */
  none: string;
  sessions: SessionOption[];
  disabled?: boolean;
  onChange: (id: string | null) => void;
  onCreate: () => void;
}) {
  return (
    <select value={value ?? ""} disabled={disabled} onChange={(e) => (e.target.value === "new" ? onCreate() : onChange(e.target.value || null))}>
      <option value="">{none}</option>
      {sessions.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ))}
      <option value="new">+ Nowa sesja…</option>
    </select>
  );
}
