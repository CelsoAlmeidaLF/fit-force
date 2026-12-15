// @ts-nocheck
import { CalorieCalculatorModel } from '../../domain/models/CalorieCalculatorModel.js';
import { WeeklySummaryModel } from '../../domain/models/WeeklySummaryModel.js';
import { MUSCLE_CATALOG, MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES, PUSH_GROUPS, PULL_GROUPS } from '../../domain/catalogs/ExerciseCatalog.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
const esc = FormatUtils.escapeHtml;
const nf = (n, d = 0) => FormatUtils.formatNumber(n, d);
const CATS = MUSCLE_CATEGORIES.slice(1);
/**
 * Controller da aba "Semana": gasto, exercícios que mais gastaram, séries por grupo,
 * equilíbrio empurrar x puxar, evolução de carga e músculos sem treino.
 */
export class WeekViewController {
    constructor(storageAdapter, readinessService, exerciseService, bottomSheet, workoutService) {
        this._storage = storageAdapter;
        this._readiness = readinessService;
        this._exerciseService = exerciseService;
        this._sheet = bottomSheet;
        this._workout = workoutService;
        this._evoExercise = '';
        this._evoMetric = 'kg';
    }
    init() {
        const root = document.querySelector('#v-semana');
        root.addEventListener('click', e => {
            if (e.target.closest('[data-calinfo]')) {
                this.openCalorieExplanationModal();
                return;
            }
            const m = e.target.closest('.segc[data-for="evoM"] button[data-v]');
            if (m) {
                this._evoMetric = m.dataset.v;
                this.render();
            }
        });
        root.addEventListener('change', e => {
            if (e.target.id === 'evS') {
                this._evoExercise = e.target.value;
                this.render();
            }
        });
        window.addEventListener('resize', () => this._drawEvolution());
    }
    render() {
        const state = this._storage.loadState();
        const log = state.log || [];
        this._renderKcal(state, log);
        this._renderVolume(log);
        this._renderEvolution(state);
        this._renderNeglected(log);
    }
    _renderKcal(state, log) {
        const t = WeeklySummaryModel.totals(log);
        const weightKg = this._workout.resolveBodyWeight(state);
        const met = state.met || 3.5;
        const top = WeeklySummaryModel.topExercises(log, w => this._workout.kcalPerExercise(w, state));
        const linked = state.sync !== false && this._storage.getCrossAppWeight() !== null;
        document.querySelector('#kcBox').innerHTML = `
      <div class="kc glass"><div><small>Calorias</small><b class="num">${nf(t.kcal)} kcal</b></div><div><small>Tempo</small><b class="num">${t.timeText}</b></div><div><small>Treinos</small><b class="num">${t.count}</b></div></div>
      <p class="note">Estimativa: MET ${nf(met, 1)} (${CalorieCalculatorModel.MET_LEVELS[met] || ''}) × ${nf(weightKg, 1)} kg × tempo de treino. ${linked ? 'Somado no diário do Fit Systekna.' : ''} <button type="button" class="link" data-calinfo="1" style="padding:0">Como calculamos</button></p>
      ${top.length ? `<div class="sec-h" style="margin-top:14px"><b>Exercícios que mais gastaram</b><span class="note" style="margin:0">7 dias</span></div>
      <div class="glass list">${top.map((x, i) => `<div class="kx"><div class="t"><b>${i + 1}. ${esc(x.name)}</b></div><span class="v num">≈ ${nf(x.kcal)} kcal</span></div>`).join('')}</div>` : ''}`;
    }
    _renderVolume(log) {
        const v = WeeklySummaryModel.setsByCategory(log, MUSCLE_BY_ID, CATS, PUSH_GROUPS, PULL_GROUPS);
        const { from, to } = WeeklySummaryModel.REFERENCE_BAND;
        document.querySelector('#vol').innerHTML = CATS.map(([k, l]) => `<div class="vbar"><span>${l}</span><div class="tr"><span class="band" style="--a:${from / v.max * 100}%;--w:${(to - from) / v.max * 100}%"></span><i style="--v:${v.sets[k] / v.max * 100}%"></i></div><b class="num" style="text-align:right">${v.sets[k]}</b></div>`).join('');
        const total = v.push + v.pull;
        document.querySelector('#balBox').innerHTML = total
            ? `<div style="display:flex;justify-content:space-between;font-size:14px"><b>Empurrar ${v.push}</b><b>Puxar ${v.pull}</b></div>
         <div class="bal"><i style="width:${v.push / total * 100}%;background:var(--accent)"></i><i style="width:${v.pull / total * 100}%;background:var(--fire)"></i></div>
         <small style="color:var(--soft)">${WeeklySummaryModel.balanceHint(v.push, v.pull)}</small>`
            : '<div class="empty" style="padding:8px">Sem treinos nos últimos 7 dias.</div>';
    }
    _renderEvolution(state) {
        const hc = state.hc || {};
        const names = Object.keys(hc).filter(n => (hc[n] || []).length).sort((a, b) => a.localeCompare(b, 'pt'));
        if (!names.includes(this._evoExercise))
            this._evoExercise = names[0] || '';
        const el = document.querySelector('#evo');
        if (!names.length) {
            el.innerHTML = '<div class="glass empty">Conclua treinos anotando a carga das séries para ver a evolução.</div>';
            return;
        }
        const H = hc[this._evoExercise];
        const val = h => (this._evoMetric === 'e1' ? (h.e1 || h.kg) : h.kg);
        const ini = val(H[0]);
        const last = val(H[H.length - 1]);
        const up = last >= ini;
        el.innerHTML = `
      <div class="f"><label for="evS">Exercício</label><select id="evS">${names.map(n => `<option${n === this._evoExercise ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div style="margin-top:10px"><div class="segc" data-for="evoM" role="group">${[['kg', 'Carga máxima'], ['e1', '1RM estimado']].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === this._evoMetric}">${l}</button>`).join('')}</div></div>
      <div class="glass pad" style="margin-top:10px"><div class="mini" style="margin:0 0 12px"><div><small>Inicial</small><b class="num">${nf(ini, 1)} kg</b></div><div><small>Atual</small><b class="num">${nf(last, 1)} kg</b></div><div><small>Evolução</small><b class="num" style="color:var(${up ? '--ok' : '--bad'})">${up ? '+' : ''}${nf(last - ini, 1)} kg</b></div></div>
      <div class="evo"><svg id="evoSvg" role="img" aria-label="Evolução de carga de ${esc(this._evoExercise)}"></svg></div>
      ${this._evoMetric === 'e1' ? '<small style="color:var(--soft);display:block;margin-top:8px">1RM estimado (fórmula de Epley): a carga que você levantaria uma única vez. Use como referência de força, sem testar o máximo sem orientação.</small>' : ''}</div>`;
        requestAnimationFrame(() => this._drawEvolution());
    }
    _drawEvolution() {
        const s = document.querySelector('#evoSvg');
        if (!s)
            return;
        const W = s.clientWidth;
        const Hh = s.clientHeight;
        const H = (this._storage.loadState().hc || {})[this._evoExercise] || [];
        if (!W || !H.length)
            return;
        const ks = H.map(h => (this._evoMetric === 'e1' ? (h.e1 || h.kg) : h.kg));
        const lo = Math.floor(Math.min(...ks) * 0.9);
        const hi = Math.ceil(Math.max(...ks) * 1.08) || 1;
        const L = 34;
        const R = 10;
        const T = 12;
        const B = 22;
        const n = H.length;
        const X = i => (n === 1 ? (L + W - R) / 2 : L + i / (n - 1) * (W - L - R));
        const Y = k => T + (hi - k) / ((hi - lo) || 1) * (Hh - T - B);
        const pts = H.map((h, i) => [X(i), Y(ks[i])]);
        const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
        const dBR = d => FormatUtils.formatDateBr(d).slice(0, 5);
        s.innerHTML = [lo, Math.round((lo + hi) / 2), hi].map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${t}</text>`).join('')
            + `<path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${H[i].pr ? 'var(--ok)' : 'var(--accent)'}" stroke="#fff" stroke-width="1.5"/>`).join('')}`
            + `<text x="${L}" y="${Hh - 4}">${dBR(H[0].d)}</text>${n > 1 ? `<text x="${W - R}" y="${Hh - 4}" text-anchor="end">${dBR(H[n - 1].d)}</text>` : ''}`;
    }
    _renderNeglected(log) {
        const by = WeeklySummaryModel.neglectedByCategory(log, MUSCLE_CATALOG, CATS);
        document.querySelector('#esq').innerHTML = by.length
            ? by.map(x => `<div class="exrow"><div class="t"><b>${esc(x.label)}</b><small>${x.list.slice(0, 4).map(m => esc(m.n)).join(', ')}${x.list.length > 4 ? ' e mais ' + (x.list.length - 4) : ''}</small></div><span class="num" style="color:var(--soft);font-size:13px">${x.list.length}</span></div>`).join('')
            : '<div class="empty">Todos os músculos foram treinados nas últimas 2 semanas.</div>';
    }
    openCalorieExplanationModal() {
        const content = `
      <h3 style="margin-top:0">Como calculamos as calorias</h3>
      <p style="font-size:13px;color:var(--soft)">O cálculo baseia-se no Compêndio de Atividades Físicas (Herrmann SD et al., 2024):</p>
      <div class="glass pad" style="font-family:var(--font-mono);font-size:12px;margin:12px 0">
        kcal = MET × Peso (kg) × Duração (min) / 60
      </div>
      <table style="width:100%;font-size:12px;border-collapse:collapse;margin:12px 0">
        <tr style="border-bottom:1px solid var(--line);text-align:left">
          <th style="padding:6px">MET</th>
          <th style="padding:6px">Classificação</th>
          <th style="padding:6px">Exemplo</th>
        </tr>
        <tr style="border-bottom:1px solid var(--line)">
          <td style="padding:6px"><b>3.5</b></td>
          <td style="padding:6px">Leve</td>
          <td style="padding:6px">Musculação padrão com descansos normais</td>
        </tr>
        <tr style="border-bottom:1px solid var(--line)">
          <td style="padding:6px"><b>5.0</b></td>
          <td style="padding:6px">Moderado</td>
          <td style="padding:6px">Compostos pesados (Supino, Agachamento, Terra)</td>
        </tr>
        <tr>
          <td style="padding:6px"><b>6.0</b></td>
          <td style="padding:6px">Vigoroso</td>
          <td style="padding:6px">Circuitos intensos e descanso curto</td>
        </tr>
      </table>
      <button type="button" class="btn pri block" id="btnCloseCalInfo">Entendido</button>
    `;
        this._sheet.open(content);
        const btn = document.querySelector('#btnCloseCalInfo');
        if (btn) {
            btn.onclick = () => this._sheet.close();
        }
    }
}
