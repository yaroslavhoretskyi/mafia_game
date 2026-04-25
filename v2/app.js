const ROLES = ["civil", "mafia", "doctor", "sheriff", "sex_worker"];
const LABELS = {
  civil: "Civil",
  mafia: "Mafia",
  doctor: "Doctor",
  sheriff: "Sheriff",
  sex_worker: "Sex worker",
};

const CURRENT_KEY = "mafia-v2-current";
const HISTORY_KEY = "mafia-v2-history";

const state = {
  session: null,
  timer: {
    duration: 300,
    remaining: 300,
    running: false,
    startedAt: null,
    remainingAtStart: 300,
    intervalId: null,
  },
  tiedIds: [],
  voteLimit: null,
};

const el = {
  startView: document.querySelector("#start-view"),
  setupView: document.querySelector("#setup-view"),
  gameView: document.querySelector("#game-view"),
  startForm: document.querySelector("#start-form"),
  playerCount: document.querySelector("#player-count"),
  startError: document.querySelector("#start-error"),
  setupForm: document.querySelector("#setup-form"),
  setupList: document.querySelector("#setup-list"),
  setupError: document.querySelector("#setup-error"),
  suggestRoles: document.querySelector("#suggest-roles"),
  backStart: document.querySelector("#back-start"),
  continueGame: document.querySelector("#continue-game"),
  newGame: document.querySelector("#new-game"),
  saveGame: document.querySelector("#save-game"),
  endGame: document.querySelector("#end-game"),
  roundLabel: document.querySelector("#round-label"),
  phaseTitle: document.querySelector("#phase-title"),
  phaseNote: document.querySelector("#phase-note"),
  timerPanel: document.querySelector("#timer-panel"),
  timerDisplay: document.querySelector("#timer-display"),
  timerToggle: document.querySelector("#timer-toggle"),
  timerReset: document.querySelector("#timer-reset"),
  winner: document.querySelector("#winner"),
  aliveSummary: document.querySelector("#alive-summary"),
  players: document.querySelector("#players"),
  nightActions: document.querySelector("#night-actions"),
  dayActions: document.querySelector("#day-actions"),
  nightForm: document.querySelector("#night-form"),
  mafiaTarget: document.querySelector("#mafia-target"),
  doctorSave: document.querySelector("#doctor-save"),
  sheriffCheck: document.querySelector("#sheriff-check"),
  dayForm: document.querySelector("#day-form"),
  voteList: document.querySelector("#vote-list"),
  tiePanel: document.querySelector("#tie-panel"),
  tieMessage: document.querySelector("#tie-message"),
  revote: document.querySelector("#revote"),
  randomKill: document.querySelector("#random-kill"),
  noKill: document.querySelector("#no-kill"),
  log: document.querySelector("#log"),
};

function createSession(count) {
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "setup",
    round: 1,
    winner: null,
    players: Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      name: `Player ${index + 1}`,
      role: "",
      alive: true,
      checkedRound: null,
      deadRound: null,
    })),
    nights: [],
    days: [],
    log: [],
  };
}

function show(view) {
  el.startView.classList.toggle("active", view === "start");
  el.setupView.classList.toggle("active", view === "setup");
  el.gameView.classList.toggle("active", view === "game");
}

function renderSetup() {
  el.setupList.innerHTML = state.session.players
    .map(
      (player) => `
        <div class="setup-row">
          <strong>#${player.id}</strong>
          <label>Name
            <input data-name="${player.id}" value="${escapeHtml(player.name)}" />
          </label>
          <label>Role
            <select data-role="${player.id}">
              <option value="">Blank = Civil</option>
              ${ROLES.map((role) => `<option value="${role}">${LABELS[role]}</option>`).join("")}
            </select>
          </label>
        </div>
      `,
    )
    .join("");
}

function suggestRoles() {
  const count = state.session.players.length;
  const mafia = Math.max(1, Math.floor(count / 4));
  const roles = Array.from({ length: count }, () => "civil");

  for (let index = 0; index < mafia; index += 1) roles[index] = "mafia";
  if (count >= 4) roles[mafia] = "doctor";
  if (count >= 5) roles[mafia + 1] = "sheriff";

  state.session.players.forEach((player, index) => {
    document.querySelector(`[data-role="${player.id}"]`).value = roles[index];
  });
}

