// js/state/matchController.js
// -----------------------------------------------------------------------
// Orquesta todos los módulos del combate: temporizador, puntuación,
// votación de jueces, historial, audio y la máquina de estados.
// Es el "cerebro" del combate; la UI solo lee su estado y llama métodos.
// -----------------------------------------------------------------------

import { MatchStateMachine, MatchStates } from './matchState.js';
import { CountdownTimer } from '../timer/timer.js';
import { createEmptyCompetitorScore, pointsForAction, opponentColor } from '../scoring/scoring.js';
import { JudgeVotingSession } from '../judges/judgeVoting.js';
import { getActionMeta } from '../scoring/scoring.js';
import { MatchHistory } from '../history/history.js';
import { JUDGE_ACTIONS, OPERATOR_ACTIONS } from '../config/config.js';

const ACTION_LABELS = {
  peto: 'Patada al Peto',
  cabeza: 'Patada a la Cabeza',
  peto_giro: 'Patada Giratoria al Peto',
  cabeza_giro: 'Patada Giratoria a la Cabeza',
  puno: 'Golpe de Puño',
};

export class MatchController {
  constructor({ config, sound, onUpdate }) {
    this.config = config;
    this.sound = sound;
    this.onUpdate = onUpdate || (() => {});

    this.sm = new MatchStateMachine((s) => this._emit());
    this.history = new MatchHistory();

    this.scores = {
      azul: createEmptyCompetitorScore(),
      rojo: createEmptyCompetitorScore(),
    };

    this.currentRoundIndex = 0; // 0-based
    this.roundResults = []; // { round, winner, azulScore, rojoScore }
    this.activeJudgesCount = this._roundConfig(0).judgesCount;
    this.winner = null;
    this.isGoldenPoint = false;
    this.pendingVotes = []; // para mostrar en UI

    this.timer = new CountdownTimer({
      onTick: () => this._emit(),
      onComplete: () => this._onTimerComplete(),
    });

    this.restTimer = new CountdownTimer({
      onTick: () => this._emit(),
      onComplete: () => this._onRestComplete(),
    });

    this.voting = this._createVotingSession();
  }

  // ---------------------------------------------------------------------
  // Helpers internos
  // ---------------------------------------------------------------------

  _roundConfig(index) {
    return this.config.match.rounds[index] || this.config.match.rounds[this.config.match.rounds.length - 1];
  }

  _createVotingSession() {
    return new JudgeVotingSession({
      activeJudgesCount: this.activeJudgesCount,
      windowMs: this.config.judges.votingWindowMs,
      onConfirmed: (result) => this._onVoteConfirmed(result),
      onRejected: (pending) => this._onVoteRejected(pending),
      onPendingUpdate: (pending) => this._onPendingUpdate(pending),
    });
  }

  _emit() {
    this.onUpdate(this.getSnapshot());
  }

  getSnapshot() {
    return {
      state: this.sm.state,
      round: this.currentRoundIndex + 1,
      totalRounds: this.config.match.numRounds,
      timeLeft: this.timer.getSecondsLeft(),
      timerRunning: this.timer.isRunning(),
      restTimeLeft: this.restTimer.getSecondsLeft(),
      scores: this.scores,
      roundResults: this.roundResults,
      activeJudgesCount: this.activeJudgesCount,
      winner: this.winner,
      isGoldenPoint: this.isGoldenPoint,
      pendingVotes: this.pendingVotes,
      history: this.history,
    };
  }

  // ---------------------------------------------------------------------
  // Ciclo de vida del combate
  // ---------------------------------------------------------------------

  /** Llamado cuando termina la config inicial (pantalla de setup) */
  finishSetup() {
    this.sm.transition(MatchStates.ESPERANDO_INICIO);
    this._emit();
  }

  /** Fija cuántos jueces participan en el round actual (se pregunta cada round) */
  setJudgesForCurrentRound(count) {
    this.activeJudgesCount = count;
    this.voting.setActiveJudgesCount(count);
    this._emit();
  }

  startRound() {
    if (!this.sm.can(MatchStates.ROUND_ACTIVO) && this.sm.state !== MatchStates.ESPERANDO_INICIO) return false;
    const rc = this._roundConfig(this.currentRoundIndex);
    this.timer.start(rc.roundDurationSec);
    this.sm.transition(MatchStates.ROUND_ACTIVO);
    this.sound.roundStart();
    this._pushHistory({ judge: 'Operador', competitor: null, actionLabel: `Inicio Round ${this.currentRoundIndex + 1}`, pointsDelta: 0 });
    this._emit();
    return true;
  }

  pause() {
    if (this.sm.state !== MatchStates.ROUND_ACTIVO && this.sm.state !== MatchStates.GOLDEN_POINT) return false;
    this.timer.pause();
    this.voting.clearAll();
    this._prePauseState = this.sm.state;
    this.sm.transition(MatchStates.PAUSADO);
    this._emit();
    return true;
  }

