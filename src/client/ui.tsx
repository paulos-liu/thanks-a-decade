import { useEffect, useRef, useState } from "react";
import type { Snapshot, Standing } from "../game/view";
import { downloadBooklet } from "./booklet";

export function spaced(code: string) {
  return code.split("").join(" ");
}

export function SpeedMeter({
  openedAt,
  serverNow,
  windowMs,
  hint = "memory",
}: {
  openedAt: number;
  serverNow: number;
  windowMs: number;
  hint?: "memory" | "trivia";
}) {
  const skew = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    skew.current = serverNow - Date.now();
  }, [serverNow]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, Math.min(1, 1 - (now + skew.current - openedAt) / windowMs));
  return (
    <div className="speed">
      <span className="meter">
        <span style={{ transform: `scaleX(${left})` }} />
      </span>
      <p>{left > 0 ? "Speed bonus." : "Speed over."}</p>
    </div>
  );
}

export function ScoreBars({ rows }: { rows: Standing[] }) {
  const top = Math.max(1, ...rows.map((row) => row.points));
  if (rows.length === 0) return null;
  return (
    <ol className="bars" aria-label="Scores">
      {rows.map((row) => (
        <li key={row.playerId}>
          <span>{row.name}</span>
          <span className="track">
            <span className="fill" style={{ transform: `scaleX(${row.points / top})` }} />
          </span>
          <strong>{row.points}</strong>
        </li>
      ))}
    </ol>
  );
}

export function Bowls({ rows }: { rows: Standing[] }) {
  const previous = useRef<Record<string, number>>({});
  const [popped, setPopped] = useState<string | null>(null);
  useEffect(() => {
    const hit = rows.find((row) => row.points > (previous.current[row.playerId] ?? 0));
    for (const row of rows) previous.current[row.playerId] = row.points;
    if (!hit) return;
    setPopped(hit.playerId);
    const id = window.setTimeout(() => setPopped(null), 700);
    return () => window.clearTimeout(id);
  }, [rows]);
  if (rows.length === 0) return null;
  return (
    <ol className="bowls">
      {rows.map((row) => (
        <li key={row.playerId} className={popped === row.playerId ? "pop" : ""}>
          <strong>{row.points}</strong>
          <em>{row.name}</em>
        </li>
      ))}
    </ol>
  );
}

export function TalkRing({ endsAt, serverNow, durationMs }: { endsAt: number; serverNow: number; durationMs: number }) {
  const skew = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    skew.current = serverNow - Date.now();
  }, [serverNow]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  const remaining = Math.max(0, endsAt - (now + skew.current));
  const span = durationMs > 0 ? durationMs : 1;
  const offset = 97 * Math.max(0, Math.min(1, 1 - remaining / span));
  return (
    <div className="talk">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15.5" />
        <circle className="drain" cx="18" cy="18" r="15.5" style={{ strokeDashoffset: offset }} />
      </svg>
      <p>Tell it.</p>
    </div>
  );
}

export function BookletButton({ view }: { view: Snapshot }) {
  const [href, setHref] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [filename, setFilename] = useState("thanks-a-decade.pdf");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const viewRef = useRef(view);
  viewRef.current = view;
  const key = [
    view.code,
    view.memories.map((memory) => `${memory.id}|${memory.told ? 1 : 0}|${memory.photoUrl ?? ""}|${memory.text}`).join("\n"),
    view.standings.map((row) => `${row.playerId}:${row.points}`).join(","),
    attempt,
  ].join("~");
  useEffect(() => {
    let dead = false;
    let objectUrl = "";
    setHref(null);
    setFile(null);
    setFailed(false);
    void downloadBooklet(viewRef.current)
      .then(({ bytes, filename: name }) => {
        if (dead) return;
        const copy = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(copy).set(bytes);
        const blob = new Blob([copy], { type: "application/pdf" });
        objectUrl = URL.createObjectURL(blob);
        setFilename(name);
        setFile(new File([blob], name, { type: "application/pdf" }));
        setHref(objectUrl);
      })
      .catch(() => {
        if (!dead) setFailed(true);
      });
    return () => {
      dead = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key]);
  if (!href || !file) {
    return (
      <button type="button" className="secondary" disabled={!failed} onClick={() => setAttempt((value) => value + 1)}>
        {failed ? "Try again" : "Preparing…"}
      </button>
    );
  }
  return (
    <a
      className="secondary"
      href={href}
      download={filename}
      onClick={(event) => {
        const payload = { files: [file], title: "Thanks a Decade" };
        const touch = navigator.maxTouchPoints > 0;
        if (!touch || typeof navigator.share !== "function" || !navigator.canShare?.(payload)) return;
        event.preventDefault();
        void navigator.share(payload).catch(() => {
          const link = document.createElement("a");
          link.href = href;
          link.download = filename;
          link.click();
        });
      }}
    >
      Download
    </a>
  );
}

export function ErrorNote({ message, onClose }: { message: string | null; onClose: () => void }) {
  if (!message) return null;
  return (
    <p className="error" role="alert">
      {message}
      <button type="button" onClick={onClose}>
        Dismiss
      </button>
    </p>
  );
}
