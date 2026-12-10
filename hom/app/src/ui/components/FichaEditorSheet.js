// @ts-nocheck
import { MAX_FICHA_NAME } from '../../application/services/FichaService.js';
import { MAX_SETS } from '../../application/services/PlanService.js';
import { MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { ExercisePicker } from './ExercisePicker.js';
import { Icons } from './Icons.js';
/**
 * BottomSheet Completo para Cadastrar, Editar e Excluir Fichas de Exercícios (Fit Força)
 */
export class FichaEditorSheet {
    constructor({ fichaService, exerciseService, sheet, toast, onChange }) {
        this._fichas = fichaService;
        this._exercises = exerciseService;
        this._sheet = sheet;
        this._toast = toast;
        this._onChange = onChange;
    }
    /**
     * @param {string|null} fichaId id da ficha para editar, ou null para criar nova ficha
     */
    open(fichaId = null) {
        const existing = fichaId ? this._fichas.getById(fichaId) : null;
        const isNew = !existing;
        let items = existing ? existing.itens.map(i => ({ n: i.n, sets: Number(i.sets) || 3 })) : [];
        this._sheet.open(`
      <h3 id="shT" style="margin-top:0">${isNew ? 'Nova ficha de treino' : 'Editar ficha'}</h3>
      <form class="form" id="frmFichaEditor" novalidate>
        <div class="f">
          <label for="ficEdNome">Nome da ficha</label>
          <input id="ficEdNome" type="text" maxlength="${MAX_FICHA_NAME}" placeholder="Ex.: Treino A · Peito e Tríceps" value="${escapeHtml(existing ? existing.nome : '')}" autocomplete="off" required>
        </div>

        <div id="ficEdPicker"></div>

        <div class="sec-h" style="margin:6px 0 2px">
          <b>Exercícios da ficha (<span id="ficEdCount">0</span>)</b>
        </div>
        <div class="glass list" id="ficEdList"></div>

        <div class="err" id="ficEdErr" role="alert"></div>

        <div style="display:flex;gap:10px;margin-top:8px">
          <button type="submit" class="btn pri flex1">${isNew ? 'Criar ficha' : 'Salvar ficha'}</button>
          ${!isNew ? `<button type="button" class="btn dng auto" id="ficEdDel" aria-label="Excluir ficha" style="width:50px;padding:0;display:inline-grid;place-items:center">${Icons.get('trash-2', 18)}</button>` : ''}
        </div>
      </form>
    `);
        const listEl = document.querySelector('#ficEdList');
        const countEl = document.querySelector('#ficEdCount');
        const errEl = document.querySelector('#ficEdErr');
        const pickerEl = document.querySelector('#ficEdPicker');
        const muscleNameOf = id => (MUSCLE_BY_ID[id] || {}).n || '';
        const renderItems = () => {
            if (countEl)
                countEl.textContent = String(items.length);
            if (!listEl)
                return;
            if (!items.length) {
                listEl.innerHTML = '<div class="empty" style="padding:14px">Busque e adicione exercícios acima para montar esta ficha.</div>';
                return;
            }
            listEl.innerHTML = items
                .map((it, idx) => {
                const ex = this._exercises.getExerciseByName(it.n);
                const sub = ex ? muscleNameOf(ex.primaryMuscleId) || ex.group || '' : '';
                return `
            <div class="exrow" data-fi="${idx}">
              <div class="t">
                <b>${escapeHtml(it.n)}</b>
                ${sub ? `<small>${escapeHtml(sub)}</small>` : ''}
              </div>
              <div class="ord-btns">
                <button type="button" class="ib-xs" data-fa="up" data-fi="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Subir exercício">${Icons.get('chevron-up', 16)}</button>
                <button type="button" class="ib-xs" data-fa="down" data-fi="${idx}" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Descer exercício">${Icons.get('chevron-down', 16)}</button>
              </div>
              <div class="stp2">
                <button type="button" data-fa="dec" data-fi="${idx}" aria-label="Menos uma série">${Icons.minus(18)}</button>
                <b class="num">${it.sets}×</b>
                <button type="button" data-fa="inc" data-fi="${idx}" aria-label="Mais uma série">${Icons.plus(18)}</button>
              </div>
              <button type="button" class="del" data-fa="rm" data-fi="${idx}" aria-label="Remover ${escapeHtml(it.n)}">${Icons.close(18)}</button>
            </div>`;
            })
                .join('');
        };
        ExercisePicker.mount(pickerEl, {
            getExercises: () => this._exercises.getAllExercises(),
            muscleNameOf,
            label: 'Adicionar exercício à ficha',
            placeholder: 'Buscar exercício para incluir…',
            onPick: name => {
                if (items.some(i => i.n === name)) {
                    this._toast.show('Este exercício já está na ficha.');
                    return;
                }
                const ex = this._exercises.getExerciseByName(name);
                const defaultSets = ex ? ex.parseDefaultSeries().setsCount : 3;
                items.push({ n: name, sets: defaultSets });
                if (errEl)
                    errEl.textContent = '';
                renderItems();
            }
        });
        if (listEl) {
            listEl.addEventListener('click', e => {
                const btn = e.target.closest('button[data-fa]');
                if (!btn)
                    return;
                const idx = Number(btn.dataset.fi);
                const act = btn.dataset.fa;
                if (act === 'inc')
                    items[idx].sets = Math.min(MAX_SETS, items[idx].sets + 1);
                else if (act === 'dec')
                    items[idx].sets = Math.max(1, items[idx].sets - 1);
                else if (act === 'rm')
                    items.splice(idx, 1);
                else if (act === 'up' && idx > 0)
                    [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
                else if (act === 'down' && idx < items.length - 1)
                    [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
                renderItems();
            });
        }
        const frm = document.querySelector('#frmFichaEditor');
        if (frm) {
            frm.onsubmit = e => {
                e.preventDefault();
                const nome = (document.querySelector('#ficEdNome')?.value || '').trim();
                const res = isNew
                    ? this._fichas.create({ nome, itens: items })
                    : this._fichas.update(existing.id, { nome, itens: items });
                if (res.error) {
                    if (errEl)
                        errEl.textContent = res.error;
                    return;
                }
                this._sheet.close();
                this._toast.show(isNew ? `Ficha "${res.ficha.nome}" criada.` : `Ficha "${res.ficha.nome}" atualizada.`);
                if (this._onChange)
                    this._onChange(res.ficha);
            };
        }
        const btnDel = document.querySelector('#ficEdDel');
        if (btnDel && existing) {
            btnDel.onclick = () => {
                const removed = this._fichas.remove(existing.id);
                this._sheet.close();
                if (this._onChange)
                    this._onChange();
                if (removed) {
                    this._toast.show(`Ficha "${removed.ficha.nome}" excluída.`, () => {
                        this._fichas.restore(removed.ficha, removed.index);
                        if (this._onChange)
                            this._onChange();
                    });
                }
            };
        }
        renderItems();
        const nomeInp = document.querySelector('#ficEdNome');
        if (nomeInp && isNew)
            nomeInp.focus();
    }
}
