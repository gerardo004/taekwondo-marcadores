// js/main.js
// -----------------------------------------------------------------------
// Punto de entrada. Conecta configuración, MatchController, entradas
// (gamepad/teclado) y renderizado de todas las pantallas.
// -----------------------------------------------------------------------

import { loadConfig, saveConfig, resetConfig, JUDGE_ACTIONS, OPERATOR_ACTIONS, RULE_PROFILES } from './config/config.js';
import { MatchController } from './state/matchController.js';
import { MatchStates } from './state/matchState.js';
import { SoundManager } from './audio/soundManager.js';
import { GamepadManager } from './controls/gamepadManager.js';
import { KeyboardManager } from './controls/keyboardManager.js';
import { InputRouter } from './controls/inputRouter.js';
import { formatTime } from './timer/timer.js';
import { buildResultPayload, exportJSON, exportCSV, exportPDF } from './export/exportManager.js';

// ---------------------------------------------------------------------
// Estado global de la app
// ---------------------------------------------------------------------
let config = loadConfig();
let sound = new SoundManager(config.audio);
let controller = null;
let router = null;
let gamepadMgr = null;
let keyboardMgr = null;
let judgesCountResolvedForRound = null; // evita re-preguntar en el mismo round

const $ = (id) => document.getElementById(id);
const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function showScreen(id) {
  qsa('.screen').forEach((s) => s.classList.remove('active'));
  const el = $(id);
  if (el) el.classList.add('active');
}

// ---------------------------------------------------------------------
// PANTALLA: Setup inicial (competidores + formato)
// ---------------------------------------------------------------------
function bindSetupScreen() {
  $('btn-goto-config').addEventListener('click', () => {
    populateConfigScreen();
    showScreen('screen-config');
  });
  $('btn-goto-controls').addEventListener('click', () => {
    showScreen('screen-controls');
  });

  $('btn-apply-round-times').addEventListener('click', () => {
    const dur = parseInt($('cfg-round-duration').value, 10) || 90;
    const rest = parseInt($('cfg-rest-duration').value, 10) || 60;
    const n = parseInt($('cfg-num-rounds').value, 10) || 3;
    config.match.numRounds = n;
    config.match.rounds = Array.from({ length: n }, (_, i) => ({
      number: i + 1,
      roundDurationSec: dur,
      restDurationSec: rest,
      judgesCount: (config.match.rounds[i] && config.match.rounds[i].judgesCount) || 3,
    }));
    alert('Duraciones aplicadas a todos los rounds.');
  });

  $('btn-start-setup').addEventListener('click', () => {
    // Leer competidores
    config.competitors.azul = {
      nombre: $('azul-nombre').value.trim(),
      apellido: $('azul-apellido').value.trim(),
      club: $('azul-club').value.trim(),
      pais: $('azul-pais').value.trim(),
      numero: $('azul-numero').value.trim(),
    };
    config.competitors.rojo = {
      nombre: $('rojo-nombre').value.trim(),
      apellido: $('rojo-apellido').value.trim(),
      club: $('rojo-club').value.trim(),
      pais: $('rojo-pais').value.trim(),
      numero: $('rojo-numero').value.trim(),
    };
    config.match.numRounds = parseInt($('cfg-num-rounds').value, 10) || 3;
    config.match.roundsNeededToWin = parseInt($('cfg-rounds-needed').value, 10) || 2;
    config.mode = $('modo-entrenamiento').checked ? 'entrenamiento' : 'competicion';

    if (config.match.rounds.length !== config.match.numRounds) {
      const dur = parseInt($('cfg-round-duration').value, 10) || 90;
      const rest = parseInt($('cfg-rest-duration').value, 10) || 60;
      config.match.rounds = Array.from({ length: config.match.numRounds }, (_, i) => ({
        number: i + 1,
        roundDurationSec: dur,
        restDurationSec: rest,
        judgesCount: 3,
      }));
    }

    saveConfig(config);
    startMatchFlow();
  });
}

