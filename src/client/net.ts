import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "../game/view";

export function useRoom(code: string, role: "host" | "player") {
  const [view, setView] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const socket = useRef<WebSocket | null>(null);

  const send = useCallback((message: unknown) => {
    const ws = socket.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const connect = () => {
      const protocol = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${protocol}://${location.host}/api/rooms/${code}/ws`);
      socket.current = ws;
      ws.onopen = () => {
        setOpen(true);
        if (role === "host") {
          const token = sessionStorage.getItem(`thanks-host:${code}`);
          ws.send(JSON.stringify(token ? { type: "hello", role: "host", token } : { type: "hello", role: "audience" }));
          return;
        }
        const token = localStorage.getItem(`thanks-player:${code}`);
        ws.send(JSON.stringify(token ? { type: "hello", role: "player", token } : { type: "hello", role: "audience" }));
      };
      ws.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as { type: string; view?: Snapshot; message?: string };
        if (message.type === "state" && message.view) {
          setView(message.view);
          if (message.view.you?.token) localStorage.setItem(`thanks-player:${code}`, message.view.you.token);
          setError(null);
        }
        if (message.type === "error" && message.message) {
          setError(message.message);
          if (message.message === "This table does not exist.") {
            stopped = true;
            ws.close();
          }
        }
      };
      ws.onclose = () => {
        setOpen(false);
        if (!stopped) timer = window.setTimeout(connect, 700);
      };
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.current?.close();
    };
  }, [code, role]);

  return { view, error, open, send, dismiss: () => setError(null) };
}

export async function tableExists(code: string): Promise<boolean> {
  const response = await fetch(`/api/rooms/${code}`);
  return response.ok;
}

export function go(path: string) {
  history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function usePath() {
  const [path, setPath] = useState(() => location.pathname + location.search);
  useEffect(() => {
    const onPop = () => setPath(location.pathname + location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}
