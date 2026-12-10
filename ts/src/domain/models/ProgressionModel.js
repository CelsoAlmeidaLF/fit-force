// @ts-nocheck
/**
 * Progressão automática de carga (regra do Fit Força v1.6):
 * se no último treino TODAS as séries chegaram nas repetições-alvo e havia carga registrada,
 * sugere somar `inc` kg. Exercícios por tempo (s/min) e sem carga nunca progridem.
 */
export class ProgressionModel {
    /**
     * @param {Array<{kg:number|string,reps:number|string}>} lastSets séries do último treino do exercício
     * @param {{reps:number, noKg?:boolean, isBodyweight?:boolean}} parsed séries/reps padrão do exercício
     * @param {{on?:boolean, inc?:number}} prog configuração
     * @returns {number} incremento em kg (0 = sem progressão)
     */
    static suggestIncrement(lastSets, parsed, prog) {
        const U = Array.isArray(lastSets) ? lastSets : [];
        const noKg = !!(parsed && (parsed.noKg || parsed.isBodyweight));
        if (!prog || !prog.on || noKg || !U.length)
            return 0;
        const lastMax = Math.max(...U.map(s => Number(s.kg) || 0));
        const target = Number(parsed.reps) || 0;
        if (!(lastMax > 0) || !(target > 0))
            return 0;
        return U.every(s => Number(s.reps) >= target) ? (Number(prog.inc) || 0) : 0;
    }
}