// ---------------------------------------------------------------------
// PANTALLA: Controles (conexión, roles, prueba)
// ---------------------------------------------------------------------
function bindControlsScreen() {
  $('btn-controls-back').addEventListener('click', () => showScreen('screen-setup'));

  $('btn-toggle-test-mode').addEventListener('click', () => {
    const enabling = !router.testMode;
    router.setTestMode(enabling);
    $('btn-toggle-test-mode').textContent = enabling ? 'Desactivar modo prueba' : 'Activar modo prueba';
    if (enabling) $('test-mode-log').innerHTML = '';
  });

  renderKeymapPreview();
  refreshGamepadList();
  setInterval(refreshGamepadList, 1000);
}

function renderKeymapPreview() {
  const j1 = config.keyboardMapping.juez1;
  const op = config.keyboardMapping.operador;
  const lines = [];
  lines.push('<b>Juez 1 (teclado):</b>');
  Object.entries(j1).forEach(([code, action]) => lines.push(`${code} → ${action}`));
  lines.push('<br><b>Operador (teclado):</b>');
  Object.entries(op).forEach(([code, action]) => lines.push(`${code} → ${action}`));
  $('keymap-preview').innerHTML = lines.join('<br>');
}

function refreshGamepadList() {
  if (!gamepadMgr) return;
  const pads = gamepadMgr.getConnectedGamepads();
  const listEl = $('gamepad-list');
  listEl.innerHTML = pads.length
    ? pads.map((p) => `<div>Control ${p.index + 1}: <span class="badge green">✓ Conectado</span> — ${p.id}</div>`).join('')
    : '<div style="color:var(--text-dim)">Ningún control detectado todavía. Presiona un botón en tu mando.</div>';

  const assignEl = $('gamepad-assignment');
  assignEl.innerHTML = pads
    .map((p) => {
      const current = config.gamepadAssignment[p.index] || '';
      return `
        <div class="row-flex" style="margin-bottom:8px">
          <span>Control ${p.index + 1}</span>
          <select data-gamepad-index="${p.index}" class="gamepad-role-select">
            <option value="">Sin asignar</option>
            <option value="juez1" ${current === 'juez1' ? 'selected' : ''}>Juez 1</option>
            <option value="juez2" ${current === 'juez2' ? 'selected' : ''}>Juez 2</option>
            <option value="juez3" ${current === 'juez3' ? 'selected' : ''}>Juez 3</option>
            <option value="operador" ${current === 'operador' ? 'selected' : ''}>Operador</option>
          </select>
        </div>`;
    })
    .join('');

  qsa('.gamepad-role-select', assignEl).forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.gamepadIndex, 10);
      config.gamepadAssignment[idx] = e.target.value || undefined;
      gamepadMgr.setAssignment(config.gamepadAssignment);
      saveConfig(config);
    });
  });
}

// ---------------------------------------------------------------------
// PANTALLA: Configuración avanzada
// ---------------------------------------------------------------------
function populateConfigScreen() {
  $('cfg-rule-profile').value = config.ruleProfile;
  $('pts-peto').value = config.scoring.petoNormal;
  $('pts-peto-giro').value = config.scoring.petoGiro;
  $('pts-cabeza').value = config.scoring.cabezaNormal;
  $('pts-cabeza-giro').value = config.scoring.cabezaGiro;
  $('pts-puno').value = config.scoring.puno;
  $('pts-gamjeom').value = config.scoring.gamJeomPenalty;
  $('gp-enabled').checked = config.match.goldenPoint.enabled;
  $('gp-duration').value = config.match.goldenPoint.durationSec;
  $('cfg-voting-window').value = config.judges.votingWindowMs;
  $('cfg-sound-enabled').checked = config.audio.enabled;
  $('cfg-volume').value = config.audio.volume;
  $('cfg-animations-enabled').checked = config.display.animationsEnabled;

  const roundsEditor = $('rounds-editor');
  roundsEditor.innerHTML = config.match.rounds
    .map(
      (r, i) => `
      <div class="row-flex" style="margin-bottom:8px">
        <span style="width:70px">Round ${r.number}</span>
        <div class="field"><label>Duración (s)</label><input type="number" class="round-dur" data-i="${i}" value="${r.roundDurationSec}" style="width:80px"/></div>
        <div class="field"><label>Descanso (s)</label><input type="number" class="round-rest" data-i="${i}" value="${r.restDurationSec}" style="width:80px"/></div>
      </div>`
    )
    .join('');
}

