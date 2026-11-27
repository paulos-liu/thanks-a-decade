import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { Snapshot } from "../game/view";
import { useRoom } from "./net";
import { BookletButton, ErrorNote, ScoreBars, spaced, SpeedMeter, TalkRing } from "./ui";

export function Tv({ code }: { code: string }) {
  const { view, error, send, dismiss } = useRoom(code, "host");
  const [qr, setQr] = useState("");
  const screenKey = [
    view?.phase,
    view?.trivia?.id,
    view?.trivia?.revealed,
    view?.card?.id,
  ].join(":");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screenKey]);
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
      {!view ? <p className="lede">Connecting…</p> : null}
      {view?.phase === "lobby" ? <Lobby view={view} qr={qr} send={send} /> : null}
      {view?.phase === "trivia" ? <TriviaShow view={view} send={send} /> : null}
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
          {view.players.length === 0 ? <li className="empty">Empty</li> : null}
        </ol>
      </div>
      {view.youAreHost ? (
        <div className="host-bar">
          <button type="button" className="primary" disabled={!ready} onClick={() => send({ type: "host", action: "start_trivia" })}>
            {ready ? "Warm-up" : "Need 3 players"}
          </button>
          <button type="button" className="secondary" disabled={!ready} onClick={() => send({ type: "host", action: "start_writing" })}>
            Write
          </button>
        </div>
      ) : (
        <p className="fine">Host has the buttons.</p>
      )}
    </section>
  );
}

function TriviaShow({ view, send }: { view: Snapshot; send: (message: unknown) => void }) {
  const trivia = view.trivia;
  if (!trivia) return null;
  const locked = view.players.filter((player) => view.guessersLocked.includes(player.id));
  const label = trivia.warmup ? `Warm-up ${trivia.number} of ${trivia.count}` : `Extra ${trivia.number} of ${trivia.count}`;
  return (
    <section className="show">
      <div className="show-main">
        <p className="eyebrow">
          {label}
          {trivia.double ? <span className="double">2×</span> : null}
        </p>
        <h1 className="question">{trivia.revealed ? trivia.answer : trivia.prompt}</h1>
        {trivia.revealed ? <p className="lede">{trivia.prompt}</p> : null}
        <ol className="trivia-choices">
          {trivia.choices.map((choice) => (
            <li key={choice} className={trivia.revealed && choice === trivia.answer ? "right" : ""}>
              {choice}
            </li>
          ))}
        </ol>
        {trivia.revealed ? (
          <>
            <p className="host-line">{trivia.hostLine}</p>
            <ul className="lines">
              {view.revealLines.map((line) => (
                <li key={line.playerId}>
                  <strong>{line.name}</strong> {line.text} · {line.points}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <SpeedMeter openedAt={view.guessOpenedAt} serverNow={view.serverNow} windowMs={view.speedWindowMs} hint="trivia" />
            <p className="lede">{locked.length === 0 ? "No answers." : `${locked.map((player) => player.name).join(", ")} locked.`}</p>
          </>
        )}
        {view.youAreHost ? (
          <div className="host-bar">
            {trivia.revealed ? (
              trivia.more ? (
                <button type="button" className="primary" onClick={() => send({ type: "host", action: "next_trivia" })}>
                  Next
                </button>
              ) : null
            ) : (
              <button type="button" className="primary" onClick={() => send({ type: "host", action: "reveal_trivia" })}>
                Reveal
              </button>
            )}
            <button
              type="button"
              className={trivia.revealed && !trivia.more ? "primary" : "secondary"}
              onClick={() => send({ type: "host", action: "start_writing" })}
            >
              Write
            </button>
          </div>
        ) : null}
      </div>
      <ScoreBars rows={view.standings} />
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
          {ready ? "Guess" : "Need 3 memories"}
        </button>
      ) : null}
    </section>
  );
}

function CardShow({ view, send }: { view: Snapshot; send: (message: unknown) => void }) {
  const skew = useRef(0);
  skew.current = view.serverNow - Date.now();
  useEffect(() => {
    if (!view.youAreHost || view.phase !== "reveal" || view.talkEndsAt <= 0) return;
    const delay = Math.max(0, view.talkEndsAt - (Date.now() + skew.current));
    const id = window.setTimeout(() => send({ type: "host", action: "next" }), delay);
    return () => window.clearTimeout(id);
  }, [view.youAreHost, view.phase, view.talkEndsAt, send]);
  const card = view.card;
  if (!card) return null;
  const last = view.cardNumber >= view.cardCount;
  return (
    <section className="show">
      <div className="show-main">
        <p className="eyebrow">
          Memory {view.cardNumber} of {view.cardCount}
          {card.double ? <span className="double">2×</span> : null}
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
            <p className="lede">{view.guessersLocked.length} locked.</p>
          </>
        ) : (
          <>
            {view.talkEndsAt > 0 ? (
              <TalkRing endsAt={view.talkEndsAt} serverNow={view.serverNow} durationMs={view.talkMs} />
            ) : (
              <div className="talk">
                <p>Tell it.</p>
              </div>
            )}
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
                Reveal
              </button>
            ) : (
              <button type="button" className="primary" onClick={() => send({ type: "host", action: "next" })}>
                {last ? "Finale" : "Next"}
              </button>
            )}
            <button type="button" className="secondary" onClick={() => send({ type: "host", action: "end" })}>
              End
            </button>
          </div>
        ) : null}
      </div>
      <ScoreBars rows={view.standings} />
    </section>
  );
}

function Finale({ view, send }: { view: Snapshot; send: (message: unknown) => void }) {
  const top = view.standings.filter((row) => row.place === 1);
  const quiet = view.standings.every((row) => row.points === 0);
  const places = [...new Set(view.standings.map((row) => row.place))];
  const steps = places.map((place) => view.standings.filter((row) => row.place === place));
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
      <div className="actions">
        <BookletButton view={view} />
        {view.youAreHost ? (
          <button type="button" className="primary" onClick={() => send({ type: "host", action: "again" })}>
            Play again
          </button>
        ) : null}
      </div>
    </section>
  );
}

function phaseLabel(view: Snapshot) {
  if (view.phase === "lobby") return "Waiting for the table";
  if (view.phase === "trivia") {
    if (view.trivia?.revealed) return "The answer is up";
    return view.trivia?.warmup ? "Warm-up" : "Extra";
  }
  if (view.phase === "writing") return "Everyone is writing";
  if (view.phase === "guess") return "Guesses are open";
  if (view.phase === "reveal") return `${view.card?.authorName ?? "Someone"} is telling the story`;
  return "The finale";
}
