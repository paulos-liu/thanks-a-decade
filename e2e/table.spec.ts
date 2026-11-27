import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

const photoPath = joinPath(tmpdir(), "thanks-a-decade-pixel.png");
writeFileSync(
  photoPath,
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
);

const avaText = "We drove the old car to the lake every Sunday and ate sandwiches in the grass by the water.";
const beaText = "Learning to ride a bike in the alley while the whole block clapped when I finally stayed up.";
const camText = "The kitchen radio and the smell of bread on mornings before school, still the part I keep.";

test("a mixed table plays calendar cards and life chapters through the finale", async ({ browser }) => {
  const host = await open(browser, { width: 1280, height: 800 });
  await host.getByRole("button", { name: "Host on this screen" }).click();
  await expect(host.getByRole("heading", { level: 1 })).toHaveText(/^[A-Z]( [A-Z]){3}$/);
  const code = new URL(host.url()).pathname.split("/").pop() ?? "";
  expect(code).toMatch(/^[A-Z]{4}$/);

  const ava = await join(browser, code, "Ava", "40");
  const bea = await join(browser, code, "Bea", "12");
  const cam = await join(browser, code, "Cam", "70");
  await host.getByRole("button", { name: "Open the writing" }).click();

  await writeMemory(ava, "the '90s", avaText, true);
  await writeMemory(bea, "my childhood", beaText, false);
  await writeMemory(cam, "the '60s", camText, false);
  await expect(host.getByText("3 memories on the table.")).toBeVisible();
  await host.getByRole("button", { name: "Start the guessing" }).click();

  const stories = [
    { text: avaText, person: "Ava", answer: "the '90s", kind: "decade" as const, photo: true },
    { text: beaText, person: "Bea", answer: "their childhood", kind: "chapter" as const, photo: false },
    { text: camText, person: "Cam", answer: "the '60s", kind: "decade" as const, photo: false },
  ];
  const phones = [ava, bea, cam];

  for (let round = 0; round < stories.length; round += 1) {
    await expect(host.locator(".stamp")).toHaveCount(0);
    await expect(host.locator(".polaroid")).toHaveCount(0);
    await expect(host.getByText(/Guess the (decade|chapter)/)).toBeVisible();
    const text = (await host.locator("blockquote").innerText()).trim();
    const story = stories.find((item) => item.text === text);
    expect(story, text).toBeTruthy();
    if (!story) return;
    await expect(host.getByText(story.kind === "decade" ? "Guess the decade" : "Guess the chapter")).toBeVisible();

    for (const phone of phones) {
      const yours = phone.getByRole("heading", { name: "This one is yours" });
      const who = phone.getByRole("heading", { name: "Who?" });
      await expect(yours.or(who)).toBeVisible();
      if (await yours.isVisible()) continue;
      await expect(phone.getByRole("heading", { name: story.kind === "decade" ? "Which decade?" : "Which chapter?" })).toBeVisible();
      await expect(phone.getByRole("heading", { name: story.kind === "decade" ? "Which chapter?" : "Which decade?" })).toHaveCount(0);
      await phone.getByRole("button", { name: story.person, exact: true }).click();
      await phone.getByRole("button", { name: story.answer, exact: true }).click();
      await phone.getByRole("button", { name: /Lock in my guess|Update my guess/ }).click();
    }

    const stamp = host.locator(".stamp");
    try {
      await expect(stamp).toHaveText(story.answer, { timeout: 3_000 });
    } catch {
      await host.getByRole("button", { name: "Reveal the card" }).click();
      await expect(stamp).toHaveText(story.answer);
    }
    await expect(host.getByText(story.person, { exact: true }).last()).toBeVisible();
    if (story.photo) await expect(host.locator(".polaroid img")).toBeVisible();
    else await expect(host.locator(".polaroid")).toHaveCount(0);
    await expect(host.locator(".lines")).toContainText(story.kind === "decade" ? "right decade" : "right chapter");

    const advance = host.getByRole("button", { name: round === stories.length - 1 ? "Show the finale" : "Next memory" });
    await advance.click();
  }

  await expect(host.getByRole("heading", { level: 1 })).toHaveText(/Bea|Cam|Ava/);
  await expect(host.getByText("Closest to the truth")).toBeVisible();
  await expect(host.locator(".place")).toHaveCount(3);
  await expect(host.locator(".place img")).toHaveCount(1);
  await expect(host.getByText("Still to tell")).toHaveCount(0);
  await expect(host.locator(".place", { hasText: "their childhood" })).toBeVisible();
  await expect(host.locator(".place", { hasText: "the '90s" })).toBeVisible();
});

async function open(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto("/");
  return page;
}

async function join(browser: Browser, code: string, name: string, age: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`/play/${code}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Your age").fill(age);
  await page.getByRole("button", { name: "Sit down" }).click();
  await expect(page.getByRole("heading", { name: "You're in" })).toBeVisible();
  return page;
}

async function writeMemory(page: Page, slot: string, text: string, withPhoto: boolean) {
  await expect(page.getByRole("heading", { name: "Fill the decades you can" })).toBeVisible();
  await page.getByRole("button", { name: slot, exact: true }).click();
  await page.locator("textarea").fill(text);
  if (withPhoto) {
    await page.locator("input[type=file]").setInputFiles(photoPath);
    await expect(page.locator("img.preview")).toBeVisible();
  }
  await page.getByRole("button", { name: `Save ${slot}` }).click();
  await expect(page.getByRole("button", { name: new RegExp(`${slot} saved`) })).toBeVisible();
}
