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

- The root version picker links to `v1` and `v2`.
- v2 blocks sessions with fewer than 4 players.
- v2 suggested roles create a playable setup.
- v2 night actions move the game into Day.
- v2 keeps the Day timer simple inside the mayor screen.
- v2 can finish the game when civilians eliminate the last Mafia.
