import {
  chapterLabel,
  decadeLabel,
  memorySlots,
  slotLabel,
  type LifeChapter,
  type MemorySlot,
} from "./decades";
import { choiceChapters, choiceDecades, currentEntry, currentTrivia, normalize, TALK_MS, type Entry, type Guess, type Room } from "./room";
import { reason, scoreGuess, scoreTrivia, SPEED_WINDOW_MS, triviaReason, TRIVIA_SPEED_WINDOW_MS, type Score } from "./score";
import { triviaDeck, triviaDoubled, type TriviaQuestion } from "./trivia";

export type Viewer = { role: "host" } | { role: "audience" } | { role: "player"; playerId: string };

export type CardView = {
  id: string;
  text: string;
  kind: "calendar" | "life";
  yours: boolean;
  double: boolean;
  authorId?: string;
  authorName?: string;
  decade?: number;
  decadeLabel?: string;
  chapter?: LifeChapter;
  chapterLabel?: string;
  photoUrl?: string;
};

export type Standing = {
  playerId: string;
  name: string;
  points: number;
  place: number;
  exactAnswers: number;
  correctPeople: number;
};

export type MemoryView = {
  id: string;
  text: string;
  authorName: string;
  label: string;
  told: boolean;
  photoUrl?: string;
};

export type TriviaView = {
  id: string;
  prompt: string;
  choices: string[];
  number: number;
  count: number;
  warmup: boolean;
  more: boolean;
  double: boolean;
  revealed: boolean;
  answer?: string;
  hostLine?: string;
};

export type Snapshot = {
  code: string;
  phase: Room["phase"];
  youAreHost: boolean;
  you?: {
    id: string;
    token: string;
    name: string;
    age: number;
    slots: MemorySlot[];
    entries: OwnedEntry[];
  };
  players: { id: string; name: string; ready: boolean; connected: boolean }[];
  entryCount: number;
  card: CardView | null;
  cardNumber: number;
  cardCount: number;
  trivia: TriviaView | null;
  guessersLocked: string[];
  youLocked: boolean;
  yourGuess?: Guess;
  yourTriviaChoice?: number;
  decadeChoices: number[];
  chapterChoices: LifeChapter[];
  personChoices: { id: string; name: string }[];
  revealLines: { playerId: string; name: string; text: string; points: number }[];
  standings: Standing[];
  memories: MemoryView[];
  guessOpenedAt: number;
  serverNow: number;
  speedWindowMs: number;
  talkEndsAt: number;
  talkMs: number;
};

type OwnedEntry = {
  id: string;
  text: string;
  hasPhoto: boolean;
  label: string;
  photoUrl?: string;
} & MemorySlot;

export function viewFor(input: Room, viewer: Viewer, serverNow: number): Snapshot {
  const room = normalize(input);
  const playerId = viewer.role === "player" ? viewer.playerId : null;
  const player = playerId ? room.players.find((item) => item.id === playerId) : undefined;
  const entry = room.phase === "guess" || room.phase === "reveal" ? currentEntry(room) : null;
  const revealed = entry ? room.revealedIds.includes(entry.id) || room.phase === "reveal" : false;
  const question = currentTrivia(room);
  const triviaLocks = question ? room.triviaGuesses.filter((guess) => guess.questionId === question.id) : [];
  return {
    code: room.code,
    phase: room.phase,
    youAreHost: viewer.role === "host",
    you: player
      ? {
          id: player.id,
          token: player.token,
          name: player.name,
          age: player.age,
          slots: memorySlots(player.age, room.nowYear),
          entries: room.entries.filter((item) => item.playerId === player.id).map((item) => owned(room, item, player.token)),
        }
      : undefined,
    players: room.players.map((item) => ({
      id: item.id,
      name: item.name,
      ready: item.ready,
      connected: item.connected,
    })),
    entryCount: room.entries.length,
    card: entry ? cardView(room, entry, player?.id ?? null, revealed, room.index === room.order.length - 1) : null,
    cardNumber: room.order.length === 0 ? 0 : room.index + 1,
    cardCount: room.order.length,
    trivia: question ? triviaView(room, question) : null,
    guessersLocked: question
      ? triviaLocks.map((guess) => guess.playerId)
      : entry
        ? room.guesses.filter((guess) => guess.entryId === entry.id).map((guess) => guess.playerId)
        : [],
    youLocked: question
      ? Boolean(player && triviaLocks.some((guess) => guess.playerId === player.id))
      : Boolean(player && entry && room.guesses.some((guess) => guess.playerId === player.id && guess.entryId === entry.id)),
    yourGuess: player && entry ? room.guesses.find((guess) => guess.playerId === player.id && guess.entryId === entry.id) : undefined,
    yourTriviaChoice: player ? triviaLocks.find((guess) => guess.playerId === player.id)?.choice : undefined,
    decadeChoices: choiceDecades(room),
    chapterChoices: choiceChapters(room),
    personChoices: authors(room),
    revealLines:
      question && room.triviaRevealed ? triviaLines(room, question) : room.phase === "reveal" && entry ? lines(room, entry) : [],
    standings: standings(room),
    memories: room.phase === "finale" ? memories(room) : [],
    guessOpenedAt: room.guessOpenedAt,
    serverNow,
    speedWindowMs: room.phase === "trivia" ? TRIVIA_SPEED_WINDOW_MS : SPEED_WINDOW_MS,
    talkEndsAt: room.phase === "reveal" ? room.talkEndsAt : 0,
    talkMs: TALK_MS,
  };
}

