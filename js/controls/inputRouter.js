// js/controls/inputRouter.js
// -----------------------------------------------------------------------
// Traduce eventos crudos (role, action) provenientes de GamepadManager o
// KeyboardManager hacia llamadas concretas del MatchController.
// -----------------------------------------------------------------------

import { JUDGE_ACTIONS, OPERATOR_ACTIONS } from '../config/config.js';

export class InputRouter {
  constructor({ controller, onTestModeEvent }) {
    this.controller = controller;
    this.testMode = false;
    this.onTestModeEvent = onTestModeEvent || (() => {});
  }

  setTestMode(enabled) {
    this.testMode = enabled;
  }

  /** Punto de entrada único usado por GamepadManager y KeyboardManager */
  handle(role, action) {
    if (this.testMode) {
      this.onTestModeEvent(role, action);
      return;
    }

    if (Object.values(JUDGE_ACTIONS).includes(action)) {
      this.controller.handleJudgeAction(role, action);
      return;
    }

    switch (action) {
      case OPERATOR_ACTIONS.START:
        this.controller.startRound();
        break;
      case OPERATOR_ACTIONS.PAUSE:
        this.controller.pause();
        break;
      case OPERATOR_ACTIONS.RESUME:
        this.controller.resume();
        break;
      case OPERATOR_ACTIONS.UNDO:
        this.controller.undo();
        break;
      case OPERATOR_ACTIONS.GAMJEOM_AZUL:
        this.controller.addGamJeom('azul');
        break;
      case OPERATOR_ACTIONS.GAMJEOM_ROJO:
        this.controller.addGamJeom('rojo');
        break;

      // Puntos directos para AZUL (+1 a +5)
      case OPERATOR_ACTIONS.ADD_POINTS_AZUL_1:
        this.controller.addDirectPoints('azul', 1);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_AZUL_2:
        this.controller.addDirectPoints('azul', 2);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_AZUL_3:
        this.controller.addDirectPoints('azul', 3);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_AZUL_4:
        this.controller.addDirectPoints('azul', 4);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_AZUL_5:
        this.controller.addDirectPoints('azul', 5);
        break;

      // Puntos directos para ROJO (+1 a +5)
      case OPERATOR_ACTIONS.ADD_POINTS_ROJO_1:
        this.controller.addDirectPoints('rojo', 1);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_ROJO_2:
        this.controller.addDirectPoints('rojo', 2);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_ROJO_3:
        this.controller.addDirectPoints('rojo', 3);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_ROJO_4:
        this.controller.addDirectPoints('rojo', 4);
        break;
      case OPERATOR_ACTIONS.ADD_POINTS_ROJO_5:
        this.controller.addDirectPoints('rojo', 5);
        break;

      // Desempate por decisión / superioridad
      case OPERATOR_ACTIONS.SET_WINNER_DECISION_AZUL:
        this.controller.resolveTieWinner('azul');
        break;
      case OPERATOR_ACTIONS.SET_WINNER_DECISION_ROJO:
        this.controller.resolveTieWinner('rojo');
        break;

      case OPERATOR_ACTIONS.TIME_PLUS5:
        this.controller.adjustTime(5);
        break;
      case OPERATOR_ACTIONS.TIME_MINUS5:
        this.controller.adjustTime(-5);
        break;
      case OPERATOR_ACTIONS.FINISH_ROUND:
        this.controller.finishRoundManually();
        break;
      default:
        break;
    }
  }
}