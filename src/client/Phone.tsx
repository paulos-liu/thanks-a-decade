import { useEffect, useState } from "react";
import { chapterLabel, decadeLabel, sameSlot, slotLabel, type MemorySlot } from "../game/decades";
import { compactPhoto } from "./photo";
import { useRoom } from "./net";
import { ErrorNote, SpeedMeter } from "./ui";

export function Phone({ code }: { code: string }) {
  const { view, error, open, send, dismiss } = useRoom(code, "player");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  if (!view?.you) {
    return (
      <main className="phone">
        <p className="eyebrow">Code {code}</p>
        <h1>Pull up a chair</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const years = Number(age);
            send({ type: "join", name, age: years, token: localStorage.getItem(`thanks-player:${code}`) ?? undefined });
          }}
        >
          <label>
            Your name
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={18} required autoComplete="given-name" />
          </label>
          <label>
            Your age
            <input value={age} onChange={(event) => setAge(event.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" required />
          </label>
          <button className="primary" type="submit" disabled={!open}>
            {open ? "Sit down" : "Connecting…"}
          </button>
        </form>
        <ErrorNote message={error} onClose={dismiss} />
      </main>
    );
  }
  return (
    <main className="phone">
      <p className="eyebrow">{view.you.name}</p>
      {view.phase === "lobby" ? <Waiting note="The host will open the writing in a moment." /> : null}
      {view.phase === "writing" ? <Writer code={code} view={view} send={send} /> : null}
      {view.phase === "guess" || view.phase === "reveal" ? <Round view={view} send={send} /> : null}
      {view.phase === "finale" ? <PhoneFinale view={view} /> : null}
      <ErrorNote message={error} onClose={dismiss} />
    </main>
  );
}

function Waiting({ note }: { note: string }) {
  return (
    <section>
      <h1>You're in</h1>
      <p className="lede">{note}</p>
    </section>
  );
}

