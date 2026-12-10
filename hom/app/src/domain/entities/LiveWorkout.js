// @ts-nocheck
import { ProgressionModel } from '../models/ProgressionModel.js';
export const REST_MIN_S = 15;
export const REST_MAX_S = 600;
export const SET_TYPES = ['S', 'W', 'D', 'F'];
export const SET_TYPE_META = {
    S: { code: 'S', label: 'Válida', working: true },
    W: { code: 'W', label: 'Aquecimento', working: false },
    D: { code: 'D', label: 'Drop-set', working: true },
    F: { code: 'F', label: 'Falha', working: true }
};
const normalizeSetType = t => (SET_TYPES.includes(t) ? t : 'S');
const toNum = v => parseFloat(String(v ?? '').replace(',', '.')) || 0;
/**
 * Treino em andamento (entre "Iniciar treino" e "Concluir"). Entidade de domínio pura:
 * não toca em DOM nem em storage. Valores de kg/reps ficam como o usuário digitou
 * (string ou número) até a conclusão, quando são normalizados.
 */
export class LiveWorkout {
    constructor({ startedAt = Date.now(), met = 3.5, exercises = [] } = {}) {
        this.startedAt = startedAt;
        this.met = met;
        this.exercises = exercises;
    }
    /**
     * Monta o treino a partir do plano do dia. O plano guarda `sets` como NÚMERO de séries;
     * aqui cada série vira { kg, reps, rir, done } pré-preenchida com a última carga usada.
     * ctx: { lookup(name)->Exercise|undefined, tipOf(muscleId)->string, ult, prog, restOf(name) }
     */
    static fromPlan(plan, ctx, startedAt = Date.now(), met = 3.5) {
        const exercises = (plan || []).map(p => LiveWorkout._buildExercise(p.n || p.name, Number(Array.isArray(p.sets) ? p.sets.length : p.sets) || 3, ctx));
        return new LiveWorkout({ startedAt, met, exercises });
    }
    static _buildExercise(name, setsCount, ctx) {
        const ex = ctx.lookup ? ctx.lookup(name) : undefined;
        const parsed = ex ? ex.parseDefaultSeries() : { setsCount: 3, reps: 10, unit: 'reps', isBodyweight: false };
        const noKg = !!parsed.isBodyweight;
        const U = (ctx.ult && ctx.ult[name]) || [];
        const up = ProgressionModel.suggestIncrement(U, parsed, ctx.prog);
        const lastKg = U.length ? Math.max(...U.map(s => Number(s.kg) || 0)) : 0;
        const sets = Array.from({ length: setsCount }, (_, j) => {
            const k = (U[j] && U[j].kg !== undefined ? U[j].kg : (U[U.length - 1] || {}).kg);
            let kg = '';
            if (!noKg && k !== undefined && k !== '' && Number(k) > 0)
                kg = +(Number(k) + up).toFixed(2);
            const reps = up ? parsed.reps : (U[j] && U[j].reps !== undefined ? U[j].reps : parsed.reps);
            return { kg, reps, rir: '', type: 'S', done: false };
        });
        return {
            exerciseId: ex ? ex.id : null,
            name,
            primaryMuscleId: ex ? ex.primaryMuscleId : null,
            secondaryMuscleIds: ex ? (ex.secondaryMuscleIds || []) : [],
            seriesRaw: ex ? ex.defaultSeriesRaw : '',
            unit: parsed.unit === 's' || parsed.unit === 'min' ? parsed.unit : 'reps',
            defaultReps: parsed.reps,
            noKg,
            rest: ctx.restOf ? ctx.restOf(name) : 90,
            up,
            lastMaxKg: lastKg,
            origName: name,
            tip: (ex && ex.tip) || (ctx.tipOf && ex ? ctx.tipOf(ex.primaryMuscleId) : '') || '',
            sets
        };
    }
    get totalSets() {
        return this.exercises.reduce((a, e) => a + e.sets.length, 0);
    }
    get doneSets() {
        return this.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
    }
    /** Primeira série ainda não feita, na ordem do treino. */
    nextPending() {
        for (let i = 0; i < this.exercises.length; i++) {
            const j = this.exercises[i].sets.findIndex(s => !s.done);
            if (j >= 0)
                return { exIdx: i, setIdx: j };
        }
        return null;
    }
    _set(exIdx, sIdx) {
        const e = this.exercises[exIdx];
        return e ? e.sets[sIdx] : undefined;
    }
    setValue(exIdx, sIdx, field, value) {
        const s = this._set(exIdx, sIdx);
        if (!s || !['kg', 'reps', 'rir'].includes(field))
            return false;
        s[field] = value;
        return true;
    }
    /** Define explicitamente o tipo da série ('S' | 'W' | 'D' | 'F'). */
    setType(exIdx, sIdx, type) {
        const s = this._set(exIdx, sIdx);
        if (!s || !SET_TYPES.includes(type))
            return null;
        s.type = type;
        return s.type;
    }
    /** Alterna ciclicamente o tipo da série: S -> W -> D -> F -> S. */
    cycleSetType(exIdx, sIdx) {
        const s = this._set(exIdx, sIdx);
        if (!s)
            return null;
        const cur = normalizeSetType(s.type);
        const next = SET_TYPES[(SET_TYPES.indexOf(cur) + 1) % SET_TYPES.length];
        s.type = next;
        return next;
    }
    /** Alterna "Feito". Devolve o novo estado da série (ou null se a série não existe). */
    toggleDone(exIdx, sIdx) {
        const s = this._set(exIdx, sIdx);
        if (!s)
            return null;
        s.done = !s.done;
        return s.done;
    }
    /** Desmarca todas as séries de um exercício marcado por engano. */
    uncheckExercise(exIdx) {
        const e = this.exercises[exIdx];
        if (!e)
            return false;
        let changed = false;
        e.sets.forEach(s => {
            if (s.done) {
                s.done = false;
                changed = true;
            }
        });
        return changed;
    }
    /** Remove uma série extra (mantém pelo menos 1 série no exercício). */
    removeSet(exIdx, sIdx) {
        const e = this.exercises[exIdx];
        if (!e || e.sets.length <= 1 || !e.sets[sIdx])
            return false;
        e.sets.splice(sIdx, 1);
        return true;
    }
    /** "+ Série": repete carga e repetições da última série. */
    addSet(exIdx) {
        const e = this.exercises[exIdx];
        if (!e)
            return false;
        const l = e.sets[e.sets.length - 1] || {};
        e.sets.push({ kg: l.kg || '', reps: l.reps || e.defaultReps || '', rir: '', type: 'S', done: false });
        return true;
    }
    adjustRest(exIdx, deltaSeconds) {
        const e = this.exercises[exIdx];
        if (!e)
            return null;
        e.rest = Math.max(REST_MIN_S, Math.min(REST_MAX_S, e.rest + deltaSeconds));
        return e.rest;
    }
    /**
     * Troca o exercício só neste treino, mantendo o número de séries e quais já estão feitas.
     * `replacement` já vem montado por _buildExercise (carga/reps da última vez do novo exercício).
     */
    swap(exIdx, replacement) {
        const e = this.exercises[exIdx];
        if (!e || !replacement)
            return false;
        const keepDone = e.sets.map(s => s.done);
        const sets = e.sets.map((_, j) => ({ ...(replacement.sets[j] || replacement.sets[replacement.sets.length - 1]), done: keepDone[j] }));
        this.exercises[exIdx] = { ...replacement, up: 0, origName: e.origName, sets };
        return true;
    }
    /** Só as séries marcadas como feitas viram histórico; exercício sem série feita sai. */
    completedExercises() {
        return this.exercises.map(e => ({
            n: e.name,
            m: e.primaryMuscleId,
            sec: e.secondaryMuscleIds || [],
            sets: e.sets.filter(s => s.done).map(s => {
                const o = { kg: Math.max(0, toNum(s.kg)), reps: Math.max(0, toNum(s.reps)) };
                if (String(s.rir ?? '').trim() !== '')
                    o.rir = Math.max(0, Math.min(10, parseInt(s.rir, 10) || 0));
                const st = normalizeSetType(s.type);
                if (st !== 'S')
                    o.type = st;
                return o;
            })
        })).filter(x => x.sets.length);
    }
}