function bindConfigScreen() {
  $('btn-config-back').addEventListener('click', () => showScreen('screen-setup'));

  $('btn-save-config').addEventListener('click', () => {
    config.ruleProfile = $('cfg-rule-profile').value;
    config.scoring.petoNormal = parseFloat($('pts-peto').value) || 0;
    config.scoring.petoGiro = parseFloat($('pts-peto-giro').value) || 0;
    config.scoring.cabezaNormal = parseFloat($('pts-cabeza').value) || 0;
    config.scoring.cabezaGiro = parseFloat($('pts-cabeza-giro').value) || 0;
    config.scoring.puno = parseFloat($('pts-puno').value) || 0;
    config.scoring.gamJeomPenalty = parseFloat($('pts-gamjeom').value) || 0;
    config.match.goldenPoint.enabled = $('gp-enabled').checked;
    config.match.goldenPoint.durationSec = parseInt($('gp-duration').value, 10) || 60;
    config.judges.votingWindowMs = parseInt($('cfg-voting-window').value, 10) || 1500;
    config.audio.enabled = $('cfg-sound-enabled').checked;
    config.audio.volume = parseFloat($('cfg-volume').value);
    config.display.animationsEnabled = $('cfg-animations-enabled').checked;
    sound.setEnabled(config.audio.enabled);
    sound.setVolume(config.audio.volume);

    qsa('.round-dur').forEach((inp) => {
      const i = parseInt(inp.dataset.i, 10);
      config.match.rounds[i].roundDurationSec = parseInt(inp.value, 10) || 90;
    });
    qsa('.round-rest').forEach((inp) => {
      const i = parseInt(inp.dataset.i, 10);
      config.match.rounds[i].restDurationSec = parseInt(inp.value, 10) || 60;
    });

    saveConfig(config);
    alert('Configuración guardada.');
    showScreen('screen-setup');
  });

  $('btn-reset-config').addEventListener('click', () => {
    confirmAction('¿Restablecer toda la configuración a los valores por defecto?', () => {
      config = resetConfig();
      populateConfigScreen();
    });
  });
}

// ---------------------------------------------------------------------
// Flujo de combate
// ---------------------------------------------------------------------
function startMatchFlow() {
  controller = new MatchController({ config, sound, onUpdate: onControllerUpdate });
  router.controller = controller;
  controller.finishSetup();
  judgesCountResolvedForRound = null;
  promptJudgesCountIfNeeded();
}

function promptJudgesCountIfNeeded() {
  const roundIdx = controller.currentRoundIndex;
  if (judgesCountResolvedForRound === roundIdx) {
    showScreen('screen-match');
    return;
  }
  $('judges-count-title').textContent = `¿Cuántos jueces participarán en el Round ${roundIdx + 1}?`;
  showScreen('screen-judges-count');
}

function bindJudgesCountScreen() {
  qsa('.judges-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const count = parseInt(btn.dataset.count, 10);
      controller.setJudgesForCurrentRound(count);
      judgesCountResolvedForRound = controller.currentRoundIndex;
      showScreen('screen-match');
    });
  });
}

// ---------------------------------------------------------------------
// Renderizado del marcador principal, reaccionando a cada snapshot
// ---------------------------------------------------------------------
let lastScoreSnapshot = { azul: 0, rojo: 0 };

function onControllerUpdate(snap) {
  renderMatchScreen(snap);
  handleScreenRoutingForState(snap);
}

