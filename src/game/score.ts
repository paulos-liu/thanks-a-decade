import { chapterIndex, type LifeChapter } from "./decades";

export const SPEED_WINDOW_MS = 30_000;
export const SPEED_SLICE = 250;
export const TRIVIA_BASE = 300;
export const TRIVIA_SPEED = 200;
export const TRIVIA_SPEED_WINDOW_MS = 20_000;

export type Score = {
  points: number;
  exactAnswers: number;
  correctPeople: number;
};

export type Answer =
  | { kind: "calendar"; decade: number }
  | { kind: "life"; chapter: LifeChapter };

export type Breakdown = {
  points: number;
  speed: number;
  correctPerson: boolean;
  off: number;
  exact: boolean;
  axis: "decade" | "chapter";
};

export function emptyScore(): Score {
  return { points: 0, exactAnswers: 0, correctPeople: 0 };
}

export function scoreGuess(
  guess: { personId: string; elapsedMs: number } & Answer,
  entry: { playerId: string } & Answer,
): Breakdown {
  const correctPerson = guess.personId === entry.playerId;
  const axis = entry.kind === "calendar" ? "decade" : "chapter";
  let off = 99;
  if (entry.kind === "calendar" && guess.kind === "calendar") {
    off = Math.abs(guess.decade - entry.decade) / 10;
  }
  if (entry.kind === "life" && guess.kind === "life") {
    off = Math.abs(chapterIndex(guess.chapter) - chapterIndex(entry.chapter));
  }
  const exact = off === 0;
  let points = 0;
  if (correctPerson) points += 1000;
  if (exact) points += 1000;
  else if (off === 1) points += 500;
  else if (off === 2) points += 200;
  if (correctPerson && exact) points += 500;
  const factor = Math.max(0, 1 - guess.elapsedMs / SPEED_WINDOW_MS);
  let speed = 0;
  if (correctPerson) speed += SPEED_SLICE * factor;
  if (exact) speed += SPEED_SLICE * factor;
  speed = Math.round(speed);
  return { points: points + speed, speed, correctPerson, off, exact, axis };
}

export function reason(breakdown: Breakdown): string {
  const near =
    breakdown.off === 0
      ? `right ${breakdown.axis}`
      : breakdown.off === 1
        ? `one ${breakdown.axis} off`
        : breakdown.off === 2
          ? `two ${breakdown.axis}s off`
          : `${breakdown.axis} way off`;
  const parts = [breakdown.correctPerson ? "right person" : "wrong person", near];
  if (breakdown.speed > 0) parts.push(`${breakdown.speed} for speed`);
  return parts.join(" · ");
}

export function addScore(score: Score, breakdown: Breakdown): Score {
  return {
    points: score.points + breakdown.points,
    exactAnswers: score.exactAnswers + (breakdown.exact ? 1 : 0),
    correctPeople: score.correctPeople + (breakdown.correctPerson ? 1 : 0),
  };
}

export type TriviaBreakdown = {
  points: number;
  speed: number;
  correct: boolean;
};

export function scoreTrivia(choice: number, correct: number, elapsedMs: number): TriviaBreakdown {
  if (choice !== correct) return { points: 0, speed: 0, correct: false };
  const factor = Math.max(0, 1 - elapsedMs / TRIVIA_SPEED_WINDOW_MS);
  const speed = Math.round(TRIVIA_SPEED * factor);
  return { points: TRIVIA_BASE + speed, speed, correct: true };
}

export function triviaReason(breakdown: TriviaBreakdown): string {
  if (!breakdown.correct) return "wrong answer";
  return breakdown.speed > 0 ? `right answer · ${breakdown.speed} for speed` : "right answer";
}

export function addTrivia(score: Score, breakdown: TriviaBreakdown): Score {
  return { ...score, points: score.points + breakdown.points };
}
