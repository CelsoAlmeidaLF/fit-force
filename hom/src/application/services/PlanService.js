// @ts-nocheck
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { REST_MIN_S, REST_MAX_S } from '../../domain/entities/LiveWorkout.js';
export const MAX_SETS = 10;
export const MAX_NOTE_LENGTH = 240;
/**
 * Serviço de Aplicação: plano do treino de hoje (exercícios, séries, descanso e orientação).
 * Descanso e orientação são por EXERCÍCIO (state.restEx / state.noteEx) e valem para os próximos treinos.
 */
export class PlanService {
    constructor(storageAdapter, exerciseService) {
        this._storage = storageAdapter;
        this._exerciseService = exerciseService;
    }
    getPlan() {
        return this._storage.loadState().plan || [];
    }
    restOf(name, state = this._storage.loadState()) {
        return (state.restEx && state.restEx[name]) || state.rest || 90;
    }
    noteOf(name, state = this._storage.loadState()) {
        return (state.noteEx && state.noteEx[name]) || '';
    }
    /** @returns {{added:boolean, reason?:string}} */
    addExercise(name) {
        const ex = this._exerciseService.getExerciseByName(name);
        if (!ex)
            return { added: false, reason: 'not-found' };
        const state = this._storage.loadState();
        state.plan = state.plan || [];
        if (state.plan.some(p => p.n === name))
            return { added: false, reason: 'duplicate' };
        state.plan.push({ id: FormatUtils.generateUid(), n: name, sets: ex.parseDefaultSeries().setsCount });
        this._storage.saveState(state);
        return { added: true };
    }
    /** Remove um exercício do plano pelo nome (permite desmarcar). */
    removeByName(name) {
        const state = this._storage.loadState();
        const index = (state.plan || []).findIndex(p => p.n === name);
        if (index < 0)
            return null;
        const [item] = state.plan.splice(index, 1);
        this._storage.saveState(state);
        return { item, index };
    }
    /** Alterna inclusão do exercício no plano de hoje (marca se não estiver; desmarca se já estiver). */
    toggleExercise(name) {
        const removed = this.removeByName(name);
        if (removed)
            return { added: false, removed: true, item: removed.item, index: removed.index };
        return { ...this.addExercise(name), removed: false };
    }
    changeSets(index, delta) {
        const state = this._storage.loadState();
        const p = (state.plan || [])[index];
        if (!p)
            return null;
        p.sets = Math.max(1, Math.min(MAX_SETS, (Number(p.sets) || 3) + delta));
        this._storage.saveState(state);
        return p.sets;
    }
    removeAt(index) {
        const state = this._storage.loadState();
        if (!state.plan || !state.plan[index])
            return null;
        const [item] = state.plan.splice(index, 1);
        this._storage.saveState(state);
        return { item, index };
    }
    restoreAt(item, index) {
        const state = this._storage.loadState();
        state.plan = state.plan || [];
        if (state.plan.some(p => p.n === item.n))
            return false;
        state.plan.splice(Math.min(index, state.plan.length), 0, item);
        this._storage.saveState(state);
        return true;
    }
    clear() {
        const state = this._storage.loadState();
        state.plan = [];
        this._storage.saveState(state);
    }
    /**
     * Grava séries, descanso e orientação do exercício do plano.
     * rest === null ou igual ao padrão remove o ajuste; note vazio remove a orientação.
     */
    updateItem(index, { sets, rest, note }) {
        const state = this._storage.loadState();
        const p = (state.plan || [])[index];
        if (!p)
            return false;
        if (sets !== undefined)
            p.sets = Math.max(1, Math.min(MAX_SETS, Number(sets) || p.sets));
        state.restEx = state.restEx || {};
        state.noteEx = state.noteEx || {};
        if (rest !== undefined) {
            const r = rest === null ? (state.rest || 90) : Math.max(REST_MIN_S, Math.min(REST_MAX_S, Number(rest) || (state.rest || 90)));
            if (r === (state.rest || 90))
                delete state.restEx[p.n];
            else
                state.restEx[p.n] = r;
        }
        if (note !== undefined) {
            const t = String(note || '').trim().slice(0, MAX_NOTE_LENGTH);
            if (t)
                state.noteEx[p.n] = t;
            else
                delete state.noteEx[p.n];
        }
        this._storage.saveState(state);
        return true;
    }
    totals() {
        const plan = this.getPlan();
        return { exercises: plan.length, sets: plan.reduce((a, p) => a + (Number(p.sets) || 0), 0) };
    }
}
