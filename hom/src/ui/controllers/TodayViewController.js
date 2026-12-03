import { BodyMapRenderer } from '../components/BodyMapRenderer.js';
import { MuscleFigureRenderer } from '../components/MuscleFigureRenderer.js';
import { Icons } from '../components/Icons.js';
import { MUSCLE_CATALOG, MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { MuscleRecoveryModel } from '../../domain/models/MuscleRecoveryModel.js';
import { BodyReadinessModel } from '../../domain/models/BodyReadinessModel.js';
import { WorkoutSuggestionModel } from '../../domain/models/WorkoutSuggestionModel.js';
import { SampleDataPolicy } from '../../domain/models/SampleDataPolicy.js';
import { HistoricalRecordsModel } from '../../domain/models/HistoricalRecordsModel.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';

const esc = FormatUtils.escapeHtml;
const seg = (id, opts, val, cls) => `<div class="${cls}" data-for="${id}" role="group">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === val}">${l}</button>`).join('')}</div>`;

/**
 * Controller da aba "Hoje": prontidão muscular (corpo inteiro), ajuste de status e treino sugerido.
 */
export class TodayViewController {
  constructor(storageAdapter, readinessService, exerciseService, bottomSheet, toast, planService, muscleSheets) {
    this._storage = storageAdapter;
    this._readiness = readinessService;
    this._exercises = exerciseService;
    this._sheet = bottomSheet;
    this._toast = toast;
    this._plan = planService;
    this._muscleSheets = muscleSheets;
    this._view = 'front';
    this._split = 'push';
    /** Definido pelo Program: abre a aba Músculos filtrada pela região tocada */
    this.onRegionSelect = () => {};
    /** Definido pelo Program: avisa quando o plano mudou (aba Treino) */
    this.onPlanChange = () => {};
  }

  init() {
    const root = document.querySelector('#v-hoje');
    document.querySelector('#stAll').addEventListener('click', () => this._muscleSheets.openStatusAll());
    root.addEventListener('click', e => this._onClick(e));
    root.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('path[data-reg]')) {
        e.preventDefault();
        this.onRegionSelect(e.target.dataset.reg);
      }
    });
  }

  _onClick(e) {
    const segBtn = e.target.closest('.segc button[data-v], .tabs button[data-v]');
    if (segBtn) {
      const id = segBtn.parentElement.dataset.for;
      if (id === 'vHoje') this._view = segBtn.dataset.v;
      else if (id === 'sugG') this._split = segBtn.dataset.v;
      else return;
      this.render();
      return;
    }
    const reg = e.target.closest('path[data-reg]');
    if (reg) { this.onRegionSelect(reg.dataset.reg); return; }
    const mus = e.target.closest('[data-mus]');
    if (mus) { this._muscleSheets.openMuscle(mus.dataset.mus); return; }
    const add = e.target.closest('[data-addx]');
    if (add) {
      const r = this._plan.addExercise(add.dataset.addx);
      this._toast.show(r.added ? 'Adicionado ao treino' : 'Já está no treino');
      this.onPlanChange();
      this.render();
      return;
    }
    if (e.target.closest('#mkTreino')) {
      this._makeWorkout();
    }
  }

  _statusMap() {
    const state = this._storage.loadState();
    const fatigue = this._readiness.getFatigueMap();
    const map = {};
    MUSCLE_CATALOG.forEach(m => { map[m.id] = MuscleRecoveryModel.getMuscleStatus(m.id, fatigue, state.stO); });
    return map;
  }

  _suggestion(map) {
    const state = this._storage.loadState();
    return WorkoutSuggestionModel.build(this._split, {
      musclesById: MUSCLE_BY_ID,
      exercises: this._exercises.getAllExercises(),
      statusOf: id => map[id],
      lastLoads: state.ult || {}
    });
  }

  _makeWorkout() {
    const sug = this._suggestion(this._statusMap());
    sug.items.forEach(x => this._plan.addExercise(x.exercise.name));
    this.onPlanChange();
    window.location.hash = 'treino';
    this._toast.show('Treino montado');
  }

  render() {
    const state = this._storage.loadState();
    const map = this._statusMap();
    const counts = BodyReadinessModel.counts(MUSCLE_CATALOG, map);
    const regions = BodyReadinessModel.regionStatus(MUSCLE_CATALOG, map);

    document.querySelector('#rk').innerHTML = [['ok', 'Prontos'], ['warn', 'Quase prontos'], ['bad', 'Recuperando'], ['new', 'Sem registro']]
      .map(([k, l]) => `<div>${MuscleFigureRenderer.statusBadge(k)}<b class="num">${counts[k]}</b><small>${l}</small></div>`).join('');

    this._renderSample(state);
    document.querySelector('#bodyHoje').innerHTML = BodyMapRenderer.render(this._view, regions);
    document.querySelector('#vHojeSeg').innerHTML = seg('vHoje', [['front', 'Frente'], ['back', 'Costas']], this._view, 'segc');
    document.querySelector('#sugTabs').innerHTML = seg('sugG', [['push', 'Empurrar'], ['pull', 'Puxar'], ['legs', 'Pernas'], ['core', 'Core']], this._split, 'tabs');
    this._renderSuggestions(map, state);
  }

  _renderSample(state) {
    const box = document.querySelector('#sampleBox');
    box.innerHTML = state.sample ? '<div class="sample"><span class="t">Mostrando 3 treinos de exemplo.</span><button type="button" class="link" id="clrSampleBtn">Limpar exemplo</button></div>' : '';
    const btn = document.querySelector('#clrSampleBtn');
    if (btn) {
      btn.onclick = () => {
        const st = this._storage.loadState();
        SampleDataPolicy.clear(st);
        const derived = HistoricalRecordsModel.compute(st.log);
        st.hc = derived.hc;
        st.ult = derived.ult;
        this._storage.saveState(st);
        this.render();
        this._toast.show('Exemplo removido');
      };
    }
  }

  _renderSuggestions(map, state) {
    const { items, recovering } = this._suggestion(map);
    const inPlan = new Set((state.plan || []).map(p => p.n));
    const rows = items.map(x => `
      <div class="exrow">${MuscleFigureRenderer.statusBadge(x.status.key)}
        <div class="t" data-mus="${x.muscle.id}" style="cursor:pointer"><b>${esc(x.exercise.name)}</b><small>${esc(x.muscle.n)} · ${esc(x.exercise.defaultSeriesRaw)}</small></div>
        <button type="button" class="addb${inPlan.has(x.exercise.name) ? ' on' : ''}" data-addx="${esc(x.exercise.name)}" aria-label="Adicionar ${esc(x.exercise.name)} ao treino">${Icons.get(inPlan.has(x.exercise.name) ? 'check' : 'plus', 20)}</button>
      </div>`).join('') || '<div class="empty">Os músculos deste grupo estão em recuperação. Escolha outro grupo.</div>';
    const rec = recovering.map(x => `
      <div class="exrow" style="opacity:.75">${MuscleFigureRenderer.statusBadge(x.status.key)}
        <div class="t" data-mus="${x.muscle.id}" style="cursor:pointer"><b>${esc(x.muscle.n)}</b><small>${esc(x.status.label)}</small></div>
      </div>`).join('');
    document.querySelector('#sug').innerHTML = `<div class="glass list">${rows}${rec}</div>
      ${items.length ? `<button type="button" class="btn pri" style="margin-top:12px" id="mkTreino">Montar treino · ${items.length} exercícios</button>` : ''}`;
  }
}
