// @ts-nocheck
import { MUSCLE_CATALOG, MUSCLE_BY_ID, getMuscleByName } from '../../domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES, MOVEMENT_PATTERNS } from '../../domain/catalogs/ExerciseCatalog.js';
import { MuscleRecoveryModel } from '../../domain/models/MuscleRecoveryModel.js';
import { WeeklySummaryModel } from '../../domain/models/WeeklySummaryModel.js';
import { ExerciseMediaModel } from '../../domain/models/ExerciseMediaModel.js';
import { sharedExerciseMediaStore } from '../../infrastructure/storage/ExerciseMediaStore.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { MuscleFigureRenderer } from './MuscleFigureRenderer.js';
import { ExerciseEditorSheet } from './ExerciseEditorSheet.js';
import { Icons } from './Icons.js';
const esc = FormatUtils.escapeHtml;
const nf = FormatUtils.formatNumber;
const REC_MIN = 12;
const REC_MAX = 168;
const REC_STEP = 6;
/**
 * Folhas (bottom sheets) de prontidão: ficha do músculo, ajuste de status de todos os músculos e
 * intervalo de recuperação. Usadas pelas abas Hoje, Músculos e Treino.
 */
export class MuscleSheets {
    constructor({ storage, readiness, exerciseService, planService, sheet, toast, onChange }) {
        this._storage = storage;
        this._readiness = readiness;
        this._exercises = exerciseService;
        this._plan = planService;
        this._sheet = sheet;
        this._toast = toast;
        this._onChange = onChange || (() => { });
    }
    _status(id) {
        return this._readiness.getMuscleStatus(id);
    }
    _addButton(name, inPlan) {
        return `<button type="button" class="addb${inPlan ? ' on' : ''}" data-addx="${esc(name)}" aria-pressed="${inPlan}" aria-label="${inPlan ? 'Desmarcar' : 'Adicionar'} ${esc(name)} do treino">${Icons.get(inPlan ? 'check' : 'plus', 20)}</button>`;
    }
    /** Ficha completa do músculo */
    openMuscle(id) {
        const m = MUSCLE_BY_ID[id];
        if (!m)
            return;
        const s = this._status(id);
        const state = this._storage.loadState();
        const col = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', new: 'var(--track)' }[s.key];
        const exs = this._exercises.getExercisesForMuscle(id);
        const planNames = new Set((state.plan || []).map(p => p.n));
        const recH = (state.recH || {})[id] || m.h;
        const o = (state.stO || {})[id];
        const pct = s.key === 'new' ? 0 : s.percent * 100;
        const hint = s.key === 'ok' ? 'Recuperado: pode treinar com carga normal.'
            : s.key === 'new' ? 'Registre um treino para acompanhar a recuperação.'
                : 'Treine outros grupos ou faça apenas mobilidade.';
        const volMap = WeeklySummaryModel.setsByMuscle(state.log || [], MUSCLE_CATALOG);
        const mv = volMap[id] || { sets: 0, band: 'none' };
        const volPct = Math.min(100, (mv.sets / WeeklySummaryModel.REFERENCE_BAND.to) * 100);
        const volCol = { ideal: 'var(--ok)', low: 'var(--warn)', high: 'var(--bad)', none: 'var(--track)' }[mv.band];
        const volLabel = {
            ideal: 'Na faixa ideal (10–20 séries)',
            low: `Faltam ${nf(Math.max(0, WeeklySummaryModel.REFERENCE_BAND.from - mv.sets), 1)} séries para o mínimo ideal`,
            high: 'Acima de 20 séries na semana — monitore fadiga',
            none: 'Nenhuma série válida nos últimos 7 dias'
        }[mv.band];
        const customMedia = sharedExerciseMediaStore.getCached(`muscle:${id}`);
        const heroHtml = customMedia
            ? ExerciseEditorSheet.renderMediaElement(customMedia, 'dhero-custom')
            : MuscleFigureRenderer.renderMuscleImage(m, { size: 'detail' });
        this._sheet.open(`
      <div class="dhero">${heroHtml}</div>
      <div class="mus-media-bar">
        <label class="btn sec sm flex1" style="cursor:pointer;position:relative;overflow:hidden">
          ${Icons.get('upload', 15)}
          <span>${customMedia ? 'Trocar imagem / GIF / vídeo' : 'Subir imagem, GIF ou vídeo'}</span>
          <input type="file" id="musMediaInp" accept="${ExerciseMediaModel.ACCEPT_ATTR}" style="position:absolute;inset:0;opacity:0;cursor:pointer">
        </label>
        ${customMedia ? `<button type="button" class="btn dng sm auto" id="musMediaRm" aria-label="Restaurar imagem padrão">${Icons.get('trash-2', 15)}</button>` : ''}
      </div>
      <h3 id="shT" style="margin:0 0 2px;font-size:22px">${esc(m.n)}</h3><small style="color:var(--soft)">${esc(m.c)}</small>
      <div class="chips2">
        <span class="chip2">${Icons.get('map-pin', 15)}${esc(m.r)}</span>
        <span class="chip2">${Icons.get('arrow-up-down', 15)}${esc(MOVEMENT_PATTERNS[m.p] || m.p)}</span>
        <button type="button" class="chip2" id="recB" aria-label="Ajustar tempo de recuperação">${Icons.get('timer', 15)}${recH} h de recuperação${(state.recH || {})[id] ? ' · ajustado' : ''}</button>
        <span class="chip2">${Icons.get('eye', 15)}Vista ${esc(m.v)}</span>
      </div>
      <div class="glass pad">
        <div style="display:flex;align-items:center;gap:8px;font-size:14px">${MuscleFigureRenderer.statusBadge(s.key)}<b style="flex:1">${s.key === 'new' ? 'Ainda sem treino registrado' : esc(s.label)}</b><span class="num" style="color:var(--soft)">${s.key === 'new' ? '' : nf(pct) + '%'}</span></div>
        <div class="recb"><i style="--v:${pct}%;background:${col}"></i></div>
        <small style="color:var(--soft)">${hint}${s.volume ? ' Último treino: ' + nf(s.volume, 1) + ' séries.' : ''}</small>
      </div>
      <div class="glass pad" style="margin-top:10px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px">
          <b>Volume semanal (7 dias)</b>
          <span class="num" style="font-weight:700;color:${mv.band === 'none' ? 'var(--soft)' : volCol}">${nf(mv.sets, mv.sets % 1 ? 1 : 0)} / 10–20 sér.</span>
        </div>
        <div class="recb vol-bar"><i style="--v:${volPct}%;background:${volCol}"></i><span class="vol-min-mark" title="Mínimo ideal: 10 séries"></span></div>
        <small style="color:var(--soft)">${volLabel}</small>
      </div>
      <div class="glass pad form" style="margin-top:10px">
        <div class="f"><label for="stK">Alterar status</label><select id="stK"><option value="auto">Automático (pelos treinos)</option><option value="ok">Pronto para treinar</option><option value="warn">Quase pronto</option><option value="bad">Recuperando (dor ou cansaço)</option></select></div>
        <div class="f" id="stDw"><label for="stD">Por quanto tempo</label><select id="stD"><option value="24">24 horas</option><option value="48">48 horas</option><option value="72">72 horas</option><option value="0">Até o próximo treino deste músculo</option></select></div>
        <button type="button" class="btn pri" id="stOk">Aplicar status</button>
        <small style="color:var(--soft);font-size:12px">O status ajustado termina sozinho no próximo treino que use este músculo.</small>
      </div>
      <p style="font-size:15px;line-height:1.55;margin:14px 2px">${esc(m.d || '')}</p>
      <div class="sec-h" style="margin-top:6px"><b>Exercícios</b><span class="note" style="margin:0">${exs.length}</span></div>
      <div class="glass list" id="muEx">${exs.map(e => `<div class="exrow"><div class="t"><b>${esc(e.name)}</b><small>${e.primaryMuscleId === id ? 'Principal' : 'Secundário'} · ${esc(e.defaultSeriesRaw)}</small></div>${this._addButton(e.name, planNames.has(e.name))}</div>`).join('')}</div>
      <div class="sec-h"><b>Músculos sinergistas</b></div>
      <div class="glass list">${(m.s || []).map(n => {
            const x = getMuscleByName(n);
            return x
                ? `<button type="button" class="row" data-syn="${x.id}"><div class="t"><b>${esc(x.n)}</b><small>${esc(x.r)} · ${esc(this._status(x.id).label)}</small></div><span class="go" aria-hidden="true">${Icons.get('chevron-right', 20)}</span></button>`
                : `<div class="exrow"><div class="t"><b>${esc(n)}</b><small>Ainda fora do catálogo</small></div></div>`;
        }).join('')}</div>
      ${m.dica ? `<div class="sec-h"><b>Dica de execução</b></div><div class="tip">${Icons.get('lightbulb', 22)}<span>${esc(m.dica)}</span></div>` : ''}
    `);
        const $ = sel => document.querySelector(sel);
        const musMediaInp = $('#musMediaInp');
        if (musMediaInp) {
            musMediaInp.onchange = async () => {
                const file = musMediaInp.files && musMediaInp.files[0];
                if (!file)
                    return;
                const res = await sharedExerciseMediaStore.save(`muscle:${id}`, file);
                if (!res.ok) {
                    this._toast.show(res.error || 'Formato inválido.');
                    musMediaInp.value = '';
                    return;
                }
                this._onChange();
                this.openMuscle(id);
                this._toast.show('Mídia do card atualizada.');
            };
        }
        const musMediaRm = $('#musMediaRm');
        if (musMediaRm) {
            musMediaRm.onclick = async () => {
                await sharedExerciseMediaStore.remove(`muscle:${id}`);
                this._onChange();
                this.openMuscle(id);
                this._toast.show('Imagem anatômica padrão restaurada.');
            };
        }
        const kSel = $('#stK');
        const dSel = $('#stD');
        kSel.value = o ? o.k : 'auto';
        dSel.value = o && o.ate ? String(Math.min(72, Math.max(24, Math.round((o.ate - o.t) / 3600000 / 24) * 24))) : (o ? '0' : '48');
        const vis = () => { $('#stDw').hidden = !(kSel.value === 'warn' || kSel.value === 'bad'); };
        vis();
        kSel.onchange = vis;
        $('#recB').onclick = () => this.openRecovery(id);
        $('#stOk').onclick = () => {
            const prev = o ? { ...o } : null;
            if (kSel.value === 'auto')
                this._readiness.clearManualOverride(id);
            else
                this._readiness.setManualOverride(id, kSel.value, Number(dSel.value));
            this._onChange();
            this.openMuscle(id);
            this._toast.show(kSel.value === 'auto' ? 'Status automático' : 'Status: ' + MuscleRecoveryModel.STATUS_LABELS[kSel.value], () => {
                if (prev)
                    this._restoreOverride(id, prev);
                else
                    this._readiness.clearManualOverride(id);
                this._onChange();
                this.openMuscle(id);
            });
        };
        $('#muEx').onclick = e => {
            const b = e.target.closest('[data-addx]');
            if (!b)
                return;
            const r = this._plan.toggleExercise(b.dataset.addx);
            if (r.removed) {
                b.classList.remove('on');
                b.setAttribute('aria-pressed', 'false');
                b.innerHTML = Icons.get('plus', 20);
                this._toast.show('Removido do treino', () => {
                    this._plan.restoreAt(r.item, r.index);
                    b.classList.add('on');
                    b.setAttribute('aria-pressed', 'true');
                    b.innerHTML = Icons.get('check', 20);
                    this._onChange();
                });
            }
            else if (r.added) {
                b.classList.add('on');
                b.setAttribute('aria-pressed', 'true');
                b.innerHTML = Icons.get('check', 20);
                this._toast.show('Adicionado ao treino');
            }
            else {
                this._toast.show('Exercício não encontrado');
            }
            this._onChange();
        };
        this._sheet.body.querySelectorAll('[data-syn]').forEach(b => { b.onclick = () => this.openMuscle(b.dataset.syn); });
    }
    _restoreOverride(id, prev) {
        const st = this._storage.loadState();
        st.stO = st.stO || {};
        st.stO[id] = prev;
        this._storage.saveState(st);
    }
    /** Ajuste de status de todos os músculos, agrupados por região */
    openStatusAll() {
        const state = this._storage.loadState();
        const stO = state.stO || {};
        const cats = MUSCLE_CATEGORIES.slice(1);
        this._sheet.open(`
      <h3 id="shT">Status dos músculos</h3>
      <p class="note" style="font-size:13px;margin:0 2px 12px">Mude o status de qualquer músculo (por exemplo, dor muscular ou se já se sente recuperado). O ajuste termina sozinho no próximo treino que use o músculo.</p>
      <div class="f" style="margin-bottom:12px"><label for="saD">Duração de "Quase pronto" e "Recuperando"</label><select id="saD"><option value="24">24 horas</option><option value="48" selected>48 horas</option><option value="72">72 horas</option><option value="0">Até o próximo treino</option></select></div>
      ${cats.map(([c, l]) => `<div class="sec-h" style="margin:14px 0 8px"><b>${esc(l)}</b></div><div class="glass list">${MUSCLE_CATALOG.filter(m => m.c === c).map(m => {
            const st = this._status(m.id);
            const o = stO[m.id];
            const opt = (v, t) => `<option value="${v}"${(o ? o.k : 'auto') === v ? ' selected' : ''}>${t}</option>`;
            return `<div class="exrow">${MuscleFigureRenderer.statusBadge(st.key)}<div class="t"><b>${esc(m.n)}</b><small>${esc(st.label)}</small></div><select data-sto="${m.id}" aria-label="Status de ${esc(m.n)}" >${opt('auto', 'Automático')}${opt('ok', 'Pronto')}${opt('warn', 'Quase pronto')}${opt('bad', 'Recuperando')}</select></div>`;
        }).join('')}</div>`).join('')}
      <div class="form" style="margin-top:14px"><button type="button" class="btn sec" id="saAll">Marcar todos como prontos</button><button type="button" class="btn sec" id="saAuto">Voltar todos ao automático</button></div>`);
        const body = this._sheet.body;
        body.onchange = e => {
            const t = e.target;
            if (!t.dataset || !t.dataset.sto)
                return;
            const id = t.dataset.sto;
            if (t.value === 'auto')
                this._readiness.clearManualOverride(id);
            else
                this._readiness.setManualOverride(id, t.value, Number(document.querySelector('#saD').value));
            const st = this._status(id);
            const row = t.closest('.exrow');
            row.querySelector('.sti').outerHTML = MuscleFigureRenderer.statusBadge(st.key);
            row.querySelector('small').textContent = st.label;
            this._onChange();
        };
        const bulk = (fn, msg) => {
            const bk = JSON.stringify(this._storage.loadState().stO || {});
            fn();
            this._onChange();
            this.openStatusAll();
            this._toast.show(msg, () => {
                const st = this._storage.loadState();
                st.stO = JSON.parse(bk);
                this._storage.saveState(st);
                this._onChange();
                this.openStatusAll();
            });
        };
        document.querySelector('#saAll').onclick = () => bulk(() => this._readiness.setAllReady(), 'Todos prontos');
        document.querySelector('#saAuto').onclick = () => bulk(() => this._readiness.resetAllToAutomatic(), 'Todos no automático');
    }
    /** Intervalo mínimo de recuperação do músculo */
    openRecovery(id) {
        const m = MUSCLE_BY_ID[id];
        const state = this._storage.loadState();
        let h = (state.recH || {})[id] || m.h;
        this._sheet.open(`
      <h3 id="shT">Intervalo de recuperação</h3>
      <p class="note" style="font-size:13px;margin:0 2px 12px">${esc(m.n)}: tempo mínimo entre um treino e outro deste músculo. O app ainda ajusta pelo volume (mais séries, mais tempo).</p>
      <div class="glass pad"><div class="edrow"><div class="t"><b>Recuperação</b><small id="rcD"></small></div><div class="stp2 big"><button type="button" id="rcM" aria-label="Menos ${REC_STEP} horas">${Icons.minus(20)}</button><b class="num" id="rcV"></b><button type="button" id="rcP" aria-label="Mais ${REC_STEP} horas">${Icons.plus(20)}</button></div></div></div>
      <div class="form" style="margin-top:14px"><button type="button" class="btn pri" id="rcOk">Salvar</button><button type="button" class="btn sec" id="rcPad">Voltar ao padrão (${m.h} h)</button></div>
      <p class="note">Ajuste com seu personal. Iniciantes e treinos pesados costumam pedir mais tempo; treinos leves, menos.</p>`);
        const draw = () => {
            document.querySelector('#rcV').textContent = h + ' h';
            document.querySelector('#rcD').textContent = h === m.h ? 'Valor padrão do catálogo' : 'Padrão do catálogo: ' + m.h + ' h';
        };
        draw();
        document.querySelector('#rcM').onclick = () => { h = Math.max(REC_MIN, h - REC_STEP); draw(); };
        document.querySelector('#rcP').onclick = () => { h = Math.min(REC_MAX, h + REC_STEP); draw(); };
        document.querySelector('#rcPad').onclick = () => { h = m.h; draw(); };
        document.querySelector('#rcOk').onclick = () => {
            this._readiness.setRecoveryHours(id, h);
            this._onChange();
            this.openMuscle(id);
            this._toast.show(`Recuperação de ${m.n}: ${h} h`);
        };
    }
}