function handleScreenRoutingForState(snap) {
  const activeId = qsa('.screen.active')[0] && qsa('.screen.active')[0].id;
  // No forzar navegación si el usuario está viendo historial/config
  if (['screen-history', 'screen-config', 'screen-controls'].includes(activeId)) return;

  switch (snap.state) {
    case MatchStates.DESCANSO:
      renderRestScreen(snap);
      showScreen('screen-rest');
      break;
    case MatchStates.FIN_DEL_ROUND: {
      if (controller.isGoldenPoint) {
        showScreen('screen-golden-tie');
      } else {
        const last = controller.roundResults[controller.roundResults.length - 1];
        $('round-winner-name').textContent = last && last.winner ? last.winner.toUpperCase() : 'EMPATE';
        $('round-winner-name').className = 'winner-name ' + (last ? last.winner : '');
        showScreen('screen-round-end');
      }
      break;
    }
    case MatchStates.COMBATE_TERMINADO:
      renderResultScreen(snap);
      showScreen('screen-result');
      break;
    default:
      if (activeId !== 'screen-match' && activeId !== 'screen-judges-count' && activeId !== 'screen-setup' && activeId !== 'screen-round-end' && activeId !== 'screen-golden-tie') {
        showScreen('screen-match');
      }
      break;
  }
}

function renderMatchScreen(snap) {
  $('round-label').textContent = `ROUND ${snap.round} / ${snap.totalRounds}`;
  const stateLabels = {
    PREPARACION: '', ESPERANDO_INICIO: 'ESPERANDO INICIO', ROUND_ACTIVO: '',
    PAUSADO: '⏸ PAUSADO', FIN_DEL_ROUND: 'FIN DEL ROUND', DESCANSO: 'DESCANSO',
    GOLDEN_POINT: '⚡ GOLDEN POINT', COMBATE_TERMINADO: 'COMBATE TERMINADO',
  };
  $('state-label').textContent = stateLabels[snap.state] || '';

  const timerEl = $('timer-big');
  timerEl.textContent = formatTime(snap.timeLeft);
  timerEl.classList.toggle('critical', snap.timeLeft <= 10 && snap.timerRunning);
  timerEl.classList.toggle('warning', snap.timeLeft > 10 && snap.timeLeft <= 20);

  const azulName = [config.competitors.azul.nombre, config.competitors.azul.apellido].filter(Boolean).join(' ') || 'AZUL';
  const rojoName = [config.competitors.rojo.nombre, config.competitors.rojo.apellido].filter(Boolean).join(' ') || 'ROJO';
  $('azul-display-name').textContent = azulName.toUpperCase();
  $('rojo-display-name').textContent = rojoName.toUpperCase();
  $('azul-display-sub').textContent = [config.competitors.azul.club, config.competitors.azul.pais].filter(Boolean).join(' · ');
  $('rojo-display-sub').textContent = [config.competitors.rojo.club, config.competitors.rojo.pais].filter(Boolean).join(' · ');

  if (config.display.animationsEnabled) {
    maybeAnimatePoint('azul', snap.scores.azul.score);
    maybeAnimatePoint('rojo', snap.scores.rojo.score);
  }

  $('azul-score').textContent = snap.scores.azul.score;
  $('rojo-score').textContent = snap.scores.rojo.score;
  $('azul-gamjeom').textContent = snap.scores.azul.gamJeom;
  $('rojo-gamjeom').textContent = snap.scores.rojo.gamJeom;
  $('azul-rounds').textContent = snap.scores.azul.roundsWon;
  $('rojo-rounds').textContent = snap.scores.rojo.roundsWon;

  $('judges-row').innerHTML = Array.from({ length: snap.activeJudgesCount }, (_, i) => i + 1)
    .map((n) => `<span class="judge-dot"><span class="dot on"></span> Juez ${n}</span>`)
    .join('');

  renderVoteBanner(snap.pendingVotes);

  const state = snap.state;
  $('op-start').disabled = !(state === MatchStates.ESPERANDO_INICIO);
  $('op-pause').disabled = !(state === MatchStates.ROUND_ACTIVO || state === MatchStates.GOLDEN_POINT);
  $('op-resume').disabled = state !== MatchStates.PAUSADO;
  $('op-finish-round').disabled = !(state === MatchStates.ROUND_ACTIVO || state === MatchStates.GOLDEN_POINT);
  const canScore = state === MatchStates.ROUND_ACTIVO || state === MatchStates.GOLDEN_POINT || state === MatchStates.PAUSADO;
  $('op-gamjeom-azul').disabled = !canScore;
  $('op-gamjeom-rojo').disabled = !canScore;

  document.body.classList.toggle('scoreboard-mode', config.display.scoreboardOnlyMode);
}

