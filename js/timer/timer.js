// js/timer/timer.js
// -----------------------------------------------------------------------
// Temporizador de precisión razonable basado en Date.now() + setInterval.
// No se usa un simple contador de "segundos - 1" en cada tick porque los
// intervalos de JS no son exactos; en su lugar se recalcula el tiempo
// restante contra un timestamp objetivo, evitando "drift" acumulado.
// -----------------------------------------------------------------------

export class CountdownTimer {
  /**
   * @param {object} opts
   * @param {(secondsLeft:number)=>void} opts.onTick
   * @param {()=>void} opts.onComplete
   */
  constructor({ onTick, onComplete } = {}) {
    this.onTick = onTick || (() => {});
    this.onComplete = onComplete || (() => {});
    this._intervalId = null;
    this._targetTimestamp = null; // cuándo debe llegar a 0
    this._remainingMs = 0; // usado mientras está pausado
    this._running = false;
    this._totalMs = 0;
  }

  /** Inicia (o reinicia) el conteo con una duración en segundos */
  start(durationSec) {
    this._totalMs = durationSec * 1000;
    this._remainingMs = this._totalMs;
    this._resume();
  }

  pause() {
    if (!this._running) return;
    this._remainingMs = Math.max(0, this._targetTimestamp - Date.now());
    this._running = false;
    this._clearInterval();
  }

  resume() {
    if (this._running) return;
    this._resume();
  }

  _resume() {
    this._targetTimestamp = Date.now() + this._remainingMs;
    this._running = true;
    this._clearInterval();
    this._intervalId = setInterval(() => this._tick(), 100);
    this._tick(); // actualización inmediata
  }

  reset(durationSec) {
    this._clearInterval();
    this._running = false;
    this._totalMs = durationSec * 1000;
    this._remainingMs = this._totalMs;
    this.onTick(Math.ceil(this._remainingMs / 1000));
  }

  stop() {
    this._clearInterval();
    this._running = false;
  }

  /** Ajusta el tiempo restante en segundos (puede ser negativo) */
  adjust(deltaSec) {
    const deltaMs = deltaSec * 1000;
    if (this._running) {
      this._targetTimestamp += deltaMs;
      this._remainingMs = Math.max(0, this._targetTimestamp - Date.now());
    } else {
      this._remainingMs = Math.max(0, this._remainingMs + deltaMs);
    }
    this.onTick(Math.ceil(this._remainingMs / 1000));
  }

  /** Establece manualmente el tiempo restante en segundos */
  setTime(seconds) {
    this._remainingMs = Math.max(0, seconds * 1000);
    if (this._running) {
      this._targetTimestamp = Date.now() + this._remainingMs;
    }
    this.onTick(Math.ceil(this._remainingMs / 1000));
  }

  getSecondsLeft() {
    const ms = this._running ? Math.max(0, this._targetTimestamp - Date.now()) : this._remainingMs;
    return Math.ceil(ms / 1000);
  }

  isRunning() {
    return this._running;
  }

  _tick() {
    const remaining = this._targetTimestamp - Date.now();
    if (remaining <= 0) {
      this._remainingMs = 0;
      this.onTick(0);
      this._clearInterval();
      this._running = false;
      this.onComplete();
      return;
    }
    this.onTick(Math.ceil(remaining / 1000));
  }

  _clearInterval() {
    if (this._intervalId) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }
}

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60).toString().padStart(2, '0');
  const ss = (s % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}
