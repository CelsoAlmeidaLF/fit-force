// @ts-nocheck
import { SecurityRecoveryService } from '../../../infrastructure/security/SecurityRecoveryService.js';
import { Icons } from '../../components/Icons.js';
import { escapeHtml } from '../../../domain/utils/HtmlSanitizer.js';
import { DevicePlatform } from '../../../infrastructure/platform/DevicePlatform.js';
/**
 * Seção de Segurança, PIN (Mobile) / Usuário e Senha (Desktop), Cofre Criptografado AES-256-GCM e Privacidade (Fit Força)
 */
export class SecuritySettingsSection {
    static renderMarkup({ state, isVaultEncrypted }) {
        const isDesktop = DevicePlatform.isDesktopViewport();
        const hasAuth = isDesktop ? !!(state.desktopAuth && state.desktopAuth.passHash) : !!state.pin;
        const isLocked = state.lockEnabled !== false && hasAuth;
        const lockTitle = isDesktop ? 'Bloqueio por Usuário e Senha' : 'Bloqueio por PIN para Proteção';
        const lockSub = isDesktop
            ? 'Exige usuário e senha ao retornar ao app neste computador'
            : 'Exige PIN numérico ao retornar ao app';
        const authBtnLabel = isDesktop
            ? hasAuth
                ? 'Alterar Usuário e Senha'
                : 'Definir Usuário e Senha'
            : state.pin
                ? 'Alterar PIN de Acesso'
                : 'Definir PIN de Acesso';
        return `
      <!-- SEÇÃO 2: SEGURANÇA E PRIVACIDADE -->
      <div class="sec-h"><b>Segurança &amp; Privacidade</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <label class="swl" style="padding:4px 0">
          <div>
            <b style="font-weight:600">${lockTitle}</b>
            <small style="color:var(--soft);display:block;margin-top:2px">${lockSub}</small>
          </div>
          <input type="checkbox" class="sw" id="chkLockPinForce" ${isLocked ? 'checked' : ''}>
        </label>

        <label class="swl" style="padding:4px 0">
          <div>
            <b style="font-weight:600">Cofre Cifrado em Repouso (AES-256-GCM)</b>
            <small style="color:var(--soft);display:block;margin-top:2px">${isVaultEncrypted ? 'Ativo no IndexedDB (sem dados em texto claro)' : 'Cifra seus treinos e histórico no armazenamento local'}</small>
          </div>
          <input type="checkbox" class="sw" id="chkVaultEncForce" ${isVaultEncrypted ? 'checked' : ''}>
        </label>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:6px">
          <button type="button" class="btn sec block" id="btnChangePinForce">
            ${authBtnLabel}
          </button>
          <button type="button" class="btn sec block" id="btnCertPdfForce">
            Emitir Certificado de Segurança (PDF com QR &amp; Hash)
          </button>
          <button type="button" class="btn sec block" id="btnViewWordsForce">
            Ver 12 Palavras de Recuperação (BIP39)
          </button>
        </div>
        <p class="note" style="margin-top:12px">Todas as chaves permanecem 100% locais no dispositivo com derivação PBKDF2-SHA256 (600 mil iterações) e sanitização de memória.</p>
      </div>
    `;
    }
    static bindEvents(container, state, ctx) {
        const { storage, sheet, toast, controller } = ctx;
        const chkLock = container.querySelector('#chkLockPinForce');
        const isDesktop = DevicePlatform.isDesktopViewport();
        const credNome = isDesktop ? 'Usuário e Senha' : 'PIN';
        const hasAuth = isDesktop ? !!(state.desktopAuth && state.desktopAuth.passHash) : !!state.pin;
        if (chkLock) {
            chkLock.onchange = () => {
                if (chkLock.checked && !hasAuth) {
                    controller.promptCreatePinFlow(state);
                }
                else if (!chkLock.checked && hasAuth) {
                    controller.requirePin(state, 'Desativar o bloqueio', isDesktop ? 'Informe seu usuário e senha para desativar o bloqueio.' : 'Digite o PIN atual para desativar o bloqueio.', () => {
                        state.lockEnabled = false;
                        storage.saveState(state);
                        sheet.close();
                        toast.show(`Bloqueio por ${credNome} desativado.`);
                    }, () => controller.render());
                }
                else {
                    state.lockEnabled = chkLock.checked;
                    storage.saveState(state);
                    toast.show(state.lockEnabled ? `Bloqueio por ${credNome} ativado.` : `Bloqueio por ${credNome} desativado.`);
                }
            };
        }
        const chkVault = container.querySelector('#chkVaultEncForce');
        if (chkVault) {
            chkVault.onchange = () => {
                if (chkVault.checked) {
                    this.promptEnableVault(storage, sheet, toast, () => controller.render());
                }
                else {
                    controller.requirePin(state, 'Desativar Cofre Cifrado', 'Confirme seu PIN para retornar ao armazenamento padrão.', async () => {
                        await storage.disableVaultEncryption();
                        sheet.close();
                        toast.show('Cofre cifrado em repouso desativado.');
                        controller.render();
                    }, () => controller.render());
                }
            };
        }
        const btnPin = container.querySelector('#btnChangePinForce');
        if (btnPin) {
            btnPin.onclick = () => controller.requirePin(state, 'Alterar PIN', 'Digite o PIN atual para criar um novo.', () => controller.promptCreatePinFlow(state));
        }
        const btnPdf = container.querySelector('#btnCertPdfForce');
        if (btnPdf) {
            btnPdf.onclick = () => controller.requirePin(state, 'Certificado de Segurança', 'O certificado contém suas 12 palavras. Digite o PIN para emitir.', async () => {
                sheet.close();
                await controller.ensureSeed(state);
                try {
                    await SecurityRecoveryService.downloadSecurityCertificate({
                        appName: 'Fit Força',
                        words: state.seedWords,
                        hash: state.seedHash
                    });
                    toast.show('Certificado de Segurança baixado.');
                }
                catch (e) {
                    toast.show('Erro ao emitir PDF: ' + e.message);
                }
            });
        }
        const btnWords = container.querySelector('#btnViewWordsForce');
        if (btnWords) {
            btnWords.onclick = async () => {
                await controller.ensureSeed(state);
                controller.requirePin(state, 'Confirmação de Segurança', 'Digite seu PIN para visualizar suas 12 palavras de recuperação.', () => controller.displayWordsModal(state));
            };
        }
        const btnPriv = container.querySelector('#btnPrivacyPolicyForce');
        if (btnPriv) {
            btnPriv.onclick = async () => {
                const policy = await SecurityRecoveryService.getPrivacyPolicy('Fit Força');
                sheet.open(`
          <h3 style="margin-top:0">${escapeHtml(policy.title)}</h3>
          <p style="font-size:13px;color:var(--accent);margin-bottom:14px">${escapeHtml(policy.summary)}</p>
          <div style="max-height:60vh;overflow-y:auto;padding-right:6px">
            ${policy.sections
                    .map(s => `
              <div style="margin-bottom:12px;background:var(--surface-2, rgba(255,255,255,0.04));padding:10px 12px;border-radius:10px">
                <b style="font-size:13px;display:block;margin-bottom:4px">${escapeHtml(s.heading)}</b>
                <p style="font-size:12px;color:var(--soft);margin:0;line-height:1.4">${escapeHtml(s.text)}</p>
              </div>
            `)
                    .join('')}
          </div>
          <button type="button" class="btn pri block" id="btnClosePrivModal" style="margin-top:14px">Fechar</button>
        `);
                const btnClose = document.querySelector('#btnClosePrivModal');
                if (btnClose)
                    btnClose.onclick = () => sheet.close();
            };
        }
    }
    static promptEnableVault(storage, sheet, toast, onDone) {
        let saved = false;
        sheet.open(`
      <h3 style="margin-top:0">Ativar Cofre Cifrado (AES-256-GCM)</h3>
      <p style="font-size:13px;color:var(--soft)">Crie uma senha para cifrar seu histórico no IndexedDB. Ela será solicitada ao reabrir o app.</p>
      <div class="f" style="position:relative;margin:12px 0">
        <input type="password" id="inpVaultPassForce" placeholder="Senha do cofre (mín. 4 caracteres)" autocomplete="new-password" style="padding-right:42px">
        <button type="button" id="btnToggleVaultPassForce" aria-label="Mostrar senha" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:0;color:var(--soft);cursor:pointer;display:flex;align-items:center">${Icons.get('eye', 18)}</button>
      </div>
      <div style="display:flex;gap:10px;margin-top:12px">
        <button type="button" class="btn sec flex1" id="btnCancelVaultForce">Cancelar</button>
        <button type="button" class="btn pri flex1" id="btnConfirmVaultForce">Cifrar Cofre</button>
      </div>
    `, () => {
            if (!saved && onDone)
                onDone();
        });
        const inp = document.querySelector('#inpVaultPassForce');
        const tog = document.querySelector('#btnToggleVaultPassForce');
        if (tog && inp) {
            tog.onclick = () => {
                const show = inp.type === 'password';
                inp.type = show ? 'text' : 'password';
                tog.innerHTML = Icons.get(show ? 'eye-off' : 'eye', 18);
                tog.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
            };
        }
        const cancel = document.querySelector('#btnCancelVaultForce');
        if (cancel)
            cancel.onclick = () => sheet.close();
        const confirm = document.querySelector('#btnConfirmVaultForce');
        if (confirm && inp) {
            confirm.onclick = async () => {
                try {
                    await storage.enableVaultEncryption(inp.value);
                    saved = true;
                    sheet.close();
                    toast.show('Cofre AES-256-GCM ativado com sucesso.');
                    if (onDone)
                        onDone();
                }
                catch (e) {
                    toast.show(e.message || 'Não foi possível ativar o cofre.');
                }
            };
        }
    }
}
