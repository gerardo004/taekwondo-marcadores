// js/config/config.js
// -----------------------------------------------------------------------
// Configuración y reglas para Marcador de Taekwondo (WT)
// Maneja persistencia, perfiles de jueces, atajos del operador y modo HDMI.
// -----------------------------------------------------------------------

const STORAGE_KEY = 'tkd_scoreboard_config_v1';

export const RULE_PROFILES = {
  WT_ESTANDAR: 'WT estándar',
  PERSONALIZADO: 'Personalizado',
  ENTRENAMIENTO: 'Entrenamiento',
};

function defaultRoundsConfig(numRounds = 3) {
  const rounds = [];
  for (let i = 1; i <= numRounds; i++) {
    rounds.push({
      number: i,
      roundDurationSec: 90,
      restDurationSec: 60,
    });
  }
  return rounds;
}

export function getDefaultConfig() {
  return {
    ruleProfile: RULE_PROFILES.WT_ESTANDAR,
    mode: 'competicion', // 'competicion' | 'entrenamiento'

    match: {
      numRounds: 3,
      roundsNeededToWin: 2,
      rounds: defaultRoundsConfig(3),
      
      // La cantidad de jueces se fija para TODO el combate (1, 2 o 3)
      judgesCount: 3,
      
      // Regla: 15 puntos de diferencia terminan el round inmediatamente
      pointGapLimit: 15,
      
      // Regla: 5 amonestaciones (Gam-jeom) pierden el round automáticamente
      gamJeomLimit: 5,
      
      goldenPoint: {
        enabled: true,
        durationSec: 60,
      },
    },

    scoring: {
      petoNormal: 2,
      petoGiro: 4,
      cabezaNormal: 3,
      cabezaGiro: 5,
      puno: 1,
      gamJeomPenalty: 1,
    },

    judges: {
      votingWindowMs: 1500,
    },

    audio: {
      enabled: true,
      voiceEnabled: false,
      volume: 0.7,
    },

    display: {
      animationsEnabled: true,
      // Modos de pantalla: 'operator' (con botones) vs 'scoreboard_hdmi' (solo visual)
      isHDMIViewer: false,
    },

    gamepadMapping: defaultGamepadMapping(),
    keyboardMapping: defaultKeyboardMapping(),

    gamepadAssignment: {},

    competitors: {
      azul: { nombre: '', apellido: '', club: '', pais: '', numero: '' },
      rojo: { nombre: '', apellido: '', club: '', pais: '', numero: '' },
    },
  };
}

// Acciones emuladas por los jueces (gamepads o teclado)
export const JUDGE_ACTIONS = {
  PETO_AZUL: 'peto_azul',
  CABEZA_AZUL: 'cabeza_azul',
  PETO_GIRO_AZUL: 'peto_giro_azul',
  CABEZA_GIRO_AZUL: 'cabeza_giro_azul',
  PUNO_AZUL: 'puno_azul',
  
  PETO_ROJO: 'peto_rojo',
  CABEZA_ROJO: 'cabeza_rojo',
  PETO_GIRO_ROJO: 'peto_giro_rojo',
  CABEZA_GIRO_ROJO: 'cabeza_giro_rojo',
  PUNO_ROJO: 'puno_rojo',
};

// Acciones exclusivas del Operador
export const OPERATOR_ACTIONS = {
  // Suma manual directa de puntos (1, 2, 3, 4, 5)
  ADD_POINTS_AZUL_1: 'add_points_azul_1',
  ADD_POINTS_AZUL_2: 'add_points_azul_2',
  ADD_POINTS_AZUL_3: 'add_points_azul_3',
  ADD_POINTS_AZUL_4: 'add_points_azul_4',
  ADD_POINTS_AZUL_5: 'add_points_azul_5',

  ADD_POINTS_ROJO_1: 'add_points_rojo_1',
  ADD_POINTS_ROJO_2: 'add_points_rojo_2',
  ADD_POINTS_ROJO_3: 'add_points_rojo_3',
  ADD_POINTS_ROJO_4: 'add_points_rojo_4',
  ADD_POINTS_ROJO_5: 'add_points_rojo_5',

  // Amonestaciones y Controles generales
  GAMJEOM_AZUL: 'gamjeom_azul',
  GAMJEOM_ROJO: 'gamjeom_rojo',
  UNDO: 'undo',
  PAUSE: 'pause',
  RESUME: 'resume',
  START: 'start',
  FINISH_ROUND: 'finish_round',
  
  // Ajuste de desempate manual (Elección de ganador por decisión del árbitro/superioridad)
  SET_WINNER_DECISION_AZUL: 'set_winner_decision_azul',
  SET_WINNER_DECISION_ROJO: 'set_winner_decision_rojo',
};

