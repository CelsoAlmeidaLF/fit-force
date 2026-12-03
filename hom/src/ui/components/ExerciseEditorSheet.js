import { MUSCLE_CATALOG, MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES } from '../../domain/catalogs/ExerciseCatalog.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { Icons } from './Icons.js';

const EXTRA_GROUPS = ['Cardio / aquecimento', 'Outro'];

/**
 * BottomSheet para Cadastrar, Editar e Excluir Exercícios no Fit Força
 */
export class ExerciseEditorSheet {
  constructor({ exerciseService, sheet, toast, onChange }) {
    this._exercises = exerciseService;
    this._sheet = sheet;
    this._toast = toast;
    this._onChange = onChange;
  }

  /**
   * @param {string|null} id id do exercício para editar, ou null para cadastrar novo
   * @param {{presetName?:string, onSaved?:(ex:object)=>void}} opts
   */
  open(id = null, { presetName = '', onSaved = null } = {}) {
    const existing = id ? this._exercises.getExerciseById(id) : null;
    const isNew = !existing;

    const currentName = existing ? existing.name : presetName;
    const currentMuscleId = existing ? existing.primaryMuscleId || '' : 'peitoral-maior';
    const currentGroup = existing ? existing.group : (MUSCLE_BY_ID[currentMuscleId] || {}).r || 'Peitoral, Ombros e Pescoço';
    const currentSec = new Set(existing ? existing.secondaryMuscleIds || [] : []);
    const currentSr = existing ? existing.defaultSeriesRaw || '3 × 10' : '3 × 10';
    const currentTip = existing ? existing.tip || '' : '';

    // Agrupa os 41 músculos por categoria para facilitar a escolha
    const groupedMuscles = MUSCLE_CATEGORIES.slice(1).map(([catKey, catLabel]) => ({
      catKey,
      catLabel,
      items: MUSCLE_CATALOG.filter(m => m.r === catKey).sort((a, b) => a.n.localeCompare(b.n, 'pt'))
    }));

    const groupOptions = [...MUSCLE_CATEGORIES.slice(1).map(([k]) => k), ...EXTRA_GROUPS];

    this._sheet.open(`
      <h3 id="shT" style="margin-top:0">${isNew ? 'Cadastrar exercício' : 'Editar exercício'}</h3>
      <form class="form" id="frmExEditor" novalidate>
        <div class="f">
          <label for="exEdNome">Nome do exercício</label>
          <input id="exEdNome" type="text" maxlength="80" placeholder="Ex.: Supino inclinado com halteres" value="${escapeHtml(currentName)}" autocomplete="off" required>
        </div>

        <div class="f">
          <label for="exEdMuscle">Músculo principal</label>
          <select id="exEdMuscle">
            <option value=""${!currentMuscleId ? ' selected' : ''}>Cardio / aquecimento (sem músculo único)</option>
            ${groupedMuscles
              .map(
                grp => `<optgroup label="${escapeHtml(grp.catLabel)}">
                  ${grp.items
                    .map(m => `<option value="${escapeHtml(m.id)}"${m.id === currentMuscleId ? ' selected' : ''}>${escapeHtml(m.n)}</option>`)
                    .join('')}
                </optgroup>`
              )
              .join('')}
          </select>
        </div>

        <div class="two">
          <div class="f">
            <label for="exEdGroup">Grupo</label>
            <select id="exEdGroup">
              ${groupOptions.map(g => `<option value="${escapeHtml(g)}"${g === currentGroup ? ' selected' : ''}>${escapeHtml(g)}</option>`).join('')}
            </select>
          </div>
          <div class="f">
            <label for="exEdSr">Séries padrão</label>
            <input id="exEdSr" type="text" maxlength="20" placeholder="3 × 10" value="${escapeHtml(currentSr)}">
          </div>
        </div>

        <details class="glass acc" style="margin:2px 0">
          <summary style="padding:10px 12px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:600">
            <span>Músculos secundários (opcional · <span id="exSecCount">${currentSec.size}</span>)</span>
            ${Icons.get('chevron-down', 18)}
          </summary>
          <div id="exSecGrid" style="padding:8px 12px 12px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:6px;max-height:170px;overflow-y:auto">
            ${MUSCLE_CATALOG.slice()
              .sort((a, b) => a.n.localeCompare(b.n, 'pt'))
              .map(m => {
                const checked = currentSec.has(m.id);
                return `<label class="sec-chip${checked ? ' on' : ''}">
                  <input type="checkbox" value="${escapeHtml(m.id)}"${checked ? ' checked' : ''} hidden>
                  <span>${escapeHtml(m.n)}</span>
                </label>`;
              })
              .join('')}
          </div>
        </details>

        <div class="f">
          <label for="exEdTip">Dica de execução (opcional)</label>
          <textarea class="nt" id="exEdTip" maxlength="240" placeholder="Ex.: Escápulas retraídas, controle a descida em 2 segundos.">${escapeHtml(currentTip)}</textarea>
        </div>

        <div class="err" id="exEdErr" role="alert"></div>

        <div style="display:flex;gap:10px;margin-top:6px">
          <button type="submit" class="btn pri flex1">${isNew ? 'Cadastrar exercício' : 'Salvar alterações'}</button>
          ${!isNew ? `<button type="button" class="btn dng auto" id="exEdDel" aria-label="Excluir exercício" style="width:50px;padding:0;display:inline-grid;place-items:center">${Icons.get('trash-2', 18)}</button>` : ''}
        </div>
      </form>
    `);

    const selMuscle = document.querySelector('#exEdMuscle');
    const selGroup = document.querySelector('#exEdGroup');
    if (selMuscle && selGroup) {
      selMuscle.onchange = () => {
        const m = MUSCLE_BY_ID[selMuscle.value];
        selGroup.value = m ? m.r : 'Cardio / aquecimento';
      };
    }

    const secGrid = document.querySelector('#exSecGrid');
    const secCount = document.querySelector('#exSecCount');
    if (secGrid) {
      secGrid.addEventListener('change', e => {
        const inp = e.target;
        if (!inp || inp.type !== 'checkbox') return;
        const lbl = inp.closest('.sec-chip');
        if (lbl) lbl.classList.toggle('on', inp.checked);
        if (secCount) secCount.textContent = String(secGrid.querySelectorAll('input:checked').length);
      });
    }

    const frm = document.querySelector('#frmExEditor');
    if (frm) {
      frm.onsubmit = e => {
        e.preventDefault();
        const errEl = document.querySelector('#exEdErr');
        const nome = (document.querySelector('#exEdNome')?.value || '').trim();
        const m = selMuscle ? selMuscle.value || null : null;
        const g = selGroup ? selGroup.value : 'Cardio / aquecimento';
        const sr = (document.querySelector('#exEdSr')?.value || '').trim() || '3 × 10';
        const dica = (document.querySelector('#exEdTip')?.value || '').trim();
        const sec = secGrid ? [...secGrid.querySelectorAll('input:checked')].map(i => i.value) : [];

        const res = this._exercises.saveExercise(isNew ? null : existing.id, { nome, m, g, sr, dica, sec });
        if (res.error) {
          if (errEl) errEl.textContent = res.error;
          return;
        }
        this._sheet.close();
        this._toast.show(res.created ? `Exercício "${res.exercise.name}" cadastrado.` : `Exercício "${res.exercise.name}" atualizado.`);
        if (this._onChange) this._onChange(res.exercise);
        if (typeof onSaved === 'function') onSaved(res.exercise);
      };
    }

    const btnDel = document.querySelector('#exEdDel');
    if (btnDel && existing) {
      btnDel.onclick = () => {
        const snap = this._exercises.removeWithSnapshot(existing.id);
        this._sheet.close();
        if (this._onChange) this._onChange();
        if (snap) {
          this._toast.show(`Exercício "${snap.name}" excluído.`, () => {
            this._exercises.restoreSnapshot(snap);
            if (this._onChange) this._onChange();
            this._toast.show('Exercício restaurado.');
          });
        }
      };
    }

    const nameInp = document.querySelector('#exEdNome');
    if (nameInp && isNew) nameInp.focus();
  }
}