function maybeAnimatePoint(color, newScore) {
  if (lastScoreSnapshot[color] !== newScore && newScore > lastScoreSnapshot[color]) {
    const delta = newScore - lastScoreSnapshot[color];
    const panel = document.querySelector(`.competitor-panel.${color} .competitor-score`);
    const popup = document.createElement('div');
    popup.className = 'point-popup';
    popup.textContent = `+${delta}`;
    panel.appendChild(popup);
    setTimeout(() => popup.remove(), 900);
  }
  lastScoreSnapshot[color] = newScore;
}

function renderVoteBanner(pendingVotes) {
  const container = $('vote-banner-container');
  container.innerHTML = '';
  pendingVotes.forEach((p) => {
    const div = document.createElement('div');
    div.className = 'vote-banner';
    div.textContent = `${p.meta.color.toUpperCase()} — ${p.meta.tipo} — votos ${p.votes.length}/${p.required}`;
    container.appendChild(div);
  });
}

function renderRestScreen(snap) {
  $('rest-timer-big').textContent = formatTime(snap.restTimeLeft);
}

function renderResultScreen(snap) {
  const w = snap.winner;
  $('final-winner-name').textContent = w ? w.toUpperCase() : 'SIN DECISIÓN';
  $('final-winner-name').className = 'winner-name ' + (w || '');
  $('final-rounds-azul').textContent = snap.scores.azul.roundsWon;
  $('final-rounds-rojo').textContent = snap.scores.rojo.roundsWon;

  const statsHtml = (s) => `
    <table class="data-table">
      <tr><td>Puntos totales</td><td>${s.score}</td></tr>
      <tr><td>Patadas al peto</td><td>${s.stats.peto}</td></tr>
      <tr><td>Patadas a cabeza</td><td>${s.stats.cabeza}</td></tr>
      <tr><td>Patadas giratorias peto</td><td>${s.stats.peto_giro}</td></tr>
      <tr><td>Patadas giratorias cabeza</td><td>${s.stats.cabeza_giro}</td></tr>
      <tr><td>Golpes de puño</td><td>${s.stats.puno}</td></tr>
      <tr><td>Gam-jeom</td><td>${s.stats.gamJeom}</td></tr>
      <tr><td>Rounds ganados</td><td>${s.roundsWon}</td></tr>
    </table>`;
  $('stats-azul').innerHTML = statsHtml(snap.scores.azul);
  $('stats-rojo').innerHTML = statsHtml(snap.scores.rojo);

  $('round-by-round').innerHTML = `
    <table class="data-table">
      <thead><tr><th>Round</th><th>Azul</th><th>Rojo</th><th>Ganador</th></tr></thead>
      <tbody>${snap.roundResults
        .map((r) => `<tr class="row-${r.winner || ''}"><td>${r.round}</td><td>${r.azulScore}</td><td>${r.rojoScore}</td><td>${r.winner ? r.winner.toUpperCase() : 'EMPATE'}${r.goldenPoint ? ' (GP)' : ''}</td></tr>`)
        .join('')}</tbody>
    </table>`;
}

