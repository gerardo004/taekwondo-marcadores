// js/state/matchState.js
// -----------------------------------------------------------------------
// Máquina de estados del combate. Controla qué acciones son válidas
// en cada momento (sección 32 y 24 de los requisitos: seguridad contra
// pulsaciones accidentales).
// -----------------------------------------------------------------------

export const MatchStates = Object.freeze({
  PREPARACION: 'PREPARACION',
  ESPERANDO_INICIO: 'ESPERANDO_INICIO',
  ROUND_ACTIVO: 'ROUND_ACTIVO',
  PAUSADO: 'PAUSADO',
  FIN_DEL_ROUND: 'FIN_DEL_ROUND',
  DESCANSO: 'DESCANSO',
  GOLDEN_POINT: 'GOLDEN_POINT',
  COMBATE_TERMINADO: 'COMBATE_TERMINADO',
});

// Transiciones permitidas. Cualquier intento fuera de este mapa se rechaza.
const ALLOWED_TRANSITIONS = {
  [MatchStates.PREPARACION]: [MatchStates.ESPERANDO_INICIO],
  [MatchStates.ESPERANDO_INICIO]: [MatchStates.ROUND_ACTIVO, MatchStates.PREPARACION],
  [MatchStates.ROUND_ACTIVO]: [MatchStates.PAUSADO, MatchStates.FIN_DEL_ROUND],
  [MatchStates.PAUSADO]: [MatchStates.ROUND_ACTIVO, MatchStates.PREPARACION],
  [MatchStates.FIN_DEL_ROUND]: [MatchStates.DESCANSO, MatchStates.GOLDEN_POINT, MatchStates.COMBATE_TERMINADO],
  [MatchStates.DESCANSO]: [MatchStates.ESPERANDO_INICIO],
  [MatchStates.GOLDEN_POINT]: [MatchStates.FIN_DEL_ROUND, MatchStates.PAUSADO],
  [MatchStates.COMBATE_TERMINADO]: [MatchStates.PREPARACION],
};

// Acciones de puntuación (jueces/gam-jeom) solo válidas en estos estados
export const SCORING_ALLOWED_STATES = new Set([
  MatchStates.ROUND_ACTIVO,
  MatchStates.GOLDEN_POINT,
]);

export class MatchStateMachine {
  constructor(onChange) {
    this.state = MatchStates.PREPARACION;
    this.onChange = onChange || (() => {});
    this.history = [this.state];
  }

  can(nextState) {
    const allowed = ALLOWED_TRANSITIONS[this.state] || [];
    return allowed.includes(nextState);
  }

  transition(nextState) {
    if (!this.can(nextState)) {
      console.warn(`Transición inválida: ${this.state} -> ${nextState}`);
      return false;
    }
    this.state = nextState;
    this.history.push(nextState);
    this.onChange(this.state);
    return true;
  }

  is(...states) {
    return states.includes(this.state);
  }

  canScore() {
    return SCORING_ALLOWED_STATES.has(this.state);
  }
}
