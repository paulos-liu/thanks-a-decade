import { describe, expect, it } from "vitest";
import { decadeList, memorySlots } from "../src/game/decades";
import { apply, createRoom, TALK_MS, type Room } from "../src/game/room";
import { scoreGuess, scoreTrivia } from "../src/game/score";
import { triviaDeck } from "../src/game/trivia";
import { viewFor } from "../src/game/view";

const memory =
  "The year we got the used car and drove it to the lake with the windows down every Sunday.";

function room(): Room {
  return createRoom({ code: "ABCD", hostToken: "host-secret", seed: 2, nowYear: 2026 });
}

function must<T extends { ok: true } | { ok: false }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error("error" in result && typeof result.error === "string" ? result.error : "failed");
  return result as Extract<T, { ok: true }>;
}

describe("decades and chapters", () => {
  it("gives a 40-year-old the 1980s through the 2020s", () => {
    expect(decadeList(40, 2026)).toEqual([1980, 1990, 2000, 2010, 2020]);
  });

  it("offers the life chapters someone has reached", () => {
    const chapters = (age: number) => memorySlots(age, 2026).map((slot) => (slot.kind === "life" ? slot.chapter : slot.kind));
    expect(chapters(40)).toEqual(["childhood", "teens", "20s", "30s", "40s"]);
    expect(chapters(12)).toEqual(["childhood", "teens"]);
    expect(chapters(70)).toEqual(["childhood", "teens", "20s", "30s", "40s", "50s", "60s", "70s"]);
    expect(memorySlots(40, 2026).every((slot) => slot.kind === "life")).toBe(true);
  });
});

describe("scoring", () => {
  it("pays accuracy and a fading speed bonus", () => {
    const fast = scoreGuess(
      { personId: "a", kind: "calendar", decade: 1990, elapsedMs: 0 },
      { playerId: "a", kind: "calendar", decade: 1990 },
    );
    expect(fast.points).toBe(3000);
    expect(fast.speed).toBe(500);

    const slow = scoreGuess(
      { personId: "a", kind: "life", chapter: "teens", elapsedMs: 30_000 },
      { playerId: "a", kind: "life", chapter: "teens" },
    );
    expect(slow.points).toBe(2500);
    expect(slow.speed).toBe(0);

    const near = scoreGuess(
      { personId: "b", kind: "life", chapter: "childhood", elapsedMs: 0 },
      { playerId: "a", kind: "life", chapter: "teens" },
    );
    expect(near.correctPerson).toBe(false);
    expect(near.off).toBe(1);
    expect(near.points).toBe(500);
    expect(near.speed).toBe(0);
  });

  it("pays a smaller trivia bonus that fades over 20 seconds", () => {
    expect(scoreTrivia(1, 1, 0)).toEqual({ points: 500, speed: 200, correct: true });
    expect(scoreTrivia(1, 1, 10_000)).toEqual({ points: 400, speed: 100, correct: true });
    expect(scoreTrivia(1, 1, 20_000)).toEqual({ points: 300, speed: 0, correct: true });
    expect(scoreTrivia(0, 1, 0)).toEqual({ points: 0, speed: 0, correct: false });
    const slowMemory = scoreGuess(
      { personId: "a", kind: "calendar", decade: 1990, elapsedMs: 30_000 },
      { playerId: "a", kind: "calendar", decade: 1990 },
    );
    expect(scoreTrivia(1, 1, 0).points * 5).toBe(slowMemory.points);
  });
});

