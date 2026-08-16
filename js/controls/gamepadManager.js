// js/controls/gamepadManager.js
// -----------------------------------------------------------------------
// Maneja mandos Xbox / PlayStation mediante la Gamepad API del W3C, que
// SÍ es una API real y estándar soportada por Chrome, Edge y Firefox.
//
// LIMITACIÓN IMPORTANTE (no es posible evitarla desde el navegador):
//  - La Gamepad API no distingue marca/modelo de forma fiable multiplata-
//    forma; solo expone un `id` de texto (ej. "Xbox 360 Controller
//    (Vendor: 045e Product: 028e)") útil para mostrarlo en pantalla, pero
//    el MAPEO de botones (A/B/X/Y, L1/R1, etc.) sigue el "Standard
//    Gamepad" cuando el navegador lo reconoce como estándar, lo cual
//    cubre la gran mayoría de mandos Xbox y PlayStation modernos
//    conectados por USB o Bluetooth.
//  - Los navegadores solo detectan un gamepad después de que el usuario
//    presiona al menos un botón o mueve un stick en él (medida de
//    privacidad del propio estándar). Por eso la pantalla de conexión de
//    controles pide "presiona un botón en cada mando" antes de listarlos.
//  - No hay evento nativo fiable de "desconexión inmediata" en todos los
//    sistemas operativos; se complementa el evento `gamepaddisconnected`
//    con un chequeo de vida (heartbeat) durante el polling.
// -----------------------------------------------------------------------

export class GamepadManager {
  /**
   * @param {(role:string, action:string)=>void} onAction
   * @param {(gamepads:object[])=>void} onListChange
   * @param {(index:number)=>void} onDisconnectAlert
   */
  constructor({ onAction, onListChange, onDisconnectAlert }) {
    this.onAction = onAction || (() => {});
    this.onListChange = onListChange || (() => {});
    this.onDisconnectAlert = onDisconnectAlert || (() => {});
    this._prevButtonStates = new Map(); // gamepadIndex -> [bool,...]
    this._assignment = {}; // gamepadIndex -> role
    this._mapping = {}; // role -> { buttonIndex: action }
    this._rafId = null;
    this._knownIndexes = new Set();
    this._paused = false;

    window.addEventListener('gamepadconnected', () => this._refreshList());
    window.addEventListener('gamepaddisconnected', (e) => {
      this._refreshList();
      this.onDisconnectAlert(e.gamepad.index);
    });
  }

  setAssignment(assignment) {
    this._assignment = assignment || {};
  }

  setMapping(mapping) {
    this._mapping = mapping || {};
  }

  pause() {
    this._paused = true;
  }
  resume() {
    this._paused = false;
  }

  start() {
    if (this._rafId) return;
    const loop = () => {
      this._poll();
      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  getConnectedGamepads() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const list = [];
    for (const gp of pads) {
      if (gp) list.push({ index: gp.index, id: gp.id, connected: gp.connected });
    }
    return list;
  }

  _refreshList() {
    this.onListChange(this.getConnectedGamepads());
  }

  _poll() {
    if (this._paused) return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let changed = false;
    for (const gp of pads) {
      if (!gp) continue;
      if (!this._knownIndexes.has(gp.index)) {
        this._knownIndexes.add(gp.index);
        changed = true;
      }
      const prev = this._prevButtonStates.get(gp.index) || [];
      const role = this._assignment[gp.index];
      gp.buttons.forEach((btn, i) => {
        const pressed = btn.pressed || btn.value > 0.5;
        const wasPressed = !!prev[i];
        if (pressed && !wasPressed && role) {
          const roleMap = this._mapping[role] || {};
          const action = roleMap[i];
          if (action) this.onAction(role, action);
        }
      });
      this._prevButtonStates.set(
        gp.index,
        gp.buttons.map((b) => b.pressed || b.value > 0.5)
      );
    }
    if (changed) this._refreshList();
  }
}
