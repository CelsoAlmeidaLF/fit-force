const DAY = 86400000;

/**
 * Resumo da aba Semana (7 dias): calorias, tempo, treinos, séries por grupo de região e equilíbrio
 * empurrar × puxar. Domínio puro; espelha o painel do app original.
 */
export class WeeklySummaryModel {
  static REFERENCE_BAND = { from: 10, to: 20 };

  static last7(log = [], now = Date.now()) {
    return log.filter(w => w.t >= now - 7 * DAY);
  }

  static totals(log, now = Date.now()) {
    const L = this.last7(log, now);
    const kcal = L.reduce((a, w) => a + (w.kcal || 0), 0);
    const min = L.reduce((a, w) => a + (w.min || 0), 0);
    return { kcal, min, count: L.length, timeText: `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` };
  }

  /** Exercícios com mais gasto estimado: [{name, kcal}] (top N) a partir do rateio por treino */
  static topExercises(log, kcalPerExercise, now = Date.now(), n = 5) {
    const acc = {};
    this.last7(log, now).forEach(w => {
      const K = kcalPerExercise(w);
      (w.ex || []).forEach((x, i) => { acc[x.n] = (acc[x.n] || 0) + (K[i] || 0); });
    });
    return Object.entries(acc).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, kcal]) => ({ name, kcal }));
  }

  /**
   * Séries por categoria (as 6 do app) e empurrar/puxar pelo grupo do músculo.
   * @param {[string,string][]} categories [id, rótulo] sem o "all"
   */
  static setsByCategory(log, musclesById, categories, pushGroups, pullGroups, now = Date.now()) {
    const sets = Object.fromEntries(categories.map(c => [c[0], 0]));
    let push = 0;
    let pull = 0;
    this.last7(log, now).forEach(w => (w.ex || []).forEach(e => {
      const m = musclesById[e.m];
      if (!m) return;
      const n = (e.sets || []).length;
      if (m.c in sets) sets[m.c] += n;
      if (pushGroups.includes(m.g)) push += n;
      if (pullGroups.includes(m.g)) pull += n;
    }));
    const max = Math.max(24, ...Object.values(sets));
    return { sets, push, pull, max };
  }

  static balanceHint(push, pull) {
    const t = push + pull;
    if (!t) return '';
    if (Math.abs(push - pull) / t < 0.2) return 'Equilibrado. Bom para a saúde dos ombros.';
    return push > pull
      ? 'Mais empurrar que puxar: inclua remadas, puxadas e face pull para proteger os ombros.'
      : 'Mais puxar que empurrar: inclua supinos e desenvolvimentos.';
  }

  /** Músculos sem estímulo há 14 dias, agrupados por categoria */
  static neglectedByCategory(log, muscles, categories, now = Date.now()) {
    const last = {};
    log.forEach(w => (w.ex || []).forEach(e => {
      if (e.m) last[e.m] = Math.max(last[e.m] || 0, w.t);
      (e.sec || []).forEach(s => { if (s) last[s] = Math.max(last[s] || 0, w.t); });
    }));
    const E = muscles.filter(m => !last[m.id] || last[m.id] < now - 14 * DAY);
    return categories.map(([id, label]) => ({ label, list: E.filter(m => m.c === id) })).filter(x => x.list.length);
  }
}