  resume() {
    if (this.sm.state !== MatchStates.PAUSADO) return false;
    this.sm.transition(this._prePauseState || MatchStates.ROUND_ACTIVO);
    this.timer.resume();
    this._emit();
    return true;
  }

  adjustTime(deltaSec) {
    if (this.sm.state === MatchStates.ROUND_ACTIVO || this.sm.state === MatchStates.PAUSADO || this.sm.state === MatchStates.GOLDEN_POINT) {
      this.timer.adjust(deltaSec);
      this._emit();
    }
  }

  setManualTime(seconds) {
    this.timer.setTime(seconds);
    this._emit();
  }

  finishRoundManually() {
    if (this.sm.state !== MatchStates.ROUND_ACTIVO && this.sm.state !== MatchStates.GOLDEN_POINT) return;
    this.timer.stop();
    this._onTimerComplete();
  }

  _onTimerComplete() {
    this.sound.roundEnd();
    this.sm.transition(MatchStates.FIN_DEL_ROUND);
    this.voting.clearAll();

    if (this.isGoldenPoint) {
      // Nadie anotó dentro del tiempo de golden point: requiere decisión manual
      this._emit();
      return;
    }

    this._settleRound();
  }

  _settleRound() {
    const azul = this.scores.azul.score;
    const rojo = this.scores.rojo.score;
    let winner = null;
    if (azul > rojo) winner = 'azul';
    else if (rojo > azul) winner = 'rojo';
    // empate -> winner = null, se resuelve según config.match.goldenPoint

    if (winner) {
      this.scores[winner].roundsWon += 1;
    }

    this.roundResults.push({
      round: this.currentRoundIndex + 1,
      winner,
      azulScore: azul,
      rojoScore: rojo,
      tie: !winner,
    });

    if (winner) {
      this._pushHistory({ judge: 'Sistema', competitor: winner, actionLabel: `Round ${this.currentRoundIndex + 1} ganado`, pointsDelta: 0 });
    }

    // ¿Combate terminado? (sección 8/16: mejor de N, gana quien llegue a roundsNeededToWin)
    const needed = this.config.match.roundsNeededToWin;
    if (this.scores.azul.roundsWon >= needed || this.scores.rojo.roundsWon >= needed) {
      this._finishMatch();
      return;
    }

    // Empate y sin ganador de round: si hay golden point configurado y aún no se usó
    if (!winner && this.config.match.goldenPoint.enabled && !this.isGoldenPoint) {
      this._startGoldenPoint();
      return;
    }

    // hay más rounds -> descanso
    const isLastConfiguredRound = this.currentRoundIndex >= this.config.match.rounds.length - 1;
    if (isLastConfiguredRound) {
      this._finishMatch(); // no hay más rounds configurados; se decide por puntaje/rounds acumulados
      return;
    }

    this._startRest();
  }

  _startGoldenPoint() {
    this.isGoldenPoint = true;
    this.sm.transition(MatchStates.GOLDEN_POINT);
    this.sound.goldenPoint();
    this.timer.start(this.config.match.goldenPoint.durationSec);
    this._pushHistory({ judge: 'Sistema', competitor: null, actionLabel: 'Inicio Golden Point', pointsDelta: 0 });
    this._emit();
  }

  _startRest() {
    this.isGoldenPoint = false;
    this.currentRoundIndex += 1;
    const prevRoundConfig = this._roundConfig(this.currentRoundIndex - 1);
    this.sm.transition(MatchStates.DESCANSO);
    this.restTimer.start(prevRoundConfig.restDurationSec);
    this._emit();
  }

  _onRestComplete() {
    this.sound.restEnd();
    this.sm.transition(MatchStates.ESPERANDO_INICIO);
    // Preguntar de nuevo cuántos jueces participan (puede cambiar por round)
    this.activeJudgesCount = this._roundConfig(this.currentRoundIndex).judgesCount;
    this.voting.setActiveJudgesCount(this.activeJudgesCount);
    this._emit();
  }

  _finishMatch() {
    this.isGoldenPoint = false;
    const azul = this.scores.azul.roundsWon;
    const rojo = this.scores.rojo.roundsWon;
    if (azul > rojo) this.winner = 'azul';
    else if (rojo > azul) this.winner = 'rojo';
    else {
      // Empate total en rounds ganados: desempatar por puntaje acumulado del último round
      const last = this.roundResults[this.roundResults.length - 1];
      this.winner = last && last.azulScore !== last.rojoScore ? (last.azulScore > last.rojoScore ? 'azul' : 'rojo') : null;
    }
    this.sm.transition(MatchStates.COMBATE_TERMINADO);
    this.sound.victory();
    this._pushHistory({ judge: 'Sistema', competitor: this.winner, actionLabel: 'Combate finalizado', pointsDelta: 0 });
    this._emit();
  }

  // ---------------------------------------------------------------------
  // Entradas de jueces / operador
  // ---------------------------------------------------------------------

