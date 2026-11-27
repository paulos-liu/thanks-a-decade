import {
  chaptersForAge,
  cleanName,
  cleanText,
  containsYear,
  decadeList,
  isChapter,
  memorySlots,
  NOW_YEAR,
  sameSlot,
  TEXT_MAX,
  TEXT_MIN,
  type LifeChapter,
  type MemorySlot,
} from "./decades";
import { addScore, addTrivia, emptyScore, scoreGuess, scoreTrivia, type Answer, type Score } from "./score";
import { triviaDeck, triviaDoubled, type TriviaQuestion } from "./trivia";
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const MIN_ENTRIES = 3;
export const TALK_MS = 120_000;

export type Phase = "lobby" | "trivia" | "writing" | "guess" | "reveal" | "finale";

export type Player = {
  id: string;
  token: string;
  name: string;
  age: number;
  ready: boolean;
  connected: boolean;
};

export type Entry = {
  id: string;
  playerId: string;
  text: string;
  hasPhoto: boolean;
} & MemorySlot;

export type Guess = {
  playerId: string;
  entryId: string;
  personId: string;
  elapsedMs: number;
} & Answer;

export type TriviaGuess = {
  playerId: string;
  questionId: string;
  choice: number;
  elapsedMs: number;
};

export type Room = {
  code: string;
  hostToken: string;
  phase: Phase;
  players: Player[];
  entries: Entry[];
  order: string[];
  index: number;
  guesses: Guess[];
  revealedIds: string[];
  guessOpenedAt: number;
  talkEndsAt: number;
  triviaIndex: number;
  triviaRevealed: boolean;
  triviaGuesses: TriviaGuess[];
  scores: Record<string, Score>;
  nowYear: number;
  seed: number;
};

export type Action =
  | { type: "join"; token: string; playerId: string; name: string; age: number }
  | { type: "ready"; playerId: string }
  | { type: "entry"; playerId: string; entryId: string; text: string } & MemorySlot
  | { type: "remove"; playerId: string; entryId: string }
  | { type: "attach_photo"; playerId: string; entryId: string }
  | { type: "clear_photo"; playerId: string; entryId: string }
  | { type: "start_trivia" }
  | { type: "start_writing" }
  | { type: "trivia_lock"; playerId: string; questionId: string; choice: number }
  | { type: "reveal_trivia" }
  | { type: "next_trivia" }
  | { type: "start_deck" }
  | { type: "lock"; playerId: string; personId: string; entryId: string } & Answer
  | { type: "close_guess" }
  | { type: "next" }
  | { type: "end" }
  | { type: "again" }
  | { type: "connect"; playerId: string; connected: boolean };

export type Applied = { ok: true; room: Room } | { ok: false; error: string };

export function createRoom(input: {
  code: string;
  hostToken: string;
  nowYear?: number;
  seed?: number;
}): Room {
  return {
    code: input.code,
    hostToken: input.hostToken,
    phase: "lobby",
    players: [],
    entries: [],
    order: [],
    index: 0,
    guesses: [],
    revealedIds: [],
    guessOpenedAt: 0,
    talkEndsAt: 0,
    triviaIndex: 0,
    triviaRevealed: false,
    triviaGuesses: [],
    scores: {},
    nowYear: input.nowYear ?? NOW_YEAR,
    seed: input.seed ?? 1,
  };
}

export function normalize(room: Room): Room {
  return {
    ...room,
    triviaIndex: room.triviaIndex ?? 0,
    triviaRevealed: Boolean(room.triviaRevealed),
    triviaGuesses: room.triviaGuesses ?? [],
    talkEndsAt: room.talkEndsAt ?? 0,
  };
}

export function apply(input: Room, action: Action, now: number): Applied {
  const room = normalize(input);
  switch (action.type) {
    case "join":
      return join(room, action);
    case "ready":
      return markReady(room, action.playerId);
    case "entry":
      return saveEntry(room, action);
    case "remove":
      return removeEntry(room, action.playerId, action.entryId);
    case "attach_photo":
      return setPhoto(room, action.playerId, action.entryId, true);
    case "clear_photo":
      return setPhoto(room, action.playerId, action.entryId, false);
    case "start_trivia":
      return startTrivia(room, now);
    case "start_writing":
      return startWriting(room);
    case "trivia_lock":
      return lockTrivia(room, action, now);
    case "reveal_trivia":
      return room.phase === "trivia" && currentTrivia(room)
        ? room.triviaRevealed
          ? fail("This question is already revealed.")
          : ok(revealTrivia(room))
        : fail("There is no trivia question on the table.");
    case "next_trivia":
      return nextTrivia(room, now);
    case "start_deck":
      return startDeck(room, now);
    case "lock":
      return lockGuess(room, action, now);
    case "close_guess":
      return room.phase === "guess" && currentEntry(room) ? ok(reveal(room, now)) : fail("This memory is already revealed.");
    case "next":
      return nextCard(room, now);
    case "end":
      return room.phase === "guess" || room.phase === "reveal"
        ? ok({ ...room, phase: "finale", talkEndsAt: 0 })
        : fail("The deck is not in play.");
    case "again":
      return room.phase === "finale"
        ? ok({
            ...room,
            phase: "lobby",
            entries: [],
            order: [],
            index: 0,
            guesses: [],
            revealedIds: [],
            guessOpenedAt: 0,
            talkEndsAt: 0,
            triviaIndex: 0,
            triviaRevealed: false,
            triviaGuesses: [],
            scores: {},
            players: room.players.map((player) => ({ ...player, ready: false })),
          })
        : fail("Finish this deck before you play again.");
    case "connect":
      return ok({
        ...room,
        players: room.players.map((player) =>
          player.id === action.playerId ? { ...player, connected: action.connected } : player,
        ),
      });
    default:
      return fail("That action is not part of this table.");
  }
}

