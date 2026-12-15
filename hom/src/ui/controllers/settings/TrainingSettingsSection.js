// @ts-nocheck
import { escapeHtml } from '../../../domain/utils/HtmlSanitizer.js';
import { ThemePickerRenderer } from '../../components/ThemePickerRenderer.js';
/**
 * Seção de Aparência (Modo + 11 Temas de Design System), Treino & Recuperação (Fit Força)
 */
export class TrainingSettingsSection {
    static renderMarkup({ state, crossWeight, themeMode, dsTheme = '00-original', resolvedMode = 'light' }) {
        const currentWeight = Number(state.peso || crossWeight || 80);
        const rest = Number(state.rest || 90);
        const met = Number(state.met || 3.5);
        const prog = state.prog || { on: true, inc: 2.5 };
        const profileRole = state.profileRole || 'aluno';
        const professionalType = state.professionalType || 'Personal';
        const showMuscles = state.showMusclesView !== false;
        return `
      <!-- SEÇÃO PERFIL DE USO (ALUNO VS ACADEMIA / PERSONAL / TREINADOR) -->
      <div class="sec-h" style="margin-top:0"><b>Perfil de Acesso</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <div class="f">
          <label>Como você usa o Fit Força?</label>
          <div class="segc" id="segProfileRole" role="group">
            <button type="button" data-role="aluno" aria-pressed="${profileRole === 'aluno'}">Aluno</button>
            <button type="button" data-role="profissional" aria-pressed="${profileRole === 'profissional'}">Academia / Personal / Treinador</button>
          </div>
        </div>
        ${profileRole === 'profissional'
            ? `<div class="f">
                <label for="selProfType">Tipo de perfil profissional</label>
                <select id="selProfType">
                  <option value="Academia" ${professionalType === 'Academia' ? 'selected' : ''}>Academia</option>
                  <option value="Personal" ${professionalType === 'Personal' ? 'selected' : ''}>Personal Trainer</option>
                  <option value="Treinador" ${professionalType === 'Treinador' ? 'selected' : ''}>Treinador</option>
                </select>
                <small style="color:var(--soft);margin-top:4px">Libera a aba <b>Gestão</b> com cadastro de alunos, vínculo de fichas, calendário e controle de caixa.</small>
              </div>`
            : '<small style="color:var(--soft)">Altere para <b>Academia / Personal / Treinador</b> para gerenciar alunos, calendário e caixa.</small>'}
        <label class="swl" style="padding:6px 0 0;border-top:1px solid var(--line);margin-top:8px">
          <div>
            <b style="font-weight:600">Visualização técnica de Músculos</b>
            <small style="color:var(--soft);display:block;margin-top:2px">Exibe a aba Músculos (41 grupos anatômicos). Desative para manter foco apenas nos treinos.</small>
          </div>
          <input type="checkbox" class="sw" id="chkShowMusclesForce" ${showMuscles ? 'checked' : ''}>
        </label>
      </div>

      <!-- SEÇÃO 0: APARÊNCIA & DESIGN SYSTEM -->
      <div class="sec-h"><b>Aparência</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <div class="f">
          <label>Modo de luz</label>
          <div class="segc" data-for="tema" role="group">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]
            .map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === themeMode}">${l}</button>`)
            .join('')}</div>
        </div>
        ${ThemePickerRenderer.renderGalleryMarkup(dsTheme, resolvedMode)}
      </div>

      <!-- SEÇÃO 1: TREINO E FISIOLOGIA -->
      <div class="sec-h"><b>Treino &amp; Recuperação</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <div class="two">
          <div class="f">
            <label for="inpSetWeight">Peso corporal</label>
            <div class="unit-wrap">
              <input type="number" id="inpSetWeight" value="${escapeHtml(currentWeight)}" step="0.5" inputmode="decimal">
              <span class="unit">kg</span>
            </div>
          </div>
          <div class="f">
            <label for="inpSetRest">Descanso entre séries</label>
            <div class="unit-wrap">
              <input type="number" id="inpSetRest" value="${escapeHtml(rest)}" step="15" min="15" max="600" inputmode="numeric">
              <span class="unit">seg</span>
            </div>
          </div>
        </div>
        ${crossWeight ? `<small style="color:var(--ok);font-size:12px;margin:-4px 0 2px 2px;display:block">Sincronizado: ${escapeHtml(crossWeight)} kg</small>` : ''}

        <div class="f">
          <label for="selSetMet">Intensidade de treino (MET Compêndio 2024)</label>
          <select id="selSetMet">
            <option value="3.5" ${met === 3.5 ? 'selected' : ''}>Leve · 3,5</option>
            <option value="5.0" ${met === 5.0 ? 'selected' : ''}>Moderado · 5,0</option>
            <option value="6.0" ${met === 6.0 ? 'selected' : ''}>Vigoroso · 6,0</option>
          </select>
        </div>

        <label class="swl" style="padding:4px 0">
          <span>
            <b style="display:block;font-weight:600">Progressão automática de carga</b>
            <small style="color:var(--soft);display:block;margin-top:2px">Sugere aumento de peso ao atingir o teto de repetições</small>
          </span>
          <input type="checkbox" class="sw" id="chkProgOn" ${prog.on ? 'checked' : ''}>
        </label>

        <div class="f" id="boxProgInc" style="${prog.on ? '' : 'display:none;'}">
          <label for="selProgInc">Aumento sugerido por padrão</label>
          <select id="selProgInc">
            <option value="1" ${prog.inc === 1 ? 'selected' : ''}>1 kg (Halteres / Isolados)</option>
            <option value="2.5" ${prog.inc === 2.5 ? 'selected' : ''}>2.5 kg (Recomendado / Compostos)</option>
            <option value="5" ${prog.inc === 5 ? 'selected' : ''}>5 kg (Agachamento / Terra)</option>
          </select>
        </div>

        <button type="button" class="btn pri block" id="btnSaveTreinoCfg" style="margin-top:4px">Salvar Preferências de Treino</button>
      </div>
    `;
    }
    static bindEvents(container, state, { storage, theme, toast, onReload }) {
        const segRole = container.querySelector('#segProfileRole');
        if (segRole) {
            segRole.addEventListener('click', e => {
                const btn = e.target.closest('button[data-role]');
                if (!btn)
                    return;
                state.profileRole = btn.dataset.role;
                if (!state.professionalType)
                    state.professionalType = 'Personal';
                storage.saveState(state);
                window.dispatchEvent(new CustomEvent('stk-profile-changed'));
                toast.show(state.profileRole === 'profissional' ? 'Modo Profissional ativado (aba Gestão liberada).' : 'Modo Aluno ativado.');
                onReload();
            });
        }
        const selProf = container.querySelector('#selProfType');
        if (selProf) {
            selProf.onchange = () => {
                state.professionalType = selProf.value;
                storage.saveState(state);
                window.dispatchEvent(new CustomEvent('stk-profile-changed'));
                toast.show(`Perfil atualizado para ${selProf.value}.`);
            };
        }
        const chkMuscles = container.querySelector('#chkShowMusclesForce');
        if (chkMuscles) {
            chkMuscles.onchange = () => {
                state.showMusclesView = chkMuscles.checked;
                storage.saveState(state);
                window.dispatchEvent(new CustomEvent('stk-profile-changed'));
                toast.show(chkMuscles.checked ? 'Visualização técnica de Músculos ativada.' : 'Visualização de Músculos ocultada (foco em treinos).');
            };
        }
        container.querySelectorAll('.segc[data-for="tema"] button[data-v]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!theme)
                    return;
                theme.set(btn.dataset.v);
                container
                    .querySelectorAll('.segc[data-for="tema"] button')
                    .forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
                if (typeof onReload === 'function')
                    onReload();
            });
        });
        ThemePickerRenderer.bindGalleryEvents(container, {
            onSelect: (nextId, nextTheme) => {
                if (theme)
                    theme.setDesignTheme(nextId);
                if (toast)
                    toast.show(`Tema aplicado: ${nextTheme.name}`);
            }
        });
        const chkProg = container.querySelector('#chkProgOn');
        const boxProgInc = container.querySelector('#boxProgInc');
        if (chkProg && boxProgInc) {
            chkProg.onchange = () => {
                boxProgInc.style.display = chkProg.checked ? '' : 'none';
            };
        }
        const btnSave = container.querySelector('#btnSaveTreinoCfg');
        if (btnSave) {
            btnSave.onclick = () => {
                const inpWeight = container.querySelector('#inpSetWeight');
                const inpRest = container.querySelector('#inpSetRest');
                const selMet = container.querySelector('#selSetMet');
                const selInc = container.querySelector('#selProgInc');
                if (inpWeight) {
                    const w = Number(inpWeight.value);
                    state.peso = Number.isFinite(w) && w >= 30 && w <= 350 ? w : 80;
                }
                if (inpRest) {
                    const r = Math.round(Number(inpRest.value));
                    state.rest = Number.isFinite(r) && r >= 15 && r <= 600 ? r : 90;
                }
                if (selMet)
                    state.met = Number(selMet.value) || 3.5;
                state.prog = {
                    on: chkProg ? chkProg.checked : true,
                    inc: selInc ? Number(selInc.value) || 2.5 : 2.5
                };
                storage.saveState(state);
                toast.show('Preferências de treino salvas com sucesso.');
            };
        }
    }
}