  handleJudgeAction(judgeId, action) {
    if (!this.sm.canScore()) return; // seguridad: ignora fuera de round activo/golden point
    const meta = getActionMeta(action);
    if (!meta) return;
    this.voting.registerVote(judgeId, action, meta);
    this._emit();
  }

  _onPendingUpdate(pending) {
    this.pendingVotes = this.pendingVotes.filter((p) => p.groupKey !== pending.groupKey);
    this.pendingVotes.push(pending);
    this._emit();
  }

  _onVoteRejected(pending) {
    this.pendingVotes = this.pendingVotes.filter((p) => p.groupKey !== pending.groupKey);
    this._emit();
  }

  _onVoteConfirmed({ action, meta, judges }) {
    this.pendingVotes = this.pendingVotes.filter((p) => p.groupKey !== `${meta.color}:${meta.tipo}`);
    const points = pointsForAction(action, this.config.scoring);
    this.scores[meta.color].score += points;
    this.scores[meta.color].stats[meta.tipo] = (this.scores[meta.color].stats[meta.tipo] || 0) + 1;
    this.sound.point();

    judges.forEach((j) => {
      this._pushHistory({
        judge: j,
        competitor: meta.color,
        actionLabel: ACTION_LABELS[meta.tipo] || meta.tipo,
        pointsDelta: points,
        actionType: meta.tipo,
      });
    });

    // Golden point: primer punto válido gana
    if (this.isGoldenPoint) {
      this.timer.stop();
      this.sm.transition(MatchStates.FIN_DEL_ROUND);
      this._settleGoldenPointWinner(meta.color);
      return;
    }

    this._emit();
  }

  _settleGoldenPointWinner(color) {
    this.scores[color].roundsWon += 1;
    this.roundResults.push({
      round: this.currentRoundIndex + 1,
      winner: color,
      azulScore: this.scores.azul.score,
      rojoScore: this.scores.rojo.score,
      goldenPoint: true,
    });
    const needed = this.config.match.roundsNeededToWin;
    if (this.scores.azul.roundsWon >= needed || this.scores.rojo.roundsWon >= needed) {
      this._finishMatch();
    } else {
      const isLastConfiguredRound = this.currentRoundIndex >= this.config.match.rounds.length - 1;
      if (isLastConfiguredRound) this._finishMatch();
      else this._startRest();
    }
  }

  addGamJeom(competitorColor) {
    if (!this.sm.canScore()) return;
    const opp = opponentColor(competitorColor);
    this.scores[competitorColor].gamJeom += 1;
    this.scores[competitorColor].stats.gamJeom += 1;
    this.scores[opp].score += this.config.scoring.gamJeomPenalty;
    this.sound.gamJeom();
    this._pushHistory({
      judge: 'Operador',
      competitor: competitorColor,
      actionLabel: 'Gam-jeom',
      pointsDelta: this.config.scoring.gamJeomPenalty,
      actionType: 'gamjeom',
      opponentAwarded: opp,
    });
    this._emit();
  }

  // ---------------------------------------------------------------------
  // Historial / deshacer
  // ---------------------------------------------------------------------

  _pushHistory(entry) {
    this.history.push({ ...entry, round: this.currentRoundIndex + 1 });
  }

  undo() {
    const last = this.history.popLast();
    if (!last) return false;

    // Revertir efectos según el tipo de entrada
    if (last.actionType === 'gamjeom') {
      this.scores[last.competitor].gamJeom -= 1;
      this.scores[last.competitor].stats.gamJeom -= 1;
      this.scores[last.opponentAwarded].score -= last.pointsDelta;
    } else if (last.competitor && last.pointsDelta && last.actionType) {
      this.scores[last.competitor].score -= last.pointsDelta;
      if (this.scores[last.competitor].stats[last.actionType] > 0) {
        this.scores[last.competitor].stats[last.actionType] -= 1;
      }
    } else if (last.actionLabel && last.actionLabel.startsWith('Round') && last.actionLabel.includes('ganado')) {
      // revertir resultado de round
      const rr = this.roundResults.pop();
      if (rr && rr.winner) this.scores[rr.winner].roundsWon -= 1;
    }

    this._emit();
    return true;
  }

  // ---------------------------------------------------------------------
  // Utilidades varias
  // ---------------------------------------------------------------------

  resetMatch() {
    this.sm = new MatchStateMachine(() => this._emit());
    this.history.clear();
    this.scores = { azul: createEmptyCompetitorScore(), rojo: createEmptyCompetitorScore() };
    this.currentRoundIndex = 0;
    this.roundResults = [];
    this.winner = null;
    this.isGoldenPoint = false;
    this.pendingVotes = [];
    this.timer.stop();
    this.restTimer.stop();
    this.voting.clearAll();
    this.activeJudgesCount = this._roundConfig(0).judgesCount;
    this.voting.setActiveJudgesCount(this.activeJudgesCount);
    this._emit();
  }
}
