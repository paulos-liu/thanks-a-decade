import { useEffect, useState } from "react";
import { go, usePath } from "./net";
import { Phone } from "./Phone";
import { Tv } from "./Tv";

export function App() {
  const path = usePath();
  const url = new URL(path, "http://table.local");
  const tv = url.pathname.match(/^\/tv\/([A-Za-z]{4})\/?$/);
  const play = url.pathname.match(/^\/play\/([A-Za-z]{4})\/?$/);
  if (tv?.[1]) return <Tv code={tv[1].toUpperCase()} />;
  if (play?.[1]) return <Phone code={play[1].toUpperCase()} />;
  if (url.pathname === "/join") return <Join initial={url.searchParams.get("code") ?? ""} />;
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
      <p className="eyebrow">A table game</p>
      <h1>Thanks a Decade</h1>
      <p className="lede">
        A memory goes on the table. Everybody else guesses who it belongs to, and either the decade or the chapter of life.
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={host} disabled={busy}>
          {busy ? "Setting the table…" : "Host on this screen"}
        </button>
        <button type="button" className="secondary" onClick={() => go("/join")}>
          Join a table
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <p className="fine">Leave this screen on the TV. Everyone else joins from a phone.</p>
    </main>
  );
}

function Join({ initial }: { initial: string }) {
  const [code, setCode] = useState(initial.toUpperCase());
  useEffect(() => {
    const ready = initial.toUpperCase().replace(/[^A-Z]/g, "");
    if (ready.length === 4) go(`/play/${ready}`);
  }, [initial]);
  return (
    <main className="phone">
      <p className="eyebrow">Join the table</p>
      <h1>What's the code?</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const next = code.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
          if (next.length === 4) go(`/play/${next}`);
        }}
      >
        <label>
          Room code
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={4}
            required
          />
        </label>
        <button type="submit" className="primary">
          Pull up a chair
        </button>
      </form>
    </main>
  );
}
