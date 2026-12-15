// @ts-nocheck
const DAY = 86400000;
/**
 * Resumo da aba Semana (7 dias): calorias, tempo, treinos, séries por grupo de região e equilíbrio
 * empurrar × puxar. Domínio puro; espelha o painel do app original.
 */
export class WeeklySummaryModel {
    static REFERENCE_BAND = { from: 10, to: 20 };
    /** Séries válidas de trabalho: exclui aquecimento ('W'), mantém S/D/F e legado sem type. */
    static isWorkingSet(s) {
        return !(s && s.type === 'W');
    }
    static countWorkingSets(sets = []) {
        return (sets || []).filter(s => this.isWorkingSet(s)).length;
    }
    /** Classifica o volume semanal de séries válidas contra a faixa de referência (10–20). */
    static volumeBand(setsCount, band = this.REFERENCE_BAND) {
        const n = Number(setsCount) || 0;
        if (n <= 0)
            return 'none';
        if (n < band.from)
            return 'low';
        if (n <= band.to)
            return 'ideal';
        return 'high';
    }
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
            if (!m)
                return;
            const n = this.countWorkingSets(e.sets);
            if (m.c in sets)
                sets[m.c] += n;
            if (pushGroups.includes(m.g))
                push += n;
            if (pullGroups.includes(m.g))
                pull += n;
        }));
        const max = Math.max(24, ...Object.values(sets));
        return { sets, push, pull, max };
    }
    static balanceHint(push, pull) {
        const t = push + pull;
        if (!t)
            return '';
        if (Math.abs(push - pull) / t < 0.2)
            return 'Equilibrado. Bom para a saúde dos ombros.';
        return push > pull
            ? 'Mais empurrar que puxar: inclua remadas, puxadas e face pull para proteger os ombros.'
            : 'Mais puxar que empurrar: inclua supinos e desenvolvimentos.';
    }
    /**
     * Volume semanal (7 dias) de séries válidas por músculo individual.
     * Músculo principal conta 1,0 série; secundário conta 0,5 série (mesma regra fisiológica da prontidão).
     */
    static setsByMuscle(log = [], muscles = [], now = Date.now(), band = this.REFERENCE_BAND) {
        const acc = {};
        muscles.forEach(m => { acc[m.id] = 0; });
        this.last7(log, now).forEach(w => (w.ex || []).forEach(e => {
            const n = this.countWorkingSets(e.sets);
            if (!n)
                return;
            if (e.m)
                acc[e.m] = (acc[e.m] || 0) + n;
            (e.sec || []).forEach(secId => {
                if (secId)
                    acc[secId] = (acc[secId] || 0) + n * 0.5;
            });
        }));
        const out = {};
        Object.keys(acc).forEach(id => {
            const sets = Math.round(acc[id] * 10) / 10;
            out[id] = { sets, band: this.volumeBand(sets, band) };
        });
        return out;
    }
    /** Agrega o volume semanal por região do mapa anatômico (maior volume entre os músculos da região). */
    static setsByRegion(muscles = [], muscleVolumeMap = {}, band = this.REFERENCE_BAND) {
        const regMax = {};
        muscles.forEach(m => {
            const v = (muscleVolumeMap[m.id] && muscleVolumeMap[m.id].sets) || 0;
            (m.reg || []).forEach(r => {
                if (regMax[r] === undefined || v > regMax[r])
                    regMax[r] = v;
            });
        });
        const out = {};
        Object.entries(regMax).forEach(([r, sets]) => {
            out[r] = { sets, band: this.volumeBand(sets, band) };
        });
        return out;
    }
    /** Totais de músculos por faixa de volume semanal (ideal, abaixo, alto, sem estímulo). */
    static volumeCounts(muscles = [], muscleVolumeMap = {}) {
        const c = { ideal: 0, low: 0, high: 0, none: 0 };
        muscles.forEach(m => {
            const b = (muscleVolumeMap[m.id] && muscleVolumeMap[m.id].band) || 'none';
            if (b in c)
                c[b]++;
        });
        return c;
    }
    /** Músculos sem estímulo há 14 dias, agrupados por categoria */
    static neglectedByCategory(log, muscles, categories, now = Date.now()) {
        const last = {};
        log.forEach(w => (w.ex || []).forEach(e => {
            if (e.m)
                last[e.m] = Math.max(last[e.m] || 0, w.t);
            (e.sec || []).forEach(s => { if (s)
                last[s] = Math.max(last[s] || 0, w.t); });
        }));
        const E = muscles.filter(m => !last[m.id] || last[m.id] < now - 14 * DAY);
        return categories.map(([id, label]) => ({ label, list: E.filter(m => m.c === id) })).filter(x => x.list.length);
    }
}
