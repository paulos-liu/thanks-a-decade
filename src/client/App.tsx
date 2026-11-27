import { useEffect, useState } from "react";
import { HowMenu, HowOperator, HowPlayer } from "./How";
import { go, tableExists, usePath } from "./net";
import { Phone } from "./Phone";
import { Tv } from "./Tv";

export function App() {
  const path = usePath();
  const url = new URL(path, "http://table.local");
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const tv = pathname.match(/^\/tv\/([A-Za-z]{4})$/);
  const play = pathname.match(/^\/play\/([A-Za-z]{4})$/);
  if (tv?.[1]) return <Tv code={tv[1].toUpperCase()} />;
  if (play?.[1]) return <Phone code={play[1].toUpperCase()} />;
  if (pathname === "/join") return <Join initial={url.searchParams.get("code") ?? ""} />;
  if (pathname === "/how") return <HowMenu />;
  if (pathname === "/how/operator") return <HowOperator />;
  if (pathname === "/how/player") return <HowPlayer />;
  return <Landing />;
}

function Landing() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function host() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/rooms", { method: "POST" });
      const body = (await response.json()) as { code?: string; hostToken?: string; error?: string };
      if (!response.ok || !body.code || !body.hostToken) {
        setError(body.error ?? "The table didn't open.");
        return;
      }
      sessionStorage.setItem(`thanks-host:${body.code}`, body.hostToken);
      go(`/tv/${body.code}`);
    } catch {
      setError("The table didn't open.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="landing">
      <p className="eyebrow">Table game</p>
      <h1>Thanks a Decade</h1>
      <div className="actions">
        <button type="button" className="primary" onClick={host} disabled={busy}>
          {busy ? "Opening…" : "Host on this screen"}
        </button>
        <button type="button" className="secondary" onClick={() => go("/join")}>
          Join
        </button>
        <button type="button" className="secondary" onClick={() => go("/how")}>
          How to play
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <p className="fine">This screen stays on the TV.</p>
    </main>
  );
}

function Join({ initial }: { initial: string }) {
  const [code, setCode] = useState(initial.toUpperCase());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ready = initial.toUpperCase().replace(/[^A-Z]/g, "");
    if (ready.length !== 4) return;
    let cancel = false;
    setBusy(true);
    void tableExists(ready).then((ok) => {
      if (cancel) return;
      setBusy(false);
      if (ok) go(`/play/${ready}`);
      else setError("No table with that code.");
    });
    return () => {
      cancel = true;
    };
  }, [initial]);
  const next = code.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  return (
    <main className="phone">
      <p className="eyebrow">Join</p>
      <h1>Code</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (next.length !== 4) return;
          setBusy(true);
          setError(null);
          void tableExists(next).then((ok) => {
            setBusy(false);
            if (ok) go(`/play/${next}`);
            else setError("No table with that code.");
          });
        }}
      >
        <label>
          Room code
          <input
            value={code}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setError(null);
            }}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={4}
            required
          />
        </label>
        <button type="submit" className="primary" disabled={busy || next.length !== 4}>
          {busy ? "Checking…" : "Join"}
        </button>
      </form>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </main>
  );
}
