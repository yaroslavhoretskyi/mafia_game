const ROLES = ["civil", "mafia", "doctor", "sheriff", "sex_worker"];
const ROLE_LABELS = {
  civil: "Civil",
  mafia: "Mafia",
  doctor: "Doctor",
  sheriff: "Sheriff",
  sex_worker: "Sex worker",
};

const HISTORY_KEY = "mafia-mayor-history";
const CURRENT_SESSION_KEY = "mafia-mayor-current-session";
const TIMER_STATE_PREFIX = "mafia-mayor-timer-";

const state = {
  currentScreen: "start",
  session: null,
  tiedPlayerIds: [],
  currentVoteLimit: null,
  activeVoteCandidateIds: [],
  timer: {
    seconds: 300,
    remaining: 300,
    remainingAtStart: 300,
    startedAt: null,
    intervalId: null,
    running: false,
  },
};

const els = {
  startScreen: document.querySelector("#start-screen"),
  setupScreen: document.querySelector("#setup-screen"),
  gameScreen: document.querySelector("#game-screen"),
  sessionForm: document.querySelector("#session-form"),
  playerCount: document.querySelector("#player-count"),
  countError: document.querySelector("#count-error"),
  rolesForm: document.querySelector("#roles-form"),
  rolesError: document.querySelector("#roles-error"),
  continuePanel: document.querySelector("#continue-panel"),
  continueSummary: document.querySelector("#continue-summary"),
  continueDetails: document.querySelector("#continue-details"),
  continueGameButton: document.querySelector("#continue-game-button"),
  setupRows: document.querySelector("#setup-player-rows"),
  autoFillRolesButton: document.querySelector("#auto-fill-roles-button"),
  backToStartButton: document.querySelector("#back-to-start-button"),
  phaseEyebrow: document.querySelector("#phase-eyebrow"),
  phaseTitle: document.querySelector("#phase-title"),
  phaseHelper: document.querySelector("#phase-helper"),
  winnerBanner: document.querySelector("#winner-banner"),
  playersList: document.querySelector("#players-list"),
  aliveCounts: document.querySelector("#alive-counts"),
  nightPanel: document.querySelector("#night-panel"),
  dayPanel: document.querySelector("#day-panel"),
  dayTimerPanel: document.querySelector("#day-timer-panel"),
  nightForm: document.querySelector("#night-form"),
  nightRows: document.querySelector("#night-action-rows"),
  dayForm: document.querySelector("#day-form"),
  voteRows: document.querySelector("#vote-rows"),
  tiePanel: document.querySelector("#tie-panel"),
  tieMessage: document.querySelector("#tie-message"),
  tieCandidates: document.querySelector("#tie-candidates"),
  revoteButton: document.querySelector("#revote-button"),
  randomEliminateButton: document.querySelector("#random-eliminate-button"),
  noEliminationButton: document.querySelector("#no-elimination-button"),
  gameLog: document.querySelector("#game-log"),
  healedColumnHeader: document.querySelector("#healed-column-header"),
  checkedColumnHeader: document.querySelector("#checked-column-header"),
  endGameButton: document.querySelector("#end-game-button"),
  newGameButton: document.querySelector("#new-game-button"),
  saveSessionButton: document.querySelector("#save-session-button"),
  viewHistoryButton: document.querySelector("#view-history-button"),
  historyPanel: document.querySelector("#history-panel"),
  historyList: document.querySelector("#history-list"),
  clearHistoryButton: document.querySelector("#clear-history-button"),
  timerDisplay: document.querySelector("#timer-display"),
  timerToggle: document.querySelector("#timer-toggle"),
  timerReset: document.querySelector("#timer-reset"),
  timerDisplayLink: document.querySelector("#timer-display-link"),
  copyTimerLinkButton: document.querySelector("#copy-timer-link-button"),
  timerLinkMessage: document.querySelector("#timer-link-message"),
};

