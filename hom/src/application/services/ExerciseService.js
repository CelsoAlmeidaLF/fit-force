// @ts-nocheck
import { Exercise } from '../../domain/entities/Exercise.js';
import { EXERCISE_CATALOG } from '../../domain/catalogs/ExerciseCatalog.js';
import { MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
const norm = FormatUtils.normalizeText;
/**
 * Serviço de Aplicação: Gerenciamento do Catálogo e Customização de Exercícios (CRUD Completo + Undo)
 */
export class ExerciseService {
    constructor(storageAdapter) {
        this._storage = storageAdapter;
    }
    getAllExercises() {
        const state = this._storage.loadState();
        const overrides = state.exO || {};
        const deletedIds = state.exDel || [];
        const customList = state.exC || [];
        const baseList = EXERCISE_CATALOG.map((e, i) => {
            const id = 'x' + i;
            const o = overrides[id];
            return new Exercise({
                id,
                ...e,
                ...(o || {}),
                ed: !!o
            });
        }).filter(e => !deletedIds.includes(e.id));
        const customEntities = customList.map(e => new Exercise({
            ...e,
            meu: 1
        }));
        return [...baseList, ...customEntities];
    }
    getExercisesMap() {
        const map = {};
        this.getAllExercises().forEach(ex => {
            map[ex.name] = ex;
        });
        return map;
    }
    getExerciseByName(name) {
        return this.getAllExercises().find(e => e.name === name);
    }
    getExerciseById(id) {
        return this.getAllExercises().find(e => e.id === id);
    }
    getExercisesForMuscle(muscleId) {
        return this.getAllExercises().filter(e => e.primaryMuscleId === muscleId || (e.secondaryMuscleIds || []).includes(muscleId));
    }
    /**
     * Valida e salva (cria ou atualiza) um exercício com checagem de duplicata.
     * @param {string|null} id null para criar novo, ou id existente para editar
     * @param {{nome:string, g?:string, m?:string|null, sec?:string[], sr?:string, dica?:string, pad?:string}} data
     * @returns {{error:string}|{exercise:Exercise, created:boolean}}
     */
    saveExercise(id, data) {
        const nome = String((data && data.nome) || '').trim();
        if (!nome)
            return { error: 'Informe o nome do exercício.' };
        if (nome.length > 80)
            return { error: 'O nome deve ter no máximo 80 caracteres.' };
        const all = this.getAllExercises();
        const duplicate = all.find(e => norm(e.name) === norm(nome) && e.id !== id);
        if (duplicate)
            return { error: 'Já existe um exercício com esse nome.' };
        const m = data.m || null;
        const muscle = m ? MUSCLE_BY_ID[m] : null;
        const g = String(data.g || (muscle ? (muscle.g || muscle.r) : 'Cardio / aquecimento')).trim() || 'Cardio / aquecimento';
        const sec = Array.isArray(data.sec)
            ? [...new Set(data.sec.filter(s => s && s !== m && !!MUSCLE_BY_ID[s]))]
            : [];
        const sr = String(data.sr || '3 × 10').trim() || '3 × 10';
        const dica = String(data.dica || '').trim().slice(0, 240);
        const pad = String(data.pad || '').trim();
        if (!id) {
            const exercise = this.addCustomExercise({ nome, g, m, sec, sr, dica, pad });
            return { exercise, created: true };
        }
        const existing = this.getExerciseById(id);
        if (!existing)
            return { error: 'Exercício não encontrado.' };
        const oldName = existing.name;
        const exercise = this.updateExercise(id, { nome, g, m, sec, sr, dica, pad });
        // Se renomeou o exercício, propaga o novo nome no plano atual e nas fichas salvas
        if (oldName !== nome) {
            this._propagateRename(oldName, nome);
        }
        return { exercise, created: false };
    }
    _propagateRename(oldName, newName) {
        const state = this._storage.loadState();
        let changed = false;
        if (Array.isArray(state.plan)) {
            state.plan.forEach(p => {
                if (p && p.n === oldName) {
                    p.n = newName;
                    changed = true;
                }
            });
        }
        if (Array.isArray(state.fichas)) {
            state.fichas.forEach(f => {
                (f.itens || []).forEach(it => {
                    if (it && it.n === oldName) {
                        it.n = newName;
                        changed = true;
                    }
                });
            });
        }
        if (state.restEx && oldName in state.restEx) {
            state.restEx[newName] = state.restEx[oldName];
            delete state.restEx[oldName];
            changed = true;
        }
        if (state.noteEx && oldName in state.noteEx) {
            state.noteEx[newName] = state.noteEx[oldName];
            delete state.noteEx[oldName];
            changed = true;
        }
        if (Array.isArray(state.log)) {
            state.log.forEach(w => {
                (w.ex || []).forEach(e => {
                    if (e && e.n === oldName) {
                        e.n = newName;
                        changed = true;
                    }
                });
            });
        }
        if (state.hc && oldName in state.hc) {
            state.hc[newName] = [...(state.hc[newName] || []), ...(Array.isArray(state.hc[oldName]) ? state.hc[oldName] : [])];
            delete state.hc[oldName];
            changed = true;
        }
        if (state.ult && oldName in state.ult) {
            state.ult[newName] = state.ult[oldName];
            delete state.ult[oldName];
            changed = true;
        }
        if (changed)
            this._storage.saveState(state);
    }
    addCustomExercise(data) {
        const state = this._storage.loadState();
        state.exC = state.exC || [];
        const id = 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const newEx = {
            id,
            nome: data.nome.trim(),
            g: data.g,
            m: data.m,
            sec: data.sec || [],
            pad: data.pad || '',
            sr: data.sr || '3 × 10',
            dica: data.dica || '',
            meu: 1
        };
        state.exC.push(newEx);
        this._storage.saveState(state);
        return new Exercise(newEx);
    }
    updateExercise(id, data) {
        const state = this._storage.loadState();
        const isCustom = id.startsWith('c_');
        if (isCustom) {
            state.exC = (state.exC || []).map(e => (e.id === id ? { ...e, ...data } : e));
        }
        else {
            state.exO = state.exO || {};
            state.exO[id] = { ...(state.exO[id] || {}), ...data };
        }
        this._storage.saveState(state);
        return this.getExerciseById(id);
    }
    /** Remove um exercício e devolve snapshot para Desfazer (Undo). */
    removeWithSnapshot(id) {
        const state = this._storage.loadState();
        const target = this.getExerciseById(id);
        if (!target)
            return null;
        if (id.startsWith('c_')) {
            const list = state.exC || [];
            const index = list.findIndex(e => e.id === id);
            if (index < 0)
                return null;
            const [raw] = list.splice(index, 1);
            state.exC = list;
            this._storage.saveState(state);
            return { kind: 'custom', id, raw, index, name: target.name };
        }
        state.exDel = state.exDel || [];
        if (!state.exDel.includes(id))
            state.exDel.push(id);
        this._storage.saveState(state);
        return { kind: 'base', id, name: target.name };
    }
    /** Restaura exercício excluído a partir do snapshot devolvido por removeWithSnapshot. */
    restoreSnapshot(snapshot) {
        if (!snapshot)
            return false;
        const state = this._storage.loadState();
        if (snapshot.kind === 'custom' && snapshot.raw) {
            state.exC = state.exC || [];
            if (!state.exC.some(e => e.id === snapshot.id)) {
                state.exC.splice(Math.min(snapshot.index ?? state.exC.length, state.exC.length), 0, snapshot.raw);
                this._storage.saveState(state);
            }
            return true;
        }
        if (snapshot.kind === 'base') {
            state.exDel = (state.exDel || []).filter(x => x !== snapshot.id);
            this._storage.saveState(state);
            return true;
        }
        return false;
    }
    restoreAllDeleted() {
        const state = this._storage.loadState();
        const count = Array.isArray(state.exDel) ? state.exDel.length : 0;
        if (count === 0)
            return 0;
        state.exDel = [];
        this._storage.saveState(state);
        return count;
    }
    deleteExercise(id) {
        const state = this._storage.loadState();
        if (id.startsWith('c_')) {
            state.exC = (state.exC || []).filter(e => e.id !== id);
        }
        else {
            state.exDel = state.exDel || [];
            if (!state.exDel.includes(id)) {
                state.exDel.push(id);
            }
        }
        this._storage.saveState(state);
    }
}