function defaultGamepadMapping() {
  return {
    juez1: {
      0: JUDGE_ACTIONS.PETO_AZUL,
      1: JUDGE_ACTIONS.CABEZA_AZUL,
      2: JUDGE_ACTIONS.PETO_GIRO_AZUL,
      3: JUDGE_ACTIONS.CABEZA_GIRO_AZUL,
      4: JUDGE_ACTIONS.PETO_ROJO,
      5: JUDGE_ACTIONS.CABEZA_ROJO,
      6: JUDGE_ACTIONS.PETO_GIRO_ROJO,
      7: JUDGE_ACTIONS.CABEZA_GIRO_ROJO,
    },
    juez2: {
      0: JUDGE_ACTIONS.PETO_AZUL,
      1: JUDGE_ACTIONS.CABEZA_AZUL,
      2: JUDGE_ACTIONS.PETO_GIRO_AZUL,
      3: JUDGE_ACTIONS.CABEZA_GIRO_AZUL,
      4: JUDGE_ACTIONS.PETO_ROJO,
      5: JUDGE_ACTIONS.CABEZA_ROJO,
      6: JUDGE_ACTIONS.PETO_GIRO_ROJO,
      7: JUDGE_ACTIONS.CABEZA_GIRO_ROJO,
    },
    juez3: {
      0: JUDGE_ACTIONS.PETO_AZUL,
      1: JUDGE_ACTIONS.CABEZA_AZUL,
      2: JUDGE_ACTIONS.PETO_GIRO_AZUL,
      3: JUDGE_ACTIONS.CABEZA_GIRO_AZUL,
      4: JUDGE_ACTIONS.PETO_ROJO,
      5: JUDGE_ACTIONS.CABEZA_ROJO,
      6: JUDGE_ACTIONS.PETO_GIRO_ROJO,
      7: JUDGE_ACTIONS.CABEZA_GIRO_ROJO,
    },
    operador: {
      9: OPERATOR_ACTIONS.START,
      4: OPERATOR_ACTIONS.GAMJEOM_ROJO,
      5: OPERATOR_ACTIONS.GAMJEOM_AZUL,
      1: OPERATOR_ACTIONS.UNDO,
    },
  };
}

function defaultKeyboardMapping() {
  return {
    juez1: {
      KeyQ: JUDGE_ACTIONS.PETO_AZUL,
      KeyW: JUDGE_ACTIONS.CABEZA_AZUL,
      KeyE: JUDGE_ACTIONS.PETO_GIRO_AZUL,
      KeyR: JUDGE_ACTIONS.CABEZA_GIRO_AZUL,
      KeyT: JUDGE_ACTIONS.PUNO_AZUL,
      KeyA: JUDGE_ACTIONS.PETO_ROJO,
      KeyS: JUDGE_ACTIONS.CABEZA_ROJO,
      KeyD: JUDGE_ACTIONS.PETO_GIRO_ROJO,
      KeyF: JUDGE_ACTIONS.CABEZA_GIRO_ROJO,
      KeyG: JUDGE_ACTIONS.PUNO_ROJO,
    },
    juez2: {},
    juez3: {},
    operador: {
      Space: OPERATOR_ACTIONS.START,
      KeyP: OPERATOR_ACTIONS.PAUSE,
      KeyZ: OPERATOR_ACTIONS.UNDO,
      
      // Teclas 1-5 para sumar puntos manuales a AZUL
      Digit1: OPERATOR_ACTIONS.ADD_POINTS_AZUL_1,
      Digit2: OPERATOR_ACTIONS.ADD_POINTS_AZUL_2,
      Digit3: OPERATOR_ACTIONS.ADD_POINTS_AZUL_3,
      Digit4: OPERATOR_ACTIONS.ADD_POINTS_AZUL_4,
      Digit5: OPERATOR_ACTIONS.ADD_POINTS_AZUL_5,

      // Teclas F1-F5 (o Alt+1..5) para sumar puntos manuales a ROJO
      Numpad1: OPERATOR_ACTIONS.ADD_POINTS_ROJO_1,
      Numpad2: OPERATOR_ACTIONS.ADD_POINTS_ROJO_2,
      Numpad3: OPERATOR_ACTIONS.ADD_POINTS_ROJO_3,
      Numpad4: OPERATOR_ACTIONS.ADD_POINTS_ROJO_4,
      Numpad5: OPERATOR_ACTIONS.ADD_POINTS_ROJO_5,

      // Gam-jeoms
      KeyU: OPERATOR_ACTIONS.GAMJEOM_AZUL,
      KeyI: OPERATOR_ACTIONS.GAMJEOM_ROJO,
    },
  };
}

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultConfig();
    const parsed = JSON.parse(raw);
    const defaults = getDefaultConfig();

    // Deep merge seguro
    return {
      ...defaults,
      ...parsed,
      match: { ...defaults.match, ...(parsed.match || {}) },
      scoring: { ...defaults.scoring, ...(parsed.scoring || {}) },
      audio: { ...defaults.audio, ...(parsed.audio || {}) },
      display: { ...defaults.display, ...(parsed.display || {}) },
      competitors: { ...defaults.competitors, ...(parsed.competitors || {}) },
    };
  } catch (e) {
    console.error('Error al cargar la configuración, aplicando defaults:', e);
    return getDefaultConfig();
  }
}

export function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch (e) {
    console.error('No se pudo guardar la configuración:', e);
    return false;
  }
}

export function resetConfig() {
  localStorage.removeItem(STORAGE_KEY);
  return getDefaultConfig();
}