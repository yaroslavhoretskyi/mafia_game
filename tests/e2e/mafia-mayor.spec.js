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

async function submitDayWithoutVotes(page) {
  await page.getByRole("button", { name: "Submit Vote" }).click();
}

test("blocks starting a session with fewer than 4 players", async ({ page }) => {
  await startSession(page, 3);

  await expect(page.getByText("Enter at least 4 players to start a Mafia session.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Assign roles" })).toBeHidden();
});

test("enforces night-role constraints and shows check/death rounds", async ({ page }) => {
  await startEightPlayerGame(page);

  await expect(page.getByRole("heading", { name: "Night phase" })).toBeVisible();
  await expect(page.getByLabel("checked Player 3")).toBeDisabled();

  await submitNight(page, { kill: 5, heal: 5, check: 4 });

  await expect(page.locator("#players-list").getByText("#4 Player 4 *R1")).toBeVisible();
  await expect(page.getByText("Nobody died.")).toBeVisible();

  await submitDayWithoutVotes(page);

  await expect(page.getByRole("heading", { name: "Night phase" })).toBeVisible();
  await expect(page.getByLabel("healed Player 5")).toBeDisabled();

  await submitNight(page, { kill: 3 });

  await expect(page.getByText("Player 3 died.")).toBeVisible();
  await expect(page.getByText("died R2")).toBeVisible();

  await submitDayWithoutVotes(page);

  await expect(page.getByRole("heading", { name: "Night phase" })).toBeVisible();
  await expect(page.locator("#checked-column-header")).toHaveClass(/is-disabled-column/);
  await expect(page.getByLabel("checked Player 4")).toBeDisabled();

  await submitNight(page);

  await expect(
    page.getByText("Night 3: Sheriff is not assigned or not alive, so that action is disabled."),
  ).toBeVisible();
});

test("keeps vote totals within the available voter pool", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page);

  await expect(page.getByRole("heading", { name: "Day phase" })).toBeVisible();

  const playerFiveVotes = page.locator('[data-votes-for="5"]');
  const playerSixVotes = page.locator('[data-votes-for="6"]');

  await playerFiveVotes.fill("8");
  await expect(playerFiveVotes).toHaveValue("8");
  await expect(playerSixVotes).toHaveAttribute("max", "0");

  await playerSixVotes.fill("3");
  await expect(playerSixVotes).toHaveValue("0");
  await expect(page.getByText("# votes left: 0").first()).toBeVisible();
});

test("revote excludes tied candidates from the number of available votes", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page);

  await page.locator('[data-votes-for="5"]').fill("3");
  await page.locator('[data-votes-for="6"]').fill("3");
  await page.getByRole("button", { name: "Submit Vote" }).click();

  await expect(page.getByText("Tie at 3 votes.")).toBeVisible();

  await page.getByRole("button", { name: "Revote tied players" }).click();

  await expect(page.getByText("6 votes available").first()).toBeVisible();
  await expect(page.locator('[data-votes-for="5"]')).toHaveAttribute("max", "6");

  await page.locator('[data-votes-for="5"]').fill("6");

  await expect(page.locator('[data-votes-for="6"]')).toHaveAttribute("max", "0");
  await expect(page.getByText("# votes left: 0").first()).toBeVisible();
});

test("lets the mayor continue a game that is already in progress", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page, { check: 4 });

  await expect(page.getByRole("heading", { name: "Day phase" })).toBeVisible();

  await page.reload();

  await expect(page.getByText("Round 1 · Day phase")).toBeVisible();
  await expect(page.getByText("8 players, 8 still alive.")).toBeVisible();

  await page.getByRole("button", { name: "Continue Game" }).click();

  await expect(page.getByRole("heading", { name: "Day phase" })).toBeVisible();
  await expect(page.locator("#players-list").getByText("#4 Player 4 *R1")).toBeVisible();
});

test("lets the mayor manually end an in-progress game", async ({ page }) => {
  await startEightPlayerGame(page);

  await page.getByRole("button", { name: "End game" }).click();

  await expect(page.getByRole("heading", { name: "Game finished" })).toBeVisible();
  await expect(page.locator("#winner-banner")).toHaveText("Game ended by the mayor.");
  await expect(page.getByText("Round 1: game ended by the mayor.")).toBeVisible();
  await expect(page.getByRole("button", { name: "End game" })).toBeDisabled();

  await page.reload();

  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();

  await page.getByRole("button", { name: "Previous games" }).click();
  await expect(page.getByText("Ended by mayor")).toBeVisible();
});

test("clearing history also removes the waiting in-progress game", async ({ page }) => {
  await startEightPlayerGame(page);
  await submitNight(page, { check: 4 });

  await page.reload();
  await expect(page.getByRole("button", { name: "Continue Game" })).toBeVisible();

  await page.getByRole("button", { name: "Previous games" }).click();
  await page.getByRole("button", { name: "Clear" }).click();

  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();
  await expect(page.getByText("No previous games yet.")).toBeVisible();

  await page.reload();

  await expect(page.getByRole("button", { name: "Continue Game" })).toBeHidden();
});