function startGame() {
  document.querySelectorAll("[data-name]").forEach((input) => {
    const player = getPlayer(Number(input.dataset.name));
    player.name = input.value.trim() || `Player ${player.id}`;
  });

  document.querySelectorAll("[data-role]").forEach((select) => {
    const player = getPlayer(Number(select.dataset.role));
    player.role = select.value || "civil";
  });

  if (!state.session.players.some((player) => player.role === "mafia")) {
    el.setupError.textContent = "Assign at least one Mafia.";
    return;
  }

  el.setupError.textContent = "";
  state.session.status = "night";
  addLog(`Game started with ${state.session.players.length} players.`);
  show("game");
  renderGame();
}

function renderGame() {
  const isDay = state.session.status === "day";
  const isNight = state.session.status === "night";
  const finished = state.session.status === "finished";

  el.newGame.hidden = false;
  el.continueGame.hidden = true;
  el.roundLabel.textContent = `Round ${state.session.round}`;
  el.phaseTitle.textContent = finished ? "Game finished" : isDay ? "Day" : "Night";
  el.phaseNote.textContent = isDay ? "Discuss, vote, and resolve." : "Choose night actions and submit.";
  el.timerPanel.hidden = !isDay || finished;
  el.nightActions.hidden = !isNight || finished;
  el.dayActions.hidden = !isDay || finished;
  el.endGame.disabled = finished;

  renderPlayers();
  renderNightOptions();
  if (isDay) renderVotes();
  renderWinner();
  renderLog();
  persist();
}

function renderPlayers() {
  const alive = alivePlayers();
  const mafia = alive.filter((player) => player.role === "mafia").length;
  el.aliveSummary.textContent = `${alive.length} alive, ${mafia} Mafia`;
  el.players.innerHTML = state.session.players
    .map((player) => {
      const classes = ["player"];
      if (player.role === "mafia") classes.push("mafia");
      if (["doctor", "sheriff", "sex_worker"].includes(player.role)) classes.push("special");
      if (!player.alive) classes.push("dead");
      const checked = player.checkedRound ? ` *R${player.checkedRound}` : "";
      const death = player.deadRound ? ` · died R${player.deadRound}` : "";

      return `
        <article class="${classes.join(" ")}">
          <div>
            <div class="name">#${player.id} ${escapeHtml(player.name)}${checked}</div>
            <div class="meta">${LABELS[player.role]}${death}</div>
          </div>
          <span class="pill">${player.alive ? "Alive" : "Dead"}</span>
        </article>
      `;
    })
    .join("");
}

function renderNightOptions() {
  const lastSave = state.session.nights.at(-1)?.doctorSaveId ?? null;
  const hasDoctor = hasAliveRole("doctor");
  const hasSheriff = hasAliveRole("sheriff");

  fillPlayerSelect(el.mafiaTarget, alivePlayers(), "No kill");
  fillPlayerSelect(
    el.doctorSave,
    alivePlayers().filter((player) => player.id !== lastSave),
    hasDoctor ? "No save" : "Doctor unavailable",
  );
  fillPlayerSelect(
    el.sheriffCheck,
    alivePlayers().filter((player) => player.role !== "sheriff"),
    hasSheriff ? "No check" : "Sheriff unavailable",
  );

  el.doctorSave.disabled = !hasDoctor;
  el.sheriffCheck.disabled = !hasSheriff;
}

