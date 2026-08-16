// js/history/history.js
// -----------------------------------------------------------------------
// Registra cada acción del combate y permite deshacer (CTRL+Z / botón).
// Cada entrada guarda un "delta" con la información necesaria para
// revertir su efecto exacto sobre el estado del marcador.
// -----------------------------------------------------------------------

let _idCounter = 1;

export class MatchHistory {
  constructor() {
    this.entries = []; // orden cronológico ascendente
  }

  /**
   * @param {object} entry
   * @param {string} entry.judge - 'juez1'|'juez2'|'juez3'|'Operador'
   * @param {string} entry.competitor - 'azul'|'rojo'|null
   * @param {string} entry.actionLabel - texto legible ("Peto", "Gam-jeom", ...)
   * @param {number} entry.pointsDelta - puntos aplicados (+n) al competidor indicado
   * @param {object} entry.revert - función pura de reversión { type, payload }
   * @param {number} entry.round - número de round en que ocurrió
   */
  push(entry) {
    const record = {
      id: _idCounter++,
      timestamp: Date.now(),
      ...entry,
    };
    this.entries.push(record);
    return record;
  }

  /** Devuelve y remueve la última entrada (para deshacer) */
  popLast() {
    return this.entries.pop() || null;
  }

  getAll() {
    return [...this.entries].reverse(); // más reciente primero para UI
  }

  filter({ judge, competitor, round, actionType } = {}) {
    return this.getAll().filter((e) => {
      if (judge && e.judge !== judge) return false;
      if (competitor && e.competitor !== competitor) return false;
      if (round && e.round !== round) return false;
      if (actionType && e.actionType !== actionType) return false;
      return true;
    });
  }

  clear() {
    this.entries = [];
  }

  toCSV() {
    const header = ['Timestamp', 'Hora', 'Round', 'Juez', 'Competidor', 'Acción', 'Puntos'];
    const rows = this.getAll().map((e) => [
      e.timestamp,
      new Date(e.timestamp).toLocaleTimeString(),
      e.round ?? '',
      e.judge ?? '',
      e.competitor ?? '',
      e.actionLabel ?? '',
      e.pointsDelta ?? 0,
    ]);
    return [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  }
}

function csvEscape(value) {
  const s = String(value ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