export function currentTrivia(room: Room): TriviaQuestion | null {
  if (room.phase !== "trivia") return null;
  return triviaDeck()[room.triviaIndex] ?? null;
}

export function currentEntry(room: Room): Entry | null {
  const id = room.order[room.index];
  if (!id) return null;
  return room.entries.find((entry) => entry.id === id) ?? null;
}

export function choiceDecades(room: Room): number[] {
  const lists = room.players.map((player) => decadeList(player.age, room.nowYear));
  if (lists.length === 0) return [];
  const min = Math.min(...lists.map((list) => list[0] ?? room.nowYear));
  const max = Math.max(...lists.map((list) => list[list.length - 1] ?? room.nowYear));
  const decades: number[] = [];
  for (let decade = min; decade <= max; decade += 10) decades.push(decade);
  return decades;
}

export function choiceChapters(room: Room): LifeChapter[] {
  const present = new Set<LifeChapter>();
  for (const player of room.players) {
    for (const chapter of chaptersForAge(player.age)) present.add(chapter);
  }
  return chaptersForAge(130).filter((chapter) => present.has(chapter));
}

function join(room: Room, action: Extract<Action, { type: "join" }>): Applied {
  const name = cleanName(action.name);
  if (!name) return fail("Use a name of up to 18 letters.");
  if (!Number.isInteger(action.age) || action.age < 1 || action.age > 110) {
    return fail("Enter an age from 1 to 110.");
  }
  const existing = room.players.find((player) => player.token === action.token);
  if (existing) {
    if (room.phase !== "lobby") return ok({ ...room, players: connect(room.players, existing.id) });
    return ok({
      ...room,
      players: room.players.map((player) =>
        player.id === existing.id ? { ...player, name, age: action.age, connected: true } : player,
      ),
    });
  }
  if (room.phase !== "lobby") return fail("The table has already started.");
  if (room.players.length >= MAX_PLAYERS) return fail("This table is full at 10 players.");
  const unique = uniqueName(name, room.players);
  return ok({
    ...room,
    players: [
      ...room.players,
      { id: action.playerId, token: action.token, name: unique, age: action.age, ready: false, connected: true },
    ],
  });
}

function saveEntry(room: Room, action: Extract<Action, { type: "entry" }>): Applied {
  if (room.phase !== "writing") return fail("Writing is closed.");
  const player = room.players.find((item) => item.id === action.playerId);
  if (!player) return fail("Join the table before you write.");
  const slot = slotOf(action);
  const allowed = memorySlots(player.age, room.nowYear);
  if (!allowed.some((item) => sameSlot(item, slot))) return fail("That one is not part of your life.");
  const text = cleanText(action.text);
  if (text.length < TEXT_MIN) return fail("Need 30 characters.");
  if (text.length > TEXT_MAX) return fail("240 characters max.");
  if (containsYear(text)) return fail("Take the year out.");
  const existing = room.entries.find((entry) => entry.playerId === player.id && sameSlot(entry, slot));
  const entry: Entry = { ...slot, id: existing?.id ?? action.entryId, playerId: player.id, text, hasPhoto: existing?.hasPhoto ?? false };
  const entries = existing
    ? room.entries.map((item) => (item.id === existing.id ? entry : item))
    : [...room.entries, entry];
  return ok({ ...room, entries });
}

function removeEntry(room: Room, playerId: string, entryId: string): Applied {
  if (room.phase !== "writing") return fail("Writing is closed.");
  if (!room.entries.some((entry) => entry.id === entryId && entry.playerId === playerId)) {
    return fail("That memory is already gone.");
  }
  return ok({
    ...room,
    entries: room.entries.filter((entry) => entry.id !== entryId),
    players: room.players.map((player) => (player.id === playerId ? { ...player, ready: false } : player)),
  });
}

