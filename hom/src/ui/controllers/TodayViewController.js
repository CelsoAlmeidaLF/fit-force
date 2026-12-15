// @ts-nocheck
import { BodyMapRenderer } from '../components/BodyMapRenderer.js';
import { MuscleFigureRenderer } from '../components/MuscleFigureRenderer.js';
import { Icons } from '../components/Icons.js';
import { MUSCLE_CATALOG, MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { MuscleRecoveryModel } from '../../domain/models/MuscleRecoveryModel.js';
import { BodyReadinessModel } from '../../domain/models/BodyReadinessModel.js';
import { WeeklySummaryModel } from '../../domain/models/WeeklySummaryModel.js';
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
    constructor(storageAdapter, readinessService, exerciseService, bottomSheet, toast, planService, muscleSheets, fichaService = null) {
        this._storage = storageAdapter;
        this._readiness = readinessService;
        this._exercises = exerciseService;
        this._sheet = bottomSheet;
        this._toast = toast;
        this._plan = planService;
        this._muscleSheets = muscleSheets;
        this._fichas = fichaService;
        this._view = 'front';
        this._mapMode = 'readiness';
        this._split = 'push';
        /** Definido pelo Program: abre a aba Músculos filtrada pela região tocada */
        this.onRegionSelect = () => { };
        /** Definido pelo Program: avisa quando o plano mudou (aba Treino) */
        this.onPlanChange = () => { };
        /** Definido pelo Program: abre o editor de ficha (nova ou edição) */
        this.onOpenFichaEditor = () => { };
        /** Definido pelo Program: navega para Treino › Hoje após carregar ficha */
        this.onOpenTodayTraining = () => { window.location.hash = 'treino'; };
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
            if (id === 'vHoje')
                this._view = segBtn.dataset.v;
            else if (id === 'mapMode')
                this._mapMode = segBtn.dataset.v;
            else if (id === 'sugG')
                this._split = segBtn.dataset.v;
            else
                return;
            this.render();
            return;
        }
        const reg = e.target.closest('path[data-reg]');
        if (reg) {
            this.onRegionSelect(reg.dataset.reg);
            return;
        }
        const mus = e.target.closest('[data-mus]');
        if (mus) {
            this._muscleSheets.openMuscle(mus.dataset.mus);
            return;
        }
        const add = e.target.closest('[data-addx]');
        if (add) {
            const r = this._plan.toggleExercise(add.dataset.addx);
            if (r.removed) {
                this._toast.show('Removido do treino', () => {
                    this._plan.restoreAt(r.item, r.index);
                    this.onPlanChange();
                    this.render();
                });
            }
            else {
                this._toast.show(r.added ? 'Adicionado ao treino' : 'Exercício não encontrado');
            }
            this.onPlanChange();
            this.render();
            return;
        }
        if (e.target.closest('#hojeNewFicha') || e.target.closest('#hojeFirstFicha')) {
            this.onOpenFichaEditor(null);
            return;
        }
        const useFicha = e.target.closest('[data-huse-ficha]');
        if (useFicha && this._fichas) {
            const r = this._fichas.useToday(useFicha.dataset.huseFicha);
            if (r.error) {
                this._toast.show(r.error);
                return;
            }
            this.onPlanChange();
            this.onOpenTodayTraining();
            this._toast.show(`Ficha "${r.ficha.nome}" carregada para hoje`, r.previous.length ? () => { this._fichas.restorePlan(r.previous); this.onPlanChange(); } : null);
            return;
        }
        const editFicha = e.target.closest('[data-hedit-ficha]');
        if (editFicha) {
            this.onOpenFichaEditor(editFicha.dataset.heditFicha);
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
        const isVolume = this._mapMode === 'volume';
        const modeSegEl = document.querySelector('#mapModeSeg');
        if (modeSegEl) {
            modeSegEl.innerHTML = seg('mapMode', [['readiness', 'Prontidão'], ['volume', 'Volume 7d (10–20 sér.)']], this._mapMode, 'segc');
        }
        if (isVolume) {
            const mVol = WeeklySummaryModel.setsByMuscle(state.log || [], MUSCLE_CATALOG);
            const rVol = WeeklySummaryModel.setsByRegion(MUSCLE_CATALOG, mVol);
            const vc = WeeklySummaryModel.volumeCounts(MUSCLE_CATALOG, mVol);
            document.querySelector('#rk').innerHTML = [
                ['ok', vc.ideal, 'Ideal (10–20)'],
                ['warn', vc.low, 'Abaixo (<10)'],
                ['bad', vc.high, 'Alto (>20)'],
                ['new', vc.none, 'Sem estímulo']
            ].map(([k, n, l]) => `<div>${MuscleFigureRenderer.statusBadge(k)}<b class="num">${n}</b><small>${l}</small></div>`).join('');
            document.querySelector('#bodyHoje').innerHTML = BodyMapRenderer.renderVolume(this._view, rVol);
        }
        else {
            document.querySelector('#rk').innerHTML = [['ok', 'Prontos'], ['warn', 'Quase prontos'], ['bad', 'Recuperando'], ['new', 'Sem registro']]
                .map(([k, l]) => `<div>${MuscleFigureRenderer.statusBadge(k)}<b class="num">${counts[k]}</b><small>${l}</small></div>`).join('');
            document.querySelector('#bodyHoje').innerHTML = BodyMapRenderer.render(this._view, regions);
        }
        const noteEl = document.querySelector('#readyNote');
        if (noteEl) {
            noteEl.textContent = isVolume
                ? 'Volume semanal (7 dias): séries válidas por músculo (exclui aquecimento W; secundários contam 0,5). Meta de hipertrofia: 10 a 20 séries/semana. Toque numa região para detalhar.'
                : 'Selos: visto = pronto · ampulheta = quase pronto · lua = recuperando. A recuperação cresce com o número de séries; músculos secundários contam pela metade. Toque numa região para ver os músculos.';
        }
        this._renderSample(state);
        this._renderMyFichas();
        document.querySelector('#vHojeSeg').innerHTML = seg('vHoje', [['front', 'Frente'], ['back', 'Costas']], this._view, 'segc');
        document.querySelector('#sugTabs').innerHTML = seg('sugG', [['push', 'Empurrar'], ['pull', 'Puxar'], ['legs', 'Pernas'], ['core', 'Core']], this._split, 'tabs');
        this._renderSuggestions(map, state);
    }
    _renderMyFichas() {
        const box = document.querySelector('#hojeFichas');
        if (!box || !this._fichas)
            return;
        const fichas = this._fichas.list();
        if (!fichas.length) {
            box.innerHTML = `
        <div class="glass pad" style="display:flex;align-items:center;justify-content:space-between;gap:12px">
          <div style="min-width:0">
            <b style="display:block;font-size:14px">Monte suas fichas de exercício</b>
            <small style="color:var(--soft);font-size:12px">Crie fichas como Treino A e Treino B para usar em 1 toque.</small>
          </div>
          <button type="button" class="btn pri sm w" id="hojeFirstFicha" style="flex:none;display:inline-flex;align-items:center;gap:5px">${Icons.plus(15)}Criar ficha</button>
        </div>`;
            return;
        }
        box.innerHTML = `<div class="glass list">${fichas
            .map(f => {
            const ns = f.itens.reduce((a, i) => a + i.sets, 0);
            return `
          <div class="exrow">
            <div class="t">
              <b>${esc(f.nome)}</b>
              <small>${f.itens.length} exercício${f.itens.length === 1 ? '' : 's'} · ${ns} séries</small>
            </div>
            <div class="fcard-actions">
              <button type="button" class="btn pri sm w" data-huse-ficha="${esc(f.id)}">Usar ficha</button>
              <button type="button" class="ib-xs" data-hedit-ficha="${esc(f.id)}" aria-label="Editar ficha ${esc(f.nome)}" title="Editar ficha">${Icons.get('pencil', 16)}</button>
            </div>
          </div>`;
        })
            .join('')}</div>`;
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
        <button type="button" class="addb${inPlan.has(x.exercise.name) ? ' on' : ''}" data-addx="${esc(x.exercise.name)}" aria-pressed="${inPlan.has(x.exercise.name)}" aria-label="${inPlan.has(x.exercise.name) ? 'Desmarcar' : 'Adicionar'} ${esc(x.exercise.name)} do treino">${Icons.get(inPlan.has(x.exercise.name) ? 'check' : 'plus', 20)}</button>
      </div>`).join('') || '<div class="empty">Os músculos deste grupo estão em recuperação. Escolha outro grupo.</div>';
        const rec = recovering.map(x => `
      <div class="exrow" style="opacity:.75">${MuscleFigureRenderer.statusBadge(x.status.key)}
        <div class="t" data-mus="${x.muscle.id}" style="cursor:pointer"><b>${esc(x.muscle.n)}</b><small>${esc(x.status.label)}</small></div>
      </div>`).join('');
        document.querySelector('#sug').innerHTML = `<div class="glass list">${rows}${rec}</div>
      ${items.length ? `<button type="button" class="btn pri" style="margin-top:12px" id="mkTreino">Montar treino · ${items.length} exercícios</button>` : ''}`;
    }
}
