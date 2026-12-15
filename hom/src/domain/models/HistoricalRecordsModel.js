// @ts-nocheck
import { OneRepMaxModel } from './OneRepMaxModel.js';
/**
 * Derivados do histórico: últimas cargas por exercício (`ult`) e evolução/recordes (`hc`).
 *
 * Formato canônico de `hc` (o mesmo do backup do Fit Força v1.6):
 *   { [exercício]: [ { d: 'AAAA-MM-DD', kg, vol, e1, pr } ... ] }   (uma entrada por dia, em ordem)
 * O app atual gravava `hc` como objeto { kg, reps, e, d, t } por exercício; esse formato
 * antigo continua legível via `normalize`, que reconstrói a lista a partir do histórico.
 */
export class HistoricalRecordsModel {
    static isoDay(t) {
        const d = new Date(t);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().slice(0, 10);
    }
    static compute(log = []) {
        const hc = Object.create(null);
        const ult = Object.create(null);
        [...log].sort((a, b) => a.t - b.t).forEach(w => {
            const d = HistoricalRecordsModel.isoDay(w.t);
            (w.ex || []).forEach(x => {
                if (!x || !x.n || x.n === '__proto__' || x.n === 'constructor' || x.n === 'prototype')
                    return;
                const sets = Array.isArray(x.sets) ? x.sets : [];
                if (!sets.length)
                    return;
                ult[x.n] = sets.map(s => ({ kg: Math.max(0, Number(s.kg) || 0), reps: Math.max(0, Number(s.reps) || 0) }));
                const kgs = sets.map(s => Math.max(0, Number(s.kg) || 0));
                const maxKg = Math.max(...kgs);
                if (!(maxKg > 0))
                    return;
                const vol = sets.reduce((a, s) => a + Math.max(0, Number(s.kg) || 0) * Math.max(0, Number(s.reps) || 0), 0);
                const e1 = Math.max(...sets.map(s => OneRepMaxModel.estimate1RM(Math.max(0, Number(s.kg) || 0), Math.max(0, Number(s.reps) || 0))));
                const list = hc[x.n] = hc[x.n] || [];
                const day = list.find(h => h.d === d);
                if (day) {
                    day.kg = Math.max(day.kg, maxKg);
                    day.vol += vol;
                    day.e1 = Math.max(day.e1 || 0, e1);
                }
                else {
                    list.push({ d, kg: maxKg, vol, e1, pr: 0 });
                }
            });
        });
        for (const n in hc) {
            let mx = 0;
            hc[n].forEach((h, i) => {
                h.pr = i > 0 && h.kg > mx ? 1 : 0;
                mx = Math.max(mx, h.kg);
            });
        }
        return { hc: { ...hc }, ult: { ...ult } };
    }
    /** true se `hc` já está no formato canônico (lista por exercício). */
    static isCanonical(hc) {
        return !!hc && typeof hc === 'object' && Object.values(hc).every(v => Array.isArray(v));
    }
    /** Lê qualquer um dos dois formatos e devolve o canônico. */
    static normalize(hc, log = []) {
        if (HistoricalRecordsModel.isCanonical(hc))
            return hc;
        return HistoricalRecordsModel.compute(log).hc;
    }
    /**
     * Recordes de carga que um treino novo bate: compara a maior carga de cada exercício com o
     * melhor de TODOS os dias anteriores (o de hoje não conta contra si mesmo).
     * @returns {Array<[string, number, number]>} [nome, novaCarga, ganho]
     */
    static findNewRecords(exercises, hc, todayIso) {
        const prs = [];
        exercises.forEach(x => {
            const v = Math.max(...x.sets.map(s => Number(s.kg) || 0));
            if (!(v > 0))
                return;
            const old = (hc[x.n] || []).filter(h => h.d !== todayIso);
            const mx = old.length ? Math.max(...old.map(h => h.kg)) : 0;
            if (old.length && v > mx)
                prs.push([x.n, v, v - mx]);
        });
        return prs;
    }
}
