import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { Snapshot } from "../game/view";

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 56;

const pine = rgb(22 / 255, 48 / 255, 40 / 255);
const pineLift = rgb(42 / 255, 74 / 255, 62 / 255);
const cranberry = rgb(196 / 255, 53 / 255, 58 / 255);
const butter = rgb(242 / 255, 193 / 255, 78 / 255);
const card = rgb(246 / 255, 237 / 255, 216 / 255);
const ink = rgb(42 / 255, 33 / 255, 24 / 255);
const foam = rgb(247 / 255, 243 / 255, 234 / 255);

export type BookletMemory = {
  authorName: string;
  label: string;
  text: string;
  told: boolean;
  photo?: Uint8Array;
};

export type BookletInput = {
  code: string;
  dateLabel: string;
  standings: { name: string; points: number; place: number }[];
  memories: BookletMemory[];
};

type Fonts = {
  serif: PDFFont;
  serifBold: PDFFont;
  serifItalic: PDFFont;
  sans: PDFFont;
  sansBold: PDFFont;
};

export async function buildBooklet(input: BookletInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Thanks a Decade ${input.code}`);
  doc.setAuthor("Thanks a Decade");
  doc.setSubject("Thanksgiving memories");
  const fonts: Fonts = {
    serif: await doc.embedFont(StandardFonts.TimesRoman),
    serifBold: await doc.embedFont(StandardFonts.TimesRomanBold),
    serifItalic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    sans: await doc.embedFont(StandardFonts.Helvetica),
    sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  drawCover(doc.addPage([PAGE_W, PAGE_H]), fonts, input);
  for (const memory of input.memories) {
    const photo = memory.photo ? await embedPhoto(doc, memory.photo) : undefined;
    drawStory(doc.addPage([PAGE_W, PAGE_H]), fonts, input.code, memory, photo);
  }
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    if (index === 0) return;
    const label = String(index + 1);
    const width = fonts.sans.widthOfTextAtSize(label, 10);
    page.drawText(label, { x: (PAGE_W - width) / 2, y: 32, size: 10, font: fonts.sans, color: ink });
  });
  return doc.save();
}

export async function downloadBooklet(view: Snapshot): Promise<{ bytes: Uint8Array; filename: string }> {
  const memories = await Promise.all(
    view.memories.map(async (memory) => ({
      authorName: memory.authorName,
      label: memory.label,
      text: memory.text,
      told: memory.told,
      photo: memory.photoUrl ? await fetchPhoto(memory.photoUrl) : undefined,
    })),
  );
  const bytes = await buildBooklet({
    code: view.code,
    dateLabel: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    standings: view.standings.map((row) => ({ name: row.name, points: row.points, place: row.place })),
    memories,
  });
  return { bytes, filename: `thanks-a-decade-${view.code}.pdf` };
}

function drawCover(page: PDFPage, fonts: Fonts, input: BookletInput) {
  page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: pine });
  const winners = input.standings.filter((row) => row.place === 1 && row.points > 0);
  const quiet = winners.length === 0;
  let y = PAGE_H - 92;
  y = drawCentered(page, "A THANKSGIVING TABLE", y, 11, fonts.sansBold, butter);
  y -= 18;
  y = drawCentered(page, "Thanks a Decade", y, 36, fonts.serifBold, foam);
  y -= 8;
  page.drawLine({
    start: { x: PAGE_W / 2 - 64, y },
    end: { x: PAGE_W / 2 + 64, y },
    thickness: 2,
    color: butter,
  });
  y -= 28;
  y = drawCentered(page, input.dateLabel, y, 13, fonts.serifItalic, foam);
  y -= 6;
  y = drawCentered(page, `Table ${input.code.split("").join(" ")}`, y, 14, fonts.sans, butter);
  y -= 36;
  y = drawCentered(page, quiet ? "The stories were the point" : winners.map((row) => row.name).join(" and "), y, 22, fonts.serifBold, foam);
  if (!quiet) {
    y -= 4;
    y = drawCentered(page, "Closest to the truth", y, 12, fonts.serifItalic, butter);
  }
  y -= 28;
  for (const row of input.standings) {
    y -= 36;
    page.drawRectangle({ x: MARGIN, y: y - 6, width: PAGE_W - MARGIN * 2, height: 30, color: pineLift });
    page.drawText(String(row.place), { x: MARGIN + 14, y: y + 2, size: 13, font: fonts.sansBold, color: butter });
    page.drawText(fit(pdfText(row.name), fonts.serif, 14, 320), {
      x: MARGIN + 42,
      y: y + 2,
      size: 14,
      font: fonts.serif,
      color: foam,
    });
    const points = String(row.points);
    const pointWidth = fonts.sansBold.widthOfTextAtSize(points, 13);
    page.drawText(points, { x: PAGE_W - MARGIN - 16 - pointWidth, y: y + 2, size: 13, font: fonts.sansBold, color: butter });
  }
  drawCentered(page, "The stories follow.", 48, 12, fonts.serifItalic, foam);
}

function drawStory(page: PDFPage, fonts: Fonts, code: string, memory: BookletMemory, photo?: PDFImage) {
  page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: card });
  page.drawRectangle({ x: 0, y: PAGE_H - 16, width: PAGE_W, height: 16, color: cranberry });
  page.drawText("Thanks a Decade", { x: MARGIN, y: PAGE_H - 42, size: 11, font: fonts.sansBold, color: pine });
  const codeWidth = fonts.sans.widthOfTextAtSize(code, 11);
  page.drawText(code, { x: PAGE_W - MARGIN - codeWidth, y: PAGE_H - 42, size: 11, font: fonts.sans, color: pine });

  let y = PAGE_H - 88;
  const nameLines = wrap(pdfText(memory.authorName), fonts.serifBold, 26, PAGE_W - MARGIN * 2);
  for (const line of nameLines) {
    page.drawText(line, { x: MARGIN, y, size: 26, font: fonts.serifBold, color: pine });
    y -= 32;
  }
  page.drawText(pdfText(memory.label).toUpperCase(), { x: MARGIN, y, size: 12, font: fonts.sansBold, color: cranberry });
  y -= 28;
  const quote = wrap(pdfText(memory.text), fonts.serifItalic, 15, PAGE_W - MARGIN * 2);
  for (const line of quote) {
    page.drawText(line, { x: MARGIN, y, size: 15, font: fonts.serifItalic, color: ink });
    y -= 22;
  }
  if (!memory.told) {
    y -= 6;
    page.drawText("Still to tell", { x: MARGIN, y, size: 12, font: fonts.sansBold, color: cranberry });
    y -= 20;
  }
  if (!photo) return;
  y -= 16;
  const maxW = PAGE_W - MARGIN * 2 - 24;
  const maxH = Math.max(80, Math.min(300, y - 78));
  const scale = Math.min(maxW / photo.width, maxH / photo.height);
  let width = photo.width * scale;
  let height = photo.height * scale;
  let frameH = height + 36;
  let frameBottom = y - frameH;
  if (frameBottom < 48) {
    const allowed = y - 48 - 36;
    if (allowed < 48) return;
    height = allowed;
    width = Math.min(maxW, height * (photo.width / photo.height));
    height = width * (photo.height / photo.width);
    frameH = height + 36;
    frameBottom = y - frameH;
  }
  const frameW = width + 20;
  const frameX = (PAGE_W - frameW) / 2;
  page.drawRectangle({ x: frameX, y: frameBottom, width: frameW, height: frameH, color: foam, borderColor: butter, borderWidth: 3 });
  page.drawImage(photo, { x: frameX + 10, y: frameBottom + 26, width, height });
}

function drawCentered(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color: ReturnType<typeof rgb>) {
  const safe = pdfText(text);
  const lines = wrap(safe, font, size, PAGE_W - MARGIN * 2);
  let cursor = y;
  for (const line of lines) {
    const width = font.widthOfTextAtSize(line, size);
    page.drawText(line, { x: (PAGE_W - width) / 2, y: cursor, size, font, color });
    cursor -= size + 6;
  }
  return cursor;
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const pieces = splitWord(word, font, size, maxWidth);
    for (const piece of pieces) {
      const next = line ? `${line} ${piece}` : piece;
      if (line && font.widthOfTextAtSize(next, size) > maxWidth) {
        lines.push(line);
        line = piece;
      } else {
        line = next;
      }
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

function splitWord(word: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (font.widthOfTextAtSize(word, size) <= maxWidth) return [word];
  const parts: string[] = [];
  let current = "";
  for (const char of word) {
    const next = current + char;
    if (current && font.widthOfTextAtSize(next, size) > maxWidth) {
      parts.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function fit(text: string, font: PDFFont, size: number, maxWidth: number) {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxWidth) out = out.slice(0, -1);
  return `${out}...`;
}

export function pdfText(input: string) {
  const cleaned = input
    .replaceAll("\u2019", "'")
    .replaceAll("\u2018", "'")
    .replaceAll("\u201C", '"')
    .replaceAll("\u201D", '"')
    .replaceAll("\u2014", "-")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2026", "...")
    .replaceAll("\u00A0", " ")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "");
  let out = "";
  for (const char of cleaned) {
    const code = char.codePointAt(0) ?? 0;
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) out += char;
    else out += "?";
  }
  return out;
}

async function embedPhoto(doc: PDFDocument, bytes: Uint8Array): Promise<PDFImage | undefined> {
  try {
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return await doc.embedJpg(bytes);
    if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50) return await doc.embedPng(bytes);
  } catch {
    return undefined;
  }
  return undefined;
}

async function fetchPhoto(url: string): Promise<Uint8Array | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}