function setPhoto(room: Room, playerId: string, entryId: string, hasPhoto: boolean): Applied {
  if (room.phase !== "writing") return fail("Writing is closed.");
  if (!room.entries.some((entry) => entry.id === entryId && entry.playerId === playerId)) {
    return fail("Save the memory before you add a photo.");
  }
  return ok({
    ...room,
    entries: room.entries.map((entry) => (entry.id === entryId ? { ...entry, hasPhoto } : entry)),
  });
}

function markReady(room: Room, playerId: string): Applied {
  if (room.phase !== "writing") return fail("Writing is closed.");
  if (!room.players.some((player) => player.id === playerId)) return fail("Join the table first.");
  return ok({
    ...room,
    players: room.players.map((player) => (player.id === playerId ? { ...player, ready: true } : player)),
  });
}

function startTrivia(room: Room, now: number): Applied {
  if (room.phase !== "lobby") return fail("The warm-up has already started.");
  if (room.players.length < MIN_PLAYERS) return fail("The table needs at least 3 players.");
  const scores: Record<string, Score> = { ...room.scores };
  for (const player of room.players) scores[player.id] ??= emptyScore();
  return ok({
    ...room,
    phase: "trivia",
    triviaIndex: 0,
    triviaRevealed: false,
    triviaGuesses: [],
    guessOpenedAt: now,
    scores,
  });
}

function startWriting(room: Room): Applied {
  if (room.phase !== "lobby" && room.phase !== "trivia") return fail("Writing has already started.");
  if (room.players.length < MIN_PLAYERS) return fail("The table needs at least 3 players.");
  return ok({ ...room, phase: "writing", triviaRevealed: false, triviaGuesses: [] });
}

function lockTrivia(room: Room, action: Extract<Action, { type: "trivia_lock" }>, now: number): Applied {
  if (room.phase !== "trivia" || room.triviaRevealed) return fail("Trivia is closed for this question.");
  const question = currentTrivia(room);
  if (!question) return fail("There is no trivia question on the table.");
  if (action.questionId !== question.id) return fail("That question has moved on.");
  if (!room.players.some((player) => player.id === action.playerId)) return fail("Join the table first.");
  if (room.triviaGuesses.some((guess) => guess.playerId === action.playerId && guess.questionId === question.id)) {
    return fail("Answer locked.");
  }
  if (!Number.isInteger(action.choice) || action.choice < 0 || action.choice >= question.choices.length) {
    return fail("Pick one of the four answers.");
  }
  const guess: TriviaGuess = {
    playerId: action.playerId,
    questionId: question.id,
    choice: action.choice,
    elapsedMs: Math.max(0, now - room.guessOpenedAt),
  };
  const next = { ...room, triviaGuesses: room.triviaGuesses.concat(guess) };
  return ok(everyoneAnswered(next) ? revealTrivia(next) : next);
}

function revealTrivia(room: Room): Room {
  const question = currentTrivia(room);
  if (!question || room.triviaRevealed) return room;
  const scores = { ...room.scores };
  for (const player of room.players) {
    const guess = room.triviaGuesses.find((item) => item.playerId === player.id && item.questionId === question.id);
    if (!guess) continue;
    const breakdown = scoreTrivia(guess.choice, question.correct, guess.elapsedMs);
    const points = triviaDoubled(room.triviaIndex) ? breakdown.points * 2 : breakdown.points;
    scores[player.id] = addTrivia(scores[player.id] ?? emptyScore(), { ...breakdown, points });
  }
  return { ...room, triviaRevealed: true, scores };
}

function everyoneAnswered(room: Room): boolean {
  const question = currentTrivia(room);
  if (!question) return false;
  const needed = room.players.filter((player) => player.connected);
  if (needed.length === 0) return false;
  return needed.every((player) =>
    room.triviaGuesses.some((guess) => guess.playerId === player.id && guess.questionId === question.id),
  );
}

function nextTrivia(room: Room, now: number): Applied {
  if (room.phase !== "trivia") return fail("The warm-up is not on the table.");
  if (!room.triviaRevealed) return fail("Reveal this question first.");
  if (room.triviaIndex + 1 >= triviaDeck().length) return fail("That was the last question. Open the writing.");
  return ok({
    ...room,
    triviaIndex: room.triviaIndex + 1,
    triviaRevealed: false,
    triviaGuesses: [],
    guessOpenedAt: now,
  });
}