// ---------------------------------------------------------------------
// Historial
// ---------------------------------------------------------------------
function renderHistoryScreen() {
  const entries = controller.history.getAll();
  const judgeFilter = $('hist-filter-judge').value;
  const compFilter = $('hist-filter-competitor').value;
  const roundFilter = $('hist-filter-round').value;

  const judgeSet = new Set(entries.map((e) => e.judge).filter(Boolean));
  $('hist-filter-judge').innerHTML = '<option value="">Todos los jueces</option>' + Array.from(judgeSet).map((j) => `<option value="${j}" ${j === judgeFilter ? 'selected' : ''}>${j}</option>`).join('');

  const roundSet = new Set(entries.map((e) => e.round).filter(Boolean));
  $('hist-filter-round').innerHTML = '<option value="">Todos los rounds</option>' + Array.from(roundSet).sort().map((r) => `<option value="${r}" ${String(r) === roundFilter ? 'selected' : ''}>Round ${r}</option>`).join('');

  const filtered = entries.filter((e) => {
    if (judgeFilter && e.judge !== judgeFilter) return false;
    if (compFilter && e.competitor !== compFilter) return false;
    if (roundFilter && String(e.round) !== roundFilter) return false;
    return true;
  });

  $('history-body').innerHTML = filtered
    .map(
      (e) => `<tr class="row-${e.competitor || ''}">
        <td>${new Date(e.timestamp).toLocaleTimeString()}</td>
        <td>${e.round ?? ''}</td>
        <td>${e.judge ?? ''}</td>
        <td>${e.competitor ? e.competitor.toUpperCase() : ''}</td>
        <td>${e.actionLabel ?? ''}</td>
        <td>${e.pointsDelta ?? 0}</td>
      </tr>`
    )
    .join('');
}

function bindHistoryScreen() {
  $('btn-open-history').addEventListener('click', () => {
    renderHistoryScreen();
    showScreen('screen-history');
  });
  $('btn-history-back').addEventListener('click', () => showScreen('screen-match'));
  ['hist-filter-judge', 'hist-filter-competitor', 'hist-filter-round'].forEach((id) =>
    $(id).addEventListener('change', renderHistoryScreen)
  );
}

