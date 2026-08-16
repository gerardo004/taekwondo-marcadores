// js/judges/judgeVoting.js
// -----------------------------------------------------------------------
// Lógica de votación de jueces (secciones 5, 7, 33 y 34).
//
// Regla:
//  - 1 juez activo  -> 1 voto necesario  (mayoría = 1/1)
//  - 2 jueces activos -> 2 votos necesarios (mayoría = 2/2, deben coincidir)
//  - 3 jueces activos -> 2 votos necesarios (mayoría = 2/3)
//
// Los jueces "votan" una acción (color + tipo de golpe). Cuando dentro de
// una ventana de tiempo configurable se junta el número de votos
// coincidentes (mismo color Y mismo tipo de golpe) requerido, el punto se
// confirma UNA sola vez (no se suma un punto por cada juez).
// -----------------------------------------------------------------------

function requiredVotes(activeJudgesCount) {
  if (activeJudgesCount <= 1) return 1;
  if (activeJudgesCount === 2) return 2; // deben coincidir los 2
  return 2; // 3 jueces -> mayoría de 2
}

export class JudgeVotingSession {
  /**
   * @param {object} opts
   * @param {number} opts.activeJudgesCount - jueces activos en el round actual
   * @param {number} opts.windowMs - ventana de tiempo para agrupar votos
   * @param {(result:object)=>void} opts.onConfirmed - punto confirmado
   * @param {(pending:object)=>void} opts.onRejected - ventana cerrada sin mayoría
   * @param {(pending:object)=>void} opts.onPendingUpdate - se actualiza el estado de una votación en curso (para UI)
   */
  constructor({ activeJudgesCount, windowMs, onConfirmed, onRejected, onPendingUpdate }) {
    this.activeJudgesCount = activeJudgesCount;
    this.windowMs = windowMs || 1500;
    this.onConfirmed = onConfirmed || (() => {});
    this.onRejected = onRejected || (() => {});
    this.onPendingUpdate = onPendingUpdate || (() => {});
    // Cada "grupo pendiente" se identifica por color+tipo de golpe.
    // groupKey -> { votes: Set(judgeId), action, timeoutId, judgeVotes: Map(judgeId->action) }
    this._groups = new Map();
  }

  setActiveJudgesCount(n) {
    this.activeJudgesCount = n;
  }

  /**
   * Registra el voto de un juez.
   * @param {string} judgeId - 'juez1' | 'juez2' | 'juez3'
   * @param {string} action - acción JUDGE_ACTIONS.*
   * @param {object} meta - { color, tipo } de scoring.getActionMeta(action)
   */
  registerVote(judgeId, action, meta) {
    const groupKey = `${meta.color}:${meta.tipo}`;
    let group = this._groups.get(groupKey);
    if (!group) {
      group = {
        groupKey,
        action,
        meta,
        judgeVotes: new Map(),
        createdAt: Date.now(),
      };
      this._groups.set(groupKey, group);
      group.timeoutId = setTimeout(() => this._closeGroup(groupKey), this.windowMs);
    }
    group.judgeVotes.set(judgeId, action);

    this.onPendingUpdate({
      groupKey,
      meta,
      votes: Array.from(group.judgeVotes.keys()),
      required: requiredVotes(this.activeJudgesCount),
      activeJudgesCount: this.activeJudgesCount,
    });

    // Resolución anticipada si ya se alcanzó la mayoría necesaria
    const required = requiredVotes(this.activeJudgesCount);
    if (group.judgeVotes.size >= required) {
      this._confirmGroup(groupKey);
    }
  }

  _confirmGroup(groupKey) {
    const group = this._groups.get(groupKey);
    if (!group) return;
    clearTimeout(group.timeoutId);
    this._groups.delete(groupKey);
    this.onConfirmed({
      action: group.action,
      meta: group.meta,
      judges: Array.from(group.judgeVotes.keys()),
      requiredVotes: requiredVotes(this.activeJudgesCount),
      activeJudgesCount: this.activeJudgesCount,
    });
  }

  _closeGroup(groupKey) {
    const group = this._groups.get(groupKey);
    if (!group) return;
    this._groups.delete(groupKey);
    const required = requiredVotes(this.activeJudgesCount);
    if (group.judgeVotes.size >= required) {
      // Caso límite: se cerró justo cuando se cumplía (no debería pasar
      // porque se resuelve antes), se confirma por seguridad.
      this.onConfirmed({
        action: group.action,
        meta: group.meta,
        judges: Array.from(group.judgeVotes.keys()),
        requiredVotes: required,
        activeJudgesCount: this.activeJudgesCount,
      });
    } else {
      this.onRejected({
        groupKey,
        meta: group.meta,
        votes: Array.from(group.judgeVotes.keys()),
        required,
        activeJudgesCount: this.activeJudgesCount,
      });
    }
  }

  /** Cancela toda votación en curso (ej. al pausar el combate) */
  clearAll() {
    for (const group of this._groups.values()) {
      clearTimeout(group.timeoutId);
    }
    this._groups.clear();
  }
}

export { requiredVotes };
