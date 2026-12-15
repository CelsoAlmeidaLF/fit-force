// @ts-nocheck
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
const norm = FormatUtils.normalizeText;
export const MAX_FICHA_NAME = 40;
const MIN_SETS = 1;
const MAX_SETS = 12;
function sanitizeItems(itens) {
    if (!Array.isArray(itens))
        return [];
    return itens
        .map(it => ({
        n: String((it && it.n) || '').trim(),
        sets: Math.max(MIN_SETS, Math.min(MAX_SETS, parseInt(it && it.sets, 10) || 3))
    }))
        .filter(it => !!it.n);
}
/**
 * Serviço de Aplicação: fichas (treinos salvos — CRUD completo + Uso hoje + Undo).
 * Formato no estado: state.fichas = [{ id, nome, itens:[{ n, sets }], sem, ini }].
 */
export class FichaService {
    constructor(storageAdapter) {
        this._storage = storageAdapter;
    }
    list() {
        return this._storage.loadState().fichas || [];
    }
    getById(id) {
        return this.list().find(f => f.id === id) || null;
    }
    /** Cria uma ficha diretamente (sem depender do plano de hoje). */
    create({ nome, itens }, now = Date.now()) {
        const state = this._storage.loadState();
        const name = String(nome || '').trim().slice(0, MAX_FICHA_NAME);
        if (!name)
            return { error: 'Dê um nome para a ficha.' };
        const cleanItems = sanitizeItems(itens);
        if (!cleanItems.length)
            return { error: 'Adicione pelo menos um exercício à ficha.' };
        state.fichas = state.fichas || [];
        if (state.fichas.some(f => norm(f.nome) === norm(name))) {
            return { error: 'Já existe uma ficha com esse nome.' };
        }
        const d = new Date(now);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        const ficha = {
            id: FormatUtils.generateUid(),
            nome: name,
            itens: cleanItems,
            sem: 6,
            ini: d.toISOString().slice(0, 10)
        };
        state.fichas.push(ficha);
        this._storage.saveState(state);
        return { ficha };
    }
    /** Edita nome, exercícios e séries de uma ficha existente. */
    update(id, { nome, itens }) {
        const state = this._storage.loadState();
        state.fichas = state.fichas || [];
        const idx = state.fichas.findIndex(f => f.id === id);
        if (idx < 0)
            return { error: 'Ficha não encontrada.' };
        const name = String(nome || '').trim().slice(0, MAX_FICHA_NAME);
        if (!name)
            return { error: 'Dê um nome para a ficha.' };
        const cleanItems = sanitizeItems(itens);
        if (!cleanItems.length)
            return { error: 'Adicione pelo menos um exercício à ficha.' };
        if (state.fichas.some(f => f.id !== id && norm(f.nome) === norm(name))) {
            return { error: 'Já existe outra ficha com esse nome.' };
        }
        const updated = {
            ...state.fichas[idx],
            nome: name,
            itens: cleanItems
        };
        state.fichas[idx] = updated;
        this._storage.saveState(state);
        return { ficha: updated };
    }
    /** Salva o plano de hoje como ficha. @returns {{error:string}|{ficha:object}} */
    saveFromPlan(nome, now = Date.now()) {
        const state = this._storage.loadState();
        const plan = state.plan || [];
        if (!plan.length)
            return { error: 'Adicione pelo menos um exercício.' };
        return this.create({ nome, itens: plan.map(p => ({ n: p.n, sets: p.sets })) }, now);
    }
    /** Carrega a ficha no plano de hoje. @returns {{error:string}|{ficha:object, previous:object[]}} */
    useToday(id) {
        const state = this._storage.loadState();
        const ficha = (state.fichas || []).find(f => f.id === id);
        if (!ficha || !ficha.itens.length)
            return { error: 'Ficha sem exercícios' };
        const previous = state.plan || [];
        state.plan = ficha.itens.map(i => ({ id: FormatUtils.generateUid(), n: i.n, sets: i.sets }));
        this._storage.saveState(state);
        return { ficha, previous };
    }
    restorePlan(previous) {
        const state = this._storage.loadState();
        state.plan = previous;
        this._storage.saveState(state);
    }
    remove(id) {
        const state = this._storage.loadState();
        const index = (state.fichas || []).findIndex(f => f.id === id);
        if (index < 0)
            return null;
        const [ficha] = state.fichas.splice(index, 1);
        this._storage.saveState(state);
        return { ficha, index };
    }
    restore(ficha, index) {
        const state = this._storage.loadState();
        state.fichas = state.fichas || [];
        if (state.fichas.some(f => f.id === ficha.id))
            return false;
        state.fichas.splice(Math.min(index, state.fichas.length), 0, ficha);
        this._storage.saveState(state);
        return true;
    }
}
