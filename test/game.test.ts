import { describe, expect, it } from "vitest";
import { decadeList, memorySlots } from "../src/game/decades";
import { apply, createRoom, type Room } from "../src/game/room";
import { scoreGuess } from "../src/game/score";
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

  it("interleaves calendar decades and life chapters", () => {
    expect(memorySlots(40, 2026).map((slot) => (slot.kind === "calendar" ? slot.decade : slot.chapter))).toEqual([
      1980,
      "childhood",
      1990,
      "teens",
      2000,
      "20s",
      2010,
      "30s",
      2020,
      "40s",
    ]);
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
});

describe("the table", () => {
  it("keeps the answer and the photo off every guess payload", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    state = must(
      apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "calendar", decade: 1990, text: memory }, 0),
    ).room;
    state = must(
      apply(state, { type: "entry", playerId: "b", entryId: "e2", kind: "life", chapter: "childhood", text: memory }, 0),
    ).room;
    state = must(
      apply(state, { type: "entry", playerId: "c", entryId: "e3", kind: "life", chapter: "20s", text: memory }, 0),
    ).room;
    state = must(apply(state, { type: "attach_photo", playerId: "a", entryId: "e1" }, 0)).room;
    state = must(apply(state, { type: "start_deck" }, 1_000)).room;

    const hidden = state.order
      .map((id) => state.entries.find((entry) => entry.id === id))
      .find((entry) => entry?.kind === "calendar");
    expect(hidden?.id).toBeTruthy();
    while (state.order[state.index] !== hidden?.id) {
      state = must(apply(state, { type: "close_guess" }, 1_000)).room;
      state = must(apply(state, { type: "next" }, 2_000)).room;
    }

    for (const viewer of [
      { role: "host" } as const,
      { role: "player", playerId: "b" } as const,
      { role: "audience" } as const,
    ]) {
      const view = viewFor(state, viewer, 1_500);
      expect(view.card).toEqual({ id: "e1", text: memory, kind: "calendar", yours: false });
      expect(view.card).not.toHaveProperty("decade");
      expect(view.card).not.toHaveProperty("photoUrl");
      expect(view.card).not.toHaveProperty("authorId");
      expect(JSON.stringify(view)).not.toContain("t-a");
      expect(JSON.stringify(view)).not.toContain("/photos/e1");
    }

    const author = viewFor(state, { role: "player", playerId: "a" }, 1_500);
    expect(author.card).toMatchObject({ yours: true, kind: "calendar" });
    expect(author.card).not.toHaveProperty("decade");
    expect(author.you?.entries[0]?.photoUrl).toContain("token=t-a");

    state = must(apply(state, { type: "lock", playerId: "b", personId: "a", kind: "calendar", decade: 1990 }, 1_200)).room;
    state = must(apply(state, { type: "lock", playerId: "c", personId: "a", kind: "calendar", decade: 1980 }, 4_000)).room;
    expect(state.phase).toBe("reveal");
    const revealed = viewFor(state, { role: "host" }, 4_000);
    expect(revealed.card).toMatchObject({
      authorName: "Ava",
      decade: 1990,
      decadeLabel: "the '90s",
      photoUrl: "/api/rooms/ABCD/photos/e1",
    });
    expect(revealed.card).not.toHaveProperty("chapter");
    expect(revealed.revealLines.find((line) => line.playerId === "b")?.points).toBeGreaterThan(2500);
    expect(revealed.revealLines.find((line) => line.playerId === "c")?.text).toContain("one decade off");
  });

  it("rejects a year, a short note, and a chapter they have not lived", () => {
    let state = room();
    state = must(apply(state, { type: "join", token: "t-a", playerId: "a", name: "Ava", age: 40 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-b", playerId: "b", name: "Bea", age: 12 }, 0)).room;
    state = must(apply(state, { type: "join", token: "t-c", playerId: "c", name: "Cam", age: 70 }, 0)).room;
    state = must(apply(state, { type: "start_writing" }, 0)).room;
    const short = apply(state, { type: "entry", playerId: "a", entryId: "e1", kind: "life", chapter: "teens", text: "Too short to guess from." }, 0);
    expect(short.ok).toBe(false);
    const saved = apply(
      state,
      { type: "entry", playerId: "a", entryId: "e1", kind: "calendar", decade: 1990, text: `${memory} in 1998` },
      0,
    );
    expect(saved.ok).toBe(false);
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
    state = must(apply(state, { type: "entry", playerId: "c", entryId: "e3", kind: "calendar", decade: 1960, text: memory }, 0)).room;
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
});