function fillPlayerSelect(select, players, emptyLabel) {
  select.innerHTML = `<option value="">${emptyLabel}</option>${players
    .map((player) => `<option value="${player.id}">#${player.id} ${escapeHtml(player.name)}</option>`)
    .join("")}`;
}

function submitNight(event) {
  event.preventDefault();
  const mafiaTargetId = numberOrNull(el.mafiaTarget.value);
  const doctorSaveId = el.doctorSave.disabled ? null : numberOrNull(el.doctorSave.value);
  const sheriffCheckId = el.sheriffCheck.disabled ? null : numberOrNull(el.sheriffCheck.value);
  let killedPlayerId = null;

  if (sheriffCheckId) {
    const checked = getPlayer(sheriffCheckId);
    checked.checkedRound = state.session.round;
  }

  if (mafiaTargetId && mafiaTargetId !== doctorSaveId) {
    const killed = getPlayer(mafiaTargetId);
    killed.alive = false;
    killed.deadRound = state.session.round;
    killedPlayerId = mafiaTargetId;
  }

  state.session.nights.push({ round: state.session.round, mafiaTargetId, doctorSaveId, sheriffCheckId, killedPlayerId });
  addLog(`Night ${state.session.round}: ${killedPlayerId ? `${getPlayer(killedPlayerId).name} died.` : "Nobody died."}`);

  if (!checkWinner()) {
    state.session.status = "day";
    resetTimer(300);
  }
  renderGame();
}

function renderVotes(players = alivePlayers(), limit = getVoterLimit(players)) {
  state.voteLimit = limit;
  el.voteList.innerHTML = players
    .map(
      (player) => `
        <label class="vote-row">
          <span><strong>#${player.id} ${escapeHtml(player.name)}</strong> <span class="meta">${LABELS[player.role]}</span></span>
          <input data-vote="${player.id}" type="number" min="0" max="${limit}" step="1" value="0" />
        </label>
      `,
    )
    .join("");
}

function submitDay(event) {
  event.preventDefault();
  const votes = [...document.querySelectorAll("[data-vote]")].map((input) => ({
    playerId: Number(input.dataset.vote),
    count: Math.max(0, Number(input.value) || 0),
  }));
  const highest = Math.max(...votes.map((vote) => vote.count), 0);

  if (highest === 0) {
    finishDay(null, "No votes. Nobody was eliminated.");
    return;
  }

  const tied = votes.filter((vote) => vote.count === highest);
  if (tied.length > 1) {
    state.tiedIds = tied.map((vote) => vote.playerId);
    el.tieMessage.textContent = `Tie at ${highest} votes.`;
    el.tiePanel.hidden = false;
    return;
  }

  eliminate(tied[0].playerId);
  finishDay(tied[0].playerId, `${getPlayer(tied[0].playerId).name} was eliminated.`);
}

function finishDay(eliminatedId, text) {
  state.session.days.push({ round: state.session.round, eliminatedId });
  addLog(`Day ${state.session.round}: ${text}`);
  el.tiePanel.hidden = true;
  state.tiedIds = [];

  if (!checkWinner()) {
    state.session.round += 1;
    state.session.status = "night";
  }
  renderGame();
}

function eliminate(playerId) {
  const player = getPlayer(playerId);
  player.alive = false;
  player.deadRound = state.session.round;
}

function revote() {
  const tied = state.tiedIds.map(getPlayer).filter((player) => player.alive);
  el.tiePanel.hidden = true;
  renderVotes(tied, getVoterLimit(tied));
}

function randomKill() {
  const index = Math.floor(Math.random() * state.tiedIds.length);
  const playerId = state.tiedIds[index];
  eliminate(playerId);
  finishDay(playerId, `Randomizer eliminated ${getPlayer(playerId).name}.`);
}

function noKill() {
  finishDay(null, "Nobody was eliminated.");
}

function getVoterLimit(candidates) {
  const alive = alivePlayers();
  if (candidates.length === alive.length) return alive.length;
  const ids = new Set(candidates.map((player) => player.id));
  return alive.filter((player) => !ids.has(player.id)).length;
}

function checkWinner() {
  const alive = alivePlayers();
  const mafia = alive.filter((player) => player.role === "mafia").length;
  const town = alive.length - mafia;

  if (mafia === 0) {
    finishGame("civilians", "Civilians win. All Mafia are gone.");
    return true;
  }

  if (mafia >= town) {
    finishGame("mafia", "Mafia wins. Mafia equal or outnumber town.");
    return true;
  }

  return false;
}

function finishGame(winner, text) {
  state.session.status = "finished";
  state.session.winner = winner;
  addLog(text);
  saveHistory();
  localStorage.removeItem(CURRENT_KEY);
}

function endGame() {
  if (!state.session || state.session.status === "finished") return;
  stopTimer();
  state.session.status = "finished";
  state.session.winner = "ended";
  addLog("Game ended by the mayor.");
  saveHistory();
  localStorage.removeItem(CURRENT_KEY);
  renderGame();
}

function renderWinner() {
  if (!state.session.winner) {
    el.winner.hidden = true;
    return;
  }

  el.winner.hidden = false;
  el.winner.className = `winner ${state.session.winner === "mafia" ? "mafia" : ""}`;
  el.winner.textContent =
    state.session.winner === "ended"
      ? "Game ended by the mayor."
      : state.session.winner === "mafia"
        ? "Mafia wins."
        : "Civilians win.";
}

function addLog(text) {
  state.session.log.unshift(text);
}

function renderLog() {
  el.log.innerHTML = state.session.log.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function saveHistory() {
  const history = getHistory();
  const item = {
    id: state.session.id,
    savedAt: new Date().toISOString(),
    winner: state.session.winner,
    rounds: state.session.round,
    playerCount: state.session.players.length,
  };
  localStorage.setItem(HISTORY_KEY, JSON.stringify([item, ...history.filter((old) => old.id !== item.id)].slice(0, 20)));
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function persist() {
  if (!state.session || state.session.status === "setup" || state.session.status === "finished") return;
  localStorage.setItem(CURRENT_KEY, JSON.stringify(state.session));
}

function getCurrent() {
  try {
    const session = JSON.parse(localStorage.getItem(CURRENT_KEY));
    return session && session.status !== "finished" ? session : null;
  } catch {
    return null;
  }
}

function renderContinue() {
  el.continueGame.hidden = !getCurrent();
}

function continueGame() {
  const session = getCurrent();
  if (!session) return;
  state.session = session;
  show("game");
  renderGame();
}

function resetGame() {
  stopTimer();
  localStorage.removeItem(CURRENT_KEY);
  state.session = null;
  state.tiedIds = [];
  state.voteLimit = null;
  el.newGame.hidden = true;
  renderContinue();
  show("start");
}

function setTimer(minutes) {
  resetTimer(minutes * 60);
}

function resetTimer(seconds = state.timer.duration) {
  stopTimer();
  state.timer.duration = seconds;
  state.timer.remaining = seconds;
  state.timer.remainingAtStart = seconds;
  state.timer.startedAt = null;
  renderTimer();
}

function startTimer() {
  if (state.timer.running) return;
  state.timer.running = true;
  state.timer.startedAt = Date.now();
  state.timer.remainingAtStart = state.timer.remaining;
  el.timerToggle.textContent = "Pause";
  state.timer.intervalId = window.setInterval(() => {
    const elapsed = Math.floor((Date.now() - state.timer.startedAt) / 1000);
    state.timer.remaining = Math.max(0, state.timer.remainingAtStart - elapsed);
    renderTimer();
    if (state.timer.remaining === 0) stopTimer();
  }, 250);
}

function stopTimer() {
  if (state.timer.running && state.timer.startedAt) {
    const elapsed = Math.floor((Date.now() - state.timer.startedAt) / 1000);
    state.timer.remaining = Math.max(0, state.timer.remainingAtStart - elapsed);
  }
  if (state.timer.intervalId) window.clearInterval(state.timer.intervalId);
  state.timer.intervalId = null;
  state.timer.running = false;
  state.timer.startedAt = null;
  state.timer.remainingAtStart = state.timer.remaining;
  el.timerToggle.textContent = "Start";
  renderTimer();
}

function renderTimer() {
  const minutes = Math.floor(state.timer.remaining / 60);
  const seconds = state.timer.remaining % 60;
  el.timerDisplay.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function alivePlayers() {
  return state.session.players.filter((player) => player.alive);
}

function getPlayer(id) {
  return state.session.players.find((player) => player.id === id);
}

function hasAliveRole(role) {
  return state.session.players.some((player) => player.role === role && player.alive);
}

function numberOrNull(value) {
  return value ? Number(value) : null;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

el.startForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const count = Number(el.playerCount.value);
  if (!Number.isInteger(count) || count < 4) {
    el.startError.textContent = "Enter at least 4 players.";
    return;
  }
  el.startError.textContent = "";
  localStorage.removeItem(CURRENT_KEY);
  state.session = createSession(count);
  renderSetup();
  show("setup");
});

el.setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  startGame();
});
el.suggestRoles.addEventListener("click", suggestRoles);
el.backStart.addEventListener("click", () => show("start"));
el.nightForm.addEventListener("submit", submitNight);
el.dayForm.addEventListener("submit", submitDay);
el.revote.addEventListener("click", revote);
el.randomKill.addEventListener("click", randomKill);
el.noKill.addEventListener("click", noKill);
el.endGame.addEventListener("click", endGame);
el.newGame.addEventListener("click", resetGame);
el.continueGame.addEventListener("click", continueGame);
el.saveGame.addEventListener("click", saveHistory);
el.timerToggle.addEventListener("click", () => (state.timer.running ? stopTimer() : startTimer()));
el.timerReset.addEventListener("click", () => resetTimer());
document.querySelectorAll(".preset").forEach((button) => {
  button.addEventListener("click", () => setTimer(Number(button.dataset.minutes)));
});

renderContinue();
renderTimer();
