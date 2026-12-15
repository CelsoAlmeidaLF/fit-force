// @ts-nocheck
import { BODY_MAP } from '../catalogs/BodyMap.js';
/**
 * Prontidão por região do corpo inteiro: cada região recebe o PIOR status entre os músculos que a usam
 * (regra do app original). Domínio puro: não conhece DOM nem armazenamento.
 */
export class BodyReadinessModel {
    static RANKS = { bad: 3, warn: 2, ok: 1, new: 0 };
    /** @param {object[]} catalog MUSCLE_CATALOG  @param {object} statusMap id -> { key } */
    static regionStatus(catalog, statusMap) {
        const out = {};
        catalog.forEach(m => {
            const k = (statusMap[m.id] || { key: 'new' }).key;
            (m.reg || []).forEach(r => {
                if (!out[r] || this.RANKS[k] > this.RANKS[out[r]])
                    out[r] = k;
            });
        });
        return out;
    }
    /** Contagem de músculos por status */
    static counts(catalog, statusMap) {
        const c = { ok: 0, warn: 0, bad: 0, new: 0 };
        catalog.forEach(m => { c[(statusMap[m.id] || { key: 'new' }).key]++; });
        return c;
    }
    /** Vista (front/back) onde a região aparece; padrão front */
    static viewOfRegion(regionId) {
        return ['front', 'back'].find(v => BODY_MAP[v].m.some(r => r.id === regionId)) || 'front';
    }
    static regionName(regionId) {
        const r = BODY_MAP.front.m.concat(BODY_MAP.back.m).find(x => x.id === regionId);
        return r ? r.pt : '';
    }
}
