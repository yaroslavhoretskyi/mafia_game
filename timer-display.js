const TIMER_STATE_PREFIX = "mafia-mayor-timer-";

const params = new URLSearchParams(window.location.search);
const gameId = params.get("game");
const display = document.querySelector("#public-timer-display");
const statusText = document.querySelector("#public-timer-status");
const roundText = document.querySelector("#public-timer-round");

let latestState = null;
let renderIntervalId = null;

function getTimerKey() {
  return gameId ? `${TIMER_STATE_PREFIX}${gameId}` : null;
}

function readTimerState() {
  const key = getTimerKey();
  if (!key) {
    return null;
  }

  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function getRemainingSeconds(timerState) {
  if (!timerState) {
    return 0;
  }

  if (!timerState.running || !timerState.startedAt) {
    return Math.max(0, timerState.remaining || 0);
  }

  const elapsed = Math.floor((Date.now() - timerState.startedAt) / 1000);
  return Math.max(0, (timerState.remainingAtStart || timerState.remaining || 0) - elapsed);
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function renderTimer() {
  latestState = readTimerState();

  if (!gameId) {
    display.textContent = "--:--";
    statusText.textContent = "Missing game id.";
    roundText.textContent = "";
    return;
  }

  if (!latestState) {
    display.textContent = "--:--";
    statusText.textContent = "Waiting for the mayor to start or pause the timer.";
    roundText.textContent = "";
    return;
  }

  const remaining = getRemainingSeconds(latestState);
  display.textContent = formatTime(remaining);
  statusText.textContent = latestState.running ? "Running" : remaining === 0 ? "Time is up" : "Paused";
  roundText.textContent = `Round ${latestState.round || 1}`;
}

function startRendering() {
  renderTimer();

  if (renderIntervalId !== null) {
    window.clearInterval(renderIntervalId);
  }

  renderIntervalId = window.setInterval(renderTimer, 250);
}

window.addEventListener("storage", (event) => {
  if (event.key === getTimerKey()) {
    renderTimer();
  }
});

startRendering();