function Writer({
  code,
  view,
  send,
}: {
  code: string;
  view: NonNullable<ReturnType<typeof useRoom>["view"]>;
  send: (message: unknown) => void;
}) {
  const you = view.you;
  if (!you) return null;
  const missing = you.slots.filter((slot) => !you.entries.some((entry) => sameSlot(entry, slot)));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [cleared, setCleared] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const selected = you.slots.find((slot) => slotKey(slot) === selectedKey) ?? missing[0] ?? you.slots[0] ?? null;
  const existing = selected ? you.entries.find((entry) => sameSlot(entry, selected)) : undefined;

  useEffect(() => {
    setText(existing?.text ?? "");
    setCleared(false);
    setPhoto((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }, [existing?.id, selected ? slotKey(selected) : ""]);

  const label = selected ? slotLabel(selected, "mine") : "a memory";
  const prompt = selected
    ? `What from ${label} are you thankful for, or what do you still tell? Leave out your name and the year.`
    : "Add a memory.";

  async function save() {
    if (!selected) return;
    const entryId = existing?.id ?? crypto.randomUUID();
    send({ type: "entry", entryId, text, kind: selected.kind, decade: decadeOf(selected), chapter: chapterOf(selected) });
    const token = localStorage.getItem(`thanks-player:${code}`) ?? you?.token ?? "";
    if (photo) {
      const landed = await uploadPhoto(code, entryId, photo.blob, token);
      if (!landed) setPhotoError("The photo didn't land. Save the memory again.");
    }
    if (cleared && existing?.hasPhoto) send({ type: "clear_photo", entryId });
    setPhoto((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }

  return (
    <section>
      <h1>Fill the decades you can</h1>
      <p className="lede">Each memory is one question: a calendar decade, or a chapter of your life. Skip any you want.</p>
      <SlotRow title="Decades" slots={you.slots.filter((slot) => slot.kind === "calendar")} entries={you.entries} selected={selected} onPick={(slot) => setSelectedKey(slotKey(slot))} />
      <SlotRow title="Chapters" slots={you.slots.filter((slot) => slot.kind === "life")} entries={you.entries} selected={selected} onPick={(slot) => setSelectedKey(slotKey(slot))} />
      {selected ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label>
            {prompt}
            <textarea value={text} onChange={(event) => setText(event.target.value)} rows={5} maxLength={240} />
          </label>
          <p className="count">{text.trim().length}/240</p>
          <label className="file">
            Add a photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setPhotoBusy(true);
                void compactPhoto(file)
                  .then((blob) => {
                    setPhotoError(null);
                    setCleared(false);
                    setPhoto((current) => {
                      if (current) URL.revokeObjectURL(current.url);
                      return { blob, url: URL.createObjectURL(blob) };
                    });
                  })
                  .catch(() => setPhotoError("This photo couldn't be read. Try another, or skip the photo."))
                  .finally(() => setPhotoBusy(false));
              }}
            />
          </label>
          {photo ? <img className="preview" src={photo.url} alt="Your photo, before it goes on the table" /> : null}
          {!photo && existing?.photoUrl && !cleared ? <img className="preview" src={existing.photoUrl} alt="" /> : null}
          {photo || (existing?.hasPhoto && !cleared) ? (
            <button
              type="button"
              className="texty"
              onClick={() => {
                setCleared(true);
                setPhoto((current) => {
                  if (current) URL.revokeObjectURL(current.url);
                  return null;
                });
              }}
            >
              Remove the photo
            </button>
          ) : null}
          {photoError ? <p className="error">{photoError}</p> : null}
          <button className="primary" type="submit" disabled={photoBusy}>
            {photoBusy ? "Preparing the photo…" : `Save ${label}`}
          </button>
        </form>
      ) : null}
      {confirming ? (
        <div className="confirm">
          <p>{missing.length === 0 ? "Every slot you lived has a memory." : `Still open: ${missing.map((slot) => slotLabel(slot, "mine")).join(", ")}. Add one, or play with what you have.`}</p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              const next = missing[0];
              if (next) setSelectedKey(slotKey(next));
              setConfirming(false);
            }}
          >
            {missing[0] ? `Add ${slotLabel(missing[0], "mine")}` : "Keep writing"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              send({ type: "ready" });
              setConfirming(false);
            }}
          >
            {you.entries.length === 0 ? "Join the guessing anyway" : "Play with what I have"}
          </button>
        </div>
      ) : (
        <button type="button" className="secondary" onClick={() => (missing.length === 0 ? send({ type: "ready" }) : setConfirming(true))}>
          I'm done writing
        </button>
      )}
    </section>
  );
}

