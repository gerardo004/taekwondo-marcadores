/// js/scoring/scoring.js
// -----------------------------------------------------------------------
// Traduce acciones de jueces y operador a cambios en la puntuación,
// y evalúa las condiciones de victoria de round por Point Gap,
// Gam-jeom limit y desempate por decisión.
// -----------------------------------------------------------------------

import { JUDGE_ACTIONS, OPERATOR_ACTIONS } from '../config/config.js';

// Mapea cada acción de juez a: color que anota, tipo de golpe, y la clave
// de puntuación dentro de scoringRules.
const ACTION_META = {
  [JUDGE_ACTIONS.PETO_AZUL]: { color: 'azul', tipo: 'peto', ruleKey: 'petoNormal' },
  [JUDGE_ACTIONS.CABEZA_AZUL]: { color: 'azul', tipo: 'cabeza', ruleKey: 'cabezaNormal' },
  [JUDGE_ACTIONS.PETO_GIRO_AZUL]: { color: 'azul', tipo: 'peto_giro', ruleKey: 'petoGiro' },
  [JUDGE_ACTIONS.CABEZA_GIRO_AZUL]: { color: 'azul', tipo: 'cabeza_giro', ruleKey: 'cabezaGiro' },
  [JUDGE_ACTIONS.PUNO_AZUL]: { color: 'azul', tipo: 'puno', ruleKey: 'puno' },
  [JUDGE_ACTIONS.PETO_ROJO]: { color: 'rojo', tipo: 'peto', ruleKey: 'petoNormal' },
  [JUDGE_ACTIONS.CABEZA_ROJO]: { color: 'rojo', tipo: 'cabeza', ruleKey: 'cabezaNormal' },
  [JUDGE_ACTIONS.PETO_GIRO_ROJO]: { color: 'rojo', tipo: 'peto_giro', ruleKey: 'petoGiro' },
  [JUDGE_ACTIONS.CABEZA_GIRO_ROJO]: { color: 'rojo', tipo: 'cabeza_giro', ruleKey: 'cabezaGiro' },
  [JUDGE_ACTIONS.PUNO_ROJO]: { color: 'rojo', tipo: 'puno', ruleKey: 'puno' },
};

// Mapeo de acciones directas del operador para sumar puntos manualmente (1 a 5)
const OPERATOR_DIRECT_POINTS = {
  [OPERATOR_ACTIONS.ADD_POINTS_AZUL_1]: { color: 'azul', points: 1 },
  [OPERATOR_ACTIONS.ADD_POINTS_AZUL_2]: { color: 'azul', points: 2 },
  [OPERATOR_ACTIONS.ADD_POINTS_AZUL_3]: { color: 'azul', points: 3 },
  [OPERATOR_ACTIONS.ADD_POINTS_AZUL_4]: { color: 'azul', points: 4 },
  [OPERATOR_ACTIONS.ADD_POINTS_AZUL_5]: { color: 'azul', points: 5 },

  [OPERATOR_ACTIONS.ADD_POINTS_ROJO_1]: { color: 'rojo', points: 1 },
  [OPERATOR_ACTIONS.ADD_POINTS_ROJO_2]: { color: 'rojo', points: 2 },
  [OPERATOR_ACTIONS.ADD_POINTS_ROJO_3]: { color: 'rojo', points: 3 },
  [OPERATOR_ACTIONS.ADD_POINTS_ROJO_4]: { color: 'rojo', points: 4 },
  [OPERATOR_ACTIONS.ADD_POINTS_ROJO_5]: { color: 'rojo', points: 5 },
};

export function getActionMeta(action) {
  return ACTION_META[action] || null;
}

export function getOperatorDirectPointInfo(action) {
  return OPERATOR_DIRECT_POINTS[action] || null;
}

export function pointsForAction(action, scoringRules) {
  const meta = ACTION_META[action];
  if (!meta) return 0;
  return scoringRules[meta.ruleKey] || 0;
}

export function opponentColor(color) {
  return color === 'azul' ? 'rojo' : 'azul';
}

/** Crea el objeto de marcador inicial para un competidor en un round */
export function createEmptyCompetitorScore() {
  return {
    score: 0,
    gamJeom: 0,
    roundsWon: 0,
    stats: {
      peto: 0,
      cabeza: 0,
      peto_giro: 0,
      cabeza_giro: 0,
      puno: 0,
      gamJeom: 0,
    },
  };
}

/**
 * Evalúa si el round debe terminar inmediatamente por reglas WT:
 * 1. Límite de Gam-jeom (ej. 5 amonestaciones = derrota automática del round)
 * 2. Point Gap (Diferencia de 15 puntos)
 * 
 * @param {Object} scores - Estado de los puntajes actual { azul, rojo }
 * @param {Object} matchConfig - Configuración del combate (pointGapLimit, gamJeomLimit)
 * @returns {Object|null} - Devuelve la razón del fin de round y el ganador, o null si el round continúa.
 */
export function checkAutomaticRoundFinish(scores, matchConfig) {
  const { pointGapLimit = 15, gamJeomLimit = 5 } = matchConfig;

  // 1. Verificación por Límite de Gam-jeom (5 amonestaciones)
  if (gamJeomLimit && gamJeomLimit > 0) {
    if (scores.azul.gamJeom >= gamJeomLimit) {
      return { winner: 'rojo', reason: 'GAMJEOM_LIMIT', detail: 'Azul alcanzó el límite de Gam-jeoms' };
    }
    if (scores.rojo.gamJeom >= gamJeomLimit) {
      return { winner: 'azul', reason: 'GAMJEOM_LIMIT', detail: 'Rojo alcanzó el límite de Gam-jeoms' };
    }
  }

  // 2. Verificación por Diferencia de Puntos (Point Gap = 15)
  if (pointGapLimit && pointGapLimit > 0) {
    const diff = Math.abs(scores.azul.score - scores.rojo.score);
    if (diff >= pointGapLimit) {
      const winner = scores.azul.score > scores.rojo.score ? 'azul' : 'rojo';
      return { winner, reason: 'POINT_GAP', detail: `Diferencia de ${diff} puntos alcanzada` };
    }
  }

  return null;
}

/**
 * Determina el resultado de un round cuando el tiempo termina (incluyendo lógica de empate).
 * 
 * @param {Object} scores - { azul, rojo }
 * @returns {Object} { isTie: boolean, winner: 'azul'|'rojo'|null, reason: string }
 */
export function evaluateRoundEnd(scores) {
  if (scores.azul.score > scores.rojo.score) {
    return { isTie: false, winner: 'azul', reason: 'Puntos acumulados' };
  }
  
  if (scores.rojo.score > scores.azul.score) {
    return { isTie: false, winner: 'rojo', reason: 'Puntos acumulados' };
  }

  // Si terminan empatados en puntos
  return {
    isTie: true,
    winner: null,
    reason: 'Empate en puntos - Requiere decisión por superioridad o punto de oro',
  };
}

/**
 * Resuelve un empate aplicando la decisión del árbitro/operador por superioridad.
 * 
 * @param {'azul'|'rojo'} chosenWinner 
 * @returns {Object}
 */
export function resolveTieByDecision(chosenWinner) {
  return {
    isTie: false,
    winner: chosenWinner,
    reason: 'Decisión arbitral / Superioridad',
  };
}