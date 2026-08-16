// js/controls/keyboardManager.js
// -----------------------------------------------------------------------
// Control por teclado (siempre disponible como respaldo de los mandos).
// Usa KeyboardEvent.code (posición física de la tecla, independiente del
// layout de idioma) en lugar de `key`, para que el remapeo sea estable.
// -----------------------------------------------------------------------

export class KeyboardManager {
  /**
   * @param {(role:string, action:string)=>void} onAction
   */
  constructor({ onAction }) {
    this.onAction = onAction || (() => {});
    this._mapping = {}; // role -> { code: action }
    this._paused = false;
    this._pressed = new Set(); // evita auto-repeat disparando la acción muchas veces
    this._handler = (e) => this._handleKeydown(e);
    this._upHandler = (e) => this._pressed.delete(e.code);
    window.addEventListener('keydown', this._handler);
    window.addEventListener('keyup', this._upHandler);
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

  destroy() {
    window.removeEventListener('keydown', this._handler);
    window.removeEventListener('keyup', this._upHandler);
  }

  _handleKeydown(e) {
    if (this._paused) return;
    // Ignorar si el foco está en un campo de texto (para no interferir
    // con la escritura de nombres en la pantalla de configuración).
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (this._pressed.has(e.code)) return; // auto-repeat
    this._pressed.add(e.code);

    // CTRL+Z global para deshacer
    if (e.ctrlKey && e.code === 'KeyZ') {
      e.preventDefault();
      this.onAction('operador', 'undo');
      return;
    }

    for (const role of Object.keys(this._mapping)) {
      const action = this._mapping[role][e.code];
      if (action) {
        e.preventDefault();
        this.onAction(role, action);
      }
    }
  }
}