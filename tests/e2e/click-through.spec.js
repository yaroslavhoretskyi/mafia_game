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

test("opens the app and toggles previous games without disturbing setup", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Start a session" })).toBeVisible();
  await expect(page.locator("#history-panel")).toBeHidden();

  await page.getByRole("button", { name: "Previous games" }).click();
  await expect(page.locator("#history-panel")).toBeVisible();
  await expect(page.getByText("No previous games yet.")).toBeVisible();

  await page.getByRole("button", { name: "Previous games" }).click();
  await expect(page.locator("#history-panel")).toBeHidden();
  await expect(page.locator("#player-count")).toHaveValue("8");
});

test("lets the mayor go back from setup and choose a different player count", async ({ page }) => {
  await startSession(page, 8);
  await expect(page.getByRole("heading", { name: "Assign roles" })).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Start a session" })).toBeVisible();

  await page.locator("#player-count").fill("5");
  await page.getByRole("button", { name: "Start Session" }).click();

  await expect(page.locator("[data-player-name]")).toHaveCount(5);
});

test("suggested roles produce a playable default setup", async ({ page }) => {
  await startSession(page, 8);

  await page.getByRole("button", { name: "Suggested roles" }).click();

  await expect(page.locator('[data-player-role="1"]')).toHaveValue("mafia");
  await expect(page.locator('[data-player-role="2"]')).toHaveValue("mafia");
  await expect(page.locator('[data-player-role="3"]')).toHaveValue("doctor");
  await expect(page.locator('[data-player-role="4"]')).toHaveValue("sheriff");

  await page.getByRole("button", { name: "Start Game" }).click();

  await expect(page.getByRole("heading", { name: "Night phase" })).toBeVisible();
  await expect(page.locator("#alive-counts")).toHaveText("8 alive, 2 Mafia, 6 town");
});

test("blocks starting the game until at least one mafia is assigned", async ({ page }) => {
  await startSession(page, 4);

  await page.getByRole("button", { name: "Start Game" }).click();

  await expect(page.getByText("Assign at least one Mafia before starting.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Assign roles" })).toBeVisible();
});

test("blank role fields become civil and custom names appear in the game", async ({ page }) => {
  await startSession(page, 4);

  await page.locator('[data-player-name="1"]').fill("Ada");
  await page.locator('[data-player-name="2"]').fill("Ben");
  await page.locator('[data-player-role="1"]').selectOption("mafia");
  await page.getByRole("button", { name: "Start Game" }).click();

  await expect(page.locator("#players-list").getByText("#1 Ada")).toBeVisible();
  await expect(page.locator("#players-list").getByText("#2 Ben")).toBeVisible();
  await expect(page.locator("#players-list").getByText("Civil").first()).toBeVisible();
});

test("night action checkboxes behave as one choice per action column", async ({ page }) => {
  await startSession(page, 8);
  await assignRoles(page, {
    1: "mafia",
    2: "doctor",
    3: "sheriff",
  });

  await page.getByLabel("killed Player 4").check();
  await page.getByLabel("killed Player 5").check();
  await expect(page.getByLabel("killed Player 4")).not.toBeChecked();
  await expect(page.getByLabel("killed Player 5")).toBeChecked();

  await page.getByLabel("healed Player 4").check();
  await page.getByLabel("healed Player 5").check();
  await expect(page.getByLabel("healed Player 4")).not.toBeChecked();
  await expect(page.getByLabel("healed Player 5")).toBeChecked();

  await page.getByLabel("checked Player 4").check();
  await page.getByLabel("checked Player 5").check();
  await expect(page.getByLabel("checked Player 4")).not.toBeChecked();
  await expect(page.getByLabel("checked Player 5")).toBeChecked();
});

test("submitting a day with no votes advances to the next night", async ({ page }) => {
  await startSession(page, 8);
  await assignRoles(page, {
    1: "mafia",
    2: "doctor",
    3: "sheriff",
  });

  await page.getByRole("button", { name: "Submit Night" }).click();
  await expect(page.getByRole("heading", { name: "Day phase" })).toBeVisible();

  await page.getByRole("button", { name: "Submit Vote" }).click();

  await expect(page.getByRole("heading", { name: "Night phase" })).toBeVisible();
  await expect(page.locator("#phase-eyebrow")).toHaveText("Round 2");
  await expect(page.getByText("Day vote ended with no votes. Nobody was eliminated.")).toBeVisible();
});

test("new game button returns to start and removes the resumable game", async ({ page }) => {
  await startSession(page, 8);
  await assignRoles(page, {
    1: "mafia",
    2: "doctor",
    3: "sheriff",
  });

  await page.getByRole("button", { name: "Submit Night" }).click();
  await page.getByRole("button", { name: "New game" }).click();

  await expect(page.getByRole("heading", { name: "Start a session" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();

  await page.reload();

  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();
});
