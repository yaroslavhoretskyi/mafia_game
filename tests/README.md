# Mafia Mayor Tests

This folder contains end-to-end tests for the static Mafia Mayor app. The tests open the real `index.html` page in a browser and perform user actions through the UI.

## Setup

Install the test dependency and browser binaries:

```sh
npm install
npx playwright install
```

## Run

```sh
npm run test:e2e
```

Run only the Chromium project:

```sh
npx playwright test --project=chromium
```

For visible browser playback:

```sh
npm run test:e2e:headed
```

For Playwright's interactive runner:

```sh
npm run test:e2e:ui
```

## Coverage Focus

- Starting a game is blocked with fewer than 4 players.
- Role setup and default-civil flow stays usable.
- Sheriff cannot check themselves.
- Doctor cannot heal the same player on consecutive nights.
- Checked and dead players show the round where the event happened.
- Dead or missing special roles disable their night-action columns.
- Voting cannot exceed the available voter count.
- Revotes exclude tied players from the voter pool.
- Continue Game appears for unfinished games after reload.
- Manual End game saves to previous games and clears Continue Game.
- Timer presets and controls behave predictably.
- A generated per-game timer link opens a display-only timer page.
- Each new game receives a different timer display link.
- Automatic Mafia/Civilian win conditions stop the game.
- Random tie elimination records the death round.
- Previous Games can be opened/closed cleanly.
- Back from setup keeps the mayor in control of player count.
- Suggested roles create a playable setup.
- Blank roles become Civil and custom names are shown.
- Night action columns keep one selected player per action.
- No-vote days advance to the next night.
- New Game clears the resumable game state.