describe("the table", () => {
  it("keeps the answer and the photo off every guess payload", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "30s", text: memory }, 0)).room;
    state = must(
      apply(state, { type: "entry", playerId: "b", entryId: "e2", kind: "life", chapter: "childhood", text: memory }, 0),
    ).room;
    state = must(apply(state, { type: "entry", playerId: "c", entryId: "e3", kind: "life", chapter: "60s", text: memory }, 0)).room;
    state = must(apply(state, { type: "attach_photo", playerId: "a", entryId: "e1" }, 0)).room;
    state = must(apply(state, { type: "start_deck" }, 1_000)).room;

    while (state.order[state.index] !== "e1") {
      state = must(apply(state, { type: "close_guess" }, 1_000)).room;
      state = must(apply(state, { type: "next" }, 2_000)).room;
    }

    for (const viewer of [
      { role: "host" } as const,
      { role: "player", playerId: "b" } as const,
      { role: "audience" } as const,
    ]) {
      const view = viewFor(state, viewer, 1_500);
      expect(view.card).toMatchObject({ id: "e1", text: memory, kind: "life", yours: false });
      expect(view.card).toHaveProperty("double");
      expect(view.card).not.toHaveProperty("chapter");
      expect(view.card).not.toHaveProperty("photoUrl");
      expect(view.card).not.toHaveProperty("authorId");
      expect(JSON.stringify(view)).not.toContain("t-a");
      expect(JSON.stringify(view)).not.toContain("/photos/e1");
    }

    const author = viewFor(state, { role: "player", playerId: "a" }, 1_500);
    expect(author.card).toMatchObject({ yours: true, kind: "life" });
    expect(author.card).not.toHaveProperty("chapter");
    expect(author.you?.entries[0]?.photoUrl).toContain("token=t-a");

    state = must(apply(state, { type: "lock", playerId: "b", personId: "a", entryId: "e1", kind: "life", chapter: "30s" }, 1_200)).room;
    const relock = apply(state, { type: "lock", playerId: "b", personId: "c", entryId: "e1", kind: "life", chapter: "40s" }, 1_300);
    expect(relock.ok).toBe(false);
    if (!relock.ok) expect(relock.error).toBe("Answer locked.");
    expect(state.guesses.find((guess) => guess.playerId === "b")).toMatchObject({ chapter: "30s" });
    state = must(apply(state, { type: "lock", playerId: "c", personId: "a", entryId: "e1", kind: "life", chapter: "20s" }, 4_000)).room;
    expect(state.phase).toBe("reveal");
    expect(state.talkEndsAt).toBe(4_000 + TALK_MS);
    const revealed = viewFor(state, { role: "host" }, 4_000);
    expect(revealed.card).toMatchObject({
      authorName: "Ava",
      chapter: "30s",
      chapterLabel: "their 30s",
      photoUrl: "/api/rooms/ABCD/photos/e1",
    });
    expect(revealed.card).not.toHaveProperty("decade");
    expect(revealed.revealLines.find((line) => line.playerId === "b")?.points).toBeGreaterThan(2500);
    expect(revealed.revealLines.find((line) => line.playerId === "c")?.text).toContain("one chapter off");
  });

  it("rejects a year, a short note, and a chapter they have not lived", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    const short = apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "teens", text: "Too short to guess from." }, 0);
    expect(short.ok).toBe(false);
    const saved = apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "30s", text: `${memory} in 1998` }, 0);
    expect(saved.ok).toBe(false);
    if (!saved.ok) expect(saved.error).toBe("Take the year out.");
    const calendar = apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "calendar", decade: 1990, text: memory }, 0);
    expect(calendar.ok).toBe(false);
    if (!calendar.ok) expect(calendar.error).toBe("That one is not part of your life.");
    const wrongKind = apply(
      state,
      { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "90s", text: memory },
      0,
    );
    expect(wrongKind.ok).toBe(false);
  });

  it("refuses a late join and shares a tied finale", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Ava", age: 12 }, 0)).room;
    expect(state.players[1]?.name).toBe("Ava 2");
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    expect(apply(state, { type: "join", token: "t-d", playerId: "d", name: "Dee", age: 30 }, 0).ok).toBe(false);
    state = must(apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "teens", text: memory }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "b", entryId: "e2", kind: "life", chapter: "childhood", text: memory }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "c", entryId: "e3", kind: "life", chapter: "60s", text: memory }, 0)).room;
    state = must(apply(state, { type: "start_deck" }, 0)).room;
    state = must(apply(state, { type: "end" }, 0)).room;
    const finale = viewFor(state, { role: "host" }, 0);
    expect(finale.phase).toBe("finale");
    expect(finale.memories).toHaveLength(3);
    expect(finale.memories.every((item) => item.told === false)).toBe(true);
    expect(finale.standings.map((row) => row.place)).toEqual([1, 1, 1]);
    state = must(apply(state, { type: "again" }, 0)).room;
    expect(state.phase).toBe("lobby");
    expect(state.entries).toHaveLength(0);
    expect(state.players).toHaveLength(3);
  });

  it("keeps every chapter when the same person saves another", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "teens", text: memory }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "a", entryId: "e1b", kind: "life", chapter: "30s", text: memory }, 0)).room;
    const mine = state.entries.filter((entry) => entry.playerId === "a");
    expect(mine.map((entry) => (entry.kind === "life" ? entry.chapter : ""))).toEqual(["teens", "30s"]);
    expect(viewFor(state, { role: "player", playerId: "a" }, 0).you?.entries).toHaveLength(2);
  });
});

