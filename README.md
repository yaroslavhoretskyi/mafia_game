# Mafia Mayor

A simple browser app that helps a mayor run a Mafia game. It tracks setup, roles, night actions, day voting, deaths, Sheriff checks, win conditions, game history, and in-progress sessions.

The app is static and stores data in the browser with `localStorage`.

## Versions

- `v1/` contains the first implementation.
- `v2/` contains a simpler implementation with a cleaner mayor flow.
- The root `index.html` is a version picker.

Recommended version: `v2/`.

## Features

- Start a Mafia session with at least 4 players.
- Mayor is not counted as a player.
- Assign player names and roles.
- Role options:
  - Civil
  - Mafia
  - Doctor
  - Sheriff
  - Sex worker
- Blank roles become Civil when the game starts.
- Suggested roles button creates a playable default setup.
- Night phase:
  - Mafia target
  - Doctor save
  - Sheriff check
- Doctor cannot heal the same player on two consecutive nights.
- Sheriff cannot check themselves.
- Dead or missing Doctor/Sheriff disables the related night column.
- Checked players show the round they were checked, for example `*R2`.
- Dead players show the round they died.
- Day phase:
  - Discussion timer presets: 1, 3, and 5 minutes
  - Vote entry
  - Tie handling
  - Revote
  - Random elimination
  - No elimination
- Vote totals are limited by the number of available voters.
- Revotes exclude tied candidates from the voter count.
- Automatic win detection:
  - Civilians win when all Mafia are eliminated.
  - Mafia wins when Mafia equal or outnumber the town.
- Manual End Game button.
- Continue Game support for unfinished sessions.
- Previous games saved in local browser history.

## Project Structure

```txt
.
├── index.html
├── app.js
├── styles.css
├── assets/
│   ├── moon-card.svg
│   └── table-pattern.svg
├── v1/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── v2/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── tests/
│   ├── README.md
│   └── e2e/
│       └── versions.spec.js
├── package.json
├── package-lock.json
├── playwright.config.js
└── README.md
```

## Run Locally

Open the version picker:

```txt
file:///path/to/mafia-game/index.html
```

Or open v2 directly:

```txt
file:///path/to/mafia-game/v2/index.html
```

No build step or local server is required.

## Install Test Dependencies

```sh
npm install
npx playwright install
```

## Run Tests

Run the full end-to-end test suite:

```sh
npm run test:e2e
```

Run only the Chromium project:

```sh
npx playwright test --project=chromium
```

Run tests with a visible browser:

```sh
npm run test:e2e:headed
```

Run Playwright's interactive test UI:

```sh
npm run test:e2e:ui
```

## Test Coverage

The Chromium tests open the actual app page and click through user flows, including:

- Session validation
- Role setup
- Suggested roles
- Blank-role defaults
- Custom player names
- Night actions
- Doctor/Sheriff restrictions
- Day voting
- Revotes
- Random tie elimination
- No-vote day advancement
- Timer controls
- Win conditions
- Continue Game
- Manual End Game
- Previous game history
- Clearing history and in-progress state

## Data Storage

The app uses browser `localStorage`.

This means:

- Game history is saved only in the current browser.
- Different devices do not share history.
- Clearing browser data removes saved games.
- No server or database is required for the current version.

## Free Deployment

Because this is a static app, it can be deployed for free with GitHub Pages, Netlify, or Vercel.

Recommended option: GitHub Pages.

### GitHub Pages

1. Create a GitHub repository.
2. Push this project to the repository.
3. In GitHub, open repository settings.
4. Go to `Pages`.
5. Choose:
   - Source: `Deploy from a branch`
   - Branch: `main`
   - Folder: `/root`
6. Save.

The app will be available at:

```txt
https://YOUR_USERNAME.github.io/mafia-game/
```

## Pre-Deploy Checklist

Before deploying, run:

```sh
node --check app.js
node --check tests/e2e/versions.spec.js
node --check v2/app.js
npx playwright test --project=chromium
```

## Future Ideas

- Shared game history with a backend or hosted database.
- Import/export game sessions.
- More configurable role rules.
- Mobile-first mayor mode.
- Hidden role reveal screen.
- Better end-game summary.
