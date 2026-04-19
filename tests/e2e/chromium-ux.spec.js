const { test, expect } = require("@playwright/test");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const appUrl = pathToFileURL(path.resolve(__dirname, "..", "..", "index.html")).href;

test.beforeEach(async ({ page }) => {
  await page.goto(appUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function startSession(page, playerCount = 8) {
  await page.locator("#player-count").fill(String(playerCount));
  await page.getByRole("button", { name: "Start Session" }).click();
}

async function assignRoles(page, rolesByPlayerId) {
  for (const [playerId, role] of Object.entries(rolesByPlayerId)) {
    await page.locator(`[data-player-role="${playerId}"]`).selectOption(role);
  }
  await page.getByRole("button", { name: "Start Game" }).click();
}

async function startEightPlayerGame(page) {
  await startSession(page, 8);
  await assignRoles(page, {
    1: "mafia",
    2: "doctor",
    3: "sheriff",
    4: "civil",
    5: "civil",
    6: "civil",
    7: "civil",
    8: "civil",
  });
}

async function submitNight(page, actions = {}) {
  if (actions.kill) {
    await page.getByLabel(`killed Player ${actions.kill}`).check();
  }
  if (actions.heal) {
    await page.getByLabel(`healed Player ${actions.heal}`).check();
  }
  if (actions.check) {
    await page.getByLabel(`checked Player ${actions.check}`).check();
  }
  await page.getByRole("button", { name: "Submit Night" }).click();
}

test("uses the discussion timer presets and reset controls", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page);

  await expect(page.getByRole("heading", { name: "Day phase" })).toBeVisible();

  await page.getByRole("button", { name: "1 min" }).click();
  await expect(page.locator("#timer-display")).toHaveText("01:00");

  await page.getByRole("button", { name: "3 min" }).click();
  await expect(page.locator("#timer-display")).toHaveText("03:00");

  await page.getByRole("button", { name: "5 min" }).click();
  await expect(page.locator("#timer-display")).toHaveText("05:00");

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();

  await page.getByRole("button", { name: "1 min" }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.locator("#timer-display")).toHaveText("01:00");
});

test("generated timer link opens a display-only timer for the current game", async ({ page, context }) => {
  await startEightPlayerGame(page);
  await submitNight(page);

  await expect(page.getByRole("heading", { name: "Day phase" })).toBeVisible();

  const timerLink = await page.locator("#timer-display-link").inputValue();
  expect(timerLink).toContain("timer.html?game=");

  const timerPage = await context.newPage();
  await timerPage.goto(timerLink);

  await expect(timerPage.locator("#public-timer-display")).toHaveText("05:00");
  await expect(timerPage.locator("#public-timer-status")).toHaveText("Paused");
  await expect(timerPage.locator("#public-timer-round")).toHaveText("Round 1");
  await expect(timerPage.getByRole("button")).toHaveCount(0);

  await page.getByRole("button", { name: "1 min" }).click();
  await expect(timerPage.locator("#public-timer-display")).toHaveText("01:00");

  await page.getByRole("button", { name: "Start" }).click();
  await expect(timerPage.locator("#public-timer-status")).toHaveText("Running");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(timerPage.locator("#public-timer-status")).toHaveText("Paused");
});

test("each new game receives a different timer display link", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page);
  const firstTimerLink = await page.locator("#timer-display-link").inputValue();

  await page.getByRole("button", { name: "New game" }).click();
  await startSession(page, 8);
  await assignRoles(page, {
    1: "mafia",
    2: "doctor",
    3: "sheriff",
  });
  await submitNight(page);
  const secondTimerLink = await page.locator("#timer-display-link").inputValue();

  expect(secondTimerLink).toContain("timer.html?game=");
  expect(secondTimerLink).not.toBe(firstTimerLink);
});

test("saves an in-progress game into previous games without ending it", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page, { check: 4 });

  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "New game" }).click();
  await page.getByRole("button", { name: "Previous games" }).click();

  await expect(page.locator("#history-panel").getByText("In progress")).toBeVisible();
  await expect(page.locator("#history-panel").getByText("8 players · 1 rounds")).toBeVisible();
});

test("clears a resumable game when the mayor starts a new session", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page, { check: 4 });

  await page.reload();
  await expect(page.getByRole("button", { name: "Continue Game" })).toBeVisible();

  await page.locator("#player-count").fill("4");
  await page.getByRole("button", { name: "Start Session" }).click();
  await page.getByRole("button", { name: "Back" }).click();

  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();
});

test("declares civilians as winners when the last mafia is voted out", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page);

  await page.locator('[data-votes-for="1"]').fill("5");
  await page.getByRole("button", { name: "Submit Vote" }).click();

  await expect(page.getByRole("heading", { name: "Game finished" })).toBeVisible();
  await expect(page.locator("#winner-banner")).toHaveText("Civilians win. All Mafia have been eliminated.");
  await expect(page.getByText("Civilians win: all Mafia are gone.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();
});

test("declares mafia as winners when they equal or outnumber town", async ({ page }) => {
  await startSession(page, 4);
  await assignRoles(page, {
    1: "mafia",
    2: "civil",
    3: "civil",
    4: "civil",
  });

  await submitNight(page, { kill: 2 });

  await page.locator('[data-votes-for="3"]').fill("2");
  await page.getByRole("button", { name: "Submit Vote" }).click();

  await expect(page.getByRole("heading", { name: "Game finished" })).toBeVisible();
  await expect(page.locator("#winner-banner")).toHaveText("Mafia wins. They equal or outnumber the town.");
  await expect(page.getByText("Mafia wins: Mafia equal or outnumber the town.")).toBeVisible();
});

test("random tie elimination records the selected tied player as dead", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page);

  await page.locator('[data-votes-for="5"]').fill("3");
  await page.locator('[data-votes-for="6"]').fill("3");
  await page.getByRole("button", { name: "Submit Vote" }).click();

  await expect(page.getByText("Tie at 3 votes.")).toBeVisible();

  await page.getByRole("button", { name: "Random eliminate" }).click();

  await expect(page.getByText(/Day 1: tied vote was settled randomly. Player [56] was eliminated\./)).toBeVisible();
  await expect(page.getByText(/#(?:5|6) Player (?:5|6)/).first()).toBeVisible();
  await expect(page.getByText("died R1")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Night phase" })).toBeVisible();
});
