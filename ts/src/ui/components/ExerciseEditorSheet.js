// @ts-nocheck
import { MUSCLE_CATALOG, MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES } from '../../domain/catalogs/ExerciseCatalog.js';
import { ExerciseMediaModel } from '../../domain/models/ExerciseMediaModel.js';
import { sharedExerciseMediaStore } from '../../infrastructure/storage/ExerciseMediaStore.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { Icons } from './Icons.js';
const EXTRA_GROUPS = ['Cardio / aquecimento', 'Outro'];
/**
 * BottomSheet para Cadastrar, Editar e Excluir Exercícios (com mídia customizada: Imagem, GIF ou Vídeo curto)
 */
export class ExerciseEditorSheet {
    constructor({ exerciseService, sheet, toast, onChange, mediaStore = sharedExerciseMediaStore }) {
        this._exercises = exerciseService;
        this._sheet = sheet;
        this._toast = toast;
        this._onChange = onChange;
        this._media = mediaStore;
    }
    static renderMediaElement(entry, cls = 'ex-media-prev') {
        if (!entry || !entry.url)
            return '';
        if (entry.kind === 'video') {
            return `<video class="${cls}" src="${escapeHtml(entry.url)}" autoplay loop muted playsinline></video>`;
        }
        return `<img class="${cls}" src="${escapeHtml(entry.url)}" alt="Mídia da atividade">`;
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
        const currentGroup = existing ? existing.group : (MUSCLE_BY_ID[currentMuscleId] || {}).g || 'Peito';
        const currentSec = new Set(existing ? existing.secondaryMuscleIds || [] : []);
        const currentSr = existing ? existing.defaultSeriesRaw || '3 × 10' : '3 × 10';
        const currentTip = existing ? existing.tip || '' : '';
        const existingMedia = existing && this._media ? this._media.getCached(existing.id) : null;
        let pendingFile = null;
        let pendingPreviewUrl = '';
        let removeMedia = false;
        // Agrupa os 41 músculos por categoria anatômica (m.c) para facilitar a escolha
        const groupedMuscles = MUSCLE_CATEGORIES.slice(1).map(([catKey, catLabel]) => ({
            catKey,
            catLabel,
            items: MUSCLE_CATALOG.filter(m => m.c === catKey).sort((a, b) => a.n.localeCompare(b.n, 'pt'))
        }));
        const canonicalGroups = [...new Set(MUSCLE_CATALOG.map(m => m.g).filter(Boolean))];
        const groupOptions = [...new Set([...canonicalGroups, ...EXTRA_GROUPS, currentGroup].filter(Boolean))];
        this._sheet.open(`
      <h3 id="shT" style="margin-top:0">${isNew ? 'Cadastrar exercício' : 'Editar exercício'}</h3>
      <form class="form" id="frmExEditor" novalidate>
        <div class="f">
          <label for="exEdNome">Nome do exercício</label>
          <input id="exEdNome" type="text" maxlength="80" placeholder="Ex.: Supino inclinado com halteres" value="${escapeHtml(currentName)}" autocomplete="off" required>
        </div>

        <div class="f">
          <label>Mídia da atividade (imagem, GIF ou vídeo curto)</label>
          <div class="ex-media-box glass" id="exMediaBox">
            <div class="ex-media-stage" id="exMediaStage">
              ${existingMedia
            ? `${ExerciseEditorSheet.renderMediaElement(existingMedia)}<span class="ex-media-tag">${escapeHtml(ExerciseMediaModel.kindLabel(existingMedia.kind))} · ${escapeHtml(ExerciseMediaModel.formatSize(existingMedia.size))}</span>`
            : `<div class="ex-media-empty">${Icons.get('dumbbell', 24)}<span>Nenhuma mídia customizada (usa visual padrão)</span></div>`}
            </div>
            <div class="ex-media-acts">
              <label class="btn sec sm flex1" style="cursor:pointer;position:relative;overflow:hidden">
                ${Icons.get('upload', 16)}
                <span id="exMediaBtnLbl">${existingMedia ? 'Trocar mídia' : 'Subir imagem, GIF ou vídeo'}</span>
                <input type="file" id="exEdMediaInp" accept="${ExerciseMediaModel.ACCEPT_ATTR}" style="position:absolute;inset:0;opacity:0;cursor:pointer">
              </label>
              <button type="button" class="btn dng sm auto" id="exEdMediaRm"${existingMedia ? '' : ' hidden'} aria-label="Remover mídia">${Icons.get('trash-2', 16)}</button>
            </div>
          </div>
        </div>

        <div class="f">
          <label for="exEdMuscle">Músculo principal</label>
          <select id="exEdMuscle">
            <option value=""${!currentMuscleId ? ' selected' : ''}>Cardio / aquecimento (sem músculo único)</option>
            ${groupedMuscles
            .map(grp => `<optgroup label="${escapeHtml(grp.catLabel)}">
                  ${grp.items
            .map(m => `<option value="${escapeHtml(m.id)}"${m.id === currentMuscleId ? ' selected' : ''}>${escapeHtml(m.n)}</option>`)
            .join('')}
                </optgroup>`)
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

        <details class="glass sec-acc" id="exSecAcc">
          <summary class="sec-head">
            <span class="sec-head-t">Músculos secundários <small>(opcional)</small></span>
            <span class="sec-head-r">
              <span class="sec-badge" id="exSecCount">${currentSec.size}</span>
              ${Icons.get('chevron-down', 18)}
            </span>
          </summary>
          <div class="sec-panel">
            <div class="sec-tools">
              <div class="pk sec-search">
                ${Icons.get('search', 16)}
                <input class="pkq" id="exSecBusca" type="text" placeholder="Filtrar músculo…" autocomplete="off" aria-label="Filtrar músculos secundários">
              </div>
              <button type="button" class="btn sec auto sec-clr" id="exSecLimpar"${currentSec.size ? '' : ' disabled'}>Limpar</button>
            </div>
            <div id="exSecGrid" class="sec-list" role="group" aria-label="Lista de músculos secundários">
              ${groupedMuscles
            .map(grp => `<div class="sec-grp" data-sec-grp>
                    <div class="sec-grp-t">${escapeHtml(grp.catLabel)}</div>
                    ${grp.items
            .map(m => {
            const checked = currentSec.has(m.id);
            return `<label class="sec-row${checked ? ' on' : ''}" data-sec-name="${escapeHtml(m.n.toLowerCase())}">
                          <input type="checkbox" value="${escapeHtml(m.id)}"${checked ? ' checked' : ''}>
                          <span>${escapeHtml(m.n)}</span>
                        </label>`;
        })
            .join('')}
                  </div>`)
            .join('')}
              <div class="sec-empty" id="exSecEmpty" hidden>Nenhum músculo encontrado.</div>
            </div>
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
                selGroup.value = m ? (m.g || 'Outro') : 'Cardio / aquecimento';
            };
        }
        const secGrid = document.querySelector('#exSecGrid');
        const secCount = document.querySelector('#exSecCount');
        const secBusca = document.querySelector('#exSecBusca');
        const secLimpar = document.querySelector('#exSecLimpar');
        const secEmpty = document.querySelector('#exSecEmpty');
        const syncSecCount = () => {
            const total = secGrid ? secGrid.querySelectorAll('input:checked').length : 0;
            if (secCount)
                secCount.textContent = String(total);
            if (secLimpar)
                secLimpar.disabled = total === 0;
        };
        if (secGrid) {
            secGrid.addEventListener('change', e => {
                const inp = e.target;
                if (!inp || inp.type !== 'checkbox')
                    return;
                const lbl = inp.closest('.sec-row');
                if (lbl)
                    lbl.classList.toggle('on', inp.checked);
                syncSecCount();
            });
        }
        if (secBusca && secGrid) {
            secBusca.addEventListener('input', () => {
                const q = secBusca.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                let visiveis = 0;
                secGrid.querySelectorAll('[data-sec-grp]').forEach(grp => {
                    let grpVis = 0;
                    grp.querySelectorAll('.sec-row').forEach(row => {
                        const nm = (row.dataset.secName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                        const show = !q || nm.includes(q);
                        row.hidden = !show;
                        if (show) {
                            grpVis++;
                            visiveis++;
                        }
                    });
                    grp.hidden = grpVis === 0;
                });
                if (secEmpty)
                    secEmpty.hidden = visiveis > 0;
            });
        }
        if (secLimpar && secGrid) {
            secLimpar.onclick = () => {
                secGrid.querySelectorAll('input:checked').forEach(inp => {
                    inp.checked = false;
                    inp.closest('.sec-row')?.classList.remove('on');
                });
                syncSecCount();
            };
        }
        const mediaInp = document.querySelector('#exEdMediaInp');
        const mediaStage = document.querySelector('#exMediaStage');
        const mediaBtnLbl = document.querySelector('#exMediaBtnLbl');
        const mediaRm = document.querySelector('#exEdMediaRm');
        const errElTop = document.querySelector('#exEdErr');
        const revokePending = () => {
            if (pendingPreviewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
                try {
                    URL.revokeObjectURL(pendingPreviewUrl);
                }
                catch (_) { }
            }
            pendingPreviewUrl = '';
        };
        if (mediaInp) {
            mediaInp.onchange = () => {
                const file = mediaInp.files && mediaInp.files[0];
                if (!file)
                    return;
                const check = ExerciseMediaModel.validateFile(file);
                if (!check.ok) {
                    if (errElTop)
                        errElTop.textContent = check.error;
                    mediaInp.value = '';
                    return;
                }
                if (errElTop)
                    errElTop.textContent = '';
                revokePending();
                pendingFile = file;
                removeMedia = false;
                pendingPreviewUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
                    ? URL.createObjectURL(file)
                    : '';
                if (mediaStage) {
                    const previewEntry = { url: pendingPreviewUrl, kind: check.kind, size: check.size };
                    mediaStage.innerHTML = `${ExerciseEditorSheet.renderMediaElement(previewEntry)}<span class="ex-media-tag">${escapeHtml(ExerciseMediaModel.kindLabel(check.kind))} · ${escapeHtml(ExerciseMediaModel.formatSize(check.size))}</span>`;
                }
                if (mediaBtnLbl)
                    mediaBtnLbl.textContent = 'Trocar mídia';
                if (mediaRm)
                    mediaRm.hidden = false;
            };
        }
        if (mediaRm) {
            mediaRm.onclick = () => {
                revokePending();
                pendingFile = null;
                removeMedia = true;
                if (mediaInp)
                    mediaInp.value = '';
                if (mediaStage) {
                    mediaStage.innerHTML = `<div class="ex-media-empty">${Icons.get('dumbbell', 24)}<span>Mídia removida (usará visual padrão ao salvar)</span></div>`;
                }
                if (mediaBtnLbl)
                    mediaBtnLbl.textContent = 'Subir imagem, GIF ou vídeo';
                mediaRm.hidden = true;
            };
        }
        const frm = document.querySelector('#frmExEditor');
        if (frm) {
            frm.onsubmit = async (e) => {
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
                    if (errEl)
                        errEl.textContent = res.error;
                    return;
                }
                if (this._media) {
                    if (pendingFile) {
                        const savedMedia = await this._media.save(res.exercise.id, pendingFile);
                        if (!savedMedia.ok && errEl) {
                            errEl.textContent = savedMedia.error;
                            return;
                        }
                    }
                    else if (removeMedia) {
                        await this._media.remove(res.exercise.id);
                    }
                }
                revokePending();
                this._sheet.close();
                this._toast.show(res.created ? `Exercício "${res.exercise.name}" cadastrado.` : `Exercício "${res.exercise.name}" atualizado.`);
                if (this._onChange)
                    this._onChange(res.exercise);
                if (typeof onSaved === 'function')
                    onSaved(res.exercise);
            };
        }
        const btnDel = document.querySelector('#exEdDel');
        if (btnDel && existing) {
            btnDel.onclick = () => {
                const snap = this._exercises.removeWithSnapshot(existing.id);
                this._sheet.close();
                if (this._onChange)
                    this._onChange();
                if (snap) {
                    this._toast.show(`Exercício "${snap.name}" excluído.`, () => {
                        this._exercises.restoreSnapshot(snap);
                        if (this._onChange)
                            this._onChange();
                        this._toast.show('Exercício restaurado.');
                    });
                }
            };
        }
        const nameInp = document.querySelector('#exEdNome');
        if (nameInp && isNew)
            nameInp.focus();
    }
}