function SlotRow({
  title,
  slots,
  entries,
  selected,
  onPick,
}: {
  title: string;
  slots: MemorySlot[];
  entries: { kind: "calendar" | "life"; decade?: number; chapter?: string }[];
  selected: MemorySlot | null;
  onPick: (slot: MemorySlot) => void;
}) {
  if (slots.length === 0) return null;
  return (
    <div className="slot-row">
      <h2>{title}</h2>
      <div className="chips">
        {slots.map((slot) => {
          const filled = entries.some((entry) => sameSlot(entry as MemorySlot, slot));
          const on = selected ? sameSlot(selected, slot) : false;
          return (
            <button key={slotKey(slot)} type="button" className={on ? "chip on" : filled ? "chip filled" : "chip"} onClick={() => onPick(slot)} aria-pressed={on}>
              {slot.kind === "calendar" ? decadeLabel(slot.decade) : chapterLabel(slot.chapter, "mine")}
              {filled ? <span className="tick"> saved</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Round({
  view,
  send,
}: {
  view: NonNullable<ReturnType<typeof useRoom>["view"]>;
  send: (message: unknown) => void;
}) {
  const card = view.card;
  const [personId, setPersonId] = useState<string | null>(null);
  const [decade, setDecade] = useState<number | null>(null);
  const [chapter, setChapter] = useState<string | null>(null);
  useEffect(() => {
    setPersonId(view.yourGuess?.personId ?? null);
    setDecade(view.yourGuess && view.yourGuess.kind === "calendar" ? view.yourGuess.decade : null);
    setChapter(view.yourGuess && view.yourGuess.kind === "life" ? view.yourGuess.chapter : null);
  }, [card?.id, view.yourGuess]);
  if (!card) return <Waiting note="The next memory is on its way." />;
  if (view.phase === "reveal") {
    return (
      <section>
        <h1>{card.yours ? "You're up" : "Listen in"}</h1>
        <article className="memory">
          <p>{card.text}</p>
          {card.photoUrl ? <img className="preview" src={card.photoUrl} alt="" /> : null}
          <p className="stamp">{card.decadeLabel ?? card.chapterLabel}</p>
          <p className="by">{card.authorName}</p>
        </article>
        {card.yours ? <p className="lede">Tell it the way you remember it.</p> : <p className="lede">The host will bring the next memory up.</p>}
      </section>
    );
  }
  if (card.yours) {
    return (
      <section>
        <h1>This one is yours</h1>
        <article className="memory">
          <p>{card.text}</p>
        </article>
        <p className="lede">Sit this guess out. You'll tell it when it turns over.</p>
      </section>
    );
  }
  const ready = Boolean(personId && (card.kind === "calendar" ? decade !== null : chapter));
  return (
    <section>
      <p className="eyebrow">{card.kind === "calendar" ? "When in the world?" : "When in their life?"}</p>
      <article className="memory">
        <p>{card.text}</p>
      </article>
      <SpeedMeter openedAt={view.guessOpenedAt} serverNow={view.serverNow} windowMs={view.speedWindowMs} />
      <h2>Who?</h2>
      <div className="chips">
        {view.personChoices.map((person) => (
          <button key={person.id} type="button" className={personId === person.id ? "chip on" : "chip"} onClick={() => setPersonId(person.id)} aria-pressed={personId === person.id}>
            {person.name}
          </button>
        ))}
      </div>
      <h2>{card.kind === "calendar" ? "Which decade?" : "Which chapter?"}</h2>
      <div className="chips">
        {card.kind === "calendar"
          ? view.decadeChoices.map((item) => (
              <button key={item} type="button" className={decade === item ? "chip on" : "chip"} onClick={() => setDecade(item)} aria-pressed={decade === item}>
                {decadeLabel(item)}
              </button>
            ))
          : view.chapterChoices.map((item) => (
              <button key={item} type="button" className={chapter === item ? "chip on" : "chip"} onClick={() => setChapter(item)} aria-pressed={chapter === item}>
                {chapterLabel(item, "theirs")}
              </button>
            ))}
      </div>
      <button
        type="button"
        className="primary"
        disabled={!ready}
        onClick={() => {
          if (!personId) return;
          if (card.kind === "calendar" && decade !== null) send({ type: "lock", personId, kind: "calendar", decade });
          if (card.kind === "life" && chapter) send({ type: "lock", personId, kind: "life", chapter });
        }}
      >
        {view.youLocked ? "Update my guess" : "Lock in my guess"}
      </button>
    </section>
  );
}

function PhoneFinale({ view }: { view: NonNullable<ReturnType<typeof useRoom>["view"]> }) {
  const mine = view.standings.find((row) => row.playerId === view.you?.id);
  const winner = view.standings[0];
  return (
    <section>
      <p className="eyebrow">The table</p>
      <h1>{winner && winner.points > 0 ? winner.name : "The stories were the point"}</h1>
      {mine ? <p className="lede">You finished with {mine.points}.</p> : null}
      <ol className="places">
        {view.memories.map((memory) => (
          <li key={memory.id}>
            <strong>{memory.authorName}</strong>
            <span>{memory.label}</span>
            <p>{memory.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function slotKey(slot: MemorySlot) {
  return slot.kind === "calendar" ? `calendar:${slot.decade}` : `life:${slot.chapter}`;
}

function decadeOf(slot: MemorySlot) {
  return slot.kind === "calendar" ? slot.decade : undefined;
}

function chapterOf(slot: MemorySlot) {
  return slot.kind === "life" ? slot.chapter : undefined;
}

async function uploadPhoto(code: string, entryId: string, blob: Blob, token: string) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const response = await fetch(`/api/rooms/${code}/entries/${entryId}/photo`, {
      method: "POST",
      headers: { "content-type": "image/jpeg", "x-player-token": token },
      body: blob,
    });
    if (response.ok) return true;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

