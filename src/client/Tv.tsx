import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Snapshot } from "../game/view";
import { useRoom } from "./net";
import { Bowls, ErrorNote, spaced, SpeedMeter, TalkRing } from "./ui";

export function Tv({ code }: { code: string }) {
  const { view, error, send, dismiss } = useRoom(code, "host");
  const [qr, setQr] = useState("");
  useEffect(() => {
    void QRCode.toDataURL(`${location.origin}/join?code=${code}`, {
      margin: 1,
      width: 320,
      color: { dark: "#2A2118", light: "#F6EDD8" },
    }).then(setQr);
  }, [code]);
  return (
    <main className="tv">
      <div className="live" aria-live="polite">
        {view ? phaseLabel(view) : "Connecting"}
      </div>
      {!view ? <p className="lede">Pulling up the chairs…</p> : null}
      {view?.phase === "lobby" ? <Lobby view={view} qr={qr} send={send} /> : null}
      {view?.phase === "writing" ? <Writing view={view} send={send} /> : null}
      {view && (view.phase === "guess" || view.phase === "reveal") ? <CardShow view={view} send={send} /> : null}
      {view?.phase === "finale" ? <Finale view={view} send={send} /> : null}
      <ErrorNote message={error} onClose={dismiss} />
    </main>
  );
}

function Lobby({ view, qr, send }: { view: Snapshot; qr: string; send: (message: unknown) => void }) {
  const ready = view.players.length >= 3;
  return (
    <section className="lobby">
      <p className="eyebrow">Join at this code</p>
      <h1>{spaced(view.code)}</h1>
      <div className="join-row">
        {qr ? <img src={qr} alt={`QR code to join room ${view.code}`} /> : <div className="qr-wait" />}
        <ol className="seats">
          {view.players.map((player) => (
            <li key={player.id}>{player.name}</li>
          ))}
          {view.players.length === 0 ? <li className="empty">Chairs are out</li> : null}
        </ol>
      </div>
      {view.youAreHost ? (
        <button type="button" className="primary" disabled={!ready} onClick={() => send({ type: "host", action: "start_writing" })}>
          {ready ? "Open the writing" : "Waiting for 3 players"}
        </button>
      ) : (
        <p className="fine">This screen is watching. The host has the buttons.</p>
      )}
    </section>
  );
}

function Writing({ view, send }: { view: Snapshot; send: (message: unknown) => void }) {
  const ready = view.entryCount >= 3;
  return (
    <section>
      <p className="eyebrow">Writing</p>
      <h1>Phones are down</h1>
      <p className="lede">{view.entryCount} memories on the table.</p>
      <ol className="seats">
        {view.players.map((player) => (
          <li key={player.id}>
            {player.name}
            <span>{player.ready ? "Ready" : "Writing"}</span>
          </li>
        ))}
      </ol>
      {view.youAreHost ? (
        <button type="button" className="primary" disabled={!ready} onClick={() => send({ type: "host", action: "start_deck" })}>
          {ready ? "Start the guessing" : "Waiting for 3 memories"}
        </button>
      ) : null}
    </section>
  );
}

function CardShow({ view, send }: { view: Snapshot; send: (message: unknown) => void }) {
  const card = view.card;
  if (!card) return null;
  const last = view.cardNumber >= view.cardCount;
  return (
    <section className="show">
      <Bowls rows={view.standings} />
      <p className="eyebrow">
        Memory {view.cardNumber} of {view.cardCount}
        {" · "}
        {view.phase === "guess"
          ? card.kind === "calendar"
            ? "Guess the decade"
            : "Guess the chapter"
          : card.kind === "calendar"
            ? "The decade"
            : "The chapter"}
      </p>
      <article className={`index-card ${view.phase === "reveal" ? "revealed" : ""}`} key={`${card.id}-${view.phase}`}>
        {view.phase === "reveal" && card.photoUrl ? (
          <figure className="polaroid">
            <img src={card.photoUrl} alt={card.authorName ? `${card.authorName}'s photo` : ""} />
          </figure>
        ) : null}
        <blockquote>{card.text}</blockquote>
        {view.phase === "reveal" ? (
          <>
            <p className="stamp">{card.decadeLabel ?? card.chapterLabel}</p>
            <p className="by">{card.authorName}</p>
          </>
        ) : null}
      </article>
      {view.phase === "guess" ? (
        <>
          <SpeedMeter openedAt={view.guessOpenedAt} serverNow={view.serverNow} windowMs={view.speedWindowMs} />
          <p className="lede">{view.guessersLocked.length} guesses locked in.</p>
        </>
      ) : (
        <>
          <TalkRing />
          <ul className="lines">
            {view.revealLines.map((line) => (
              <li key={line.playerId}>
                <strong>{line.name}</strong> {line.text} · {line.points}
              </li>
            ))}
          </ul>
        </>
      )}
      {view.youAreHost ? (
        <div className="host-bar">
          {view.phase === "guess" ? (
            <button type="button" className="primary" onClick={() => send({ type: "host", action: "close_guess" })}>
              Reveal the card
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => send({ type: "host", action: "next" })}>
              {last ? "Show the finale" : "Next memory"}
            </button>
          )}
          <button type="button" className="secondary" onClick={() => send({ type: "host", action: "end" })}>
            End the deck
          </button>
        </div>
      ) : null}
    </section>
  );
}

function Finale({ view, send }: { view: Snapshot; send: (message: unknown) => void }) {
  const top = view.standings.filter((row) => row.place === 1);
  const quiet = view.standings.every((row) => row.points === 0);
  const steps = [1, 2, 3]
    .map((place) => view.standings.filter((row) => row.place === place))
    .filter((group) => group.length > 0);
  return (
    <section className="finale">
      <p className="eyebrow">The table</p>
      <h1>{quiet ? "The stories were the point" : top.map((row) => row.name).join(" and ")}</h1>
      {quiet ? null : <p className="closer">Closest to the truth</p>}
      <ol className="podium">
        {steps.map((group) => (
          <li key={group[0]?.place} className={`step step-${group[0]?.place ?? 1}`}>
            {group.map((row) => (
              <strong key={row.playerId}>{row.name}</strong>
            ))}
            <em>{group[0]?.points ?? 0}</em>
          </li>
        ))}
      </ol>
      <div className="place-grid">
        {view.memories.map((memory) => (
          <article key={memory.id} className="place">
            {memory.photoUrl ? <img src={memory.photoUrl} alt="" /> : null}
            <h2>{memory.authorName}</h2>
            <p className="stamp static">{memory.label}</p>
            <p>{memory.text}</p>
            {memory.told ? null : <p className="untold">Still to tell</p>}
          </article>
        ))}
      </div>
      {view.youAreHost ? (
        <button type="button" className="primary" onClick={() => send({ type: "host", action: "again" })}>
          Play again
        </button>
      ) : null}
    </section>
  );
}

function phaseLabel(view: Snapshot) {
  if (view.phase === "lobby") return "Waiting for the table";
  if (view.phase === "writing") return "Everyone is writing";
  if (view.phase === "guess") return "Guesses are open";
  if (view.phase === "reveal") return `${view.card?.authorName ?? "Someone"} is telling the story`;
  return "The finale";
}
