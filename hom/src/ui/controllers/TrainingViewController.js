// @ts-nocheck
import { PlateCalculatorModel } from '../../domain/models/PlateCalculatorModel.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { LiveWorkoutView } from '../components/LiveWorkoutView.js';
import { Icons } from '../components/Icons.js';
import { WorkoutLogSheet } from '../components/WorkoutLogSheet.js';
import { ExercisePicker } from '../components/ExercisePicker.js';
import { ExerciseEditorSheet } from '../components/ExerciseEditorSheet.js';
import { FichaEditorSheet } from '../components/FichaEditorSheet.js';
import { ExerciseMediaModel } from '../../domain/models/ExerciseMediaModel.js';
import { sharedExerciseMediaStore } from '../../infrastructure/storage/ExerciseMediaStore.js';
import { MuscleFigureRenderer } from '../components/MuscleFigureRenderer.js';
import { MUSCLE_CATALOG } from '../../domain/catalogs/MuscleCatalog.js';
import { ExerciseSearchModel } from '../../domain/models/ExerciseSearchModel.js';
import { MUSCLE_CATEGORIES } from '../../domain/catalogs/ExerciseCatalog.js';
import { MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { REST_MIN_S, REST_MAX_S } from '../../domain/entities/LiveWorkout.js';
import { WorkoutLogModel } from '../../domain/models/WorkoutLogModel.js';
import { MAX_SETS, MAX_NOTE_LENGTH } from '../../application/services/PlanService.js';
import { MAX_FICHA_NAME } from '../../application/services/FichaService.js';
/**
 * Controller da Aba "Treino" (Planejamento, Execução em Tempo Real e Histórico)
 */
export class TrainingViewController {
    constructor(storageAdapter, workoutService, exerciseService, restTimerService, bottomSheet, toast, planService, fichaService, muscleSheets) {
        this._plan = planService;
        this._fichas = fichaService;
        this._muscleSheets = muscleSheets;
        this._storage = storageAdapter;
        this._workoutService = workoutService;
        this._exerciseService = exerciseService;
        this._timer = restTimerService;
        this._sheet = bottomSheet;
        this._toast = toast;
        this._activeSubtab = 'hoje'; // 'hoje' | 'fichas' | 'hist' | 'ex'
        this._exQuery = '';
        this._exCat = 'all';
        this._picker = null;
        this._exerciseEditor = new ExerciseEditorSheet({
            exerciseService,
            sheet: bottomSheet,
            toast,
            onChange: () => {
                if (this._picker)
                    this._picker.refresh();
                if (this._activeSubtab === 'ex')
                    this.renderExercisesView();
                else if (this._activeSubtab === 'hoje')
                    this.renderPlanView();
            }
        });
        this._fichaEditor = new FichaEditorSheet({
            fichaService,
            exerciseService,
            sheet: bottomSheet,
            toast,
            onChange: () => {
                if (this._activeSubtab === 'fichas')
                    this.renderFichasView();
                else if (this._activeSubtab === 'hoje')
                    this.renderPlanView();
                if (typeof this.onFichasChange === 'function')
                    this.onFichasChange();
            }
        });
        this.onFichasChange = null;
        this._logSheet = new WorkoutLogSheet({
            workoutService,
            exerciseService,
            storage: storageAdapter,
            sheet: bottomSheet,
            toast,
            onChange: () => this.renderHistoryView()
        });
        this._live = new LiveWorkoutView({
            workoutService,
            storage: storageAdapter,
            timer: restTimerService,
            sheet: bottomSheet,
            toast,
            onFinish: () => this.renderPlanView(),
            onCancel: () => { this.renderPlanView(); this._toast.show('Treino cancelado.'); },
            onOpenPlates: opts => this.openPlateCalculator(opts),
            onOpenMedia: (exId, exName) => this.openExerciseMedia(exId, exName)
        });
    }
    get _isLiveTraining() {
        return !!this._workoutService.getActiveSession();
    }
    init() {
        // Delegar cliques de subabas
        const navSubtabs = document.querySelectorAll('.tabs[data-for="trv"] button[data-v]');
        navSubtabs.forEach(btn => {
            btn.addEventListener('click', () => {
                this._switchSubtab(btn.dataset.v);
            });
        });
        const planEl = document.querySelector('#plan');
        if (planEl) {
            planEl.addEventListener('click', e => this.handlePlanClick(e));
            planEl.addEventListener('input', e => this._live.handleInput(e));
            planEl.addEventListener('change', e => this._live.handleChange(e));
        }
        const hNew = document.querySelector('#hNew');
        if (hNew)
            hNew.addEventListener('click', () => this._logSheet.open(null));
        const histEl = document.querySelector('#hist');
        if (histEl) {
            histEl.addEventListener('click', e => {
                const del = e.target.closest('[data-rmw]');
                if (del) {
                    this._logSheet.deleteWithUndo(del.dataset.rmw, 'Treino apagado');
                    return;
                }
                const row = e.target.closest('[data-lg]');
                if (row)
                    this._logSheet.open(row.dataset.lg);
            });
        }
        const planActEl = document.querySelector('#planAct');
        if (planActEl) {
            planActEl.addEventListener('click', e => this.handlePlanActions(e));
        }
        const fichaBarEl = document.querySelector('#hojeFichaBar');
        if (fichaBarEl) {
            fichaBarEl.addEventListener('click', e => {
                if (e.target.closest('[data-quick-new-ficha]')) {
                    this.openFichaEditor(null);
                    return;
                }
                const btn = e.target.closest('[data-quick-ficha]');
                if (btn) {
                    const r = this._fichas.useToday(btn.dataset.quickFicha);
                    if (r.error) {
                        this._toast.show(r.error);
                        return;
                    }
                    this.renderPlanView();
                    this._toast.show(`Ficha "${r.ficha.nome}" carregada no treino de hoje`, r.previous.length ? () => { this._fichas.restorePlan(r.previous); this.renderPlanView(); } : null);
                }
            });
        }
        this._mountAddBox();
    }
    openFichaEditor(fichaId = null) {
        this._fichaEditor.open(fichaId);
    }
    openTodayTab() {
        this._switchSubtab('hoje');
    }
    /** Busca e navegação completa "Adicionar exercício" (rolagem livre em touch/mouse + teclado ↑↓ + cadastro rápido) */
    _mountAddBox() {
        const box = document.querySelector('#addBox');
        if (!box)
            return;
        const muscleName = id => (MUSCLE_BY_ID[id] || {}).n || '';
        box.innerHTML = `<div id="addPickerHost"></div><button type="button" class="link" id="btnBrowseAllEx" style="display:inline-flex;align-items:center;gap:4px;margin-top:6px;padding:2px 2px">Explorar ou cadastrar exercícios</button>`;
        const host = box.querySelector('#addPickerHost');
        this._picker = ExercisePicker.mount(host, {
            getExercises: () => this._exerciseService.getAllExercises(),
            muscleNameOf: muscleName,
            inputId: 'eq',
            label: 'Adicionar exercício ao treino de hoje',
            placeholder: 'Buscar exercício ou músculo…',
            onPick: name => {
                const r = this._plan.addExercise(name);
                this._toast.show(r.added ? 'Adicionado ao treino' : (r.reason === 'duplicate' ? 'Já está no treino' : 'Exercício não encontrado'));
                this.renderPlanView();
            },
            onCreateNew: presetName => {
                this._exerciseEditor.open(null, {
                    presetName,
                    onSaved: created => {
                        if (!created)
                            return;
                        const r = this._plan.addExercise(created.name);
                        if (r.added)
                            this.renderPlanView();
                    }
                });
            }
        });
        const browseBtn = box.querySelector('#btnBrowseAllEx');
        if (browseBtn) {
            browseBtn.onclick = () => {
                this._switchSubtab('ex');
            };
        }
    }
    _persistUiPatch(patch) {
        try {
            if (typeof sessionStorage === 'undefined')
                return;
            const cur = JSON.parse(sessionStorage.getItem('fit_forca_ui_v1') || '{}');
            sessionStorage.setItem('fit_forca_ui_v1', JSON.stringify({ ...cur, ...patch }));
        }
        catch (_) { }
    }
    _switchSubtab(tab) {
        this._activeSubtab = tab;
        this._persistUiPatch({ trainSub: tab, fullHash: `treino/${tab}` });
        try {
            if (typeof history !== 'undefined' && history.replaceState && (window.location.hash || '').startsWith('#treino')) {
                history.replaceState(null, '', `#treino/${tab}`);
            }
        }
        catch (_) { }
        this.render();
    }
    render() {
        document.querySelectorAll('.tabs[data-for="trv"] button[data-v]').forEach(b => {
            const isMatch = b.dataset.v === this._activeSubtab;
            b.setAttribute('aria-pressed', String(isMatch));
            b.classList.toggle('on', isMatch);
        });
        const subtabs = ['hoje', 'fichas', 'hist', 'ex'];
        subtabs.forEach(tab => {
            const el = document.querySelector(`#tv-${tab}`);
            if (el) {
                const active = tab === this._activeSubtab;
                el.hidden = !active;
                el.style.display = active ? 'block' : 'none';
            }
        });
        if (this._activeSubtab === 'hoje') {
            this.renderPlanView();
        }
        else if (this._activeSubtab === 'hist') {
            this.renderHistoryView();
        }
        else if (this._activeSubtab === 'fichas') {
            this.renderFichasView();
        }
        else if (this._activeSubtab === 'ex') {
            this.renderExercisesView();
        }
    }
    renderPlanView() {
        const state = this._storage.loadState();
        const plan = state.plan || [];
        const planEl = document.querySelector('#plan');
        const planActEl = document.querySelector('#planAct');
        const addBox = document.querySelector('#addBox');
        if (!planEl || !planActEl)
            return;
        // Treino em andamento tem prioridade sobre a tela de planejamento.
        const fichaBarEl = document.querySelector('#hojeFichaBar');
        if (this._isLiveTraining) {
            if (addBox)
                addBox.style.display = 'none';
            if (fichaBarEl)
                fichaBarEl.innerHTML = '';
            this._live.render(planEl, planActEl);
            return;
        }
        if (addBox)
            addBox.style.display = '';
        this._renderQuickFichaBar(fichaBarEl);
        if (!plan.length) {
            planEl.innerHTML = '<div class="empty">Nenhum exercício ainda. Use a busca abaixo, a sugestão em Hoje ou a ficha de um músculo.</div>';
            planActEl.innerHTML = (this._storage.loadState().fichas || []).length
                ? '<p class="note" style="text-align:center">Ou carregue uma ficha salva na aba <b>Fichas</b>.</p><button type="button" class="link" id="plOpen" style="display:block;margin:12px auto 0">Calculadora de anilhas</button>'
                : '<button type="button" class="link" id="plOpen" style="display:block;margin:12px auto 0">Calculadora de anilhas</button>';
            return;
        }
        planEl.innerHTML = plan.map((p, idx) => {
            const ex = this._exerciseService.getExerciseByName(p.n);
            const muscle = ex && MUSCLE_BY_ID[ex.primaryMuscleId];
            const media = ex ? sharedExerciseMediaStore.getCached(ex.id) : null;
            const custom = !!((state.restEx && state.restEx[p.n]) || (state.noteEx && state.noteEx[p.n]));
            const sub = [muscle ? muscle.n : '', ex ? ex.defaultSeriesRaw : ''].filter(Boolean).join(' · ');
            return `
        <div class="exrow" data-idx="${idx}">
          ${ex
                ? (media
                    ? `<button type="button" class="ex-thumb" data-action="open-media" data-ex-id="${escapeHtml(ex.id)}" aria-label="Ver mídia de ${FormatUtils.escapeHtml(p.n)}">${ExerciseEditorSheet.renderMediaElement(media, 'ex-thumb-el')}</button>`
                    : `<button type="button" class="ex-thumb ex-thumb-empty" data-action="open-media" data-ex-id="${escapeHtml(ex.id)}" aria-label="Subir imagem, GIF ou vídeo para ${FormatUtils.escapeHtml(p.n)}" title="Subir imagem, GIF ou vídeo">${Icons.get('upload', 16)}</button>`)
                : ''}
          <div class="t"${muscle ? ` data-mus="${muscle.id}" style="cursor:pointer"` : ''}>
            <b>${FormatUtils.escapeHtml(p.n)}</b>
            <small>${FormatUtils.escapeHtml(sub)}</small>
          </div>
          <button type="button" class="rsb${custom ? ' cu' : ''}" data-action="open-item" data-idx="${idx}" aria-label="Editar descanso e orientação de ${FormatUtils.escapeHtml(p.n)}">${Icons.get('timer', 15)}${FormatUtils.formatTime(this._plan.restOf(p.n, state))}</button>
          <div class="stp2">
            <button type="button" data-action="dec-sets" data-idx="${idx}" aria-label="Diminuir séries">${Icons.minus(22)}</button>
            <b class="num">${p.sets}×</b>
            <button type="button" data-action="inc-sets" data-idx="${idx}" aria-label="Aumentar séries">${Icons.plus(22)}</button>
          </div>
          <button type="button" class="del" data-action="del-plan" data-idx="${idx}" aria-label="Remover do plano">${Icons.close(20)}</button>
        </div>
      `;
        }).join('');
        const tot = this._plan.totals();
        planActEl.innerHTML = `
      <button type="button" class="btn pri" style="margin-top:14px" id="btnStartWorkout">Iniciar treino · ${tot.exercises} exercício${tot.exercises === 1 ? '' : 's'}, ${tot.sets} séries</button>
      <div class="acts" style="padding:8px 0 0">
        <button type="button" class="btn sec" id="btnSaveFicha">Salvar como ficha</button>
        <button type="button" class="btn sec" id="btnClearPlan">Limpar</button>
      </div>
      <button type="button" class="link" id="plOpen" style="display:block;margin:12px auto 0">Calculadora de anilhas</button>`;
    }
    _renderQuickFichaBar(el) {
        if (!el)
            return;
        const fichas = this._fichas.list();
        el.innerHTML = `
      <div class="qficha-bar">
        <span class="qficha-lbl">${Icons.get('clipboard-list', 15)} Usar ficha:</span>
        <div class="qficha-chips">
          ${fichas
            .map(f => `<button type="button" class="qficha-chip" data-quick-ficha="${escapeHtml(f.id)}">${escapeHtml(f.nome)}</button>`)
            .join('')}
          <button type="button" class="qficha-chip add" data-quick-new-ficha="1">${Icons.plus(14)} Nova ficha</button>
        </div>
      </div>`;
    }
    handlePlanClick(e) {
        if (this._isLiveTraining) {
            this._live.handleClick(e);
            return;
        }
        const mus = e.target.closest('[data-mus]');
        if (mus) {
            this._muscleSheets.openMuscle(mus.dataset.mus);
            return;
        }
        const btn = e.target.closest('button[data-action]');
        if (!btn)
            return;
        const action = btn.dataset.action;
        const idx = Number(btn.dataset.idx);
        if (action === 'inc-sets') {
            this._plan.changeSets(idx, 1);
            this.renderPlanView();
        }
        else if (action === 'dec-sets') {
            this._plan.changeSets(idx, -1);
            this.renderPlanView();
        }
        else if (action === 'del-plan') {
            const removed = this._plan.removeAt(idx);
            this.renderPlanView();
            if (removed) {
                this._toast.show('Removido do plano', () => {
                    this._plan.restoreAt(removed.item, removed.index);
                    this.renderPlanView();
                });
            }
        }
        else if (action === 'open-item') {
            this.openPlanItemSheet(idx);
        }
        else if (action === 'open-media' && btn.dataset.exId) {
            this.openExerciseMedia(btn.dataset.exId);
        }
    }
    handlePlanActions(e) {
        if (this._isLiveTraining) {
            this._live.handleActions(e);
            return;
        }
        if (e.target.closest('#plOpen')) {
            this.openPlateCalculator();
            return;
        }
        if (e.target.closest('#btnSaveFicha')) {
            this.openSaveFichaSheet();
            return;
        }
        if (e.target.closest('#btnStartWorkout')) {
            this._workoutService.startSession();
            this.renderPlanView();
            this._toast.show('Treino iniciado! Marque cada série ao concluir.');
            return;
        }
        if (e.target.closest('#btnClearPlan')) {
            this._plan.clear();
            this.renderPlanView();
            this._toast.show('Plano de treino limpo.');
        }
    }
    /** Séries, descanso e orientação do exercício (valem também para os próximos treinos). */
    openPlanItemSheet(idx) {
        const state = this._storage.loadState();
        const item = (state.plan || [])[idx];
        if (!item)
            return;
        const defRest = state.rest || 90;
        let sets = Number(item.sets) || 3;
        let rest = this._plan.restOf(item.n, state);
        const fmt = FormatUtils.formatTime;
        this._sheet.open(`
      <h3 id="shT" style="margin-top:0">${FormatUtils.escapeHtml(item.n)}</h3>
      <p class="note" style="font-size:13px;margin:0 2px 12px">Ajuste feito por você ou pelo seu personal. O descanso fica salvo para este exercício nos próximos treinos.</p>
      <div class="glass pad">
        <div class="edrow"><div class="t"><b>Séries</b><small>De 1 a ${MAX_SETS}</small></div>
          <div class="stp2 big"><button type="button" id="itNm" aria-label="Menos uma série">${Icons.minus(20)}</button><b class="num" id="itN"></b><button type="button" id="itNp" aria-label="Mais uma série">${Icons.plus(20)}</button></div></div>
        <div class="edrow" style="border-top:1px solid var(--line)"><div class="t"><b>Descanso entre séries</b><small id="itD"></small></div>
          <div class="stp2 big"><button type="button" id="itRm" aria-label="Menos 15 segundos">${Icons.minus(20)}</button><b class="num" id="itR"></b><button type="button" id="itRp" aria-label="Mais 15 segundos">${Icons.plus(20)}</button></div></div>
      </div>
      <div class="f" style="margin-top:14px"><label for="itT">Orientação do personal (opcional)</label>
        <textarea class="nt" id="itT" maxlength="${MAX_NOTE_LENGTH}" placeholder="Ex.: cadência 3 s na descida, pegada fechada, drop-set na última série">${FormatUtils.escapeHtml(this._plan.noteOf(item.n, state))}</textarea></div>
      <div class="form" style="margin-top:14px"><button type="button" class="btn pri" id="itOk">Salvar</button><button type="button" class="btn sec" id="itPad">Usar descanso padrão (${fmt(defRest)})</button></div>
    `);
        const $ = sel => document.querySelector(sel);
        const draw = () => {
            $('#itR').textContent = fmt(rest);
            $('#itN').textContent = sets + '×';
            $('#itD').textContent = rest === defRest ? `Igual ao padrão (${fmt(defRest)})` : 'Personalizado';
        };
        draw();
        $('#itRm').onclick = () => { rest = Math.max(REST_MIN_S, rest - 15); draw(); };
        $('#itRp').onclick = () => { rest = Math.min(REST_MAX_S, rest + 15); draw(); };
        $('#itNm').onclick = () => { sets = Math.max(1, sets - 1); draw(); };
        $('#itNp').onclick = () => { sets = Math.min(MAX_SETS, sets + 1); draw(); };
        $('#itPad').onclick = () => { rest = defRest; draw(); };
        $('#itOk').onclick = () => {
            this._plan.updateItem(idx, { sets, rest, note: $('#itT').value });
            this._sheet.close();
            this.renderPlanView();
            this._toast.show('Exercício atualizado');
        };
    }
    /** Exibe a mídia customizada ampliada ou abre o editor direto para subir uma nova. */
    openExerciseMedia(exerciseId, fallbackName = '') {
        const ex = this._exerciseService.getExerciseById(exerciseId);
        const media = sharedExerciseMediaStore.getCached(exerciseId);
        if (!media) {
            this._exerciseEditor.open(exerciseId);
            return;
        }
        const title = (ex && ex.name) || fallbackName || 'Atividade';
        this._sheet.open(`
      <h3 id="shT" style="margin-top:0">${escapeHtml(title)}</h3>
      <p style="font-size:12.5px;color:var(--soft);margin:0 0 12px">${escapeHtml(ExerciseMediaModel.kindLabel(media.kind))} · ${escapeHtml(ExerciseMediaModel.formatSize(media.size))}</p>
      <div class="media-modal-box">
        ${ExerciseEditorSheet.renderMediaElement(media, 'media-modal-el')}
      </div>
      <div style="display:flex;gap:10px;margin-top:14px">
        <button type="button" class="btn sec flex1" id="btnEditExMedia">Trocar / remover mídia</button>
        <button type="button" class="btn pri flex1" id="btnCloseExMedia">Fechar</button>
      </div>
    `);
        const bEdit = document.querySelector('#btnEditExMedia');
        if (bEdit)
            bEdit.onclick = () => this._exerciseEditor.open(exerciseId);
        const bClose = document.querySelector('#btnCloseExMedia');
        if (bClose)
            bClose.onclick = () => this._sheet.close();
    }
    openPlateCalculator(opts = {}) {
        const parsedKg = parseFloat(String(opts.kg ?? '').replace(',', '.'));
        const initialKg = Number.isFinite(parsedKg) && parsedKg > 0 ? parsedKg : 60;
        let barKg = Number.isFinite(Number(opts.barKg)) ? Number(opts.barKg) : 20;
        const subTitle = opts.exerciseName
            ? `${escapeHtml(opts.exerciseName)} · ajuste a carga total ou o peso da barra.`
            : 'Descubra a combinação ideal de anilhas para cada lado da barra.';
        const content = `
      <h3 id="shT" style="margin-top:0">Calculadora de Anilhas</h3>
      <p style="font-size:13px;color:var(--soft);margin-bottom:14px">${subTitle}</p>
      <div class="f" style="margin-bottom:12px">
        <label>Peso da barra</label>
        <div class="segc" id="plateBarSeg" role="group" aria-label="Peso da barra">
          <button type="button" data-bar="20" aria-pressed="${barKg === 20}">Olímpica · 20 kg</button>
          <button type="button" data-bar="10" aria-pressed="${barKg === 10}">Barra W · 10 kg</button>
          <button type="button" data-bar="0" aria-pressed="${barKg === 0}">Sem barra · 0 kg</button>
        </div>
      </div>
      <div class="f" style="margin:12px 0 14px">
        <label for="inpPlateTotal" style="font-weight:600">Carga total</label>
        <div class="unit-wrap">
          <input type="number" id="inpPlateTotal" value="${initialKg}" step="2.5" min="0" inputmode="decimal">
          <span class="unit">kg</span>
        </div>
      </div>
      <div id="plateResultBox" class="glass pad" style="min-height:76px"></div>
    `;
        this._sheet.open(content);
        const inp = document.querySelector('#inpPlateTotal');
        const resBox = document.querySelector('#plateResultBox');
        const barSeg = document.querySelector('#plateBarSeg');
        const updatePlates = () => {
            const targetKg = parseFloat(String(inp ? inp.value : initialKg).replace(',', '.')) || 0;
            const res = PlateCalculatorModel.calculatePlates(targetKg, barKg);
            if (targetKg < barKg) {
                resBox.innerHTML = `<span style="color:var(--bad);font-size:13px">A carga mínima é o peso da barra (${barKg} kg).</span>`;
                return;
            }
            if (!res.plates.length) {
                resBox.innerHTML = `<span style="font-size:13.5px">${barKg > 0 ? `Somente a barra pura (${barKg} kg), sem anilhas.` : 'Informe uma carga acima de 0 kg.'}</span>`;
                return;
            }
            const plateDiscs = res.plates.flatMap(p => Array.from({ length: p.count }, () => p.kg));
            const discHeight = kg => (kg >= 20 ? 44 : kg >= 15 ? 38 : kg >= 10 ? 32 : kg >= 5 ? 26 : 20);
            resBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
          <b>Cada lado da barra</b>
          <span class="num" style="font-weight:700;color:var(--accent)">${res.perSideTotalKg} kg / lado</span>
        </div>
        <div class="plate-bar-vis" aria-hidden="true">
          <span class="plate-sleeve"></span>
          ${plateDiscs.map(kg => `<span class="plate-disc p-${String(kg).replace('.', '_')}" style="height:${discHeight(kg)}px"><span>${kg}</span></span>`).join('')}
          <span class="plate-tip"></span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
          ${res.plates.map(p => `
            <span class="badge" style="padding:5px 10px;border-radius:10px">
              ${p.count}× <b>${p.kg} kg</b>
            </span>
          `).join('')}
        </div>
        <div style="font-size:12px;color:var(--soft);margin-top:10px">Total atingido: <b style="color:var(--ink)">${res.achievedTotalKg} kg</b> (barra ${barKg} kg + ${res.perSideTotalKg * 2} kg em anilhas)</div>
      `;
        };
        if (barSeg) {
            barSeg.addEventListener('click', e => {
                const b = e.target.closest('button[data-bar]');
                if (!b)
                    return;
                barKg = Number(b.dataset.bar);
                barSeg.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
                updatePlates();
            });
        }
        if (inp)
            inp.addEventListener('input', updatePlates);
        updatePlates();
    }
    /** Salva o plano de hoje como ficha (pede só o nome) */
    openSaveFichaSheet() {
        this._sheet.open(`
      <h3 id="shT">Salvar como ficha</h3>
      <div class="form">
        <div class="f"><label for="fN">Nome da ficha</label><input id="fN" type="text" maxlength="${MAX_FICHA_NAME}" placeholder="Ex.: Treino A · Peito e tríceps" autocomplete="off"></div>
        <div class="err" id="fErr" role="alert"></div>
        <button type="button" class="btn pri" id="fOk">Salvar ficha</button>
      </div>`);
        const input = document.querySelector('#fN');
        const save = () => {
            const r = this._fichas.saveFromPlan(input.value);
            if (r.error) {
                document.querySelector('#fErr').textContent = r.error;
                input.focus();
                return;
            }
            this._sheet.close();
            this._toast.show('Ficha salva');
            this.render();
        };
        document.querySelector('#fOk').onclick = save;
        input.addEventListener('keydown', e => { if (e.key === 'Enter')
            save(); });
        input.focus();
    }
    renderHistoryView() {
        const state = this._storage.loadState();
        const histEl = document.querySelector('#hist');
        const hCnt = document.querySelector('#hCnt');
        if (!histEl)
            return;
        const log = this._workoutService.listHistory();
        if (hCnt)
            hCnt.textContent = `${log.length} treino${log.length === 1 ? '' : 's'} registrado${log.length === 1 ? '' : 's'}`;
        if (!log.length) {
            histEl.innerHTML = '<div class="empty">Nenhum treino registrado.</div>';
            return;
        }
        const esc = FormatUtils.escapeHtml;
        histEl.innerHTML = log.map(w => {
            const groups = [...new Set((w.ex || []).map(e => (MUSCLE_BY_ID[e.m] || {}).r).filter(Boolean))];
            const ns = (w.ex || []).reduce((a, e) => a + (e.sets || []).length, 0);
            const vol = WorkoutLogModel.volumeOf(w);
            const date = new Date(w.t).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
            const nex = (w.ex || []).length;
            const parts = [
                date,
                `${nex} exercício${nex === 1 ? '' : 's'}`,
                `${ns} série${ns === 1 ? '' : 's'}`
            ];
            if (w.min)
                parts.push(`${w.min} min`, `${FormatUtils.formatNumber(w.kcal || 0)} kcal`, `MET ${FormatUtils.formatNumber(w.met || state.met || 3.5, 1)}`);
            if (vol)
                parts.push(`${FormatUtils.formatNumber(vol)} kg de volume`);
            return `
        <div class="exrow">
          <div class="t" data-lg="${esc(w.id)}" style="cursor:pointer" role="button" tabindex="0" aria-label="Corrigir treino de ${esc(date)}">
            <b>${esc(groups.join(', ') || 'Treino')}</b>
            <small class="num" style="white-space:normal;overflow:visible;text-overflow:clip">${esc(parts.join(" · "))}</small>
          </div>
          <button type="button" class="del" data-rmw="${esc(w.id)}" aria-label="Apagar treino">${Icons.close()}</button>
        </div>`;
        }).join('');
    }
    renderFichasView() {
        const el = document.querySelector('#tv-fichas');
        if (!el)
            return;
        const F = this._fichas.list();
        el.innerHTML = `
      <div class="hdr2" style="margin-bottom:10px">
        <small>${F.length} ficha${F.length === 1 ? '' : 's'} salva${F.length === 1 ? '' : 's'}</small>
        <button type="button" class="btn pri sm w" id="btnNewFicha" style="display:inline-flex;align-items:center;gap:6px">
          ${Icons.plus(16)}
          Nova ficha
        </button>
      </div>
      ${F.length
            ? F.map(f => {
                const ns = f.itens.reduce((a, i) => a + i.sets, 0);
                return `
                <details class="glass fcard-box">
                  <summary class="fcard-head">
                    <div class="t">
                      <b>${escapeHtml(f.nome)}</b>
                      <small>${f.itens.length} exercício${f.itens.length === 1 ? '' : 's'} · ${ns} séries</small>
                    </div>
                    <div class="fcard-actions">
                      <button type="button" class="btn pri sm w" data-fuse="${escapeHtml(f.id)}">Usar hoje</button>
                      <button type="button" class="ib-xs" data-fedit="${escapeHtml(f.id)}" aria-label="Editar ficha ${escapeHtml(f.nome)}" title="Editar ficha">${Icons.get('pencil', 17)}</button>
                      <button type="button" class="ib-xs dng" data-fdel="${escapeHtml(f.id)}" aria-label="Excluir ficha ${escapeHtml(f.nome)}" title="Excluir ficha">${Icons.get('trash-2', 17)}</button>
                    </div>
                  </summary>
                  <div class="fcard-body">
                    ${f.itens
                    .map(it => `<div class="fcard-it"><span>${escapeHtml(it.n)}</span><b class="num">${it.sets}×</b></div>`)
                    .join('')}
                  </div>
                </details>`;
            }).join('')
            : '<div class="glass empty">Nenhuma ficha ainda. Toque em <b>+ Nova ficha</b> acima ou monte o treino em Hoje e toque em "Salvar como ficha".</div>'}
    `;
        el.onclick = e => {
            if (e.target.closest('#btnNewFicha')) {
                this._fichaEditor.open(null);
                return;
            }
            const use = e.target.closest('[data-fuse]');
            if (use) {
                e.preventDefault();
                const r = this._fichas.useToday(use.dataset.fuse);
                if (r.error) {
                    this._toast.show(r.error);
                    return;
                }
                this._switchSubtab('hoje');
                this._toast.show(`Ficha "${r.ficha.nome}" carregada no treino de hoje`, r.previous.length ? () => { this._fichas.restorePlan(r.previous); this.renderPlanView(); } : null);
                return;
            }
            const edit = e.target.closest('[data-fedit]');
            if (edit) {
                e.preventDefault();
                this._fichaEditor.open(edit.dataset.fedit);
                return;
            }
            const del = e.target.closest('[data-fdel]');
            if (del) {
                e.preventDefault();
                const r = this._fichas.remove(del.dataset.fdel);
                this.renderFichasView();
                if (r) {
                    this._toast.show(`Ficha "${r.ficha.nome}" excluída`, () => {
                        this._fichas.restore(r.ficha, r.index);
                        this.renderFichasView();
                    });
                }
            }
        };
    }
    renderExercisesView() {
        const el = document.querySelector('#tv-ex');
        if (!el)
            return;
        const all = this._exerciseService.getAllExercises();
        const muscleName = id => (MUSCLE_BY_ID[id] || {}).n || '';
        const categories = [...MUSCLE_CATEGORIES, ['Cardio / aquecimento', 'Cardio / outros']];
        if (!el.querySelector('#exSearchInp')) {
            el.innerHTML = `
        <div class="hdr2" style="margin-bottom:10px">
          <small id="exCountLbl"></small>
          <button type="button" class="btn pri sm w" id="btnNewEx" style="display:inline-flex;align-items:center;gap:6px">
            ${Icons.plus(16)}
            Novo exercício
          </button>
        </div>
        <div class="pk" style="margin-bottom:10px">
          ${Icons.get('search', 20)}
          <input class="pkq" id="exSearchInp" type="search" placeholder="Buscar exercício ou músculo…" autocomplete="off" aria-label="Buscar exercício ou músculo" value="${escapeHtml(this._exQuery)}">
        </div>
        <div class="tabs excat-row" id="exCatTabs" role="group" aria-label="Filtrar por grupo muscular">
          ${categories
                .map(([k, lbl]) => `<button type="button" data-ecat="${escapeHtml(k)}" aria-pressed="${k === this._exCat}" class="${k === this._exCat ? 'on' : ''}">${escapeHtml(lbl)}</button>`)
                .join('')}
        </div>
        <div class="glass list" id="exCatalogList" style="margin-top:10px"></div>
      `;
            const inp = el.querySelector('#exSearchInp');
            if (inp) {
                inp.addEventListener('input', () => {
                    this._exQuery = inp.value;
                    this._persistUiPatch({ exQuery: this._exQuery });
                    this._paintExercisesList();
                });
            }
            const catTabs = el.querySelector('#exCatTabs');
            if (catTabs) {
                catTabs.addEventListener('click', e => {
                    const btn = e.target.closest('button[data-ecat]');
                    if (!btn)
                        return;
                    this._exCat = btn.dataset.ecat;
                    this._persistUiPatch({ exCat: this._exCat });
                    catTabs.querySelectorAll('button[data-ecat]').forEach(b => {
                        const on = b === btn;
                        b.setAttribute('aria-pressed', String(on));
                        b.classList.toggle('on', on);
                    });
                    this._paintExercisesList();
                });
            }
            const btnNew = el.querySelector('#btnNewEx');
            if (btnNew)
                btnNew.onclick = () => this._exerciseEditor.open(null);
            const listBox = el.querySelector('#exCatalogList');
            if (listBox) {
                listBox.addEventListener('click', e => {
                    const addBtn = e.target.closest('[data-ex-add]');
                    if (addBtn) {
                        const r = this._plan.toggleExercise(addBtn.dataset.exAdd);
                        if (r.removed) {
                            this._toast.show('Removido do treino de hoje', () => {
                                this._plan.restoreAt(r.item, r.index);
                                this._paintExercisesList();
                            });
                        }
                        else {
                            this._toast.show(r.added ? 'Adicionado ao treino de hoje' : 'Exercício não encontrado');
                        }
                        this._paintExercisesList();
                        return;
                    }
                    const mediaBtn = e.target.closest('[data-ex-media]');
                    if (mediaBtn) {
                        this.openExerciseMedia(mediaBtn.dataset.exMedia);
                        return;
                    }
                    const editBtn = e.target.closest('[data-ex-edit]');
                    if (editBtn) {
                        this._exerciseEditor.open(editBtn.dataset.exEdit);
                        return;
                    }
                    const delBtn = e.target.closest('[data-ex-del]');
                    if (delBtn) {
                        const snap = this._exerciseService.removeWithSnapshot(delBtn.dataset.exDel);
                        this._paintExercisesList();
                        if (this._picker)
                            this._picker.refresh();
                        if (snap) {
                            this._toast.show(`Exercício "${snap.name}" excluído.`, () => {
                                this._exerciseService.restoreSnapshot(snap);
                                this._paintExercisesList();
                                if (this._picker)
                                    this._picker.refresh();
                            });
                        }
                    }
                });
            }
        }
        this._paintExercisesList(all, muscleName);
    }
    _paintExercisesList(allOverride = null, muscleNameOverride = null) {
        const all = allOverride || this._exerciseService.getAllExercises();
        const muscleName = muscleNameOverride || (id => (MUSCLE_BY_ID[id] || {}).n || '');
        const listBox = document.querySelector('#exCatalogList');
        const countLbl = document.querySelector('#exCountLbl');
        if (!listBox)
            return;
        let filtered = ExerciseSearchModel.filter(all, this._exQuery, muscleName);
        if (this._exCat !== 'all') {
            filtered = filtered.filter(e => {
                const m = e.primaryMuscleId && MUSCLE_BY_ID[e.primaryMuscleId];
                const cat = (m && m.c) || e.group || 'Cardio / aquecimento';
                if (this._exCat === 'Cardio / aquecimento') {
                    return !MUSCLE_CATEGORIES.slice(1).some(([k]) => k === cat);
                }
                return cat === this._exCat;
            });
        }
        if (countLbl) {
            const baseTxt = filtered.length === all.length
                ? `${all.length} exercícios cadastrados`
                : `${filtered.length} de ${all.length} exercícios`;
            const deletedCount = Array.isArray(this._storage.loadState().exDel) ? this._storage.loadState().exDel.length : 0;
            countLbl.innerHTML =
                baseTxt +
                    (deletedCount > 0
                        ? ` · <button type="button" class="link" id="btnRestoreDeletedEx">Restaurar ${deletedCount} excluído${deletedCount === 1 ? '' : 's'}</button>`
                        : '');
            const btnRest = countLbl.querySelector('#btnRestoreDeletedEx');
            if (btnRest) {
                btnRest.onclick = () => {
                    const n = this._exerciseService.restoreAllDeleted();
                    this._toast.show(`${n} exercício${n === 1 ? '' : 's'} restaurado${n === 1 ? '' : 's'} no catálogo.`);
                    this._paintExercisesList();
                };
            }
        }
        if (!filtered.length) {
            listBox.innerHTML = '<div class="empty">Nenhum exercício encontrado. Use <b>+ Novo exercício</b> para cadastrar.</div>';
            return;
        }
        const inPlan = new Set(this._plan.getPlan().map(p => p.n));
        listBox.innerHTML = filtered
            .map(e => {
            const mName = muscleName(e.primaryMuscleId);
            const sub = [mName || e.group, e.defaultSeriesRaw].filter(Boolean).join(' · ');
            const tag = e.isCustom
                ? '<span class="tag-mini">Meu</span>'
                : e.isEdited
                    ? '<span class="tag-mini">Editado</span>'
                    : '';
            const selected = inPlan.has(e.name);
            const media = sharedExerciseMediaStore.getCached(e.id);
            const muscleObj = e.primaryMuscleId ? MUSCLE_CATALOG.find(m => m.id === e.primaryMuscleId) : null;
            const thumbHtml = media
                ? `<button type="button" class="ex-thumb" data-ex-media="${escapeHtml(e.id)}" aria-label="Ver mídia de ${escapeHtml(e.name)}">${ExerciseEditorSheet.renderMediaElement(media, 'ex-thumb-el')}</button>`
                : muscleObj
                    ? `<span class="ex-thumb ex-thumb-anat" aria-hidden="true">${MuscleFigureRenderer.renderMuscleImage(muscleObj, { size: 'card' })}</span>`
                    : `<span class="ex-thumb ex-thumb-ic" aria-hidden="true">${Icons.get('dumbbell', 20)}</span>`;
            return `
          <div class="exrow">
            ${thumbHtml}
            <div class="t">
              <b>${escapeHtml(e.name)} ${tag}</b>
              <small>${escapeHtml(sub)}</small>
            </div>
            <div class="ex-card-actions">
              <button type="button" class="btn ${selected ? 'pri' : 'sec'} sm w" data-ex-add="${escapeHtml(e.name)}" aria-pressed="${selected}" aria-label="${selected ? 'Desmarcar' : 'Adicionar'} ${escapeHtml(e.name)} no treino de hoje" title="${selected ? 'Toque para desmarcar do treino de hoje' : 'Adicionar ao treino de hoje'}">${selected ? 'No treino' : '+ Hoje'}</button>
              <button type="button" class="ib-xs" data-ex-edit="${escapeHtml(e.id)}" aria-label="Editar ${escapeHtml(e.name)}" title="Editar exercício">${Icons.get('pencil', 17)}</button>
              <button type="button" class="ib-xs dng" data-ex-del="${escapeHtml(e.id)}" aria-label="Excluir ${escapeHtml(e.name)}" title="Excluir exercício">${Icons.get('trash-2', 17)}</button>
            </div>
          </div>`;
        })
            .join('');
    }
}