function triviaView(room: Room, question: TriviaQuestion): TriviaView {
  const deck = triviaDeck();
  const warmupTotal = deck.filter((item) => item.tier === "warmup").length;
  const warmup = question.tier === "warmup";
  const view: TriviaView = {
    id: question.id,
    prompt: question.prompt,
    choices: [...question.choices],
    number: warmup ? room.triviaIndex + 1 : room.triviaIndex - warmupTotal + 1,
    count: warmup ? warmupTotal : deck.length - warmupTotal,
    warmup,
    more: room.triviaIndex + 1 < deck.length,
    double: triviaDoubled(room.triviaIndex),
    revealed: room.triviaRevealed,
  };
  if (!room.triviaRevealed) return view;
  view.answer = question.choices[question.correct];
  view.hostLine = question.hostLine;
  return view;
}

function triviaLines(room: Room, question: TriviaQuestion) {
  return room.players.map((player) => {
    const guess = room.triviaGuesses.find((item) => item.playerId === player.id && item.questionId === question.id);
    if (!guess) return { playerId: player.id, name: player.name, text: "no guess", points: 0 };
    const breakdown = scoreTrivia(guess.choice, question.correct, guess.elapsedMs);
    const doubled = triviaDoubled(room.triviaIndex);
    return {
      playerId: player.id,
      name: player.name,
      text: doubled ? `${triviaReason(breakdown)} · 2×` : triviaReason(breakdown),
      points: doubled ? breakdown.points * 2 : breakdown.points,
    };
  });
}

function cardView(room: Room, entry: Entry, viewerId: string | null, revealed: boolean, double: boolean): CardView {
  const card: CardView = {
    id: entry.id,
    text: entry.text,
    kind: entry.kind,
    yours: viewerId === entry.playerId,
    double,
  };
  if (!revealed) return card;
  const author = room.players.find((player) => player.id === entry.playerId);
  card.authorId = entry.playerId;
  card.authorName = author?.name ?? "Someone";
  if (entry.kind === "calendar") {
    card.decade = entry.decade;
    card.decadeLabel = decadeLabel(entry.decade);
  } else {
    card.chapter = entry.chapter;
    card.chapterLabel = chapterLabel(entry.chapter, "theirs");
  }
  if (entry.hasPhoto) card.photoUrl = photoPath(room.code, entry.id);
  return card;
}

function owned(room: Room, entry: Entry, token: string): OwnedEntry {
  const base = {
    id: entry.id,
    text: entry.text,
    hasPhoto: entry.hasPhoto,
    label: slotLabel(entry, "mine"),
    photoUrl: entry.hasPhoto ? `${photoPath(room.code, entry.id)}?token=${encodeURIComponent(token)}` : undefined,
  };
  return entry.kind === "calendar"
    ? { ...base, kind: "calendar", decade: entry.decade }
    : { ...base, kind: "life", chapter: entry.chapter };
}

function lines(room: Room, entry: Entry) {
  return room.players
    .filter((player) => player.id !== entry.playerId)
    .map((player) => {
      const guess = room.guesses.find((item) => item.playerId === player.id && item.entryId === entry.id);
      if (!guess) return { playerId: player.id, name: player.name, text: "no guess", points: 0 };
      const breakdown = scoreGuess(guess, entry);
      const doubled = room.index === room.order.length - 1;
      return {
        playerId: player.id,
        name: player.name,
        text: doubled ? `${reason(breakdown)} · 2×` : reason(breakdown),
        points: doubled ? breakdown.points * 2 : breakdown.points,
      };
    });
}

function authors(room: Room) {
  const ids = new Set(room.entries.map((entry) => entry.playerId));
  return room.players.filter((player) => ids.has(player.id)).map((player) => ({ id: player.id, name: player.name }));
}

export function standings(room: Room): Standing[] {
  const rows = room.players.map((player) => {
    const score: Score = room.scores[player.id] ?? { points: 0, exactAnswers: 0, correctPeople: 0 };
    return { playerId: player.id, name: player.name, ...score };
  });
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.exactAnswers - a.exactAnswers ||
      b.correctPeople - a.correctPeople ||
      a.name.localeCompare(b.name),
  );
  let place = 1;
  return rows.map((row, index) => {
    const previous = rows[index - 1];
    if (
      previous &&
      (previous.points !== row.points ||
        previous.exactAnswers !== row.exactAnswers ||
        previous.correctPeople !== row.correctPeople)
    ) {
      place += 1;
    }
    return { ...row, place };
  });
}

function memories(room: Room): MemoryView[] {
  const ordered = room.order
    .map((id) => room.entries.find((entry) => entry.id === id))
    .filter((entry): entry is Entry => Boolean(entry));
  return ordered.map((entry) => {
    const author = room.players.find((player) => player.id === entry.playerId);
    const told = room.revealedIds.includes(entry.id);
    return {
      id: entry.id,
      text: entry.text,
      authorName: author?.name ?? "Someone",
      label: slotLabel(entry, "theirs"),
      told,
      photoUrl: entry.hasPhoto ? photoPath(room.code, entry.id) : undefined,
    };
  });
}

function photoPath(code: string, entryId: string): string {
  return `/api/rooms/${code}/photos/${entryId}`;
}
