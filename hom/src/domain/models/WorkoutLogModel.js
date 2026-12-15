// @ts-nocheck
const num = v => parseFloat(String(v ?? '').replace(',', '.')) || 0;
export const MAX_DURATION_MIN = 600;
export const FUTURE_TOLERANCE_MS = 60000;
/**
 * Validação e normalização do formulário "Registrar / Corrigir treino" (histórico).
 * Domínio puro: recebe os valores digitados e devolve ou o erro (texto para o usuário)
 * ou o treino pronto para gravar.
 */
export class WorkoutLogModel {
    /** Volume do treino em kg (soma de carga × repetições de todas as séries). */
    static volumeOf(w) {
        return (w.ex || []).reduce((a, x) => a + (x.sets || []).reduce((b, s) => b + (Number(s.kg) || 0) * (Number(s.reps) || 0), 0), 0);
    }
    /**
     * @param {{t:number, minutes:string|number, met:number, ex:Array}} form
     * @param {{now:number, kcalOf:(min:number, met:number)=>number}} ctx
     * @returns {{error:string}|{entry:{t:number, ex:Array, min:number, met:number, kcal:number}}}
     */
    static normalize(form, ctx) {
        const t = Number(form.t);
        if (!t || Number.isNaN(t))
            return { error: 'Informe a data e a hora.' };
        if (t > ctx.now + FUTURE_TOLERANCE_MS)
            return { error: 'A data não pode estar no futuro.' };
        const ex = (form.ex || []).map(x => ({
            n: x.n,
            m: x.m || null,
            sec: x.sec || [],
            sets: (x.sets || []).map(s => {
                const o = { kg: Math.max(0, num(s.kg)), reps: Math.max(0, num(s.reps)) };
                if (String(s.rir ?? '').trim() !== '')
                    o.rir = Math.max(0, Math.min(10, parseInt(s.rir, 10) || 0));
                return o;
            }).filter(s => s.reps > 0 || s.kg > 0)
        })).filter(x => x.sets.length);
        if (!ex.length)
            return { error: 'Adicione pelo menos um exercício com uma série preenchida.' };
        const raw = String(form.minutes ?? '').trim();
        const mi = parseInt(raw, 10);
        if (raw && !(mi > 0 && mi <= MAX_DURATION_MIN))
            return { error: 'Duração inválida (1 a 600 minutos).' };
        const met = Number(form.met) || 3.5;
        const timing = mi > 0 ? { min: mi, met, kcal: ctx.kcalOf(mi, met) } : { min: 0, met: 0, kcal: 0 };
        return { entry: { t, ex, ...timing } };
    }
}
