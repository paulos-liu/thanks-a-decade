export const NOW_YEAR = 2026;

export const CHAPTERS = [
  { id: "childhood", min: 0, max: 9, mine: "my childhood", theirs: "their childhood" },
  { id: "teens", min: 10, max: 19, mine: "my teens", theirs: "their teens" },
  { id: "20s", min: 20, max: 29, mine: "my 20s", theirs: "their 20s" },
  { id: "30s", min: 30, max: 39, mine: "my 30s", theirs: "their 30s" },
  { id: "40s", min: 40, max: 49, mine: "my 40s", theirs: "their 40s" },
  { id: "50s", min: 50, max: 59, mine: "my 50s", theirs: "their 50s" },
  { id: "60s", min: 60, max: 69, mine: "my 60s", theirs: "their 60s" },
  { id: "70s", min: 70, max: 79, mine: "my 70s", theirs: "their 70s" },
  { id: "80s", min: 80, max: 89, mine: "my 80s", theirs: "their 80s" },
  { id: "90s", min: 90, max: 99, mine: "my 90s", theirs: "their 90s" },
  { id: "100s", min: 100, max: 130, mine: "my 100s", theirs: "their 100s" },
] as const;

export type LifeChapter = (typeof CHAPTERS)[number]["id"];

const chapterById = new Map(CHAPTERS.map((chapter) => [chapter.id, chapter]));

export function isChapter(value: unknown): value is LifeChapter {
  return typeof value === "string" && chapterById.has(value as LifeChapter);
}

export function chapterIndex(chapter: LifeChapter): number {
  return CHAPTERS.findIndex((item) => item.id === chapter);
}

export function chapterForAge(age: number): LifeChapter {
  const found = CHAPTERS.find((chapter) => age >= chapter.min && age <= chapter.max);
  return found?.id ?? "100s";
}

export function chapterLabel(chapter: LifeChapter, voice: "mine" | "theirs"): string {
  const found = chapterById.get(chapter);
  if (!found) return chapter;
  return voice === "mine" ? found.mine : found.theirs;
}

export function decadeLabel(decade: number): string {
  if (decade >= 2000 || decade < 1960) return `the ${decade}s`;
  return `the '${String(decade).slice(2)}s`;
}

export function decadeList(age: number, nowYear = NOW_YEAR): number[] {
  const birth = nowYear - age;
  const start = Math.floor(birth / 10) * 10;
  const end = Math.floor(nowYear / 10) * 10;
  const decades: number[] = [];
  for (let decade = start; decade <= end; decade += 10) decades.push(decade);
  return decades;
}

export function chaptersForAge(age: number): LifeChapter[] {
  return CHAPTERS.filter((chapter) => chapter.min <= age).map((chapter) => chapter.id);
}

export type MemorySlot =
  | { kind: "calendar"; decade: number }
  | { kind: "life"; chapter: LifeChapter };

export function memorySlots(age: number, nowYear = NOW_YEAR): MemorySlot[] {
  const decades: MemorySlot[] = decadeList(age, nowYear).map((decade) => ({
    kind: "calendar",
    decade,
  }));
  const chapters: MemorySlot[] = chaptersForAge(age).map((chapter) => ({ kind: "life", chapter }));
  const slots: MemorySlot[] = [];
  const count = Math.max(decades.length, chapters.length);
  for (let index = 0; index < count; index += 1) {
    const decade = decades[index];
    const chapter = chapters[index];
    if (decade) slots.push(decade);
    if (chapter) slots.push(chapter);
  }
  return slots;
}

export function slotLabel(slot: MemorySlot, voice: "mine" | "theirs" = "mine"): string {
  return slot.kind === "calendar" ? decadeLabel(slot.decade) : chapterLabel(slot.chapter, voice);
}

export function sameSlot(left: MemorySlot, right: MemorySlot): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === "calendar" && right.kind === "calendar") return left.decade === right.decade;
  return left.kind === "life" && right.kind === "life" && left.chapter === right.chapter;
}

export function cleanText(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

export function containsYear(text: string): boolean {
  return /\b(?:19|20)\d{2}\b/.test(text);
}

export function cleanName(input: string): string | null {
  const name = input.replace(/\s+/g, " ").trim();
  if (!/^[\p{L}][\p{L}'’.\- ]{0,17}$/u.test(name)) return null;
  return name;
}
