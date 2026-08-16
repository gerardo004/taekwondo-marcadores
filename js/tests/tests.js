// js/tests/tests.js
// -----------------------------------------------------------------------
// Suite de pruebas automatizadas para la lógica central (sección 41).
// Ejecutar con: node js/tests/tests.js
// No depende del DOM ni de APIs de navegador (usa un SoundManager mock),
// por lo que corre directamente en Node.js (>=18) gracias a ES Modules.
// -----------------------------------------------------------------------

import { MatchController } from '../state/matchController.js';
import { getDefaultConfig, JUDGE_ACTIONS } from '../config/config.js';
import { JudgeVotingSession } from '../judges/judgeVoting.js';
import { getActionMeta } from '../scoring/scoring.js';

let passed = 0;
let failed = 0;

function assertEqual(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed++;
    console.log(`✅ PASS - ${label}`);
  } else {
    failed++;
    console.log(`❌ FAIL - ${label} (esperado: ${JSON.stringify(expected)}, obtenido: ${JSON.stringify(actual)})`);
  }
}

const mockSound = {
  roundStart() {}, roundEnd() {}, restEnd() {}, point() {}, gamJeom() {},
  goldenPoint() {}, victory() {}, error() {},
};

function freshController(overrides = {}) {
  const config = getDefaultConfig();
  Object.assign(config, overrides);
  const c = new MatchController({ config, sound: mockSound, onUpdate: () => {} });
  return c;
}

// -------------------------------------------------------------------
// Caso 1: 3 jueces, J1 Azul+2, J2 Azul+2, J3 sin voto -> Azul +2
// -------------------------------------------------------------------
async function testCase1() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(3);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL);
  c.handleJudgeAction('juez2', JUDGE_ACTIONS.PETO_AZUL);
  await wait(c.config.judges.votingWindowMs + 100);
  assertEqual(c.scores.azul.score, 2, 'Caso 1: 2/3 jueces -> Azul +2');
  assertEqual(c.scores.rojo.score, 0, 'Caso 1: Rojo permanece en 0');
}

// -------------------------------------------------------------------
// Caso 2: 3 jueces, J1 Azul+2, J2 Rojo+2, J3 Rojo+2 -> Rojo +2
// -------------------------------------------------------------------
async function testCase2() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(3);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL);
  c.handleJudgeAction('juez2', JUDGE_ACTIONS.PETO_ROJO);
  c.handleJudgeAction('juez3', JUDGE_ACTIONS.PETO_ROJO);
  await wait(c.config.judges.votingWindowMs + 100);
  assertEqual(c.scores.rojo.score, 2, 'Caso 2: 2/3 jueces -> Rojo +2');
  assertEqual(c.scores.azul.score, 0, 'Caso 2: Azul permanece en 0 (1 voto no alcanza)');
}

// -------------------------------------------------------------------
// Caso 3: 3 jueces, J1 Azul, J2 Rojo, J3 sin voto -> no se registra nada
// -------------------------------------------------------------------
async function testCase3() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(3);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL);
  c.handleJudgeAction('juez2', JUDGE_ACTIONS.PETO_ROJO);
  await wait(c.config.judges.votingWindowMs + 100);
  assertEqual(c.scores.azul.score, 0, 'Caso 3: Azul sin puntos (1 voto)');
  assertEqual(c.scores.rojo.score, 0, 'Caso 3: Rojo sin puntos (1 voto)');
}

// -------------------------------------------------------------------
// Caso 4: 2 jueces, J1 Azul+3, J2 Azul+3 -> Azul +3
// -------------------------------------------------------------------
async function testCase4() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(2);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.CABEZA_AZUL);
  c.handleJudgeAction('juez2', JUDGE_ACTIONS.CABEZA_AZUL);
  await wait(c.config.judges.votingWindowMs + 100);
  assertEqual(c.scores.azul.score, 3, 'Caso 4: 2/2 jueces -> Azul +3 (cabeza)');
}

// -------------------------------------------------------------------
// Caso 5: 1 juez, J1 Azul+2 -> Azul +2 inmediato
// -------------------------------------------------------------------
async function testCase5() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(1);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL);
  assertEqual(c.scores.azul.score, 2, 'Caso 5: 1/1 juez -> Azul +2 inmediato (sin esperar ventana)');
}

// -------------------------------------------------------------------
// Caso 6: Gam-jeom Rojo -> Azul +1
// -------------------------------------------------------------------
async function testCase6() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(1);
  c.startRound();
  c.addGamJeom('rojo');
  assertEqual(c.scores.rojo.gamJeom, 1, 'Caso 6: Rojo acumula 1 Gam-jeom');
  assertEqual(c.scores.azul.score, 1, 'Caso 6: Azul recibe +1 por Gam-jeom de Rojo');
}

// -------------------------------------------------------------------
// Caso 7: fin de tiempo -> round detenido, ganador determinado, descanso
// -------------------------------------------------------------------
async function testCase7() {
  const c = freshController();
  c.finishSetup();
  c.setJudgesForCurrentRound(1);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL); // Azul 2-0
  c.timer.stop();
  c._onTimerComplete();
  assertEqual(c.roundResults.length, 1, 'Caso 7: se registra el resultado del round');
  assertEqual(c.roundResults[0].winner, 'azul', 'Caso 7: Azul gana el round por puntaje');
  assertEqual(c.scores.azul.roundsWon, 1, 'Caso 7: Azul suma 1 round ganado');
  assertEqual(c.sm.state, 'DESCANSO', 'Caso 7: el combate pasa a DESCANSO');
}

// -------------------------------------------------------------------
// Caso 8: Azul gana Round 1 y Round 2 -> combate termina automáticamente
// -------------------------------------------------------------------
async function testCase8() {
  const c = freshController();
  c.finishSetup();

  // Round 1
  c.setJudgesForCurrentRound(1);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL);
  c.timer.stop();
  c._onTimerComplete(); // Azul gana round 1 -> DESCANSO
  assertEqual(c.sm.state, 'DESCANSO', 'Caso 8: tras Round 1, estado DESCANSO');

  c.restTimer.stop();
  c._onRestComplete(); // -> ESPERANDO_INICIO, round 2

  // Round 2
  c.setJudgesForCurrentRound(1);
  c.startRound();
  c.handleJudgeAction('juez1', JUDGE_ACTIONS.PETO_AZUL);
  c.timer.stop();
  c._onTimerComplete(); // Azul gana round 2 -> combate terminado

  assertEqual(c.sm.state, 'COMBATE_TERMINADO', 'Caso 8: combate termina automáticamente tras 2 rounds ganados');
  assertEqual(c.winner, 'azul', 'Caso 8: Azul es el ganador del combate');
  assertEqual(c.scores.azul.roundsWon, 2, 'Caso 8: Azul acumula 2 rounds ganados');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
  console.log('Ejecutando pruebas del motor de marcador de Taekwondo...\n');
  await testCase1();
  await testCase2();
  await testCase3();
  await testCase4();
  await testCase5();
  await testCase6();
  await testCase7();
  await testCase8();
  console.log(`\nResultado: ${passed} pasaron, ${failed} fallaron.`);
  process.exit(failed > 0 ? 1 : 0);
}

run();