describe("trivia warm-up", () => {
  it("walks one card without leaking the answer", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_trivia" }, 1_000)).room;

    const deck = triviaDeck();
    const question = deck[0];
    expect(deck.filter((item) => item.tier === "warmup")).toHaveLength(8);
    expect(deck.some((item) => item.prompt.toLowerCase().includes("scientific name"))).toBe(false);
    expect(deck.some((item) => item.prompt.startsWith("Which Thursday in November"))).toBe(false);
    expect(question).toBeTruthy();
    if (!question) return;

    for (const viewer of [
      { role: "host" } as const,
      { role: "player", playerId: "b" } as const,
      { role: "audience" } as const,
    ]) {
      const view = viewFor(state, viewer, 1_000);
      expect(view.trivia?.id).toMatch(/^q\d{2}$/);
      expect(view.trivia?.prompt).toBe(question.prompt);
      expect(view.trivia?.choices).toEqual([...question.choices]);
      expect(view.trivia?.double).toBe(false);
      expect(view.trivia?.choices.some((choice) => choice.toLowerCase().includes((view.trivia?.id ?? "").toLowerCase()))).toBe(false);
      expect(view.trivia?.revealed).toBe(false);
      expect(view.trivia).not.toHaveProperty("answer");
      expect(view.trivia).not.toHaveProperty("hostLine");
      const payload = JSON.stringify(view);
      expect(payload).not.toContain(question.hostLine);
      expect(payload).not.toContain("Rebecca");
      expect(payload).not.toMatch(/"correct"/);
    }

    const wrong = (question.correct + 1) % 4;
    state = must(apply(state, { type: "trivia_lock", playerId: "b", questionId: question.id, choice: question.correct }, 1_000)).room;
    const relock = apply(state, { type: "trivia_lock", playerId: "b", questionId: question.id, choice: wrong }, 1_100);
    expect(relock.ok).toBe(false);
    if (!relock.ok) expect(relock.error).toBe("Answer locked.");
    expect(state.triviaGuesses.find((guess) => guess.playerId === "b")?.choice).toBe(question.correct);
    expect(state.triviaRevealed).toBe(false);
    expect(JSON.stringify(viewFor(state, { role: "host" }, 1_200))).not.toContain(question.hostLine);

    state = must(apply(state, { type: "trivia_lock", playerId: "a", questionId: question.id, choice: question.correct }, 21_000)).room;
    state = must(apply(state, { type: "trivia_lock", playerId: "c", questionId: question.id, choice: wrong }, 21_000)).room;
    expect(state.triviaRevealed).toBe(true);
    expect(apply(state, { type: "reveal_trivia" }, 22_000).ok).toBe(false);

    const revealed = viewFor(state, { role: "player", playerId: "b" }, 22_000);
    expect(revealed.trivia?.answer).toBe(question.choices[question.correct]);
    expect(revealed.trivia?.hostLine).toBe(question.hostLine);
    expect(revealed.revealLines.find((line) => line.playerId === "b")?.points).toBe(500);
    expect(revealed.revealLines.find((line) => line.playerId === "a")?.points).toBe(300);
    expect(revealed.revealLines.find((line) => line.playerId === "c")?.points).toBe(0);
    expect(revealed.standings.find((row) => row.playerId === "b")).toMatchObject({ points: 500, exactAnswers: 0, correctPeople: 0 });

    state = must(apply(state, { type: "next_trivia" }, 22_000)).room;
    const follow = viewFor(state, { role: "audience" }, 22_000);
    expect(follow.trivia?.revealed).toBe(false);
    expect(JSON.stringify(follow)).not.toContain(question.hostLine);
    const carried = state.scores.b?.points;
    const stale = apply(state, { type: "trivia_lock", playerId: "b", questionId: question.id, choice: 0 }, 22_000);
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.error).toBe("That question has moved on.");
    const followUp = triviaDeck()[state.triviaIndex];
    expect(followUp).toBeTruthy();
    state = must(apply(state, { type: "trivia_lock", playerId: "b", questionId: followUp?.id ?? "", choice: 0 }, 22_000)).room;
    state = must(apply(state, { type: "start_writing" }, 22_000)).room;
    expect(state.phase).toBe("writing");
    expect(state.scores.b?.points).toBe(carried);

    state = must(apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "30s", text: memory }, 23_000)).room;
    state = must(apply(state, { type: "entry", playerId: "b", entryId: "e2", kind: "life", chapter: "childhood", text: memory }, 23_000)).room;
    state = must(apply(state, { type: "entry", playerId: "c", entryId: "e3", kind: "life", chapter: "60s", text: memory }, 23_000)).room;
    state = must(apply(state, { type: "start_deck" }, 24_000)).room;
    expect(state.scores.b?.points).toBe(500);
    expect(state.scores.a?.points).toBe(300);
    expect(state.phase).toBe("guess");
  });

  it("doubles the last warm-up question and the last memory", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_trivia" }, 1_000)).room;
    const deck = triviaDeck();
    for (let index = 0; index < 7; index += 1) {
      const question = deck[index];
      if (!question) throw new Error("missing question");
      const wrong = (question.correct + 1) % 4;
      for (const playerId of ["a", "b", "c"]) {
        state = must(apply(state, { type: "trivia_lock", playerId, questionId: question.id, choice: wrong }, 1_000)).room;
      }
      state = must(apply(state, { type: "next_trivia" }, 1_000)).room;
    }
    const warmup = deck[7];
    if (!warmup) throw new Error("missing warm-up");
    expect(state.triviaIndex).toBe(7);
    expect(viewFor(state, { role: "host" }, 1_000).trivia).toMatchObject({ id: warmup.id, double: true, revealed: false });
    state = must(apply(state, { type: "trivia_lock", playerId: "b", questionId: warmup.id, choice: warmup.correct }, 1_000)).room;
    state = must(apply(state, { type: "reveal_trivia" }, 1_000)).room;
    expect(state.scores.b?.points).toBe(1000);
    expect(state.scores.b?.exactAnswers).toBe(0);

    state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "30s", text: memory }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "b", entryId: "e2", kind: "life", chapter: "childhood", text: memory }, 0)).room;
    state = must(apply(state, { type: "entry", playerId: "c", entryId: "e3", kind: "life", chapter: "60s", text: memory }, 0)).room;
    state = must(apply(state, { type: "start_deck" }, 0)).room;
    const first = state.entries.find((entry) => entry.id === state.order[0]);
    if (!first || first.kind !== "life") throw new Error("expected a chapter");
    expect(state.order.length).toBeGreaterThan(1);
    expect(viewFor(state, { role: "host" }, 0).card?.double).toBe(false);
    for (const player of state.players.filter((player) => player.id !== first.playerId)) {
      state = must(
        apply(state, { type: "lock", playerId: player.id, personId: first.playerId, entryId: first.id, kind: "life", chapter: first.chapter }, 0),
      ).room;
    }
    expect(state.phase).toBe("reveal");
    const early = state.players.find((player) => player.id !== first.playerId);
    expect(state.scores[early?.id ?? ""]?.points).toBe(3000);

    while (state.phase === "guess" || state.phase === "reveal") {
      if (state.index >= state.order.length - 1 && state.phase === "guess") break;
      state = must(apply(state, { type: state.phase === "guess" ? "close_guess" : "next" }, 0)).room;
    }
    const last = state.entries.find((entry) => entry.id === state.order[state.index]);
    if (!last || last.kind !== "life") throw new Error("expected a chapter");
    expect(viewFor(state, { role: "host" }, 0).card?.double).toBe(true);
    const moved = apply(state, {
      type: "lock",
      playerId: state.players.find((player) => player.id !== last.playerId)?.id ?? "",
      personId: first.playerId,
      entryId: first.id,
      kind: "life",
      chapter: first.chapter,
    }, 0);
    expect(moved.ok).toBe(false);
    if (!moved.ok) expect(moved.error).toBe("That card has moved on.");
    const guesser = state.players.find((player) => player.id !== last.playerId);
    const before = state.scores[guesser?.id ?? ""]?.points ?? 0;
    for (const player of state.players.filter((player) => player.id !== last.playerId)) {
      state = must(
        apply(state, { type: "lock", playerId: player.id, personId: last.playerId, entryId: last.id, kind: "life", chapter: last.chapter }, 0),
      ).room;
    }
    expect(state.scores[guesser?.id ?? ""]?.points).toBe(before + 6000);
  });
});
