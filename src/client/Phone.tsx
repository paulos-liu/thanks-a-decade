import { useEffect, useRef, useState } from "react";
import { chapterLabel, cleanText, containsYear, decadeLabel, sameSlot, slotLabel, TEXT_MAX, TEXT_MIN, type MemorySlot } from "../game/decades";
import { compactPhoto } from "./photo";
import { go, tableExists, useRoom } from "./net";
import { BookletButton, ErrorNote, SpeedMeter, TalkRing } from "./ui";

export function Phone({ code }: { code: string }) {
  const { view, error, open, send, dismiss } = useRoom(code, "player");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [table, setTable] = useState<"checking" | "yes" | "no">("checking");
  const screenKey = [view?.phase, view?.trivia?.id, view?.trivia?.revealed, view?.card?.id].join(":");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screenKey]);
  useEffect(() => {
    if (view?.phase && view.phase !== "writing") localStorage.removeItem(`thanks-drafts:${code}`);
  }, [code, view?.phase]);
  useEffect(() => {
    let cancel = false;
    void tableExists(code).then((ok) => {
      if (!cancel) setTable(ok ? "yes" : "no");
    });
    return () => {
      cancel = true;
    };
  }, [code]);
  if (table === "no" || error === "This table does not exist.") {
    return (
      <main className="phone">
        <h1>No table</h1>
        <p className="lede">Check the code.</p>
        <button type="button" className="primary" onClick={() => go("/join")}>
          Try another
        </button>
      </main>
    );
  }
  if (table === "checking") {
    return (
      <main className="phone">
        <p className="lede">Checking…</p>
      </main>
    );
  }
  if (!view?.you) {
    return (
      <main className="phone">
        <p className="eyebrow">Code {code}</p>
        <h1>Join</h1>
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
      {view.phase === "lobby" ? <Waiting note="Waiting for the host." /> : null}
      {view.phase === "trivia" ? <TriviaRound view={view} send={send} /> : null}
      {view.phase === "writing" ? <Writer code={code} view={view} send={send} open={open} /> : null}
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

function loadDrafts(code: string, entries: ({ text: string } & MemorySlot)[]) {
  const next: Record<string, string> = {};
  for (const entry of entries) next[slotKey(entry)] = entry.text;
  try {
    const raw = localStorage.getItem(`thanks-drafts:${code}`);
    const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    for (const [key, text] of Object.entries(saved)) {
      if (typeof text === "string" && text.trim().length > 0) next[key] = text;
    }
  } catch {
    // Private mode can block storage. The server copy still comes back.
  }
  return next;
}

function Writer({
  code,
  view,
  send,
  open,
}: {
  code: string;
  view: NonNullable<ReturnType<typeof useRoom>["view"]>;
  send: (message: unknown) => boolean;
  open: boolean;
}) {
  const you = view.you;
  const slots = you?.slots ?? [];
  const entries = you?.entries ?? [];
  const [drafts, setDrafts] = useState<Record<string, string>>(() => loadDrafts(code, entries));
  const [photos, setPhotos] = useState<Record<string, { blob: Blob; url: string }>>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [page, setPage] = useState<"list" | "edit">("list");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const draftsRef = useRef(drafts);
  const photosRef = useRef(photos);
  const clearedRef = useRef(cleared);
  const entriesRef = useRef(entries);
  const youRef = useRef(you);
  const photoBusyRef = useRef(photoBusy);
  const slotsRef = useRef(slots);
  const ids = useRef<Record<string, string>>({});
  const sent = useRef<Record<string, string>>({});
  const uploads = useRef<Set<string>>(new Set());
  draftsRef.current = drafts;
  photosRef.current = photos;
  clearedRef.current = cleared;
  entriesRef.current = entries;
  youRef.current = you;
  photoBusyRef.current = photoBusy;
  slotsRef.current = slots;

  useEffect(() => {
    setDrafts((current) => {
      let changed = false;
      const next = { ...current };
      for (const entry of entries) {
        const key = slotKey(entry);
        if (next[key] === undefined) {
          next[key] = entry.text;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [entries]);

  useEffect(() => {
    setCleared((current) => {
      let changed = false;
      const next = { ...current };
      for (const entry of entries) {
        const key = slotKey(entry);
        if (next[key] && !entry.hasPhoto) {
          next[key] = false;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [entries]);

  useEffect(() => {
    return () => {
      for (const item of Object.values(photosRef.current)) URL.revokeObjectURL(item.url);
    };
  }, []);

  function persist(slot: MemorySlot) {
    if (photoBusyRef.current) return;
    const key = slotKey(slot);
    const text = cleanText(draftsRef.current[key] ?? "");
    if (text.length < TEXT_MIN || text.length > TEXT_MAX) return;
    if (containsYear(text)) {
      setNote("Take the year out.");
      return;
    }
    const photo = photosRef.current[key];
    const didClear = Boolean(clearedRef.current[key]);
    const found = entriesRef.current.find((entry) => sameSlot(entry, slot));
    const entryId = found?.id ?? ids.current[key] ?? crypto.randomUUID();
    ids.current[key] = entryId;
    const signature = `${text}|${photo ? photo.url : ""}|${didClear ? "c" : ""}`;
    const textSynced = found?.text === text;
    const photoSettled = !photo && !(didClear && found?.hasPhoto);
    if (sent.current[key] === signature && textSynced && (photoSettled || uploads.current.has(key))) return;
    if (!textSynced) {
      const posted = send({ type: "entry", entryId, text, kind: slot.kind, chapter: chapterOf(slot), decade: decadeOf(slot) });
      if (!posted) return;
    }
    if (didClear && found?.hasPhoto) {
      if (!send({ type: "clear_photo", entryId })) return;
    }
    sent.current[key] = signature;
    setNote(null);
    if (!photo || found?.hasPhoto || uploads.current.has(key)) return;
    uploads.current.add(key);
    const token = youRef.current?.token ?? "";
    void uploadPhoto(code, entryId, photo.blob, token).then((landed) => {
      uploads.current.delete(key);
      if (photosRef.current[key] !== photo) return;
      if (!landed) {
        sent.current[key] = "";
        setPhotoError("Photo didn't send.");
        return;
      }
      setPhotoError(null);
      setPhotos((current) => {
        const next = { ...current };
        const item = next[key];
        if (item) URL.revokeObjectURL(item.url);
        delete next[key];
        return next;
      });
      setCleared((current) => ({ ...current, [key]: false }));
      sent.current[key] = `${text}||`;
    });
  }

  const persistRef = useRef(persist);
  persistRef.current = persist;

  useEffect(() => {
    const kept: Record<string, string> = {};
    for (const [key, text] of Object.entries(drafts)) {
      if (text.trim().length > 0) kept[key] = text;
    }
    try {
      localStorage.setItem(`thanks-drafts:${code}`, JSON.stringify(kept));
    } catch {
      // The server copy is the one the table keeps.
    }
  }, [code, drafts]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      for (const slot of slotsRef.current) persistRef.current(slot);
    }, 450);
    return () => window.clearTimeout(handle);
  }, [drafts, photos, cleared, photoBusy, entries, open]);

  const selected = slots.find((slot) => slotKey(slot) === selectedKey) ?? null;
  const key = selected ? slotKey(selected) : "";
  const draft = drafts[key] ?? "";
  const cleaned = cleanText(draft);
  const existing = selected ? entries.find((entry) => sameSlot(entry, selected)) : undefined;
  const photo = photos[key];
  const didClear = Boolean(cleared[key]);

  if (!you || slots.length === 0) return null;

  function filled(slot: MemorySlot) {
    if (entries.some((entry) => sameSlot(entry, slot))) return true;
    const local = cleanText(drafts[slotKey(slot)] ?? "");
    return local.length >= TEXT_MIN && local.length <= TEXT_MAX && !containsYear(local);
  }

  function onTable(slot: MemorySlot) {
    const entry = entries.find((item) => sameSlot(item, slot));
    if (!entry) return false;
    const local = drafts[slotKey(slot)];
    if (local === undefined) return true;
    return cleanText(local) === entry.text;
  }

  function textFor(slot: MemorySlot) {
    const local = drafts[slotKey(slot)];
    if (local !== undefined && local.trim().length > 0) return cleanText(local);
    return entries.find((entry) => sameSlot(entry, slot))?.text ?? "";
  }

  const missing = slots.filter((slot) => !filled(slot));
  const length = cleaned.length;

  function flush() {
    for (const slot of slots) persist(slot);
  }

  function openChapter(slot: MemorySlot) {
    flush();
    setSelectedKey(slotKey(slot));
    setPage("edit");
    setNote(null);
    setPhotoError(null);
  }

  function closeEditor() {
    flush();
    setPage("list");
  }

  function finish() {
    flush();
    send({ type: "ready" });
    setConfirming(false);
  }

  if (page === "edit" && selected) {
    const prompt = `What from ${slotLabel(selected, "mine")} are you thankful for?`;
    return (
      <section className="editor-page">
        <h1 className="question">{prompt}</h1>
        <div className="editor">
          <textarea
            aria-label={prompt}
            value={draft}
            autoFocus
            onChange={(event) => {
              const value = event.target.value;
              const next = { ...draftsRef.current, [key]: value };
              draftsRef.current = next;
              setDrafts(next);
              if (!containsYear(cleanText(value))) setNote(null);
            }}
            rows={10}
            maxLength={TEXT_MAX}
          />
          <p className="count">
            {length}/{TEXT_MAX}
            {length > 0 && length < TEXT_MIN ? " · Need 30." : ""}
          </p>
          <label className="file">
            <span>{photo || (existing?.hasPhoto && !didClear) ? "Replace photo" : "Upload a photo"}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setPhotoBusy(true);
                void compactPhoto(file)
                  .then((blob) => {
                    setPhotoError(null);
                    setCleared((current) => ({ ...current, [key]: false }));
                    setPhotos((current) => {
                      const next = { ...current };
                      const previous = next[key];
                      if (previous) URL.revokeObjectURL(previous.url);
                      next[key] = { blob, url: URL.createObjectURL(blob) };
                      return next;
                    });
                  })
                  .catch(() => setPhotoError("This photo couldn't be read. Try another, or skip the photo."))
                  .finally(() => setPhotoBusy(false));
              }}
            />
          </label>
          {photo ? <img className="preview" src={photo.url} alt="Your photo, before it goes on the table" /> : null}
          {!photo && existing?.photoUrl && !didClear ? <img className="preview" src={existing.photoUrl} alt="" /> : null}
          {photo || (existing?.hasPhoto && !didClear) ? (
            <button
              type="button"
              className="texty"
              onClick={() => {
                setCleared((current) => ({ ...current, [key]: true }));
                setPhotos((current) => {
                  const next = { ...current };
                  const previous = next[key];
                  if (previous) URL.revokeObjectURL(previous.url);
                  delete next[key];
                  return next;
                });
              }}
            >
              Remove photo
            </button>
          ) : null}
          {photoBusy ? <p className="fine">Preparing the photo…</p> : null}
        </div>
        {note ? <p className="error">{note}</p> : null}
        {photoError ? <p className="error">{photoError}</p> : null}
        <button type="button" className="primary" onClick={closeEditor}>
          Done
        </button>
      </section>
    );
  }

  return (
    <section>
      <h1>Chapters</h1>
      <p className="lede">One memory each. Skip any.</p>
      <div className="chips">
        {slots.map((slot) => {
          const saved = onTable(slot);
          const label = slotLabel(slot, "mine");
          return (
            <button key={slotKey(slot)} type="button" className={saved ? "chip filled" : "chip"} onClick={() => openChapter(slot)}>
              {label}
              {saved ? <span className="tick"> saved</span> : null}
            </button>
          );
        })}
      </div>
      {slots.map((slot) => {
        const text = textFor(slot);
        if (!text) return null;
        const label = slotLabel(slot, "mine");
        const entry = entries.find((item) => sameSlot(item, slot));
        const localPhoto = photos[slotKey(slot)];
        const showServerPhoto = entry?.photoUrl && !cleared[slotKey(slot)];
        return (
          <div className="written" key={slotKey(slot)}>
            <h2>{label}</h2>
            <p className="excerpt">{text}</p>
            {localPhoto ? <img src={localPhoto.url} alt="" /> : null}
            {!localPhoto && showServerPhoto ? <img src={entry.photoUrl} alt="" /> : null}
            {!onTable(slot) && filled(slot) ? <p className="fine">Saving…</p> : null}
            <button type="button" className="secondary" onClick={() => openChapter(slot)}>
              Edit what you wrote
            </button>
          </div>
        );
      })}
      {note ? <p className="error">{note}</p> : null}
      {photoError ? <p className="error">{photoError}</p> : null}
      {confirming ? (
        <div className="confirm">
          <p>{missing.length === 0 ? "Every chapter has a memory." : `Still open: ${missing.map((slot) => slotLabel(slot, "mine")).join(", ")}.`}</p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              const next = missing[0];
              if (next) openChapter(next);
              setConfirming(false);
            }}
          >
            {missing[0] ? `Add ${slotLabel(missing[0], "mine")}` : "Keep writing"}
          </button>
          <button type="button" className="secondary" onClick={finish}>
            Go on
          </button>
        </div>
      ) : (
        <button type="button" className="secondary" onClick={() => (missing.length === 0 ? finish() : setConfirming(true))}>
          I'm done writing
        </button>
      )}
    </section>
  );
}

function TriviaRound({
  view,
  send,
}: {
  view: NonNullable<ReturnType<typeof useRoom>["view"]>;
  send: (message: unknown) => void;
}) {
  const trivia = view.trivia;
  const [questionId, setQuestionId] = useState(trivia?.id ?? "");
  const [choice, setChoice] = useState<number | null>(view.yourTriviaChoice ?? null);
  const [held, setHeld] = useState(Boolean(view.youLocked));
  if (trivia && questionId !== trivia.id) {
    setQuestionId(trivia.id);
    setChoice(view.yourTriviaChoice ?? null);
    setHeld(Boolean(view.youLocked));
  }
  if (!trivia) return <Waiting note="Next question is coming." />;
  const label = trivia.warmup ? `Warm-up ${trivia.number} of ${trivia.count}` : `Extra ${trivia.number} of ${trivia.count}`;
  if (trivia.revealed) {
    const mine = view.revealLines.find((line) => line.playerId === view.you?.id);
    return (
      <section>
        <p className="eyebrow">
          {label}
          {trivia.double ? <span className="double">2×</span> : null}
        </p>
        <h1 className="question">{trivia.answer}</h1>
        <p className="lede">{trivia.hostLine}</p>
        <p className="lede">{mine && mine.text !== "no guess" ? `You scored ${mine.points}.` : "No answer locked in."}</p>
      </section>
    );
  }
  const locked = view.youLocked || held;
  return (
    <section>
      <p className="eyebrow">
        {label}
        {trivia.double ? <span className="double">2×</span> : null}
      </p>
      <h1 className="question">{trivia.prompt}</h1>
      <SpeedMeter openedAt={view.guessOpenedAt} serverNow={view.serverNow} windowMs={view.speedWindowMs} hint="trivia" />
      <div className="choice-stack">
        {trivia.choices.map((text, index) => (
          <button
            key={text}
            type="button"
            className={choice === index ? "on" : ""}
            disabled={locked}
            onClick={() => setChoice(index)}
            aria-pressed={choice === index}
          >
            {text}
          </button>
        ))}
      </div>
      {locked ? (
        <p className="lede">Locked.</p>
      ) : (
        <button
          type="button"
          className="primary"
          disabled={choice === null}
          onClick={() => {
            if (choice === null) return;
            setHeld(true);
            send({ type: "trivia_lock", questionId: trivia.id, choice });
          }}
        >
          Lock
        </button>
      )}
    </section>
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
  const [cardId, setCardId] = useState(card?.id ?? "");
  const [personId, setPersonId] = useState<string | null>(view.yourGuess?.personId ?? null);
  const [decade, setDecade] = useState<number | null>(view.yourGuess && view.yourGuess.kind === "calendar" ? view.yourGuess.decade : null);
  const [chapter, setChapter] = useState<string | null>(view.yourGuess && view.yourGuess.kind === "life" ? view.yourGuess.chapter : null);
  const [held, setHeld] = useState(Boolean(view.youLocked));
  if (card && cardId !== card.id) {
    setCardId(card.id);
    setPersonId(view.yourGuess?.personId ?? null);
    setDecade(view.yourGuess && view.yourGuess.kind === "calendar" ? view.yourGuess.decade : null);
    setChapter(view.yourGuess && view.yourGuess.kind === "life" ? view.yourGuess.chapter : null);
    setHeld(Boolean(view.youLocked));
  }
  if (!card) return <Waiting note="Next memory is coming." />;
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
        {view.talkEndsAt > 0 ? (
          <TalkRing endsAt={view.talkEndsAt} serverNow={view.serverNow} durationMs={view.talkMs} />
        ) : card.yours ? (
          <p className="lede">Tell it.</p>
        ) : null}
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
        <p className="lede">Sit this one out.</p>
      </section>
    );
  }
  const locked = view.youLocked || held;
  const ready = Boolean(personId && (card.kind === "calendar" ? decade !== null : chapter));
  return (
    <section>
      <p className="eyebrow">
        {card.kind === "calendar" ? "Decade" : "Chapter"}
        {card.double ? <span className="double">2×</span> : null}
      </p>
      <article className="memory">
        <p>{card.text}</p>
      </article>
      <SpeedMeter openedAt={view.guessOpenedAt} serverNow={view.serverNow} windowMs={view.speedWindowMs} />
      <h2>Who?</h2>
      <div className="chips">
        {view.personChoices.map((person) => (
          <button
            key={person.id}
            type="button"
            className={personId === person.id ? "chip on" : "chip"}
            disabled={locked}
            onClick={() => setPersonId(person.id)}
            aria-pressed={personId === person.id}
          >
            {person.name}
          </button>
        ))}
      </div>
      <h2>{card.kind === "calendar" ? "Which decade?" : "Which chapter?"}</h2>
      <div className="chips">
        {card.kind === "calendar"
          ? view.decadeChoices.map((item) => (
              <button key={item} type="button" className={decade === item ? "chip on" : "chip"} disabled={locked} onClick={() => setDecade(item)} aria-pressed={decade === item}>
                {decadeLabel(item)}
              </button>
            ))
          : view.chapterChoices.map((item) => (
              <button key={item} type="button" className={chapter === item ? "chip on" : "chip"} disabled={locked} onClick={() => setChapter(item)} aria-pressed={chapter === item}>
                {chapterLabel(item, "theirs")}
              </button>
            ))}
      </div>
      {locked ? (
        <p className="lede">Locked.</p>
      ) : (
        <button
          type="button"
          className="primary"
          disabled={!ready}
          onClick={() => {
            if (!personId) return;
            setHeld(true);
            if (card.kind === "calendar" && decade !== null) send({ type: "lock", personId, entryId: card.id, kind: "calendar", decade });
            if (card.kind === "life" && chapter) send({ type: "lock", personId, entryId: card.id, kind: "life", chapter });
          }}
        >
          Lock
        </button>
      )}
    </section>
  );
}

function PhoneFinale({ view }: { view: NonNullable<ReturnType<typeof useRoom>["view"]> }) {
  const mine = view.standings.find((row) => row.playerId === view.you?.id);
  const top = view.standings.filter((row) => row.place === 1 && row.points > 0);
  return (
    <section>
      <p className="eyebrow">The table</p>
      <h1>{top.length > 0 ? top.map((row) => row.name).join(" and ") : "The stories were the point"}</h1>
      {mine ? <p className="lede">You finished with {mine.points}.</p> : null}
      <BookletButton view={view} />
      <ol className="places">
        {view.memories.map((memory) => (
          <li key={memory.id}>
            <strong>{memory.authorName}</strong>
            <span>{memory.label}</span>
            {memory.photoUrl ? <img src={memory.photoUrl} alt="" /> : null}
            <p>{memory.text}</p>
            {memory.told ? null : <p className="untold">Still to tell</p>}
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