function startDeck(room: Room, now: number): Applied {
  if (room.phase !== "writing") return fail("Start writing before the guessing.");
  if (room.entries.length < MIN_ENTRIES) return fail("The table needs at least 3 memories before guessing starts.");
  const scores: Record<string, Score> = { ...room.scores };
  for (const player of room.players) scores[player.id] ??= emptyScore();
  return ok({
    ...room,
    phase: "guess",
    order: shuffle(room.entries.map((entry) => entry.id), room.seed),
    index: 0,
    guesses: [],
    revealedIds: [],
    guessOpenedAt: now,
    scores,
  });
}

function lockGuess(room: Room, action: Extract<Action, { type: "lock" }>, now: number): Applied {
  if (room.phase !== "guess") return fail("Guessing is closed for this memory.");
  const entry = currentEntry(room);
  if (!entry) return fail("There is no memory on the table.");
  if (action.entryId !== entry.id) return fail("That card has moved on.");
  if (action.playerId === entry.playerId) return fail("This one is yours.");
  if (!room.players.some((player) => player.id === action.playerId)) return fail("Join the table first.");
  if (room.guesses.some((guess) => guess.playerId === action.playerId && guess.entryId === entry.id)) return fail("Answer locked.");
  if (action.kind !== entry.kind) return fail(entry.kind === "calendar" ? "This memory asks for a decade." : "This memory asks for a chapter.");
  const authors = new Set(room.entries.map((item) => item.playerId));
  if (!authors.has(action.personId)) return fail("Pick a person who put a memory on the table.");
  if (action.kind === "calendar" && !choiceDecades(room).includes(action.decade)) {
    return fail("Pick one of the decades on the table.");
  }
  if (action.kind === "life" && !isChapter(action.chapter)) return fail("Pick a chapter of life.");
  if (action.kind === "life" && !choiceChapters(room).includes(action.chapter)) {
    return fail("Pick a chapter someone at the table has lived.");
  }
  const guess: Guess = {
    playerId: action.playerId,
    entryId: entry.id,
    personId: action.personId,
    elapsedMs: Math.max(0, now - room.guessOpenedAt),
    ...(action.kind === "calendar"
      ? { kind: "calendar" as const, decade: action.decade }
      : { kind: "life" as const, chapter: action.chapter }),
  };
  const next = { ...room, guesses: room.guesses.concat(guess) };
  return ok(everyoneLocked(next) ? reveal(next, now) : next);
}

function nextCard(room: Room, now: number): Applied {
  if (room.phase !== "reveal") return fail("Reveal this memory before the next one.");
  if (room.index + 1 >= room.order.length) return ok({ ...room, phase: "finale", guesses: [], talkEndsAt: 0 });
  return ok({ ...room, phase: "guess", index: room.index + 1, guesses: [], guessOpenedAt: now, talkEndsAt: 0 });
}

function reveal(room: Room, now: number): Room {
  const entry = currentEntry(room);
  if (!entry) return room;
  const scores = { ...room.scores };
  for (const player of room.players) {
    if (player.id === entry.playerId) continue;
    const guess = room.guesses.find((item) => item.playerId === player.id && item.entryId === entry.id);
    if (!guess) continue;
    const breakdown = scoreGuess(guess, entry);
    const points = room.index === room.order.length - 1 ? breakdown.points * 2 : breakdown.points;
    scores[player.id] = addScore(scores[player.id] ?? emptyScore(), { ...breakdown, points });
  }
  return {
    ...room,
    phase: "reveal",
    scores,
    talkEndsAt: now + TALK_MS,
    revealedIds: room.revealedIds.includes(entry.id) ? room.revealedIds : [...room.revealedIds, entry.id],
  };
}

function everyoneLocked(room: Room): boolean {
  const entry = currentEntry(room);
  if (!entry) return false;
  const needed = room.players.filter((player) => player.connected && player.id !== entry.playerId);
  if (needed.length === 0) return false;
  return needed.every((player) => room.guesses.some((guess) => guess.playerId === player.id && guess.entryId === entry.id));
}

function slotOf(action: MemorySlot): MemorySlot {
  return action.kind === "calendar" ? { kind: "calendar", decade: action.decade } : { kind: "life", chapter: action.chapter };
}

function connect(players: Player[], playerId: string): Player[] {
  return players.map((player) => (player.id === playerId ? { ...player, connected: true } : player));
}

function uniqueName(name: string, players: Player[]): string {
  const taken = new Set(players.map((player) => player.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  let suffix = 2;
  while (taken.has(`${name} ${suffix}`.toLowerCase())) suffix += 1;
  return `${name} ${suffix}`;
}

function shuffle(items: string[], seed: number): string[] {
  const out = items.slice();
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = out[index];
    const other = out[swap];
    if (current === undefined || other === undefined) continue;
    out[index] = other;
    out[swap] = current;
  }
  return out;
}

function ok(room: Room): Applied {
  return { ok: true, room };
}

function fail(error: string): Applied {
  return { ok: false, error };
}
