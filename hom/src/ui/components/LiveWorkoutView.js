// @ts-nocheck
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { SET_TYPE_META } from '../../domain/entities/LiveWorkout.js';
import { ExerciseEditorSheet } from './ExerciseEditorSheet.js';
import { sharedExerciseMediaStore } from '../../infrastructure/storage/ExerciseMediaStore.js';
import { Icons } from './Icons.js';
import { sharedWakeLock } from '../../infrastructure/device/WakeLockManager.js';
import { ResilientAudioHaptics } from '../../infrastructure/audio/ResilientTimerCore.js';
const esc = s => FormatUtils.escapeHtml(s);
const nf = (n, d = 0) => FormatUtils.formatNumber(n, d);
const fmtT = FormatUtils.formatTime;
const tapHaptic = (ms = 16) => {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function')
            navigator.vibrate(ms);
    }
    catch (_) { }
};
/**
 * UI fina do treino em andamento: desenha o estado do LiveWorkout e repassa cada ação ao
 * WorkoutService. Nenhuma regra de treino mora aqui.
 */
export class LiveWorkoutView {
    constructor({ workoutService, storage, timer, sheet, toast, onFinish, onCancel, onOpenPlates, onOpenMedia, mediaStore = sharedExerciseMediaStore }) {
        this._svc = workoutService;
        this._storage = storage;
        this._timer = timer;
        this._sheet = sheet;
        this._toast = toast;
        this._onFinish = onFinish;
        this._onCancel = onCancel;
        this._onOpenPlates = onOpenPlates;
        this._onOpenMedia = onOpenMedia || (() => { });
        this._media = mediaStore;
        this._planEl = null;
        this._actEl = null;
        this._swapOpen = new Set();
        this._error = '';
        // O cronômetro é do serviço de descanso; aqui só refletimos o valor no cartão "Descanso".
        this._timer.subscribe(s => this._paintTimer(s));
    }
    get active() {
        return this._svc.getActiveSession();
    }
    render(planEl, actEl) {
        this._planEl = planEl;
        this._actEl = actEl;
        const live = this.active;
        if (!live) {
            sharedWakeLock.release('force-live-workout');
            return;
        }
        sharedWakeLock.acquire('force-live-workout');
        ResilientAudioHaptics.unlock();
        const restBase = this._nextRest(live);
        planEl.innerHTML = `
      <div class="rest glass" id="rest">
        <div class="rest-top">
          ${Icons.get('timer', 26)}
          <div class="t"><small>Descanso</small><b class="num" id="rT">${fmtT(restBase)}</b></div>
          <button type="button" class="btn pri sm" id="rGo" data-live="rest-toggle">Iniciar</button>
        </div>
        <div class="rest-bar" role="group" aria-label="Controles rápidos do descanso">
          <button type="button" class="rest-chip" data-live="rest-sub15" aria-label="Reduzir 15 segundos">-15s</button>
          <button type="button" class="rest-chip" data-live="rest-add15" aria-label="Adicionar 15 segundos">+15s</button>
          <button type="button" class="rest-chip rest-skip" id="rSkip" data-live="rest-skip" aria-label="Pular descanso">Pular</button>
        </div>
      </div>
      <p class="rest-next" id="rNext">${this._nextHint(live)}</p>
      <p class="note" style="margin:0 2px 10px">Toque no <b>#</b> para alternar tipo (<b>W</b> aquecimento · <b>D</b> drop-set · <b>F</b> falha) e no ícone da barra para anilhas.</p>
      <div id="xEx">${live.exercises.map((w, i) => this._block(w, i)).join('')}</div>
    `;
        actEl.innerHTML = `
      <div class="err" id="xErr" role="alert">${esc(this._error)}</div>
      <div style="display:flex;gap:10px;margin-top:6px">
        <button type="button" class="btn pri flex1" id="btnFinishWorkout">Concluir treino</button>
        <button type="button" class="btn sec" id="btnCancelWorkout">Cancelar</button>
      </div>
    `;
        this._paintTimer({ isRunning: this._timer.isRunning, formatted: this._timer.formattedTime });
    }
    _nextRest(live) {
        const p = live.nextPending();
        const state = this._storage.loadState();
        return p ? live.exercises[p.exIdx].rest : (state.rest || 90);
    }
    _nextHint(live) {
        const p = live.nextPending();
        if (!p)
            return '<b>Todas as séries concluídas.</b> Finalize o treino abaixo.';
        const e = live.exercises[p.exIdx];
        return `<b>Próximo:</b> ${esc(e.name)} · série ${p.setIdx + 1}${e.tip ? '<br>' + esc(e.tip) : ''}`;
    }
    _block(w, i) {
        const state = this._storage.loadState();
        const note = state.noteEx && state.noteEx[w.name];
        const unitLabel = w.unit === 's' ? 'seg' : w.unit === 'min' ? 'min' : 'reps';
        const alts = this._swapOpen.has(i) ? this._svc.alternativesFor(i) : [];
        const hasDone = w.sets.some(s => s.done);
        const media = w.exerciseId && this._media ? this._media.getCached(w.exerciseId) : null;
        return `
      <div class="xb glass" data-x="${i}">
        <div class="xh">
          <div class="t"><b>${esc(w.name)}</b><small>${esc(w.seriesRaw)}${w.name !== w.origName ? ' · trocado' : ''}</small></div>
          ${hasDone ? `<button type="button" class="link" data-live="uncheck-ex" data-i="${i}" style="padding:2px 4px;color:var(--warn)">Desmarcar</button>` : ''}
          ${w.exerciseId ? `<button type="button" class="link" data-live="media-open" data-i="${i}" style="padding:2px 4px">${media ? 'Ver mídia' : 'Mídia'}</button>` : ''}
          <button type="button" class="link" data-live="swap" data-i="${i}" style="padding:2px 4px">Trocar</button>
          <button type="button" class="link" data-live="plates" data-i="${i}" style="padding:2px 4px">Anilhas</button>
        </div>
        ${media ? `<button type="button" class="live-media-wrap" data-live="media-open" data-i="${i}" aria-label="Ampliar mídia de ${esc(w.name)}">${ExerciseEditorSheet.renderMediaElement(media, 'live-media-el')}</button>` : ''}
        ${this._swapOpen.has(i) ? `
        <div class="xswap"><div class="f"><label for="swS${i}">Trocar por (só neste treino)</label>
          <select id="swS${i}" data-live="swap-select" data-i="${i}"><option value="">Escolha…</option>
            ${alts.map(a => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('')}
          </select></div></div>` : ''}
        <div class="xrest">${Icons.get('timer', 17)}<span class="l">Descanso entre séries</span>
          <div class="stp2">
            <button type="button" data-live="rest-dec" data-i="${i}" aria-label="Menos 15 segundos">${Icons.minus(22)}</button>
            <b class="num">${fmtT(w.rest)}</b>
            <button type="button" data-live="rest-inc" data-i="${i}" aria-label="Mais 15 segundos">${Icons.plus(22)}</button>
          </div>
        </div>
        ${note ? `<div class="xnote">${Icons.get('dumbbell', 17)}<span><b>Personal:</b> ${esc(note)}</span></div>` : ''}
        ${w.up ? `<div class="xup">${Icons.get('zap', 17)}<span><b>Progressão: +${nf(w.up, 1)} kg.</b> No último treino você completou todas as repetições. Se a técnica cair, volte a carga.</span></div>` : ''}
        ${w.tip ? `<div class="xdica">${Icons.get('lightbulb', 16)}<span>${esc(w.tip)}</span></div>` : ''}
        <div class="srow r5 hd"><span>#</span><span>kg</span><span>${unitLabel}</span><span>RIR</span><span></span></div>
        ${(() => {
            let workNum = 0;
            return w.sets.map((s, j) => {
                const st = SET_TYPE_META[s.type] ? s.type : 'S';
                const meta = SET_TYPE_META[st];
                if (meta.working)
                    workNum++;
                const badgeText = st === 'S' ? String(workNum) : st;
                return `
          <div class="srow r5${s.done ? ' done' : ''}${st === 'W' ? ' is-warmup' : ''}">
            <button type="button" class="set-type-btn st-${st.toLowerCase()}" data-live="cycle-type" data-i="${i}" data-j="${j}" aria-label="Série ${j + 1}: ${meta.label}. Toque para alternar tipo" title="${meta.label} (toque para alternar)">${badgeText}</button>
            <div class="kg-cell">
              <input inputmode="decimal" data-live-in="kg" data-i="${i}" data-j="${j}" value="${esc(s.kg)}" ${w.noKg ? 'disabled placeholder="—"' : 'placeholder="kg"'} aria-label="Carga da série ${j + 1}">
              ${!w.noKg ? `<button type="button" class="kg-plate-btn" data-live="plates-set" data-i="${i}" data-j="${j}" aria-label="Anilhas para ${esc(s.kg || '0')} kg" title="Calcular anilhas">${Icons.get('dumbbell', 14)}</button>` : ''}
            </div>
            <input inputmode="numeric" data-live-in="reps" data-i="${i}" data-j="${j}" value="${esc(s.reps)}" aria-label="Repetições da série ${j + 1}">
            <input class="rir" inputmode="numeric" data-live-in="rir" data-i="${i}" data-j="${j}" value="${esc(s.rir)}" placeholder="–" aria-label="Repetições de reserva da série ${j + 1}">
            <button type="button" class="ck" data-live="done" data-i="${i}" data-j="${j}" aria-pressed="${s.done}" aria-label="${s.done ? 'Desmarcar' : 'Concluir'} série ${j + 1}">${Icons.check()}</button>
          </div>`;
            }).join('');
        })()}
        <div style="display:flex;gap:14px;padding:8px 0 0">
          <button type="button" class="link" data-live="add-set" data-i="${i}" style="padding:0">+ Série</button>
          ${w.sets.length > 1 ? `<button type="button" class="link" data-live="rm-set" data-i="${i}" style="padding:0;color:var(--soft)">- Remover última</button>` : ''}
        </div>
      </div>`;
    }
    // ---------- eventos (delegados pelo controller) ----------
    handleInput(e) {
        const t = e.target;
        const field = t.dataset && t.dataset.liveIn;
        if (!field || !this.active)
            return;
        this.active.setValue(Number(t.dataset.i), Number(t.dataset.j), field, t.value);
    }
    handleChange(e) {
        const t = e.target;
        if (!t.dataset || t.dataset.live !== 'swap-select' || !t.value)
            return;
        const i = Number(t.dataset.i);
        if (this._svc.swapActiveExercise(i, t.value)) {
            this._swapOpen.delete(i);
            this.render(this._planEl, this._actEl);
        }
    }
    /** @returns {boolean} true se o clique era do treino ao vivo */
    handleClick(e) {
        const btn = e.target.closest('[data-live]');
        const live = this.active;
        if (!btn || !live)
            return false;
        const i = Number(btn.dataset.i);
        const j = Number(btn.dataset.j);
        switch (btn.dataset.live) {
            case 'done': {
                const nowDone = live.toggleDone(i, j);
                const row = btn.closest('.srow');
                btn.setAttribute('aria-pressed', String(nowDone));
                btn.setAttribute('aria-label', `${nowDone ? 'Desmarcar' : 'Concluir'} série ${j + 1}`);
                if (row)
                    row.classList.toggle('done', nowDone);
                const rn = this._planEl.querySelector('#rNext');
                if (rn)
                    rn.innerHTML = this._nextHint(live);
                if (nowDone)
                    this._timer.start(live.exercises[i].rest);
                else {
                    this._timer.stop();
                    this._resetTimerText();
                }
                this.render(this._planEl, this._actEl);
                break;
            }
            case 'uncheck-ex':
                if (live.uncheckExercise(i)) {
                    this._timer.stop();
                    this.render(this._planEl, this._actEl);
                    this._toast.show('Séries desmarcadas.');
                }
                break;
            case 'add-set':
                live.addSet(i);
                this.render(this._planEl, this._actEl);
                break;
            case 'rm-set':
                if (live.removeSet(i, live.exercises[i].sets.length - 1)) {
                    this.render(this._planEl, this._actEl);
                }
                break;
            case 'swap':
                if (this._swapOpen.has(i))
                    this._swapOpen.delete(i);
                else
                    this._swapOpen.add(i);
                this.render(this._planEl, this._actEl);
                break;
            case 'rest-dec':
            case 'rest-inc': {
                const rest = this._svc.adjustActiveRest(i, btn.dataset.live === 'rest-dec' ? -15 : 15);
                const b = btn.parentElement.querySelector('b');
                if (b && rest !== null)
                    b.textContent = fmtT(rest);
                this._resetTimerText();
                break;
            }
            case 'cycle-type': {
                const nextType = live.cycleSetType(i, j);
                if (nextType) {
                    tapHaptic(14);
                    this.render(this._planEl, this._actEl);
                    this._toast.show(`Série ${j + 1}: ${SET_TYPE_META[nextType].label}`);
                }
                break;
            }
            case 'plates-set': {
                const ex = live.exercises[i];
                const s = ex && ex.sets[j];
                this._onOpenPlates({ kg: s ? s.kg : '', exerciseName: ex ? ex.name : '' });
                break;
            }
            case 'plates': {
                const ex = live.exercises[i];
                const firstKg = ex && ex.sets ? (ex.sets.find(s => Number(s.kg) > 0) || {}).kg : '';
                this._onOpenPlates({ kg: firstKg || '', exerciseName: ex ? ex.name : '' });
                break;
            }
            case 'media-open': {
                const ex = live.exercises[i];
                if (ex && ex.exerciseId)
                    this._onOpenMedia(ex.exerciseId, ex.name);
                break;
            }
            case 'rest-toggle':
                ResilientAudioHaptics.unlock();
                tapHaptic(18);
                if (this._timer.isRunning) {
                    this._timer.stop();
                    this._resetTimerText();
                }
                else
                    this._timer.start(this._nextRest(live));
                break;
            case 'rest-sub15':
                ResilientAudioHaptics.unlock();
                tapHaptic(14);
                if (this._timer.isRunning) {
                    if (this._timer.secondsLeft <= 15) {
                        this._timer.stop();
                        this._resetTimerText();
                    }
                    else {
                        this._timer.addTime(-15);
                    }
                }
                else {
                    const base = Math.max(15, this._nextRest(live) - 15);
                    this._timer.start(base);
                }
                break;
            case 'rest-add15':
                ResilientAudioHaptics.unlock();
                tapHaptic(14);
                if (this._timer.isRunning) {
                    this._timer.addTime(15);
                }
                else {
                    this._timer.start(this._nextRest(live) + 15);
                }
                break;
            case 'rest-skip':
                tapHaptic(22);
                if (typeof this._timer.skip === 'function')
                    this._timer.skip();
                else
                    this._timer.stop();
                this._resetTimerText();
                this._toast.show('Descanso pulado.');
                break;
            default:
                return false;
        }
        return true;
    }
    handleActions(e) {
        if (e.target.closest('#btnFinishWorkout')) {
            this.finish();
            return true;
        }
        if (e.target.closest('#btnCancelWorkout')) {
            this._timer.stop();
            sharedWakeLock.release('force-live-workout');
            this._svc.cancelActiveSession();
            this._swapOpen.clear();
            this._error = '';
            this._onCancel();
            return true;
        }
        return false;
    }
    finish() {
        const r = this._svc.finishSession();
        if (r.error) {
            this._error = r.error;
            const el = document.querySelector('#xErr');
            if (el)
                el.textContent = r.error;
            return;
        }
        this._error = '';
        this._timer.stop();
        sharedWakeLock.release('force-live-workout');
        this._swapOpen.clear();
        this._onFinish(r);
        this._openSummary(r);
    }
    _paintTimer(s) {
        const card = document.querySelector('#rest');
        const t = document.querySelector('#rT');
        const go = document.querySelector('#rGo');
        if (!card || !t)
            return;
        if (s.isRunning) {
            t.textContent = s.formatted;
            card.classList.add('run');
            if (go)
                go.textContent = 'Parar';
        }
        else {
            card.classList.remove('run');
            if (go)
                go.textContent = 'Iniciar';
            this._resetTimerText();
        }
    }
    _resetTimerText() {
        const live = this.active;
        const t = document.querySelector('#rT');
        if (live && t && !this._timer.isRunning)
            t.textContent = fmtT(this._nextRest(live));
    }
    _openSummary({ raw, prs, perExerciseKcal, volume, weightKg }) {
        const state = this._storage.loadState();
        const mins = this._svc.estimateExerciseMinutes(raw, state);
        const ns = raw.ex.reduce((a, x) => a + x.sets.length, 0);
        this._sheet.open(`
      <div style="text-align:center"><div style="color:var(--ok);display:grid;place-items:center">${Icons.check().replace('width="18" height="18"', 'width="40" height="40"')}</div>
        <h3 id="shT" style="margin:14px 0 2px">Treino concluído</h3>
        <p class="note" style="font-size:13px;margin:0 0 12px">Registrado no histórico. A recuperação dos músculos começou a contar.</p></div>
      <div class="kc glass">
        <div><small>Duração</small><b class="num">${raw.min} min</b></div>
        <div><small>Calorias</small><b class="num">≈ ${nf(raw.kcal)} kcal</b></div>
        <div><small>Séries</small><b class="num">${ns}</b></div>
      </div>
      <p class="note" style="margin:8px 2px 0">MET ${nf(raw.met, 1)} × ${nf(weightKg, 1)} kg × ${raw.min} min${volume ? ' · ' + nf(volume) + ' kg de volume' : ''}</p>
      ${prs.length ? `<div class="sec-h"><b>Novo recorde${prs.length > 1 ? 's' : ''}</b></div>
        <div class="glass list">${prs.map(p => `<div class="kx"><div class="t"><b>${esc(p[0])}</b></div><span class="v num" style="color:var(--ok)">${nf(p[1], 1)} kg (+${nf(p[2], 1)})</span></div>`).join('')}</div>` : ''}
      <div class="sec-h"><b>Calorias por exercício</b><span class="note" style="margin:0">estimativa</span></div>
      <div class="glass list" id="sumKcal">${raw.ex.map((x, i) => `
        <div class="kx"><div class="t"><b>${esc(x.n)}</b><small>${x.sets.length} série${x.sets.length > 1 ? 's' : ''} · cerca de ${mins[i]} min</small></div>
        <span class="v num">≈ ${perExerciseKcal[i]} kcal</span></div>`).join('')}</div>
      <div class="form" style="margin-top:14px"><button type="button" class="btn pri" id="rsOk">Fechar</button></div>
    `);
        const ok = document.querySelector('#rsOk');
        if (ok)
            ok.onclick = () => this._sheet.close();
    }
}