function createSession(playerCount) {
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "setup",
    round: 1,
    players: Array.from({ length: playerCount }, (_, index) => ({
      id: index + 1,
      name: `Player ${index + 1}`,
      role: "",
      alive: true,
      checkedBySheriff: false,
      checkedRound: null,
      deadRound: null,
    })),
    nightHistory: [],
    dayHistory: [],
    unavailableRoleLogs: [],
    log: [],
    winner: null,
    endedManually: false,
  };
}

function switchScreen(screenName) {
  state.currentScreen = screenName;
  els.startScreen.classList.toggle("is-active", screenName === "start");
  els.setupScreen.classList.toggle("is-active", screenName === "setup");
  els.gameScreen.classList.toggle("is-active", screenName === "game");
}

function renderSetupRows() {
  els.setupRows.innerHTML = state.session.players
    .map(
      (player) => `
        <tr>
          <td><strong>${player.name}</strong></td>
          <td>
            <input
              type="text"
              value="${escapeHtml(player.name)}"
              data-player-name="${player.id}"
              aria-label="Name for ${player.name}"
            />
          </td>
          <td>
            <select data-player-role="${player.id}" aria-label="Role for ${player.name}">
              <option value="">Blank means civil</option>
              ${ROLES.map((role) => `<option value="${role}">${ROLE_LABELS[role]}</option>`).join("")}
            </select>
          </td>
        </tr>
      `,
    )
    .join("");
}

function applySuggestedRoles() {
  const count = state.session.players.length;
  const mafiaCount = Math.max(1, Math.floor(count / 4));
  const roles = Array.from({ length: count }, () => "civil");

  for (let index = 0; index < mafiaCount; index += 1) {
    roles[index] = "mafia";
  }

  if (count >= 4) {
    roles[mafiaCount] = "doctor";
  }

  if (count >= 5) {
    roles[mafiaCount + 1] = "sheriff";
  }

  state.session.players.forEach((player, index) => {
    const selector = document.querySelector(`[data-player-role="${player.id}"]`);
    selector.value = roles[index] ?? "civil";
  });
}

function startGameFromSetup() {
  const nameInputs = document.querySelectorAll("[data-player-name]");
  const roleSelects = document.querySelectorAll("[data-player-role]");

  nameInputs.forEach((input) => {
    const player = getPlayer(Number(input.dataset.playerName));
    const cleanName = input.value.trim();
    player.name = cleanName || `Player ${player.id}`;
  });

  roleSelects.forEach((select) => {
    const player = getPlayer(Number(select.dataset.playerRole));
    player.role = select.value || "civil";
  });

  const mafiaCount = state.session.players.filter((player) => player.role === "mafia").length;
  if (mafiaCount === 0) {
    els.rolesError.textContent = "Assign at least one Mafia before starting.";
    return;
  }

  els.rolesError.textContent = "";
  state.session.status = "night";
  addLog(`Game started with ${state.session.players.length} players and ${mafiaCount} Mafia.`);
  switchScreen("game");
  renderGame();
}

function renderGame() {
  if (!state.session) {
    return;
  }

  const isNight = state.session.status === "night";
  const isDay = state.session.status === "day";
  const isFinished = state.session.status === "finished";

  els.phaseEyebrow.textContent = `Round ${state.session.round}`;
  els.phaseTitle.textContent = isFinished
    ? "Game finished"
    : isNight
      ? "Night phase"
      : "Day phase";
  els.phaseHelper.textContent = isNight
    ? "Mafia chooses a target, Doctor chooses a save, Sheriff checks one player."
    : "Discuss, nominate, vote, and resolve the day before the next night.";

  els.nightPanel.hidden = !isNight || isFinished;
  els.dayPanel.hidden = !isDay || isFinished;
  els.dayTimerPanel.hidden = !isDay || isFinished;
  els.saveSessionButton.disabled = false;
  els.endGameButton.disabled = isFinished;

  renderPlayers();
  renderNightRows();
  if (isDay) {
    renderVoteRows();
  }
  renderTimerLink();
  renderLog();
  renderWinner();
  persistCurrentSession();
}

