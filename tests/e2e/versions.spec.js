const { test, expect } = require("@playwright/test");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const rootUrl = pathToFileURL(path.resolve(__dirname, "..", "..", "index.html")).href;
const v2Url = pathToFileURL(path.resolve(__dirname, "..", "..", "v2", "index.html")).href;

test.beforeEach(async ({ page }) => {
  await page.goto(rootUrl);
  await page.evaluate(() => localStorage.clear());
});

async function startV2Game(page, count = 8) {
  await page.goto(v2Url);
  await page.locator("#player-count").fill(String(count));
  await page.getByRole("button", { name: "Create session" }).click();
  await page.getByRole("button", { name: "Suggested roles" }).click();
  await page.getByRole("button", { name: "Start game" }).click();
}

test("root page links to v1 and v2", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Choose a version" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open v2" })).toHaveAttribute("href", "v2/");
  await expect(page.getByRole("link", { name: "Open v1" })).toHaveAttribute("href", "v1/");
});

test("v2 blocks sessions with fewer than 4 players", async ({ page }) => {
  await page.goto(v2Url);
  await page.locator("#player-count").fill("3");
  await page.getByRole("button", { name: "Create session" }).click();

  await expect(page.getByText("Enter at least 4 players.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Players and roles" })).toBeHidden();
});

test("v2 starts a suggested game and shows compact night actions", async ({ page }) => {
  await startV2Game(page);

  await expect(page.locator("#phase-title")).toHaveText("Night");
  await expect(page.locator("#alive-summary")).toHaveText("8 alive, 2 Mafia");
  await expect(page.locator("#mafia-target")).toBeVisible();
  await expect(page.locator("#doctor-save")).toBeVisible();
  await expect(page.locator("#sheriff-check")).toBeVisible();
});

test("v2 runs night into day and keeps the discussion timer simple", async ({ page }) => {
  await startV2Game(page);
  await page.locator("#sheriff-check").selectOption("5");
  await page.getByRole("button", { name: "Submit night" }).click();

  await expect(page.locator("#phase-title")).toHaveText("Day");
  await expect(page.locator("#timer-display")).toHaveText("05:00");
  await expect(page.getByRole("button", { name: "Copy timer link" })).toHaveCount(0);

  await page.getByRole("button", { name: "1 min" }).click();
  await expect(page.locator("#timer-display")).toHaveText("01:00");
});

test("v2 can vote out the last mafia and finish the game", async ({ page }) => {
  await startV2Game(page, 4);
  await page.getByRole("button", { name: "Submit night" }).click();
  await page.locator('[data-vote="1"]').fill("3");
  await page.getByRole("button", { name: "Submit vote" }).click();

  await expect(page.locator("#winner")).toBeVisible();
  await expect(page.locator("#winner")).toHaveText("Civilians win.");
});
