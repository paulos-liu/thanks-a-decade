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

test("how to play has an operator page and a player page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How to play" }).click();
  await expect(page.getByRole("heading", { name: "Two roles" })).toBeVisible();
  await page.getByRole("button", { name: /Operator/ }).click();
  await expect(page.getByRole("heading", { name: "Operator" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Host on this screen" })).toBeVisible();
  await page.getByRole("button", { name: "Player page" }).click();
  await expect(page.getByRole("heading", { name: "Player" })).toBeVisible();
  await expect(page.getByText("I'm done writing")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Two roles" })).toBeVisible();
  await page.goto("/how/operator");
  await expect(page.getByRole("heading", { name: "Operator" })).toBeVisible();
  await page.goto("/how/player");
  await expect(page.getByRole("heading", { name: "Player" })).toBeVisible();
});

test("a table plays life chapters through the finale", async ({ browser }) => {
  const host = await open(browser, { width: 1280, height: 800 });
  await host.getByRole("button", { name: "Host on this screen" }).click();
  await expect(host.getByRole("heading", { level: 1 })).toHaveText(/^[A-Z]( [A-Z]){3}$/);
  const code = new URL(host.url()).pathname.split("/").pop() ?? "";
  expect(code).toMatch(/^[A-Z]{4}$/);
  const ava = await join(browser, code, "Ava", "40");
  const bea = await join(browser, code, "Bea", "12");
  const cam = await join(browser, code, "Cam", "70");
  await host.getByRole("button", { name: "Write", exact: true }).click();

  await writeMemory(ava, "my 30s", avaText, true);
  await writeMemory(bea, "my childhood", beaText, false);
  await writeMemory(cam, "my 60s", camText, false);
  await expect(host.getByText("3 memories on the table.")).toBeVisible();
  await host.getByRole("button", { name: "Guess", exact: true }).click();

  const stories = [
    { text: avaText, person: "Ava", answer: "their 30s", photo: true },
    { text: beaText, person: "Bea", answer: "their childhood", photo: false },
    { text: camText, person: "Cam", answer: "their 60s", photo: false },
  ];
  const phones = [ava, bea, cam];

  for (let round = 0; round < stories.length; round += 1) {
    await expect(host.locator(".stamp")).toHaveCount(0);
    await expect(host.locator(".polaroid")).toHaveCount(0);
    await expect(host.getByText("Guess the chapter")).toBeVisible();
    const text = (await host.locator("blockquote").innerText()).trim();
    const story = stories.find((item) => item.text === text);
    expect(story, text).toBeTruthy();
    if (!story) return;

    for (const phone of phones) {
      const guessing = phone.getByRole("heading", { name: "Which chapter?" });
      const sittingOut = phone.getByRole("heading", { name: /This one is yours|You're up|Listen in/ });
      await expect(guessing.or(sittingOut)).toBeVisible();
      if (!(await guessing.isVisible())) continue;
      await expect(phone.getByRole("heading", { name: "Which decade?" })).toHaveCount(0);
      await phone.getByRole("button", { name: story.person, exact: true }).click();
      await phone.getByRole("button", { name: story.answer, exact: true }).click();
      await phone.getByRole("button", { name: "Lock", exact: true }).click();
      await expect(phone.getByText("Locked.")).toBeVisible();
    }

    const stamp = host.locator(".stamp");
    try {
      await expect(stamp).toHaveText(story.answer, { timeout: 3_000 });
    } catch {
      await host.getByRole("button", { name: "Reveal", exact: true }).click();
      await expect(stamp).toHaveText(story.answer);
    }
    await expect(host.getByText(story.person, { exact: true }).last()).toBeVisible();
    if (story.photo) await expect(host.locator(".polaroid img")).toBeVisible();
    else await expect(host.locator(".polaroid")).toHaveCount(0);
    await expect(host.locator(".lines")).toContainText("right chapter");

    const advance = host.getByRole("button", { name: round === stories.length - 1 ? "Finale" : "Next", exact: true });
    await advance.click();
  }

  await expect(host.getByRole("heading", { level: 1 })).toHaveText(/Bea|Cam|Ava/);
  await expect(host.getByText("Closest to the truth")).toBeVisible();
  await expect(host.locator(".place")).toHaveCount(3);
  await expect(host.locator(".place img")).toHaveCount(1);
  await expect(host.getByText("Still to tell")).toHaveCount(0);
  await expect(host.locator(".place", { hasText: "their childhood" })).toBeVisible();
  await expect(host.locator(".place", { hasText: "their 30s" })).toBeVisible();
  const booklet = host.getByRole("link", { name: "Download" });
  await expect(booklet).toBeVisible();
  const [download] = await Promise.all([host.waitForEvent("download"), booklet.click()]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  expect(await download.path()).toBeTruthy();
});

test("a warm-up question stays sealed until the answer is revealed", async ({ browser }) => {
  const host = await open(browser, { width: 1280, height: 800 });
  await host.getByRole("button", { name: "Host on this screen" }).click();
  await expect(host.getByRole("heading", { level: 1 })).toHaveText(/^[A-Z]( [A-Z]){3}$/);
  const code = new URL(host.url()).pathname.split("/").pop() ?? "";

  const ava = await join(browser, code, "Ava", "40");
  const bea = await join(browser, code, "Bea", "12");
  const cam = await join(browser, code, "Cam", "70");
  await expect(host.getByText("October 29, 1705")).toHaveCount(0);
  await host.getByRole("button", { name: "Warm-up", exact: true }).click();

  const prompt = "In 1705, Colchester, Connecticut postponed Thanksgiving. Why?";
  await expect(host.getByRole("heading", { name: prompt })).toBeVisible();
  await expect(host.getByText("October 29, 1705")).toHaveCount(0);
  await expect(host.getByText("A molasses shortage")).toBeVisible();

  for (const phone of [ava, bea, cam]) {
    await expect(phone.getByRole("heading", { name: prompt })).toBeVisible();
    await expect(phone.getByText("October 29, 1705")).toHaveCount(0);
    await phone.getByRole("button", { name: "A molasses shortage" }).click();
    await phone.getByRole("button", { name: "Lock", exact: true }).click();
    await expect(phone.getByText("Locked.")).toBeVisible();
  }

  const hostLine = host.getByText("October 29, 1705");
  try {
    await expect(hostLine).toBeVisible({ timeout: 3_000 });
  } catch {
    await host.getByRole("button", { name: "Reveal", exact: true }).click();
    await expect(hostLine).toBeVisible();
  }
  await expect(ava.getByText(/You scored/)).toBeVisible();
  await host.getByRole("button", { name: "Write", exact: true }).click();
  await expect(ava.getByRole("heading", { name: "Chapters" })).toBeVisible();
});

test("a bad code never opens a chair", async ({ browser }) => {
  const page = await open(browser, { width: 390, height: 844 });
  await page.goto("/join?code=IIII");
  await expect(page.getByRole("alert")).toHaveText("No table with that code.");
  await expect(page).toHaveURL(/\/join/);
  await expect(page.getByLabel("Your name")).toHaveCount(0);
  await page.goto("/play/IIII");
  await expect(page.getByRole("heading", { name: "No table" })).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveCount(0);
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
  await expect(page.getByRole("heading", { name: "Chapters" })).toBeVisible();
  await page.getByRole("button", { name: slot, exact: true }).click();
  await page.locator("textarea").fill(text);
  if (withPhoto) {
    await page.locator("input[type=file]").setInputFiles(photoPath);
    await expect(page.locator("img.preview")).toBeVisible();
  }
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chapters" })).toBeVisible();
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit what you wrote" })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`${slot} saved`) })).toBeVisible();
}
