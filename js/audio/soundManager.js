// js/audio/soundManager.js
// -----------------------------------------------------------------------
// Genera todos los sonidos con la Web Audio API (osciladores), una API
// real y estándar del navegador. Esto evita depender de archivos de
// audio externos que no se pueden "inventar" ni incluir de forma fiable.
// Si se prefieren sonidos grabados, basta con reemplazar `_beep`/`_seq`
// por reproducción de <audio> apuntando a archivos propios.
//
// NOTA: por políticas de autoplay de los navegadores, el AudioContext
// debe crearse/reanudarse tras una interacción del usuario (ya se hace
// así, al iniciar la app u operar un control).
// -----------------------------------------------------------------------

export class SoundManager {
  constructor({ enabled = true, volume = 0.7 } = {}) {
    this.enabled = enabled;
    this.volume = volume;
    this._ctx = null;
  }

  _ensureContext() {
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this._ctx = new AudioCtx();
    }
    if (this._ctx.state === 'suspended') {
      this._ctx.resume();
    }
    return this._ctx;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
  }

  _beep({ freq = 880, duration = 0.15, type = 'sine', when = 0, gain = 1 }) {
    if (!this.enabled) return;
    const ctx = this._ensureContext();
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const startTime = ctx.currentTime + when;
    gainNode.gain.setValueAtTime(0, startTime);
    gainNode.gain.linearRampToValueAtTime(this.volume * gain, startTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gainNode).connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _seq(notes) {
    notes.forEach((n) => this._beep(n));
  }

  roundStart() {
    this._seq([
      { freq: 660, duration: 0.12, when: 0 },
      { freq: 990, duration: 0.18, when: 0.14 },
    ]);
  }

  roundEnd() {
    // Sonido largo tipo "buzzer"
    this._beep({ freq: 220, duration: 0.6, type: 'sawtooth' });
  }

  restEnd() {
    this._seq([
      { freq: 550, duration: 0.15, when: 0 },
      { freq: 550, duration: 0.15, when: 0.2 },
    ]);
  }

  point() {
    this._beep({ freq: 1200, duration: 0.08, type: 'square', gain: 0.6 });
  }

  gamJeom() {
    this._seq([
      { freq: 300, duration: 0.15, type: 'square' },
      { freq: 250, duration: 0.2, when: 0.16, type: 'square' },
    ]);
  }

  goldenPoint() {
    this._seq([
      { freq: 700, duration: 0.12 },
      { freq: 900, duration: 0.12, when: 0.13 },
      { freq: 1100, duration: 0.2, when: 0.26 },
    ]);
  }

  victory() {
    this._seq([
      { freq: 523, duration: 0.15 },
      { freq: 659, duration: 0.15, when: 0.16 },
      { freq: 784, duration: 0.3, when: 0.32 },
    ]);
  }

  error() {
    this._beep({ freq: 150, duration: 0.25, type: 'sawtooth', gain: 0.8 });
  }
}