// ---------------------------------------------------------------------
// Operador: botones grandes
// ---------------------------------------------------------------------
function bindOperatorControls() {
  $('op-start').addEventListener('click', () => controller.startRound());
  $('op-pause').addEventListener('click', () => controller.pause());
  $('op-resume').addEventListener('click', () => controller.resume());
  $('op-finish-round').addEventListener('click', () =>
    confirmAction('¿Finalizar el round manualmente?', () => controller.finishRoundManually())
  );
  $('op-undo').addEventListener('click', () => controller.undo());
  $('op-time-plus').addEventListener('click', () => controller.adjustTime(5));
  $('op-time-minus').addEventListener('click', () => controller.adjustTime(-5));
  $('op-gamjeom-azul').addEventListener('click', () => controller.addGamJeom('azul'));
  $('op-gamjeom-rojo').addEventListener('click', () => controller.addGamJeom('rojo'));
  $('op-reset').addEventListener('click', () =>
    confirmAction('¿Seguro que deseas reiniciar el combate? Se perderá todo el progreso.', () => {
      controller.resetMatch();
      lastScoreSnapshot = { azul: 0, rojo: 0 };
      judgesCountResolvedForRound = null;
      showScreen('screen-setup');
    })
  );

  $('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  });

  $('btn-scoreboard-mode').addEventListener('click', () => {
    config.display.scoreboardOnlyMode = !config.display.scoreboardOnlyMode;
    document.body.classList.toggle('scoreboard-mode', config.display.scoreboardOnlyMode);
  });

  $('btn-skip-rest').addEventListener('click', () => {
    controller.restTimer.stop();
    controller._onRestComplete();
    promptJudgesCountIfNeeded();
  });

  $('btn-continue-after-round').addEventListener('click', () => {
    const snap = controller.getSnapshot();
    if (snap.state === MatchStates.DESCANSO) {
      renderRestScreen(snap);
      showScreen('screen-rest');
    } else if (snap.state === MatchStates.COMBATE_TERMINADO) {
      renderResultScreen(snap);
      showScreen('screen-result');
    } else {
      promptJudgesCountIfNeeded();
    }
  });

  $('btn-golden-winner-azul').addEventListener('click', () => resolveGoldenTie('azul'));
  $('btn-golden-winner-rojo').addEventListener('click', () => resolveGoldenTie('rojo'));

  $('btn-new-match').addEventListener('click', () => {
    controller.resetMatch();
    lastScoreSnapshot = { azul: 0, rojo: 0 };
    judgesCountResolvedForRound = null;
    showScreen('screen-setup');
  });

  $('btn-export-json').addEventListener('click', () => {
    const payload = buildResultPayload({ config, matchResult: { azul: controller.scores.azul, rojo: controller.scores.rojo, winner: controller.winner, rounds: controller.roundResults }, history: controller.history });
    exportJSON(payload);
  });
  $('btn-export-csv').addEventListener('click', () => exportCSV(controller.history));
  $('btn-export-pdf').addEventListener('click', () => {
    const payload = buildResultPayload({ config, matchResult: { azul: controller.scores.azul, rojo: controller.scores.rojo, winner: controller.winner, rounds: controller.roundResults }, history: controller.history });
    exportPDF(payload);
  });
}

function resolveGoldenTie(color) {
  controller._settleGoldenPointWinner(color);
  const snap = controller.getSnapshot();
  handleScreenRoutingForState(snap);
}

// ---------------------------------------------------------------------
// Confirmaciones (sección 24: seguridad contra errores)
// ---------------------------------------------------------------------
function confirmAction(text, onConfirm) {
  $('modal-confirm-text').textContent = text;
  $('modal-confirm').classList.remove('hidden');
  const yes = $('modal-confirm-yes');
  const no = $('modal-confirm-no');
  const cleanup = () => {
    $('modal-confirm').classList.add('hidden');
    yes.removeEventListener('click', onYes);
    no.removeEventListener('click', onNo);
  };
  const onYes = () => { cleanup(); onConfirm(); };
  const onNo = () => cleanup();
  yes.addEventListener('click', onYes);
  no.addEventListener('click', onNo);
}

// ---------------------------------------------------------------------
// Entradas: gamepad + teclado
// ---------------------------------------------------------------------
function setupInputs() {
  router = new InputRouter({
    controller: null,
    onTestModeEvent: (role, action) => {
      const log = $('test-mode-log');
      const line = document.createElement('div');
      line.textContent = `${role.toUpperCase()} → ${action}`;
      log.prepend(line);
    },
  });

  gamepadMgr = new GamepadManager({
    onAction: (role, action) => router.handle(role, action),
    onListChange: () => refreshGamepadList(),
    onDisconnectAlert: (index) => showDisconnectAlert(index),
  });
  gamepadMgr.setAssignment(config.gamepadAssignment);
  gamepadMgr.setMapping(config.gamepadMapping);
  gamepadMgr.start();

  keyboardMgr = new KeyboardManager({
    onAction: (role, action) => router.handle(role, action),
  });
  keyboardMgr.setMapping(config.keyboardMapping);
}

function showDisconnectAlert(index) {
  const el = $('disconnect-alert');
  el.textContent = `⚠ CONTROL ${index + 1} DESCONECTADO — el combate continúa, puedes reconectarlo cuando quieras`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 5000);
}

// ---------------------------------------------------------------------
// Inicialización
// ---------------------------------------------------------------------
function init() {
  bindSetupScreen();
  bindControlsScreen();
  bindConfigScreen();
  bindJudgesCountScreen();
  bindOperatorControls();
  bindHistoryScreen();
  setupInputs();
  showScreen('screen-setup');
}

document.addEventListener('DOMContentLoaded', init);
