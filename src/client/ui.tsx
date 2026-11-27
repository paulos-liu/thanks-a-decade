import { useEffect, useRef, useState } from "react";
import type { Standing } from "../game/view";

export function spaced(code: string) {
  return code.split("").join(" ");
}

export function SpeedMeter({ openedAt, serverNow, windowMs }: { openedAt: number; serverNow: number; windowMs: number }) {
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
      <span style={{ transform: `scaleX(${left})` }} />
      <p>{left > 0 ? "Exact and fast still adds a little." : "The speed bonus is gone. Accuracy still counts."}</p>
    </div>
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

export function TalkRing() {
  return (
    <div className="talk">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15.5" />
        <circle className="drain" cx="18" cy="18" r="15.5" />
      </svg>
      <p>Tell the table. Take about a minute.</p>
    </div>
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
