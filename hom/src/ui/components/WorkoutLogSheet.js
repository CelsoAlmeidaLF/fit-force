// @ts-nocheck
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { ExercisePicker } from './ExercisePicker.js';
import { Icons } from './Icons.js';
const esc = FormatUtils.escapeHtml;
const nf = (n, d = 0) => FormatUtils.formatNumber(n, d);
/** yyyy-MM-ddTHH:mm no fuso local, formato do <input type="datetime-local">. */
const toLocalInput = t => {
    const x = new Date(t);
    x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
    return x.toISOString().slice(0, 16);
};
const MET_OPTIONS = [['3.5', 'Leve 3,5'], ['5', 'Moderado 5,0'], ['6', 'Vigoroso 6,0']];
/**
 * Folha "Registrar treino" / "Corrigir treino" do Histórico. UI fina: monta o formulário,
 * guarda o que foi digitado e entrega ao WorkoutService (que valida e grava).
 */
export class WorkoutLogSheet {
    constructor({ workoutService, exerciseService, storage, sheet, toast, onChange }) {
        this._svc = workoutService;
        this._exerciseService = exerciseService;
        this._storage = storage;
        this._sheet = sheet;
        this._toast = toast;
        this._onChange = onChange;
    }
    open(id = null) {
        const state = this._storage.loadState();
        const orig = id ? (state.log || []).find(w => w.id === id) : null;
        if (id && !orig)
            return;
        const L = orig
            ? JSON.parse(JSON.stringify(orig))
            : { t: Date.now() - 3600e3, ex: [] };
        L.ex.forEach(x => x.sets.forEach(s => { s.kg = s.kg || ''; s.reps = s.reps || ''; }));
        let met = String(L.met || state.met || 3.5);
        const kcalByEx = orig ? this._svc.kcalPerExercise(orig, state) : [];
        this._sheet.open(`
      <h3 id="shT" style="margin-top:0">${orig ? 'Corrigir treino' : 'Registrar treino'}</h3>
      <div class="form">
        <div class="frow">
          <div class="f" style="flex:1.6"><label for="lgD">Data e hora</label><input id="lgD" type="datetime-local" value="${toLocalInput(L.t)}" max="${toLocalInput(Date.now())}"></div>
          <div class="f"><label for="lgM">Duração (min)</label><input id="lgM" inputmode="numeric" value="${L.min || ''}" placeholder="60"></div>
        </div>
        <div class="f"><label>Intensidade (MET)</label>
          <div class="segc" data-for="lgMet" role="group">${MET_OPTIONS.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === met}">${l}</button>`).join('')}</div>
        </div>
        <div id="lgX"></div>
        <div id="lgAdd"></div>
        <div class="err" id="lgErr" role="alert"></div>
        <button type="button" class="btn pri" id="lgOk">Salvar treino</button>
        ${orig ? '<button type="button" class="btn dng" id="lgDel">Excluir treino</button>' : ''}
      </div>
    `);
        const $ = sel => document.querySelector(sel);
        const muscleName = id2 => (MUSCLE_BY_ID[id2] || {}).n || '';
        const draw = () => {
            $('#lgX').innerHTML = L.ex.length ? L.ex.map((x, i) => {
                const e = this._exerciseService.getExerciseByName(x.n);
                const unit = e ? e.parseDefaultSeries().unit : 'reps';
                const kc = orig && orig.ex[i] && orig.ex[i].n === x.n && kcalByEx[i] ? `≈ ${kcalByEx[i]} kcal` : '';
                return `
        <div class="lgx glass">
          <div class="xh"><div class="t"><b>${esc(x.n)}</b><small>${esc([muscleName(x.m), kc].filter(Boolean).join(' · '))}</small></div>
            <button type="button" class="link" data-lrx="${i}">Remover</button></div>
          <div class="srow r5 hd"><span>#</span><span>kg</span><span>${unit === 's' ? 'seg' : unit === 'min' ? 'min' : 'reps'}</span><span>RIR</span><span></span></div>
          ${x.sets.map((s, j) => `
            <div class="srow r5"><span>${j + 1}</span>
              <input inputmode="decimal" data-lkg="${i}|${j}" value="${esc(s.kg)}" placeholder="kg" aria-label="Carga da série ${j + 1}">
              <input inputmode="numeric" data-lrp="${i}|${j}" value="${esc(s.reps)}" aria-label="Repetições da série ${j + 1}">
              <input class="rir" inputmode="numeric" data-lrr="${i}|${j}" value="${esc(s.rir ?? '')}" placeholder="–" aria-label="RIR da série ${j + 1}">
              <button type="button" class="del" data-lrs="${i}|${j}" aria-label="Apagar série ${j + 1}">${Icons.close()}</button>
            </div>`).join('')}
          <button type="button" class="link" data-las="${i}" style="padding:8px 0 0">+ Série</button>
        </div>`;
            }).join('') : '<div class="glass empty" style="padding:16px">Adicione os exercícios que você fez.</div>';
        };
        draw();
        ExercisePicker.mount($('#lgAdd'), {
            exercises: this._exerciseService.getAllExercises(),
            muscleNameOf: muscleName,
            placeholder: 'Adicionar exercício feito…',
            onPick: name => {
                const x = this._exerciseService.getExerciseByName(name);
                if (!x)
                    return;
                const p = x.parseDefaultSeries();
                const U = (this._storage.loadState().ult || {})[name] || [];
                L.ex.push({
                    n: name,
                    m: x.primaryMuscleId || null,
                    sec: x.secondaryMuscleIds || [],
                    sets: Array.from({ length: p.setsCount }, (_, j) => ({
                        kg: p.isBodyweight ? '' : (U[j] && U[j].kg ? U[j].kg : ''),
                        reps: U[j] && U[j].reps !== undefined ? U[j].reps : p.reps
                    }))
                });
                draw();
            }
        });
        const X = $('#lgX');
        X.oninput = e => {
            const t = e.target;
            const key = t.dataset.lkg !== undefined ? 'lkg' : t.dataset.lrp !== undefined ? 'lrp' : t.dataset.lrr !== undefined ? 'lrr' : null;
            if (!key)
                return;
            const [i, j] = (t.dataset[key] || '').split('|').map(Number);
            const s = L.ex[i] && L.ex[i].sets[j];
            if (!s)
                return;
            if (key === 'lkg')
                s.kg = t.value;
            else if (key === 'lrr')
                s.rir = t.value;
            else
                s.reps = t.value;
        };
        X.onclick = e => {
            const rx = e.target.closest('[data-lrx]');
            const rs = e.target.closest('[data-lrs]');
            const as = e.target.closest('[data-las]');
            if (rx) {
                L.ex.splice(Number(rx.dataset.lrx), 1);
                draw();
            }
            if (rs) {
                const [i, j] = rs.dataset.lrs.split('|').map(Number);
                L.ex[i].sets.splice(j, 1);
                draw();
            }
            if (as) {
                const x = L.ex[Number(as.dataset.las)];
                const l = x.sets[x.sets.length - 1] || {};
                x.sets.push({ kg: l.kg || '', reps: l.reps || '' });
                draw();
            }
        };
        document.querySelector('.segc[data-for="lgMet"]').addEventListener('click', e => {
            const b = e.target.closest('button[data-v]');
            if (!b)
                return;
            met = b.dataset.v;
            b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        });
        $('#lgOk').onclick = () => {
            const form = { t: new Date($('#lgD').value).getTime(), minutes: $('#lgM').value, met: Number(met), ex: L.ex };
            const r = orig ? this._svc.updateWorkout(orig.id, form) : this._svc.registerWorkout(form);
            if (r.error) {
                $('#lgErr').textContent = r.error;
                return;
            }
            this._sheet.close();
            this._onChange();
            this._toast.show(orig ? 'Treino corrigido' : 'Treino registrado');
        };
        if (orig) {
            $('#lgDel').onclick = () => {
                this._sheet.close();
                this.deleteWithUndo(orig.id, 'Treino excluído');
            };
        }
    }
    deleteWithUndo(id, message) {
        const removed = this._svc.deleteWorkout(id);
        if (!removed)
            return;
        this._onChange();
        this._toast.show(message, () => {
            this._svc.restoreWorkout(removed.workout, removed.index);
            this._onChange();
        });
    }
}
