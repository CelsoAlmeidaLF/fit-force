import { FormatUtils } from '../../domain/utils/FormatUtils.js';

const norm = FormatUtils.normalizeText;
export const MAX_FICHA_NAME = 40;

/**
 * Serviço de Aplicação: fichas (treinos salvos). Formato no estado, igual ao app original:
 * state.fichas = [{ id, nome, itens:[{ n, sets }], sem, ini }].
 */
export class FichaService {
  constructor(storageAdapter) {
    this._storage = storageAdapter;
  }

  list() {
    return this._storage.loadState().fichas || [];
  }

  /** Salva o plano de hoje como ficha. @returns {{error:string}|{ficha:object}} */
  saveFromPlan(nome, now = Date.now()) {
    const state = this._storage.loadState();
    const name = String(nome || '').trim().slice(0, MAX_FICHA_NAME);
    if (!name) return { error: 'Dê um nome para a ficha.' };
    const plan = state.plan || [];
    if (!plan.length) return { error: 'Adicione pelo menos um exercício.' };
    state.fichas = state.fichas || [];
    if (state.fichas.some(f => norm(f.nome) === norm(name))) return { error: 'Já existe uma ficha com esse nome.' };
    const d = new Date(now);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    const ficha = { id: FormatUtils.generateUid(), nome: name, itens: plan.map(p => ({ n: p.n, sets: p.sets })), sem: 6, ini: d.toISOString().slice(0, 10) };
    state.fichas.push(ficha);
    this._storage.saveState(state);
    return { ficha };
  }

  /** Carrega a ficha no plano de hoje. @returns {{error:string}|{ficha:object, previous:object[]}} */
  useToday(id) {
    const state = this._storage.loadState();
    const ficha = (state.fichas || []).find(f => f.id === id);
    if (!ficha || !ficha.itens.length) return { error: 'Ficha sem exercícios' };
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
    if (index < 0) return null;
    const [ficha] = state.fichas.splice(index, 1);
    this._storage.saveState(state);
    return { ficha, index };
  }

  restore(ficha, index) {
    const state = this._storage.loadState();
    state.fichas = state.fichas || [];
    if (state.fichas.some(f => f.id === ficha.id)) return false;
    state.fichas.splice(Math.min(index, state.fichas.length), 0, ficha);
    this._storage.saveState(state);
    return true;
  }
}