function renderPlayers() {
  const alive = state.session.players.filter((player) => player.alive);
  const aliveMafia = alive.filter((player) => player.role === "mafia").length;
  const aliveTown = alive.length - aliveMafia;

  els.aliveCounts.textContent = `${alive.length} alive, ${aliveMafia} Mafia, ${aliveTown} town`;
  els.playersList.innerHTML = state.session.players
    .map((player) => {
      const classNames = ["player-card"];
      if (!player.alive) classNames.push("is-dead");
      if (player.role === "mafia") classNames.push("is-mafia");
      if (["doctor", "sheriff", "sex_worker"].includes(player.role)) classNames.push("is-special");

      return `
        <article class="${classNames.join(" ")}">
          <div>
            <div class="player-name">#${player.id} ${escapeHtml(player.name)}${player.checkedRound ? ` *R${player.checkedRound}` : ""}</div>
            <div class="player-meta">${ROLE_LABELS[player.role] || "Civil"}${player.deadRound ? ` · died R${player.deadRound}` : ""}</div>
          </div>
          <div class="status-chip ${player.alive ? "" : "dead"}">${player.alive ? "Alive" : "Dead"}</div>
        </article>
      `;
    })
    .join("");
}

function renderNightRows() {
  const doctorUnavailable = isRoleUnavailable("doctor");
  const sheriffUnavailable = isRoleUnavailable("sheriff");
  const previousDoctorSaveId = getPreviousDoctorSaveId();
  const aliveSheriffIds = getAliveRoleIds("sheriff");

  els.healedColumnHeader.classList.toggle("is-disabled-column", doctorUnavailable);
  els.checkedColumnHeader.classList.toggle("is-disabled-column", sheriffUnavailable);

  els.nightRows.innerHTML = state.session.players
    .map(
      (player) => `
        <tr>
          <td>
            <strong>#${player.id} ${escapeHtml(player.name)}${player.checkedRound ? ` *R${player.checkedRound}` : ""}</strong>
            <div class="player-meta">${ROLE_LABELS[player.role] || "Civil"} · ${player.alive ? "Alive" : `Dead R${player.deadRound}`}${player.id === previousDoctorSaveId ? " · last healed" : ""}</div>
          </td>
          <td>
            <input
              type="checkbox"
              name="killed"
              value="${player.id}"
              data-action="killed"
              ${player.alive ? "" : "disabled"}
              aria-label="killed ${escapeHtml(player.name)}"
            />
          </td>
          <td class="${doctorUnavailable ? "is-disabled-column" : ""}">
            <input
              type="checkbox"
              name="healed"
              value="${player.id}"
              data-action="healed"
              ${player.alive && !doctorUnavailable && player.id !== previousDoctorSaveId ? "" : "disabled"}
              aria-label="healed ${escapeHtml(player.name)}"
            />
          </td>
          <td class="${sheriffUnavailable ? "is-disabled-column" : ""}">
            <input
              type="checkbox"
              name="checked"
              value="${player.id}"
              data-action="checked"
              ${player.alive && !sheriffUnavailable && !aliveSheriffIds.includes(player.id) ? "" : "disabled"}
              aria-label="checked ${escapeHtml(player.name)}"
            />
          </td>
        </tr>
      `,
    )
    .join("");
}

function renderVoteRows(players = alivePlayers(), votersCount = getAvailableVoterCount(players)) {
  els.voteRows.innerHTML = players
    .map(
      (player) => `
        <label class="vote-row">
          <span>
            <strong>#${player.id} ${escapeHtml(player.name)}${player.checkedRound ? ` *R${player.checkedRound}` : ""}</strong>
            <span class="player-meta vote-meta">${ROLE_LABELS[player.role] || "Civil"} · ${votersCount} votes available</span>
          </span>
          <span class="vote-input-wrap">
            <input type="number" min="0" max="${votersCount}" step="1" value="0" data-votes-for="${player.id}" />
            <small data-vote-limit-for="${player.id}"># votes left: ${votersCount}</small>
          </span>
        </label>
      `,
    )
    .join("");
  state.currentVoteLimit = votersCount;
  state.activeVoteCandidateIds = players.map((player) => player.id);
  updateVoteLimits();
}

