// @ts-nocheck
import { MUSCLE_CATALOG } from '../../domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES } from '../../domain/catalogs/ExerciseCatalog.js';
import { MuscleFigureRenderer } from '../components/MuscleFigureRenderer.js';
import { ExerciseEditorSheet } from '../components/ExerciseEditorSheet.js';
import { sharedExerciseMediaStore } from '../../infrastructure/storage/ExerciseMediaStore.js';
import { MuscleRecoveryModel } from '../../domain/models/MuscleRecoveryModel.js';
import { BodyReadinessModel } from '../../domain/models/BodyReadinessModel.js';
import { WeeklySummaryModel } from '../../domain/models/WeeklySummaryModel.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
const esc = FormatUtils.escapeHtml;
/**
 * Controller da aba "Músculos": catálogo com foto, selo de status em texto e ficha do músculo.
 */
export class MusclesViewController {
    constructor(storageAdapter, readinessService, exerciseService, muscleSheets) {
        this._storage = storageAdapter;
        this._readiness = readinessService;
        this._exercises = exerciseService;
        this._muscleSheets = muscleSheets;
        this._category = 'all';
        this._query = '';
        this._region = '';
    }
    _persistUi() {
        try {
            if (typeof sessionStorage === 'undefined')
                return;
            const cur = JSON.parse(sessionStorage.getItem('fit_forca_ui_v1') || '{}');
            sessionStorage.setItem('fit_forca_ui_v1', JSON.stringify({
                ...cur,
                musCat: this._category,
                musReg: this._region,
                musQuery: this._query
            }));
        }
        catch (_) { }
    }
    init() {
        const mqEl = document.querySelector('#mq');
        if (mqEl && this._query)
            mqEl.value = this._query;
        mqEl.addEventListener('input', e => {
            this._query = e.target.value || '';
            this._persistUi();
            this.render();
        });
        document.querySelector('#catTabs').addEventListener('click', e => {
            const btn = e.target.closest('button[data-v]');
            if (!btn)
                return;
            this._category = btn.dataset.v;
            this._region = '';
            this._persistUi();
            btn.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
            this.render();
        });
        document.querySelector('#mgrid').addEventListener('click', e => {
            const card = e.target.closest('.mcard[data-mus]');
            if (card)
                this._muscleSheets.openMuscle(card.dataset.mus);
        });
        document.querySelector('#regBox').addEventListener('click', e => {
            if (e.target.closest('#regClr')) {
                this._region = '';
                this._persistUi();
                this.render();
            }
        });
    }
    /** Vindo do mapa do corpo: filtra pela região tocada */
    filterByRegion(regionId) {
        this._region = regionId;
        this._category = 'all';
        this._query = '';
        this._persistUi();
        const q = document.querySelector('#mq');
        if (q)
            q.value = '';
    }
    render() {
        const state = this._storage.loadState();
        const fatigue = this._readiness.getFatigueMap();
        const q = FormatUtils.normalizeText(this._query.trim());
        document.querySelector('#catTabs').innerHTML = `<div class="tabs" data-for="cat" role="group" aria-label="Região do corpo">${MUSCLE_CATEGORIES.map(([id, label]) => `<button type="button" data-v="${id}" aria-pressed="${id === this._category}">${label}</button>`).join('')}</div>`;
        document.querySelector('#regBox').innerHTML = this._region
            ? `<div class="rfil"><span class="t">Região: ${esc(BodyReadinessModel.regionName(this._region))}</span><button type="button" class="link" id="regClr" style="padding:0">Limpar</button></div>` : '';
        const list = MUSCLE_CATALOG.filter(m => {
            if (this._category !== 'all' && m.c !== this._category)
                return false;
            if (this._region && !m.reg.includes(this._region))
                return false;
            if (!q)
                return true;
            const ex = this._exercises.getExercisesForMuscle(m.id).map(e => e.name).join(' ');
            return FormatUtils.normalizeText(`${m.n} ${m.r} ${ex}`).includes(q);
        });
        const volMap = WeeklySummaryModel.setsByMuscle(state.log || [], MUSCLE_CATALOG);
        document.querySelector('#mcnt').textContent = `${list.length} músculo${list.length === 1 ? '' : 's'}`;
        document.querySelector('#mgrid').innerHTML = list.length ? list.map(m => {
            const st = MuscleRecoveryModel.getMuscleStatus(m.id, fatigue, state.stO);
            const mv = volMap[m.id] || { sets: 0, band: 'none' };
            const volBadge = mv.sets > 0 ? ` · ${FormatUtils.formatNumber(mv.sets, mv.sets % 1 ? 1 : 0)} sér/7d` : '';
            const customMedia = sharedExerciseMediaStore.getCached(`muscle:${m.id}`);
            const figHtml = customMedia
                ? ExerciseEditorSheet.renderMediaElement(customMedia, 'mimg-custom')
                : MuscleFigureRenderer.renderMuscleImage(m, { size: 'card' });
            return `<button type="button" class="mcard" data-mus="${m.id}" aria-label="${esc(m.n)}: ${esc(st.label)}">
        <div class="mimg">${figHtml}<span class="st">${MuscleFigureRenderer.statusBadge(st.key)}${esc(MuscleFigureRenderer.statusPillText(st))}</span></div>
        <b>${esc(m.n)}</b><small>${esc(m.r)}${volBadge}</small></button>`;
        }).join('') : '<div class="glass empty" style="grid-column:1/-1">Nada encontrado.</div>';
    }
}
