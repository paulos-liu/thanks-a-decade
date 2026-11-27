import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildBooklet, pdfText } from "../src/client/booklet";

const jpeg = Uint8Array.from(
  Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxMTEhUTExMWFRUVGBcYGBgYGBgYGBgYGBgYGBgYGBgYHSggGBolGxUVITEhJSkrLi4uFx8zODMtNygtLisBCgoKDg0OGhAQGy0lHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAQMBIgACEQEDEQH/xAAbAAABBQEBAAAAAAAAAAAAAAADAAIEBQYBB//EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9k=",
    "base64",
  ),
);

describe("the booklet", () => {
  it("builds a cover plus one page for each memory", async () => {
    const bytes = await buildBooklet({
      code: "ABCD",
      dateLabel: "November 26, 2026",
      standings: [
        { name: "Ava", points: 6000, place: 1 },
        { name: "Bea", points: 2500, place: 2 },
        { name: "Cam", points: 0, place: 3 },
      ],
      memories: [
        {
          authorName: "Ava",
          label: "their 30s",
          text: "We drove the old car to the lake every Sunday and ate sandwiches in the grass by the water.",
          told: true,
          photo: jpeg,
        },
        {
          authorName: "Bea",
          label: "their childhood",
          text: "Learning to ride a bike in the alley while the whole block clapped when I finally stayed up.",
          told: true,
        },
        {
          authorName: "Renée",
          label: "their 60s",
          text: "The kitchen radio and the smell of bread on mornings before school, still the part I keep.",
          told: false,
        },
      ],
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(4);
    expect(doc.getTitle()).toBe("Thanks a Decade ABCD");
    expect(pdfText("Renée’s “radio”")).toBe('Renee\'s "radio"');
    writeFileSync(join(tmpdir(), "thanks-booklet.pdf"), bytes);
  });
});