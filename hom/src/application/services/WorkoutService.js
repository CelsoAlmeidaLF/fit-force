// @ts-nocheck
import { WorkoutSession } from '../../domain/entities/WorkoutSession.js';
import { LiveWorkout } from '../../domain/entities/LiveWorkout.js';
import { CalorieCalculatorModel } from '../../domain/models/CalorieCalculatorModel.js';
import { HistoricalRecordsModel } from '../../domain/models/HistoricalRecordsModel.js';
import { SampleDataPolicy } from '../../domain/models/SampleDataPolicy.js';
import { WorkoutLogModel } from '../../domain/models/WorkoutLogModel.js';
import { MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
const DEFAULT_WEIGHT_KG = 80;
const MAX_LIVE_MINUTES = 240;
/**
 * Serviço de Aplicação: ciclo de vida do treino (em andamento -> concluído) e do histórico
 * (registrar, corrigir, excluir). Toda regra fica aqui/domínio; a UI só chama e desenha.
 */
export class WorkoutService {
    constructor(storageAdapter, exerciseService) {
        this._storage = storageAdapter;
        this._exerciseService = exerciseService;
        this._activeSession = null;
    }
    // ---------- contexto ----------
    restOf(state, name) {
        return (state.restEx && state.restEx[name]) || state.rest || 90;
    }
    /** Peso: o informado em Configurações, senão o do Fit Systekna, senão 80 kg. */
    resolveBodyWeight(state = this._storage.loadState()) {
        return Number(state.peso) || this._storage.getCrossAppWeight() || DEFAULT_WEIGHT_KG;
    }
    kcalOf(minutes, met, state = this._storage.loadState()) {
        return CalorieCalculatorModel.calculateTotalCalories(minutes, this.resolveBodyWeight(state), met || state.met || 3.5);
    }
    _ctx(state) {
        return {
            lookup: name => this._exerciseService.getExerciseByName(name),
            tipOf: id => (MUSCLE_BY_ID[id] ? MUSCLE_BY_ID[id].dica : ''),
            ult: state.ult || {},
            prog: state.prog || { on: true, inc: 2.5 },
            restOf: name => this.restOf(state, name)
        };
    }
    // ---------- treino em andamento ----------
    getActiveSession() {
        return this._activeSession;
    }
    /**
     * Inicia o treino. `planItems` são itens do plano ({ n, sets:número }); sem argumento usa o plano salvo.
     * Cada série nasce pré-preenchida com a última carga (+ progressão automática quando couber).
     */
    startSession(planItems = null, met = null) {
        const state = this._storage.loadState();
        const items = planItems || state.plan || [];
        this._activeSession = LiveWorkout.fromPlan(items, this._ctx(state), Date.now(), met || state.met || 3.5);
        return this._activeSession;
    }
    addExerciseToActiveSession(exerciseName, setsCount = 3) {
        if (!this._activeSession)
            return null;
        const state = this._storage.loadState();
        this._activeSession.exercises.push(LiveWorkout._buildExercise(exerciseName, setsCount, this._ctx(state)));
        return this._activeSession;
    }
    /** Alternativas para "Trocar": mesmo músculo principal primeiro, depois mesmo grupo (até 12). */
    alternativesFor(exIdx) {
        const e = this._activeSession && this._activeSession.exercises[exIdx];
        if (!e)
            return [];
        const all = this._exerciseService.getAllExercises();
        const cur = all.find(x => x.name === e.name);
        const sameMuscle = all.filter(x => x.name !== e.name && e.primaryMuscleId && x.primaryMuscleId === e.primaryMuscleId);
        const sameGroup = cur ? all.filter(x => x.name !== e.name && !sameMuscle.includes(x) && x.group === cur.group && x.primaryMuscleId) : [];
        return sameMuscle.concat(sameGroup).slice(0, 12);
    }
    swapActiveExercise(exIdx, newName) {
        const live = this._activeSession;
        if (!live || !live.exercises[exIdx] || !newName)
            return false;
        const state = this._storage.loadState();
        const replacement = LiveWorkout._buildExercise(newName, live.exercises[exIdx].sets.length, this._ctx(state));
        return live.swap(exIdx, replacement);
    }
    /** Ajusta o descanso do exercício (±15 s) e guarda para os próximos treinos, como no backup v1.6. */
    adjustActiveRest(exIdx, delta) {
        const live = this._activeSession;
        if (!live)
            return null;
        const rest = live.adjustRest(exIdx, delta);
        if (rest === null)
            return null;
        const state = this._storage.loadState();
        this.persistRest(state, live.exercises[exIdx].name, rest);
        this._storage.saveState(state);
        return rest;
    }
    persistRest(state, name, seconds) {
        state.restEx = state.restEx || {};
        if (seconds === (state.rest || 90))
            delete state.restEx[name];
        else
            state.restEx[name] = seconds;
    }
    cancelActiveSession() {
        this._activeSession = null;
    }
    /**
     * Conclui o treino. Só as séries marcadas como feitas entram no histórico.
     * @returns {{error:string}|{session:WorkoutSession, raw:object, prs:Array, perExerciseKcal:number[], volume:number, weightKg:number}}
     */
    finishSession({ now = Date.now() } = {}) {
        const live = this._activeSession;
        if (!live)
            return { error: 'Nenhum treino em andamento.' };
        const ex = live.completedExercises();
        if (!ex.length)
            return { error: 'Marque ao menos uma série concluída.' };
        const state = this._storage.loadState();
        const minutes = Math.max(1, Math.min(MAX_LIVE_MINUTES, Math.round((now - live.startedAt) / 60000)));
        const weightKg = this.resolveBodyWeight(state);
        const met = live.met || state.met || 3.5;
        const kcal = CalorieCalculatorModel.calculateTotalCalories(minutes, weightKg, met);
        // Recordes são medidos contra o histórico ANTES deste treino (e sem o exemplo).
        const cleanLog = (state.sample ? state.log.filter(w => !SampleDataPolicy.isSampleWorkout(w)) : state.log);
        const prs = HistoricalRecordsModel.findNewRecords(ex, HistoricalRecordsModel.compute(cleanLog).hc, HistoricalRecordsModel.isoDay(now));
        // O primeiro treino real remove só o exemplo; treinos reais já gravados ficam.
        SampleDataPolicy.clearIfSample(state);
        const raw = { id: FormatUtils.generateUid(), t: now, ex, min: minutes, met, kcal };
        state.log.push(raw);
        state.plan = [];
        this.recomputeHistoricalRecords(state);
        this._storage.saveState(state);
        this._syncSystekna(state, raw, false);
        this._activeSession = null;
        return {
            session: new WorkoutSession(raw),
            raw,
            prs,
            perExerciseKcal: this.kcalPerExercise(raw, state),
            volume: WorkoutService.volumeOf(raw),
            weightKg
        };
    }
    // ---------- derivados ----------
    recomputeHistoricalRecords(state) {
        const { hc, ult } = HistoricalRecordsModel.compute(state.log || []);
        state.hc = hc;
        state.ult = ult;
        return { hc, ult };
    }
    static volumeOf(w) {
        return WorkoutLogModel.volumeOf(w);
    }
    /** Calorias do treino divididas entre os exercícios (estimativa por tempo e tipo). */
    kcalPerExercise(w, state = this._storage.loadState()) {
        const exercises = (w.ex || []).map(x => ({ name: x.n, primaryMuscleId: x.m, sets: x.sets || [] }));
        const map = this._exerciseService.getExercisesMap();
        return CalorieCalculatorModel.calculatePerExerciseCalories({ caloriesBurned: w.kcal, met: w.met, exercises }, map, state.met || 3.5, state.rest || 90, {
            restOf: name => this.restOf(state, name),
            metOf: ex => {
                const m = MUSCLE_BY_ID[ex.primaryMuscleId || (map[ex.name] || {}).primaryMuscleId];
                return m ? CalorieCalculatorModel.getExerciseMet(ex.name, m.h) : 0;
            }
        });
    }
    /** Segundos estimados por exercício (usado no resumo "cerca de N min"). */
    estimateExerciseMinutes(w, state = this._storage.loadState()) {
        const map = this._exerciseService.getExercisesMap();
        return (w.ex || []).map(x => Math.max(1, Math.round(CalorieCalculatorModel.estimateExerciseSeconds(map[x.n], x.sets || [], this.restOf(state, x.n)) / 60)));
    }
    // ---------- histórico: registrar, corrigir, excluir ----------
    listHistory() {
        return [...(this._storage.loadState().log || [])].sort((a, b) => b.t - a.t);
    }
    _normalizeForm(form, state, now) {
        return WorkoutLogModel.normalize(form, { now, kcalOf: (min, met) => this.kcalOf(min, met, state) });
    }
    /** @returns {{error:string}|{workout:object}} */
    registerWorkout(form, now = Date.now()) {
        const state = this._storage.loadState();
        const r = this._normalizeForm(form, state, now);
        if (r.error)
            return r;
        SampleDataPolicy.clearIfSample(state);
        const workout = { id: FormatUtils.generateUid(), ...r.entry };
        state.log.push(workout);
        this._commit(state, workout, false);
        return { workout };
    }
    updateWorkout(id, form, now = Date.now()) {
        const state = this._storage.loadState();
        const orig = state.log.find(w => w.id === id);
        if (!orig)
            return { error: 'Treino não encontrado.' };
        const r = this._normalizeForm(form, state, now);
        if (r.error)
            return r;
        Object.assign(orig, r.entry);
        this._commit(state, orig, false);
        return { workout: orig };
    }
    /** Remove e devolve o treino com a posição, para o "Desfazer". */
    deleteWorkout(id) {
        const state = this._storage.loadState();
        const index = state.log.findIndex(w => w.id === id);
        if (index < 0)
            return null;
        const [workout] = state.log.splice(index, 1);
        this._commit(state, workout, true);
        return { workout, index };
    }
    restoreWorkout(workout, index) {
        const state = this._storage.loadState();
        if (state.log.some(w => w.id === workout.id))
            return false;
        state.log.splice(Math.min(index, state.log.length), 0, workout);
        this._commit(state, workout, false);
        return true;
    }
    _commit(state, workout, deleted) {
        this.recomputeHistoricalRecords(state);
        this._storage.saveState(state);
        this._syncSystekna(state, workout, deleted);
    }
    _syncSystekna(state, raw, deleted) {
        if (state.sync === false)
            return;
        try {
            this._storage.syncWithSystekna(new WorkoutSession(raw), deleted);
        }
        catch (e) {
            console.warn('[WorkoutService] Falha ao sincronizar com o Fit Systekna:', e);
        }
    }
}
