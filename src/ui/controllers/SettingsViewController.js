import { CsvExporterAdapter } from '../../infrastructure/export/CsvExporterAdapter.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { SecurityRecoveryService } from '../../infrastructure/security/SecurityRecoveryService.js';
import { BiometricsAdapter } from '../../infrastructure/security/BiometricsAdapter.js';
import { PinPad } from '../components/PinPad.js';

/**
 * Controller de Configurações, Preferências Globais e Segurança em Tela Dedicada (LGPD / Zero-Knowledge)
 */
export class SettingsViewController {
  constructor(storageAdapter, bottomSheet, toast) {
    this._storage = storageAdapter;
    this._sheet = bottomSheet;
    this._toast = toast;
    this._activeSubTab = 'treino';
  }

  init() {
    // Inicialização da tela única contínua de configurações
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      window.deferredPwaPromptForce = e;
    });
  }

  render() {
    const container = document.querySelector('#cfgContent');
    if (!container) return;

    const state = this._storage.loadState();
    const crossWeight = this._storage.getCrossAppWeight();

    const currentWeight = state.peso || crossWeight || 80;
    const rest = state.rest || 90;
    const met = state.met || 3.5;
    const prog = state.prog || { on: true, inc: 2.5 };
    const isLocked = state.lockEnabled !== false && !!state.pin;

    container.innerHTML = `
      <!-- SEÇÃO 1: TREINO E FISIOLOGIA -->
      <div class="sec-h" style="margin-top:0"><b>Treino &amp; Recuperação</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <div class="two">
          <div class="f">
            <label for="inpSetWeight">Peso corporal</label>
            <div class="unit-wrap">
              <input type="number" id="inpSetWeight" value="${currentWeight}" step="0.5" inputmode="decimal">
              <span class="unit">kg</span>
            </div>
          </div>
          <div class="f">
            <label for="inpSetRest">Descanso entre séries</label>
            <div class="unit-wrap">
              <input type="number" id="inpSetRest" value="${rest}" step="15" min="15" max="600" inputmode="numeric">
              <span class="unit">seg</span>
            </div>
          </div>
        </div>
        ${crossWeight ? `<small style="color:var(--ok);font-size:12px;margin:-4px 0 2px 2px;display:block">Sincronizado: ${crossWeight} kg</small>` : ''}

        <div class="f">
          <label for="selSetMet">Intensidade de treino (MET Compêndio 2024)</label>
          <select id="selSetMet">
            <option value="3.5" ${met === 3.5 ? 'selected' : ''}>3.5 — Leve (Musculação padrão)</option>
            <option value="5.0" ${met === 5.0 ? 'selected' : ''}>5.0 — Moderado (Compostos pesados)</option>
            <option value="6.0" ${met === 6.0 ? 'selected' : ''}>6.0 — Vigoroso (Alta intensidade)</option>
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

      <!-- SEÇÃO 2: SEGURANÇA E PRIVACIDADE -->
      <div class="sec-h"><b>Segurança &amp; Privacidade</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <label class="swl" style="padding:4px 0">
          <div>
            <b style="font-weight:600">Bloqueio por PIN para Proteção</b>
            <small style="color:var(--soft);display:block;margin-top:2px">Exige PIN numérico ao retornar ao app</small>
          </div>
          <input type="checkbox" class="sw" id="chkLockPinForce" ${isLocked ? 'checked' : ''}>
        </label>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:6px">
          <button type="button" class="btn sec block" id="btnChangePinForce">
            ${state.pin ? 'Alterar PIN de Acesso' : 'Definir PIN de Acesso'}
          </button>
          <button type="button" class="btn sec block" id="btnCertPdfForce">
            Emitir Certificado de Segurança (PDF com QR &amp; Hash)
          </button>
          <button type="button" class="btn sec block" id="btnViewWordsForce">
            Ver 12 Palavras de Recuperação (BIP39)
          </button>
        </div>
        <p class="note" style="margin-top:12px">Todas as chaves permanecem 100% locais no dispositivo com derivação PBKDF2 e sanitização de memória.</p>
      </div>

      <!-- SEÇÃO 3: INSTALAÇÃO DO APP (PWA) -->
      <div class="sec-h"><b>Instalação do Aplicativo</b></div>
      <div class="glass pad" style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:12px">
          <span class="stat"><span class="ic t-acc"><svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M260-40q-24 0-42-18t-18-42v-760q0-24 18-42t42-18h440q24 0 42 18t18 42v760q0 24-18 42t-42 18H260Zm0-90v30h440v-30H260Zm0-60h440v-580H260v580Zm0-640h440v-30H260v30Zm0 0v-30 30Zm0 700v30-30Z"/></svg></span></span>
          <div style="flex:1">
            <b>Adicionar Fit Força à Tela Inicial</b>
            <small style="display:block;color:var(--soft);font-size:12px">PWA offline com acesso rápido instantâneo</small>
          </div>
        </div>
        <button type="button" class="btn sec block" id="btnInstalarPwaForce" style="display:flex;align-items:center;justify-content:center;gap:8px">
          <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M260-40q-24 0-42-18t-18-42v-760q0-24 18-42t42-18h440q24 0 42 18t18 42v760q0 24-18 42t-42 18H260Zm0-90v30h440v-30H260Zm0-60h440v-580H260v580Zm0-640h440v-30H260v30Zm0 0v-30 30Zm0 700v30-30Z"/></svg>
          Instalar / Como Adicionar
        </button>
      </div>

      <!-- SEÇÃO 4: DADOS E BACKUP -->
      <div class="sec-h"><b>Dados &amp; Backup</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <p style="font-size:13px;color:var(--soft);margin-bottom:12px">Seus treinos, séries e cargas são armazenados exclusivamente na memória segura do seu navegador.</p>
        <div style="display:flex;flex-direction:column;gap:10px">
          <button type="button" class="btn sec block" id="btnExportJsonForce">Fazer Backup Completo (JSON)</button>
          <button type="button" class="btn sec block" id="btnExportCsvForce">Exportar Histórico de Séries e Cargas (CSV)</button>
          <label class="btn sec block" style="cursor:pointer;text-align:center;position:relative">
            Restaurar Backup de Arquivo (JSON)
            <input type="file" id="inpImportJsonForce" accept=".json" style="position:absolute;inset:0;opacity:0;cursor:pointer">
          </label>
        </div>
        <div style="border-top:1px solid var(--line);margin-top:18px;padding-top:14px">
          <button type="button" class="btn dng block" id="btnResetDataForce">Apagar Todos os Dados Locais</button>
        </div>
      </div>

      <!-- SEÇÃO 5: SOBRE E VERSÃO -->
      <div class="sec-h"><b>Sobre o Aplicativo</b></div>
      <div class="glass list" style="margin-bottom:14px">
        <div class="it"><div class="t"><b>Fit Força</b><small>Versão 1.5 · Musculação Inteligente &amp; Sobrecarga Progressiva</small></div></div>
        <button type="button" class="row" id="btnPrivacyPolicyForce"><div class="t"><b>Política de Privacidade (LGPD)</b><small>Zero-Knowledge, Local-First e sem rastreadores</small></div><svg class="fi ms-i go" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M530-481 353-658q-9-9-8.5-21t9.5-21q9-9 21.5-9t21.5 9l198 198q5 5 7 10t2 11q0 6-2 11t-7 10L396-261q-9 9-21 8.5t-21-9.5q-9-9-9-21.5t9-21.5l176-176Z"/></svg></button>
        <div class="it"><div class="t"><b>Catálogo Anatômico</b><small>41 músculos mapeados com estimativa de recuperação neuromuscular</small></div></div>
      </div>

      <!-- SEÇÃO 6: APOIO E COMUNIDADE -->
      <div class="sec-h"><b>Apoio &amp; Comunidade</b></div>
      <div class="glass pad" style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px">
        <p style="font-size:13px;color:var(--soft);margin:0 0 4px">Este app é gratuito e independente. Você pode apoiar o desenvolvimento ou avaliar a sua experiência:</p>
        
        <button type="button" class="btn pri block" id="btnApoiarPixForce" style="display:flex;align-items:center;justify-content:center;gap:8px">
          <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-140q-10.7 0-21.78-3.87-11.08-3.87-19.49-12.38L386-205Q262-320 171-424.5T80-643q0-90.15 60.5-150.58Q201-854 290-854q51 0 101 24.5t89 80.5q44-56 91-80.5t99-24.5q89 0 149.5 60.42Q880-733.15 880-643q0 114-91 218.5T574-205l-53 49q-8.25 8.38-19.12 12.19Q491-140 480-140Zm-26-543q-27-49-71-80t-93-31q-66 0-108 42.5t-42 108.93q0 57.57 38.88 121.22 38.88 63.66 93 123.5Q326-338 384-286.5q58 51.5 96 86.5 38-34 96-86t112-112.5q54-60.5 93-124.19T820-643q0-66-42.5-108.5T670-794q-50 0-93.5 30.5T504-683q-5 8-11 11.5t-14 3.5q-8 0-14.5-3.5T454-683Zm26 186Z"/></svg>
          Apoiar com PIX ou Bitcoin
        </button>

        <div style="display:flex;gap:10px">
          <button type="button" class="btn sec flex1" id="btnAvaliarAppForce" style="display:flex;align-items:center;justify-content:center;gap:6px">
            <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="m323-245 157-94 157 95-42-178 138-120-182-16-71-168-71 167-182 16 138 120-42 178Zm157-24L294-157q-8 5-17 4.5t-16-5.5q-7-5-10.5-13t-1.5-18l49-212-164-143q-8-7-9.5-15.5t.5-16.5q2-8 9-13.5t17-6.5l217-19 84-200q4-9 12-13.5t16-4.5q8 0 16 4.5t12 13.5l84 200 217 19q10 1 17 6.5t9 13.5q2 8 .5 16.5T826-544L662-401l49 212q2 10-1.5 18T699-158q-7 5-16 5.5t-17-4.5L480-269Zm0-206Z"/></svg>
            Avaliar (1 a 5 estrelas)
          </button>
          <button type="button" class="btn sec flex1" id="btnSugerirForce" style="display:flex;align-items:center;justify-content:center;gap:6px">
            <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-240 131-131q-14 14-32.5 6.34Q80-132.31 80-152v-668q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H240Zm-26-60h606v-520H140v600l74-80Zm-74 0v-520 520Zm130-99h253q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-130h420q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-130h420q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Z"/></svg>
            Sugerir / Feedback
          </button>
        </div>
      </div>
    `;

    // Conecta todos os listeners
    this._bindAllSettingsEvents(container, state);
  }

  _bindAllSettingsEvents(container, state) {
    // Toggle da progressão de carga
    const chkProg = container.querySelector('#chkProgOn');
    const boxProgInc = container.querySelector('#boxProgInc');
    if (chkProg && boxProgInc) {
      chkProg.onchange = () => {
        boxProgInc.style.display = chkProg.checked ? '' : 'none';
      };
    }

    // 1. Salvar Preferências de Treino
    const btnSave = container.querySelector('#btnSaveTreinoCfg');
    if (btnSave) {
      btnSave.onclick = () => {
        const inpWeight = container.querySelector('#inpSetWeight');
        const inpRest = container.querySelector('#inpSetRest');
        const selMet = container.querySelector('#selSetMet');
        const selInc = container.querySelector('#selProgInc');

        if (inpWeight) state.peso = Number(inpWeight.value) || 80;
        if (inpRest) state.rest = Number(inpRest.value) || 90;
        if (selMet) state.met = Number(selMet.value) || 3.5;
        state.prog = {
          on: chkProg ? chkProg.checked : true,
          inc: selInc ? Number(selInc.value) || 2.5 : 2.5
        };

        this._storage.saveState(state);
        this._toast.show('Preferências de treino salvas com sucesso.');
      };
    }

    // 2. Segurança - Toggle Bloqueio PIN
    const chkLock = container.querySelector('#chkLockPinForce');
    if (chkLock) {
      chkLock.onchange = () => {
        if (chkLock.checked && !state.pin) {
          this.promptCreatePinFlow(state);
        } else {
          state.lockEnabled = chkLock.checked;
          this._storage.saveState(state);
          this._toast.show(state.lockEnabled ? 'Bloqueio por PIN ativado.' : 'Bloqueio por PIN desativado.');
        }
      };
    }

    // Alterar PIN
    const btnPin = container.querySelector('#btnChangePinForce');
    if (btnPin) {
      btnPin.onclick = () => this.promptCreatePinFlow(state);
    }

    // Emitir Certificado PDF
    const btnPdf = container.querySelector('#btnCertPdfForce');
    if (btnPdf) {
      btnPdf.onclick = async () => {
        await this.ensureSeed(state);
        try {
          await SecurityRecoveryService.downloadSecurityCertificate({
            appName: 'Fit Força',
            words: state.seedWords,
            hash: state.seedHash
          });
          this._toast.show('Certificado de Segurança baixado.');
        } catch (e) {
          this._toast.show('Erro ao emitir PDF: ' + e.message);
        }
      };
    }

    // Ver 12 Palavras
    const btnWords = container.querySelector('#btnViewWordsForce');
    if (btnWords) {
      btnWords.onclick = async () => {
        await this.ensureSeed(state);
        if (state.pin) {
          this._sheet.open(`
            <h3 style="margin-top:0">Confirmação de Segurança</h3>
            <p style="color:var(--soft);font-size:13px">Digite seu PIN para visualizar suas 12 palavras de recuperação:</p>
            <div id="pinBoxAuthForce"></div>
          `);
          const box = document.querySelector('#pinBoxAuthForce');
          if (box) {
            PinPad.render(box, {
              mode: 'verify',
              title: 'Confirmar PIN',
              sub: 'Apenas você deve visualizar este segredo.',
              len: state.pinLen,
              check: async v => {
                const h = await BiometricsAdapter.hashPin(v);
                return h === state.pin;
              },
              onOk: () => this.displayWordsModal(state)
            });
          }
        } else {
          this.displayWordsModal(state);
        }
      };
    }

    // 3. Instalação PWA
    const btnInstPwa = container.querySelector('#btnInstalarPwaForce');
    if (btnInstPwa) {
      btnInstPwa.onclick = () => {
        if (window.deferredPwaPromptForce) {
          window.deferredPwaPromptForce.prompt();
          window.deferredPwaPromptForce.userChoice.then(choiceResult => {
            if (choiceResult.outcome === 'accepted') {
              this._toast.show('Instalação iniciada!');
            }
            window.deferredPwaPromptForce = null;
          });
        } else {
          this._sheet.open(`
            <h3 style="margin-top:0">Instalação do Fit Força</h3>
            <p style="font-size:14px;color:var(--soft);line-height:1.5">
              Para instalar este aplicativo no seu aparelho:
            </p>
            <div class="glass pad" style="margin:12px 0;font-size:13px;line-height:1.6">
              <b>No Chrome / Android:</b> Toque no menu (três pontos) e selecione <b>"Instalar aplicativo"</b>.<br><br>
              <b>No Safari / iOS:</b> Toque em <b>Compartilhar</b> e selecione <b>"Adicionar à Tela de Início"</b>.
            </div>
            <button class="btn pri block" id="bOkInstF">Entendido</button>
          `);
          const bOkInstF = document.querySelector('#bOkInstF');
          if (bOkInstF) bOkInstF.onclick = () => this._sheet.close();
        }
      };
    }

    // 4. Dados e Backup - Exportar JSON
    const btnJson = container.querySelector('#btnExportJsonForce');
    if (btnJson) {
      btnJson.onclick = () => {
        const jsonStr = JSON.stringify(state, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        CsvExporterAdapter.downloadBlob(blob, `fit-forca-backup-${FormatUtils.getTodayIso()}.json`);
        this._toast.show('Backup JSON gerado com sucesso.');
      };
    }

    // Exportar CSV
    const btnCsv = container.querySelector('#btnExportCsvForce');
    if (btnCsv) {
      btnCsv.onclick = () => {
        const rows = [
          ['Data', 'Duração (min)', 'Calorias (kcal)', 'Exercício', 'Série', 'Carga (kg)', 'Repetições']
        ];
        (state.log || []).forEach(w => {
          const d = new Date(w.t).toISOString().slice(0, 10);
          (w.ex || []).forEach(e => {
            (e.s || []).forEach((s, idx) => {
              rows.push([
                d,
                w.min || 0,
                w.kc || 0,
                `"${(e.n || '').replace(/"/g, '""')}"`,
                idx + 1,
                s.kg || 0,
                s.r || 0
              ]);
            });
          });
        });

        const csvContent = '\uFEFF' + rows.map(r => r.join(';')).join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        CsvExporterAdapter.downloadBlob(blob, `fit-forca-series-${FormatUtils.getTodayIso()}.csv`);
        this._toast.show('Exportação CSV gerada com sucesso.');
      };
    }

    // Importar JSON
    const inpImport = container.querySelector('#inpImportJsonForce');
    if (inpImport) {
      inpImport.onchange = ev => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => {
          try {
            const imported = JSON.parse(e.target.result);
            if (imported && (imported.log || imported.plan || imported.mSt)) {
              this._storage.saveState(imported);
              this._toast.show('Backup restaurado! Recarregando...');
              setTimeout(() => window.location.reload(), 1000);
            } else {
              this._toast.show('Arquivo de backup inválido.');
            }
          } catch (err) {
            this._toast.show('Erro ao ler JSON: ' + err.message);
          }
        };
        reader.readAsText(file);
      };
    }

    // Reset de Dados
    const btnReset = container.querySelector('#btnResetDataForce');
    if (btnReset) {
      btnReset.onclick = () => {
        this._sheet.open(`
          <h3 style="margin-top:0;color:var(--bad)">Apagar Todos os Dados</h3>
          <p style="color:var(--soft);font-size:13px">Esta ação apagará permanentemente todos os seus treinos, cargas, histórico e chaves de segurança deste aparelho. Esta operação é irreversível.</p>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button type="button" class="btn sec flex1" id="btnCancelResetForce">Cancelar</button>
            <button type="button" class="btn dng flex1" id="btnConfirmResetForce">Sim, Apagar Tudo</button>
          </div>
        `);
        const btnCancel = document.querySelector('#btnCancelResetForce');
        if (btnCancel) btnCancel.onclick = () => this._sheet.close();
        const btnConfirm = document.querySelector('#btnConfirmResetForce');
        if (btnConfirm) {
          btnConfirm.onclick = () => {
            localStorage.removeItem('fit-forca-v1');
            window.location.reload();
          };
        }
      };
    }

    // 5. Política de Privacidade
    const btnPriv = container.querySelector('#btnPrivacyPolicyForce');
    if (btnPriv) {
      btnPriv.onclick = async () => {
        const policy = await SecurityRecoveryService.getPrivacyPolicy('Fit Força');
        this._sheet.open(`
          <h3 style="margin-top:0">${policy.title}</h3>
          <p style="font-size:13px;color:var(--accent);margin-bottom:14px">${policy.summary}</p>
          <div style="max-height:60vh;overflow-y:auto;padding-right:6px">
            ${policy.sections.map(s => `
              <div style="margin-bottom:12px;background:var(--surface-2, rgba(255,255,255,0.04));padding:10px 12px;border-radius:10px">
                <b style="font-size:13px;display:block;margin-bottom:4px">${s.heading}</b>
                <p style="font-size:12px;color:var(--soft);margin:0;line-height:1.4">${s.text}</p>
              </div>
            `).join('')}
          </div>
          <button type="button" class="btn pri block" id="btnClosePrivModal" style="margin-top:14px">Fechar</button>
        `);
        const btnClose = document.querySelector('#btnClosePrivModal');
        if (btnClose) btnClose.onclick = () => this._sheet.close();
      };
    }

    // 6. Apoio e Feedback
    const btnApoiar = container.querySelector('#btnApoiarPixForce');
    if (btnApoiar) {
      btnApoiar.onclick = () => {
        if (window.Doacao && typeof window.Doacao.abrir === 'function') {
          window.Doacao.abrir();
        } else {
          this._toast.show('Módulo de doação indisponível.');
        }
      };
    }

    const btnAvaliar = container.querySelector('#btnAvaliarAppForce');
    if (btnAvaliar) {
      btnAvaliar.onclick = () => {
        if (window.Doacao && typeof window.Doacao.abrir === 'function') {
          window.Doacao.abrir('avaliar');
        } else {
          this._toast.show('Módulo de avaliação indisponível.');
        }
      };
    }

    const btnSugerir = container.querySelector('#btnSugerirForce');
    if (btnSugerir) {
      btnSugerir.onclick = () => {
        if (window.Doacao && typeof window.Doacao.abrir === 'function') {
          window.Doacao.abrir('feedback');
        } else {
          this._toast.show('Módulo de feedback indisponível.');
        }
      };
    }
  }

  renderTreinoTab(container, state, crossWeight) {
    const currentWeight = state.peso || crossWeight || 80;
    const rest = state.rest || 90;
    const met = state.met || 3.5;
    const prog = state.prog || { on: true, inc: 2.5 };

    container.innerHTML = `
      <div class="glass pad form">
        <div class="sec-h" style="margin-top:0"><b>Treino &amp; Recuperação</b></div>
        
        <div class="two">
          <div class="f">
            <label for="inpSetWeight">Peso corporal</label>
            <div class="unit-wrap">
              <input type="number" id="inpSetWeight" value="${currentWeight}" step="0.5" inputmode="decimal">
              <span class="unit">kg</span>
            </div>
          </div>
          <div class="f">
            <label for="inpSetRest">Descanso entre séries</label>
            <div class="unit-wrap">
              <input type="number" id="inpSetRest" value="${rest}" step="15" min="15" max="600" inputmode="numeric">
              <span class="unit">seg</span>
            </div>
          </div>
        </div>
        ${crossWeight ? `<small style="color:var(--ok);font-size:12px;margin:-4px 0 2px 2px;display:block">Sincronizado: ${crossWeight} kg</small>` : ''}

        <div class="f">
          <label for="selSetMet">Intensidade de treino (MET Compêndio 2024)</label>
          <select id="selSetMet">
            <option value="3.5" ${met === 3.5 ? 'selected' : ''}>3.5 — Leve (Musculação padrão)</option>
            <option value="5.0" ${met === 5.0 ? 'selected' : ''}>5.0 — Moderado (Compostos pesados)</option>
            <option value="6.0" ${met === 6.0 ? 'selected' : ''}>6.0 — Vigoroso (Alta intensidade)</option>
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

    const btnSave = container.querySelector('#btnSaveTreinoCfg');
    if (btnSave) {
      btnSave.onclick = () => {
        const inpWeight = container.querySelector('#inpSetWeight');
        const inpRest = container.querySelector('#inpSetRest');
        const selMet = container.querySelector('#selSetMet');
        const chkProg = container.querySelector('#chkProgOn');
        const selInc = container.querySelector('#selProgInc');

        if (inpWeight) state.peso = Number(inpWeight.value) || 80;
        if (inpRest) state.rest = Number(inpRest.value) || 90;
        if (selMet) state.met = Number(selMet.value) || 3.5;
        state.prog = {
          on: chkProg ? chkProg.checked : true,
          inc: selInc ? Number(selInc.value) || 2.5 : 2.5
        };

        this._storage.saveState(state);
        this._toast.show('Preferências de treino salvas com sucesso.');
      };
    }
  }

  renderSegurancaTab(container, state) {
    const isLocked = state.lockEnabled !== false && !!state.pin;

    container.innerHTML = `
      <div class="glass pad form">
        <div class="sec-h" style="margin-top:0"><b>Segurança & Proteção de Acesso</b></div>
        
        <div style="margin-bottom:14px">
          <label style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)">
            <div>
              <b style="font-size:14px">Bloqueio por PIN para Olhares Curiosos</b>
              <div style="color:var(--soft);font-size:12px;margin-top:2px">Exige PIN numérico tátil ao abrir e ao retornar ao app</div>
            </div>
            <input type="checkbox" id="chkLockPinForce" ${isLocked ? 'checked' : ''} style="width:22px;height:22px;cursor:pointer">
          </label>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
          <button type="button" class="btn sec block" id="btnChangePinForce">
            ${state.pin ? 'Alterar PIN de Acesso' : 'Definir PIN de Acesso'}
          </button>
          <button type="button" class="btn sec block" id="btnCertPdfForce">
            Emitir Certificado de Segurança (PDF com QR & Hash)
          </button>
          <button type="button" class="btn sec block" id="btnViewWordsForce">
            Ver 12 Palavras de Recuperação (BIP39)
          </button>
          <button type="button" class="btn sec block" id="btnPrivacyPolicyForce">
            Política de Privacidade (LGPD Zero-Knowledge)
          </button>
        </div>

        <p class="note" style="margin-top:14px">
          Padrão Systekna: Todas as chaves e dados permanecem 100% locais no dispositivo com derivação PBKDF2 e sanitização em memória.
        </p>
      </div>
    `;

    // Toggle Bloqueio PIN
    const chkLock = container.querySelector('#chkLockPinForce');
    if (chkLock) {
      chkLock.onchange = () => {
        if (chkLock.checked && !state.pin) {
          this.promptCreatePinFlow(state);
        } else {
          state.lockEnabled = chkLock.checked;
          this._storage.saveState(state);
          this._toast.show(state.lockEnabled ? 'Bloqueio por PIN ativado.' : 'Bloqueio por PIN desativado.');
        }
      };
    }

    // Alterar PIN
    const btnPin = container.querySelector('#btnChangePinForce');
    if (btnPin) {
      btnPin.onclick = () => this.promptCreatePinFlow(state);
    }

    // Emitir Certificado PDF
    const btnPdf = container.querySelector('#btnCertPdfForce');
    if (btnPdf) {
      btnPdf.onclick = async () => {
        await this.ensureSeed(state);
        try {
          await SecurityRecoveryService.downloadSecurityCertificate({
            appName: 'Fit Força',
            words: state.seedWords,
            hash: state.seedHash
          });
          this._toast.show('Certificado de Segurança baixado.');
        } catch (e) {
          this._toast.show('Erro ao emitir PDF: ' + e.message);
        }
      };
    }

    // Ver 12 Palavras
    const btnWords = container.querySelector('#btnViewWordsForce');
    if (btnWords) {
      btnWords.onclick = async () => {
        await this.ensureSeed(state);
        if (state.pin) {
          this._sheet.open(`
            <h3 style="margin-top:0">Confirmação de Segurança</h3>
            <p style="color:var(--soft);font-size:13px">Digite seu PIN para visualizar suas 12 palavras de recuperação:</p>
            <div id="pinBoxAuthForce"></div>
          `);
          const box = document.querySelector('#pinBoxAuthForce');
          if (box) {
            PinPad.render(box, {
              mode: 'verify',
              title: 'Confirmar PIN',
              sub: 'Apenas você deve visualizar este segredo.',
              len: state.pinLen,
              check: async v => {
                const h = await BiometricsAdapter.hashPin(v);
                return h === state.pin;
              },
              onOk: () => this.displayWordsModal(state)
            });
          }
        } else {
          this.displayWordsModal(state);
        }
      };
    }

    // Política de Privacidade
    const btnPriv = container.querySelector('#btnPrivacyPolicyForce');
    if (btnPriv) {
      btnPriv.onclick = async () => {
        const policy = await SecurityRecoveryService.getPrivacyPolicy('Fit Força');
        this._sheet.open(`
          <h3 style="margin-top:0">${policy.title}</h3>
          <p style="font-size:13px;color:var(--accent);margin-bottom:14px">${policy.summary}</p>
          <div style="max-height:60vh;overflow-y:auto;padding-right:6px">
            ${policy.sections.map(s => `
              <div style="margin-bottom:12px;background:var(--surface-2, rgba(255,255,255,0.04));padding:10px 12px;border-radius:10px">
                <b style="font-size:13px;display:block;margin-bottom:4px">${s.heading}</b>
                <p style="font-size:12px;color:var(--soft);margin:0;line-height:1.4">${s.text}</p>
              </div>
            `).join('')}
          </div>
          <button type="button" class="btn pri block" id="btnClosePrivModal" style="margin-top:14px">Fechar</button>
        `);
        const btnClose = document.querySelector('#btnClosePrivModal');
        if (btnClose) btnClose.onclick = () => this._sheet.close();
      };
    }
  }

  renderDadosTab(container, state) {
    container.innerHTML = `
      <div class="glass pad form">
        <div class="sec-h" style="margin-top:0"><b>Exportação & Importação de Dados</b></div>
        
        <p style="font-size:13px;color:var(--soft);margin-bottom:14px">
          Seus treinos, séries e cargas são armazenados exclusivamente na memória segura do seu navegador.
        </p>

        <div style="display:flex;flex-direction:column;gap:10px">
          <button type="button" class="btn sec block" id="btnExportJsonForce">
            Fazer Backup Completo (JSON)
          </button>
          <button type="button" class="btn sec block" id="btnExportCsvForce">
            Exportar Histórico de Séries e Cargas (CSV)
          </button>

          <label class="btn sec block" style="cursor:pointer;text-align:center;position:relative">
            Restaurar Backup de Arquivo (JSON)
            <input type="file" id="inpImportJsonForce" accept=".json" style="position:absolute;inset:0;opacity:0;cursor:pointer">
          </label>
        </div>

        <div style="border-top:1px solid var(--line);margin-top:20px;padding-top:16px">
          <div class="sec-h" style="margin-top:0"><b style="color:var(--bad)">Zona de Risco</b></div>
          <button type="button" class="btn dng block" id="btnResetDataForce">
            Apagar Todos os Dados Locais
          </button>
        </div>
      </div>
    `;

    // Exportar JSON
    const btnJson = container.querySelector('#btnExportJsonForce');
    if (btnJson) {
      btnJson.onclick = () => {
        const jsonStr = JSON.stringify(state, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        CsvExporterAdapter.downloadBlob(blob, `fit-forca-backup-${FormatUtils.getTodayIso()}.json`);
        this._toast.show('Backup JSON gerado com sucesso.');
      };
    }

    // Exportar CSV
    const btnCsv = container.querySelector('#btnExportCsvForce');
    if (btnCsv) {
      btnCsv.onclick = () => {
        const rows = [
          ['Data', 'Duração (min)', 'Calorias (kcal)', 'Exercício', 'Série', 'Carga (kg)', 'Repetições']
        ];
        (state.log || []).forEach(w => {
          const d = new Date(w.t).toISOString().slice(0, 10);
          (w.ex || []).forEach(e => {
            (e.s || []).forEach((s, idx) => {
              rows.push([
                d,
                w.min || 0,
                w.kc || 0,
                `"${(e.n || '').replace(/"/g, '""')}"`,
                idx + 1,
                s.kg || 0,
                s.r || 0
              ]);
            });
          });
        });

        const csvContent = '\uFEFF' + rows.map(r => r.join(';')).join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        CsvExporterAdapter.downloadBlob(blob, `fit-forca-series-${FormatUtils.getTodayIso()}.csv`);
        this._toast.show('Exportação CSV gerada com sucesso.');
      };
    }

    // Importar JSON
    const inpImport = container.querySelector('#inpImportJsonForce');
    if (inpImport) {
      inpImport.onchange = ev => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => {
          try {
            const imported = JSON.parse(e.target.result);
            if (imported && (imported.log || imported.plan || imported.mSt)) {
              this._storage.saveState(imported);
              this._toast.show('Backup restaurado! Recarregando...');
              setTimeout(() => window.location.reload(), 1000);
            } else {
              this._toast.show('Arquivo de backup inválido.');
            }
          } catch (err) {
            this._toast.show('Erro ao ler JSON: ' + err.message);
          }
        };
        reader.readAsText(file);
      };
    }

    // Reset de Dados
    const btnReset = container.querySelector('#btnResetDataForce');
    if (btnReset) {
      btnReset.onclick = () => {
        this._sheet.open(`
          <h3 style="margin-top:0;color:var(--bad)">Apagar Todos os Dados</h3>
          <p style="color:var(--soft);font-size:13px">Esta ação apagará permanentemente todos os seus treinos, cargas, histórico e chaves de segurança deste aparelho. Esta operação é irreversível.</p>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button type="button" class="btn sec flex1" id="btnCancelResetForce">Cancelar</button>
            <button type="button" class="btn dng flex1" id="btnConfirmResetForce">Sim, Apagar Tudo</button>
          </div>
        `);
        const btnCancel = document.querySelector('#btnCancelResetForce');
        if (btnCancel) btnCancel.onclick = () => this._sheet.close();
        const btnConfirm = document.querySelector('#btnConfirmResetForce');
        if (btnConfirm) {
          btnConfirm.onclick = () => {
            localStorage.removeItem('fit-forca-v1');
            window.location.reload();
          };
        }
      };
    }
  }

  renderSobreTab(container, state) {
    container.innerHTML = `
      <div class="glass list" style="margin-bottom:16px">
        <div class="it">
          <div class="t">
            <b>Fit Força</b>
            <small>Versão 1.5 · Musculação Inteligente & Sobrecarga Progressiva</small>
          </div>
        </div>
        <div class="it">
          <div class="t">
            <b>Catálogo Anatômico</b>
            <small>41 músculos mapeados com estimativa de recuperação e prontidão neuromuscular</small>
          </div>
        </div>
        <div class="it">
          <div class="t">
            <b>Arquitetura & Privacidade</b>
            <small>Zero-Knowledge, Local-First, derivação PBKDF2 e sem rastreamento ou telemetria</small>
          </div>
        </div>
        <div class="it">
          <div class="t">
            <b>Desenvolvimento</b>
            <small>Systekna Technologies · Padrão Open Source</small>
          </div>
        </div>
      </div>

      <div class="sec-h"><b>Apoio &amp; Comunidade</b></div>
      <div class="glass pad" style="display:flex;flex-direction:column;gap:10px">
        <p style="font-size:13px;color:var(--soft);margin:0 0 4px">Este app é gratuito e independente. Você pode apoiar o desenvolvimento ou avaliar a sua experiência:</p>
        
        <button type="button" class="btn pri block" id="btnApoiarPixForce" style="display:flex;align-items:center;justify-content:center;gap:8px">
          <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-140q-10.7 0-21.78-3.87-11.08-3.87-19.49-12.38L386-205Q262-320 171-424.5T80-643q0-90.15 60.5-150.58Q201-854 290-854q51 0 101 24.5t89 80.5q44-56 91-80.5t99-24.5q89 0 149.5 60.42Q880-733.15 880-643q0 114-91 218.5T574-205l-53 49q-8.25 8.38-19.12 12.19Q491-140 480-140Zm-26-543q-27-49-71-80t-93-31q-66 0-108 42.5t-42 108.93q0 57.57 38.88 121.22 38.88 63.66 93 123.5Q326-338 384-286.5q58 51.5 96 86.5 38-34 96-86t112-112.5q54-60.5 93-124.19T820-643q0-66-42.5-108.5T670-794q-50 0-93.5 30.5T504-683q-5 8-11 11.5t-14 3.5q-8 0-14.5-3.5T454-683Zm26 186Z"/></svg>
          Apoiar com PIX ou Bitcoin
        </button>

        <div style="display:flex;gap:10px">
          <button type="button" class="btn sec flex1" id="btnAvaliarAppForce" style="display:flex;align-items:center;justify-content:center;gap:6px">
            <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="m323-245 157-94 157 95-42-178 138-120-182-16-71-168-71 167-182 16 138 120-42 178Zm157-24L294-157q-8 5-17 4.5t-16-5.5q-7-5-10.5-13t-1.5-18l49-212-164-143q-8-7-9.5-15.5t.5-16.5q2-8 9-13.5t17-6.5l217-19 84-200q4-9 12-13.5t16-4.5q8 0 16 4.5t12 13.5l84 200 217 19q10 1 17 6.5t9 13.5q2 8 .5 16.5T826-544L662-401l49 212q2 10-1.5 18T699-158q-7 5-16 5.5t-17-4.5L480-269Zm0-206Z"/></svg>
            Avaliar (1 a 5 estrelas)
          </button>
          <button type="button" class="btn sec flex1" id="btnSugerirForce" style="display:flex;align-items:center;justify-content:center;gap:6px">
            <svg class="fi ms-i" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-240 131-131q-14 14-32.5 6.34Q80-132.31 80-152v-668q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H240Zm-26-60h606v-520H140v600l74-80Zm-74 0v-520 520Zm130-99h253q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-130h420q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-130h420q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Z"/></svg>
            Sugerir / Feedback
          </button>
        </div>
      </div>
    `;

    const btnApoiar = container.querySelector('#btnApoiarPixForce');
    if (btnApoiar) {
      btnApoiar.onclick = () => {
        if (window.Doacao && typeof window.Doacao.abrir === 'function') {
          window.Doacao.abrir();
        } else {
          this._toast.show('Módulo de doação indisponível');
        }
      };
    }

    const btnAvaliar = container.querySelector('#btnAvaliarAppForce');
    if (btnAvaliar) {
      btnAvaliar.onclick = () => {
        if (window.Doacao && typeof window.Doacao.abrir === 'function') {
          window.Doacao.abrir('avaliar');
        } else {
          this._toast.show('Módulo de avaliação indisponível');
        }
      };
    }

    const btnSugerir = container.querySelector('#btnSugerirForce');
    if (btnSugerir) {
      btnSugerir.onclick = () => {
        if (window.Doacao && typeof window.Doacao.abrir === 'function') {
          window.Doacao.abrir('sugerir');
        } else {
          this._toast.show('Módulo de sugestões indisponível');
        }
      };
    }
  }

  promptCreatePinFlow(state) {
    this._sheet.open(`
      <h3 style="margin-top:0">Definir PIN de Acesso</h3>
      <p style="font-size:13px;color:var(--soft)">Digite de 4 a 6 dígitos para o seu PIN:</p>
      <div id="pinBoxCreateForce"></div>
    `);

    const box = document.querySelector('#pinBoxCreateForce');
    if (box) {
      PinPad.renderCreationFlow(box, {
        onDone: async pinValue => {
          state.pin = await BiometricsAdapter.hashPin(pinValue);
          state.pinLen = pinValue.length;
          state.lockEnabled = true;
          await this.ensureSeed(state);
          this._storage.saveState(state);
          PinPad.clearActive();
          this._sheet.close();
          this._toast.show('PIN de Acesso definido com sucesso!');
          this.render();
        }
      });
    }
  }

  async ensureSeed(state) {
    if (!state.seedWords || !state.seedHash) {
      const entropy = SecurityRecoveryService.generateEntropyWords();
      state.seedWords = entropy.words;
      state.seedHash = await SecurityRecoveryService.computeSeedHash(entropy.words);
      this._storage.saveState(state);
    }
  }

  displayWordsModal(state) {
    const words = (state.seedWords || []).join(' ');
    this._sheet.open(`
      <h3 style="margin-top:0;color:var(--accent)">12 Palavras de Recuperação</h3>
      <p style="font-size:13px;color:var(--soft);margin-bottom:12px">
        Anote estas palavras em ordem segura ou guarde o Certificado de Segurança:
      </p>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:var(--surface-2, rgba(255,255,255,0.04));padding:12px;border-radius:12px;margin-bottom:14px">
        ${(state.seedWords || []).map((w, i) => `
          <div style="font-size:13px;font-family:monospace;padding:4px 6px;background:rgba(255,255,255,0.06);border-radius:6px">
            <span style="color:var(--soft);font-size:11px">${i + 1}.</span> <b>${w}</b>
          </div>
        `).join('')}
      </div>

      <div style="font-size:12px;color:var(--soft);margin-bottom:14px;word-break:break-all">
        Código Hash de Verificação: <b style="color:var(--ink);font-family:monospace">${state.seedHash || '—'}</b>
      </div>

      <button type="button" class="btn pri block" id="btnCopyWordsForce">Copiar 12 Palavras</button>
      <button type="button" class="btn sec block" id="btnCloseWordsForce" style="margin-top:8px">Fechar</button>
    `);

    const btnCopy = document.querySelector('#btnCopyWordsForce');
    if (btnCopy) {
      btnCopy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(words);
          this._toast.show('Palavras copiadas para a área de transferência.');
        } catch (_) {
          this._toast.show('Copie manualmente as palavras.');
        }
      };
    }

    const btnClose = document.querySelector('#btnCloseWordsForce');
    if (btnClose) btnClose.onclick = () => this._sheet.close();
  }
}