function renderLog() {
  els.gameLog.innerHTML = state.session.log.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function renderWinner() {
  if (!state.session.winner) {
    els.winnerBanner.hidden = true;
    els.winnerBanner.className = "winner-banner";
    return;
  }

  const isMafia = state.session.winner === "mafia";
  const isEnded = state.session.winner === "ended";
  els.winnerBanner.hidden = false;
  els.winnerBanner.className = `winner-banner ${isMafia ? "mafia" : "civilians"}`;
  els.winnerBanner.textContent = isEnded
    ? "Game ended by the mayor."
    : isMafia
    ? "Mafia wins. They equal or outnumber the town."
    : "Civilians win. All Mafia have been eliminated.";
}

function submitNight(event) {
  event.preventDefault();
  const mafiaTargetId = getCheckedAction("killed");
  const doctorUnavailable = isRoleUnavailable("doctor");
  const sheriffUnavailable = isRoleUnavailable("sheriff");
  const doctorSaveId = doctorUnavailable ? null : getCheckedAction("healed");
  const sheriffCheckId = sheriffUnavailable ? null : getCheckedAction("checked");
  let killedPlayerId = null;

  logUnavailableRole("doctor");
  logUnavailableRole("sheriff");

  if (sheriffCheckId !== null) {
    const checkedPlayer = getPlayer(sheriffCheckId);
    checkedPlayer.checkedBySheriff = true;
    checkedPlayer.checkedRound = state.session.round;
  }

  if (mafiaTargetId !== null && mafiaTargetId !== doctorSaveId) {
    const killedPlayer = getPlayer(mafiaTargetId);
    killedPlayer.alive = false;
    killedPlayer.deadRound = state.session.round;
    killedPlayerId = mafiaTargetId;
  }

  state.session.nightHistory.push({
    round: state.session.round,
    mafiaTargetId,
    doctorSaveId,
    sheriffCheckId,
    killedPlayerId,
  });

  const targetName = mafiaTargetId ? getPlayer(mafiaTargetId).name : "nobody";
  const saveName = doctorSaveId ? getPlayer(doctorSaveId).name : "nobody";
  const checkName = sheriffCheckId ? getPlayer(sheriffCheckId).name : "nobody";
  const deathText = killedPlayerId
    ? `${getPlayer(killedPlayerId).name} died.`
    : "Nobody died.";

  addLog(
    `Night ${state.session.round}: Mafia targeted ${targetName}; Doctor saved ${saveName}; Sheriff checked ${checkName}. ${deathText}`,
  );

  if (!checkWinner()) {
    state.session.status = "day";
    resetTimer(300);
  }

  renderGame();
}

function submitDay(event) {
  event.preventDefault();
  updateVoteLimits();
  const voteInputs = [...document.querySelectorAll("[data-votes-for]")];
  const votes = voteInputs.map((input) => ({
    playerId: Number(input.dataset.votesFor),
    count: Math.max(0, Number(input.value) || 0),
  }));
  const totalVotes = votes.reduce((sum, vote) => sum + vote.count, 0);
  const votersCount = state.currentVoteLimit ?? alivePlayers().length;

  if (totalVotes > votersCount) {
    addLog(`Day ${state.session.round}: vote total was higher than ${votersCount} living players and was not submitted.`);
    renderLog();
    return;
  }

  const highestVote = Math.max(...votes.map((vote) => vote.count), 0);
  if (highestVote === 0) {
    finishDay(null, "skipped", "Day vote ended with no votes. Nobody was eliminated.");
    return;
  }

  const leaders = votes.filter((vote) => vote.count === highestVote);
  if (leaders.length === 1) {
    const eliminatedId = leaders[0].playerId;
    getPlayer(eliminatedId).alive = false;
    getPlayer(eliminatedId).deadRound = state.session.round;
    finishDay(
      eliminatedId,
      "eliminated",
      `Day ${state.session.round}: ${getPlayer(eliminatedId).name} was eliminated by vote.`,
    );
    return;
  }

  state.tiedPlayerIds = leaders.map((leader) => leader.playerId);
  renderTiePanel(highestVote);
}

function renderTiePanel(highestVote) {
  els.tiePanel.hidden = false;
  els.tieMessage.textContent = `Tie at ${highestVote} votes. Choose a revote, random elimination, or no elimination.`;
  els.tieCandidates.innerHTML = state.tiedPlayerIds
    .map((playerId) => `<span class="status-chip checked">${escapeHtml(getPlayer(playerId).name)}</span>`)
    .join("");
}

function finishDay(eliminatedPlayerId, voteResult, logText) {
  state.session.dayHistory.push({
    round: state.session.round,
    eliminatedPlayerId,
    voteResult,
  });
  addLog(logText);
  els.tiePanel.hidden = true;
  state.tiedPlayerIds = [];
  state.activeVoteCandidateIds = [];

  if (!checkWinner()) {
    state.session.round += 1;
    state.session.status = "night";
  }

  renderGame();
}

function checkWinner() {
  const alive = alivePlayers();
  const mafiaCount = alive.filter((player) => player.role === "mafia").length;
  const townCount = alive.length - mafiaCount;

  if (mafiaCount === 0) {
    state.session.winner = "civilians";
    state.session.status = "finished";
    addLog("Civilians win: all Mafia are gone.");
    saveSessionToHistory();
    clearCurrentSession();
    return true;
  }

  if (mafiaCount >= townCount) {
    state.session.winner = "mafia";
    state.session.status = "finished";
    addLog("Mafia wins: Mafia equal or outnumber the town.");
    saveSessionToHistory();
    clearCurrentSession();
    return true;
  }

  return false;
}

function finishRandomTie() {
  if (state.tiedPlayerIds.length === 0) {
    return;
  }
  const randomIndex = Math.floor(Math.random() * state.tiedPlayerIds.length);
  const eliminatedId = state.tiedPlayerIds[randomIndex];
  getPlayer(eliminatedId).alive = false;
  getPlayer(eliminatedId).deadRound = state.session.round;
  finishDay(
    eliminatedId,
    "tie_random_kill",
    `Day ${state.session.round}: tied vote was settled randomly. ${getPlayer(eliminatedId).name} was eliminated.`,
  );
}

function revoteTiedPlayers() {
  const tiedPlayers = state.tiedPlayerIds.map(getPlayer).filter((player) => player.alive);
  const votersCount = getAvailableVoterCount(tiedPlayers);
  els.tiePanel.hidden = true;
  renderVoteRows(tiedPlayers, votersCount);
  addLog(`Day ${state.session.round}: revote started for tied players. ${votersCount} players can vote.`);
}

function noElimination() {
  finishDay(null, "tie_no_kill", `Day ${state.session.round}: vote tied. Nobody was eliminated.`);
}

function endGame() {
  if (!state.session || state.session.status === "finished") {
    return;
  }

  stopTimer();
  publishTimerState();
  state.session.status = "finished";
  state.session.winner = "ended";
  state.session.endedManually = true;
  addLog(`Round ${state.session.round}: game ended by the mayor.`);
  saveSessionToHistory();
  clearCurrentSession();
  renderGame();
}

function getCheckedAction(action) {
  const checked = document.querySelector(`[data-action="${action}"]:checked`);
  return checked ? Number(checked.value) : null;
}

function updateVoteLimits(activeInput = null) {
  const inputs = [...document.querySelectorAll("[data-votes-for]")];
  const votersCount = state.currentVoteLimit ?? alivePlayers().length;

  inputs.forEach((input) => {
    const value = Math.max(0, Math.floor(Number(input.value) || 0));
    input.value = value;
  });

  if (activeInput && inputs.includes(activeInput)) {
    const otherVotes = inputs.reduce((sum, input) => {
      return input === activeInput ? sum : sum + Math.max(0, Number(input.value) || 0);
    }, 0);
    const activeLimit = Math.max(0, votersCount - otherVotes);

    if (Number(activeInput.value) > activeLimit) {
      activeInput.value = activeLimit;
    }
  }

  inputs.forEach((input) => {
    const otherVotes = inputs.reduce((sum, otherInput) => {
      return otherInput === input ? sum : sum + Math.max(0, Number(otherInput.value) || 0);
    }, 0);
    const remainingForInput = Math.max(0, votersCount - otherVotes);

    input.max = String(remainingForInput);
    const limitLabel = document.querySelector(`[data-vote-limit-for="${input.dataset.votesFor}"]`);
    if (limitLabel) {
      const votesUsed = inputs.reduce((sum, usedInput) => sum + Math.max(0, Number(usedInput.value) || 0), 0);
      limitLabel.textContent = `# votes left: ${Math.max(0, votersCount - votesUsed)}`;
    }
  });
}

function enforceSingleAction(event) {
  const checkbox = event.target.closest("[data-action]");
  if (!checkbox || !checkbox.checked) {
    return;
  }

  document.querySelectorAll(`[data-action="${checkbox.dataset.action}"]`).forEach((input) => {
    if (input !== checkbox) {
      input.checked = false;
    }
  });
}

function addLog(text) {
  state.session.log.unshift(text);
}

function alivePlayers() {
  return state.session.players.filter((player) => player.alive);
}

function getPlayer(playerId) {
  return state.session.players.find((player) => player.id === playerId);
}

function getAliveRoleIds(role) {
  return state.session.players
    .filter((player) => player.role === role && player.alive)
    .map((player) => player.id);
}

function getAvailableVoterCount(candidates) {
  const alive = alivePlayers();
  if (candidates.length === alive.length) {
    return alive.length;
  }

  const candidateIds = new Set(candidates.map((player) => player.id));
  return alive.filter((player) => !candidateIds.has(player.id)).length;
}

function getPreviousDoctorSaveId() {
  const previousNight = state.session.nightHistory.at(-1);
  return previousNight?.doctorSaveId ?? null;
}

function isRoleUnavailable(role) {
  return !state.session.players.some((player) => player.role === role && player.alive);
}

function logUnavailableRole(role) {
  if (!isRoleUnavailable(role)) {
    return;
  }

  const logKey = `${state.session.round}:${role}`;
  if (state.session.unavailableRoleLogs.includes(logKey)) {
    return;
  }

  const label = ROLE_LABELS[role];
  addLog(`Night ${state.session.round}: ${label} is not assigned or not alive, so that action is disabled.`);
  state.session.unavailableRoleLogs.push(logKey);
}

function saveSessionToHistory() {
  if (!state.session) {
    return;
  }

  const history = getHistory();
  const summary = {
    id: state.session.id,
    createdAt: state.session.createdAt,
    savedAt: new Date().toISOString(),
    playerCount: state.session.players.length,
    rounds: state.session.round,
    winner: state.session.winner,
    endedManually: state.session.endedManually,
    session: state.session,
  };

  const withoutCurrent = history.filter((item) => item.id !== summary.id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify([summary, ...withoutCurrent].slice(0, 20)));
  renderHistory();
}

function persistCurrentSession() {
  if (!state.session || state.session.status === "setup" || state.session.status === "finished") {
    return;
  }

  localStorage.setItem(CURRENT_SESSION_KEY, JSON.stringify(state.session));
  renderContinueOption();
}

function clearCurrentSession() {
  localStorage.removeItem(CURRENT_SESSION_KEY);
  renderContinueOption();
}

function getCurrentSession() {
  try {
    const session = JSON.parse(localStorage.getItem(CURRENT_SESSION_KEY));
    if (!session || session.status === "finished") {
      return null;
    }
    return normalizeSession(session);
  } catch {
    return null;
  }
}

function normalizeSession(session) {
  return {
    ...session,
    players: (session.players || []).map((player) => ({
      checkedRound: null,
      deadRound: null,
      ...player,
    })),
    nightHistory: session.nightHistory || [],
    dayHistory: session.dayHistory || [],
    unavailableRoleLogs: session.unavailableRoleLogs || [],
    log: session.log || [],
    winner: session.winner || null,
    endedManually: Boolean(session.endedManually),
  };
}

function renderContinueOption() {
  const session = getCurrentSession();
  if (!session) {
    els.continuePanel.hidden = true;
    return;
  }

  const aliveCount = session.players.filter((player) => player.alive).length;
  const phase = session.status === "night" ? "Night" : "Day";
  els.continueSummary.textContent = `Round ${session.round} · ${phase} phase`;
  els.continueDetails.textContent = `${session.players.length} players, ${aliveCount} still alive.`;
  els.continuePanel.hidden = false;
}

function continueCurrentGame() {
  const session = getCurrentSession();
  if (!session) {
    renderContinueOption();
    return;
  }

  state.session = session;
  state.tiedPlayerIds = [];
  state.currentVoteLimit = null;
  state.activeVoteCandidateIds = [];
  els.tiePanel.hidden = true;
  switchScreen("game");
  renderGame();
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function renderHistory() {
  const history = getHistory();
  if (history.length === 0) {
    els.historyList.innerHTML = `<p class="rule-note">No previous games yet.</p>`;
    return;
  }

  els.historyList.innerHTML = history
    .map((item) => {
      const winner = item.winner
        ? item.winner === "ended"
          ? "Ended by mayor"
          : `${item.winner === "mafia" ? "Mafia" : "Civilians"} won`
        : "In progress";
      const savedAt = new Date(item.savedAt).toLocaleString();
      return `
        <article class="history-card">
          <strong>${winner}</strong>
          <span class="player-meta">${item.playerCount} players · ${item.rounds} rounds · saved ${savedAt}</span>
        </article>
      `;
    })
    .join("");
}

function resetGame() {
  stopTimer();
  clearTimerState();
  clearCurrentSession();
  state.session = null;
  state.tiedPlayerIds = [];
  state.currentVoteLimit = null;
  state.activeVoteCandidateIds = [];
  els.countError.textContent = "";
  els.rolesError.textContent = "";
  els.playerCount.value = "8";
  els.tiePanel.hidden = true;
  switchScreen("start");
}

function setTimer(minutes) {
  resetTimer(minutes * 60);
}

function resetTimer(seconds = state.timer.seconds) {
  stopTimer();
  state.timer.seconds = seconds;
  state.timer.remaining = seconds;
  state.timer.remainingAtStart = seconds;
  state.timer.startedAt = null;
  renderTimer();
  publishTimerState();
}

function startTimer() {
  if (state.timer.running) {
    return;
  }
  state.timer.running = true;
  state.timer.startedAt = Date.now();
  state.timer.remainingAtStart = state.timer.remaining;
  els.timerToggle.textContent = "Pause";
  publishTimerState();
  state.timer.intervalId = window.setInterval(() => {
    const elapsed = Math.floor((Date.now() - state.timer.startedAt) / 1000);
    state.timer.remaining = Math.max(0, state.timer.remainingAtStart - elapsed);
    renderTimer();

    if (state.timer.remaining === 0) {
      stopTimer();
    }
  }, 1000);
}

function stopTimer() {
  if (state.timer.running && state.timer.startedAt !== null) {
    const elapsed = Math.floor((Date.now() - state.timer.startedAt) / 1000);
    state.timer.remaining = Math.max(0, state.timer.remainingAtStart - elapsed);
  }

  if (state.timer.intervalId !== null) {
    window.clearInterval(state.timer.intervalId);
  }
  state.timer.intervalId = null;
  state.timer.running = false;
  state.timer.startedAt = null;
  state.timer.remainingAtStart = state.timer.remaining;
  els.timerToggle.textContent = "Start";
  renderTimer();
  publishTimerState();
}

function renderTimer() {
  const minutes = Math.floor(state.timer.remaining / 60);
  const seconds = state.timer.remaining % 60;
  els.timerDisplay.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getTimerStateKey() {
  return state.session ? `${TIMER_STATE_PREFIX}${state.session.id}` : null;
}

function getTimerDisplayUrl() {
  if (!state.session) {
    return "";
  }

  const url = new URL("timer.html", window.location.href);
  url.searchParams.set("game", state.session.id);
  return url.href;
}

function renderTimerLink() {
  if (!els.timerDisplayLink || !state.session) {
    return;
  }

  els.timerDisplayLink.value = getTimerDisplayUrl();
}

function publishTimerState() {
  if (!state.session) {
    return;
  }

  const key = getTimerStateKey();
  const timerState = {
    sessionId: state.session.id,
    round: state.session.round,
    status: state.session.status,
    running: state.timer.running,
    duration: state.timer.seconds,
    remaining: state.timer.remaining,
    remainingAtStart: state.timer.remainingAtStart,
    startedAt: state.timer.startedAt,
    updatedAt: Date.now(),
  };

  localStorage.setItem(key, JSON.stringify(timerState));
}

function clearTimerState() {
  const key = getTimerStateKey();
  if (key) {
    localStorage.removeItem(key);
  }
}

async function copyTimerLink() {
  const link = getTimerDisplayUrl();
  if (!link) {
    return;
  }

  els.timerDisplayLink.value = link;

  try {
    await navigator.clipboard.writeText(link);
    els.timerLinkMessage.textContent = "Timer link copied.";
  } catch {
    els.timerDisplayLink.select();
    els.timerLinkMessage.textContent = "Copy the selected timer link.";
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

els.sessionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const rawPlayerCount = els.playerCount.value.trim();
  if (rawPlayerCount === "") {
    els.countError.textContent = "Enter a non-negative whole number of players.";
    return;
  }

  const playerCount = Number(els.playerCount.value);

  if (!Number.isInteger(playerCount) || playerCount < 0) {
    els.countError.textContent = "Enter a non-negative whole number of players.";
    return;
  }

  if (playerCount < 4) {
    els.countError.textContent = "Enter at least 4 players to start a Mafia session.";
    return;
  }

  els.countError.textContent = "";
  clearTimerState();
  clearCurrentSession();
  state.session = createSession(playerCount);
  renderSetupRows();
  switchScreen("setup");
});

els.rolesForm.addEventListener("submit", (event) => {
  event.preventDefault();
  startGameFromSetup();
});

els.autoFillRolesButton.addEventListener("click", applySuggestedRoles);
els.backToStartButton.addEventListener("click", () => switchScreen("start"));
els.nightForm.addEventListener("change", enforceSingleAction);
els.nightForm.addEventListener("submit", submitNight);
els.dayForm.addEventListener("input", (event) => {
  updateVoteLimits(event.target.closest("[data-votes-for]"));
});
els.dayForm.addEventListener("submit", submitDay);
els.randomEliminateButton.addEventListener("click", finishRandomTie);
els.revoteButton.addEventListener("click", revoteTiedPlayers);
els.noEliminationButton.addEventListener("click", noElimination);
els.continueGameButton.addEventListener("click", continueCurrentGame);
els.endGameButton.addEventListener("click", endGame);
els.newGameButton.addEventListener("click", resetGame);
els.saveSessionButton.addEventListener("click", saveSessionToHistory);
els.viewHistoryButton.addEventListener("click", () => {
  els.historyPanel.hidden = !els.historyPanel.hidden;
  renderHistory();
});
els.clearHistoryButton.addEventListener("click", () => {
  localStorage.removeItem(HISTORY_KEY);
  clearCurrentSession();
  if (state.currentScreen === "start") {
    state.session = null;
    state.tiedPlayerIds = [];
    state.currentVoteLimit = null;
    state.activeVoteCandidateIds = [];
  }
  renderHistory();
});
els.timerToggle.addEventListener("click", () => {
  if (state.timer.running) {
    stopTimer();
  } else {
    startTimer();
  }
});
els.timerReset.addEventListener("click", () => resetTimer());
els.copyTimerLinkButton.addEventListener("click", copyTimerLink);
document.querySelectorAll(".timer-preset").forEach((button) => {
  button.addEventListener("click", () => setTimer(Number(button.dataset.minutes)));
});

renderHistory();
renderContinueOption();
renderTimer();
