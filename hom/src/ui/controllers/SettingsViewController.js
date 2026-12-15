// @ts-nocheck
import { SecurityRecoveryService } from '../../infrastructure/security/SecurityRecoveryService.js';
import { BiometricsAdapter } from '../../infrastructure/security/BiometricsAdapter.js';
import { PinPad } from '../components/PinPad.js';
import { PinLockPolicy } from '../../domain/models/PinLockPolicy.js';
import { PinGuardService } from '../../application/services/PinGuardService.js';
import { BackupService } from '../../application/services/BackupService.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { TrainingSettingsSection } from './settings/TrainingSettingsSection.js';
import { SecuritySettingsSection } from './settings/SecuritySettingsSection.js';
import { DataSettingsSection } from './settings/DataSettingsSection.js';
import { DevicePlatform } from '../../infrastructure/platform/DevicePlatform.js';
import { DesktopAuthForm } from '../components/DesktopAuthForm.js';
/**
 * Controller Orquestrador de Configurações (Fit Força)
 * Compõe as seções especializadas (Treino, Segurança/Cofre, Dados/Sync) sem monolito.
 */
export class SettingsViewController {
    constructor(storageAdapter, bottomSheet, toast, backupService = null, historyExportService = null, themeManager = null) {
        this._theme = themeManager;
        this._storage = storageAdapter;
        this._sheet = bottomSheet;
        this._toast = toast;
        this._backup = backupService;
        this._historyExport = historyExportService;
    }
    init() {
        window.addEventListener('beforeinstallprompt', e => {
            if (!DevicePlatform.isPwaInstallAllowed())
                return;
            e.preventDefault();
            window.deferredPwaPromptForce = e;
        });
    }
    render() {
        const container = document.querySelector('#cfgContent');
        if (!container)
            return;
        const state = this._storage.loadState();
        const crossWeight = this._storage.getCrossAppWeight();
        const themeMode = this._theme ? this._theme.mode : 'auto';
        const dsTheme = this._theme ? this._theme.dsTheme : '00-original';
        const resolvedMode = this._theme ? this._theme.resolvedMode : 'light';
        const isVaultEncrypted = typeof this._storage.isVaultEncrypted === 'function' ? this._storage.isVaultEncrypted() : false;
        container.innerHTML = [
            TrainingSettingsSection.renderMarkup({ state, crossWeight, themeMode, dsTheme, resolvedMode }),
            SecuritySettingsSection.renderMarkup({ state, isVaultEncrypted }),
            DataSettingsSection.renderMarkup()
        ].join('');
        TrainingSettingsSection.bindEvents(container, state, {
            storage: this._storage,
            theme: this._theme,
            toast: this._toast,
            onReload: () => this.render()
        });
        SecuritySettingsSection.bindEvents(container, state, {
            storage: this._storage,
            sheet: this._sheet,
            toast: this._toast,
            controller: this
        });
        DataSettingsSection.bindEvents(container, {
            storage: this._storage,
            sheet: this._sheet,
            toast: this._toast,
            backup: this._backup,
            historyExport: this._historyExport,
            onReload: () => this.render()
        });
    }
    /**
     * Exige o PIN atual antes de uma ação sensível. Sem PIN definido, executa direto.
     * Usa o mesmo limite de tentativas do bloqueio de entrada (contadores persistidos).
     */
    requirePin(state, title, sub, onOk, onCancel = null) {
        const current = this._storage.loadState();
        const isDesktop = DevicePlatform.isDesktopViewport();
        if (isDesktop) {
            if (!current.desktopAuth || !current.desktopAuth.passHash) {
                onOk();
                return;
            }
            let confirmed = false;
            this._sheet.open(`<h3 style="margin-top:0">${escapeHtml(title)}</h3><div id="pinBoxGuardForce"></div>`, () => {
                if (!confirmed && onCancel)
                    onCancel();
            });
            const box = document.querySelector('#pinBoxGuardForce');
            if (!box)
                return;
            DesktopAuthForm.render(box, {
                mode: 'verify',
                title: 'Confirmar credenciais',
                sub,
                defaultUsername: current.desktopAuth.username || '',
                onSubmit: async ({ username, password }) => {
                    const sameUser = username.toLowerCase() === String(current.desktopAuth.username || '').toLowerCase();
                    const okPass = sameUser && (await BiometricsAdapter.verifyPassword(password, current.desktopAuth.passHash));
                    if (!okPass)
                        return { ok: false, message: 'Usuário ou senha inválidos.' };
                    confirmed = true;
                    onOk();
                    return { ok: true };
                }
            });
            return;
        }
        if (!current.pin) {
            onOk();
            return;
        }
        let confirmed = false;
        this._sheet.open(`<h3 style="margin-top:0">${escapeHtml(title)}</h3><div id="pinBoxGuardForce"></div>`, () => {
            if (!confirmed && onCancel)
                onCancel();
        });
        const box = document.querySelector('#pinBoxGuardForce');
        if (!box)
            return;
        PinPad.render(box, {
            mode: 'verify',
            title: 'Confirmar PIN',
            sub,
            ...PinGuardService.padOptions(this._storage),
            onOk: () => {
                confirmed = true;
                PinGuardService.registerSuccess(this._storage);
                PinLockPolicy.registerSuccess(state);
                PinPad.clearActive();
                onOk();
            }
        });
    }
    promptCreatePinFlow(state) {
        const hadSeed = !!(state.seedWords && state.seedHash);
        if (DevicePlatform.isDesktopViewport()) {
            this._sheet.open(`
        <h3 style="margin-top:0">Definir Usuário e Senha</h3>
        <div id="pinBoxCreateForce"></div>
      `);
            const box = document.querySelector('#pinBoxCreateForce');
            if (!box)
                return;
            DesktopAuthForm.render(box, {
                mode: 'create',
                title: 'Credenciais Desktop',
                sub: 'Defina um usuário e senha (mínimo 6 caracteres) para acesso no computador.',
                defaultUsername: (state.desktopAuth && state.desktopAuth.username) || '',
                onSubmit: async ({ username, password }) => {
                    const passHash = await BiometricsAdapter.createPasswordRecord(password);
                    state.desktopAuth = { username, passHash };
                    state.lockEnabled = true;
                    delete state.pinPending;
                    await this.ensureSeed(state);
                    this._storage.saveState(state);
                    this._toast.show('Usuário e senha definidos com sucesso!');
                    this.render();
                    if (hadSeed)
                        this._sheet.close();
                    else
                        this.displayWordsModal(state);
                    return { ok: true };
                }
            });
            return;
        }
        this._sheet.open(`
      <h3 style="margin-top:0">Definir PIN de Acesso</h3>
      <p style="font-size:13px;color:var(--soft)">Digite de 4 a 6 dígitos para o seu PIN:</p>
      <div id="pinBoxCreateForce"></div>
    `);
        const box = document.querySelector('#pinBoxCreateForce');
        if (!box)
            return;
        PinPad.renderCreationFlow(box, {
            onDone: async (pinValue) => {
                try {
                    state.pin = await BiometricsAdapter.createPinRecord(pinValue);
                }
                catch (e) {
                    this._toast.show('Não foi possível salvar o PIN: ' + e.message);
                    return;
                }
                state.pinLen = pinValue.length;
                state.lockEnabled = true;
                PinLockPolicy.registerSuccess(state);
                delete state.pinPending;
                await this.ensureSeed(state);
                this._storage.saveState(state);
                PinPad.clearActive();
                const done = () => {
                    this._toast.show('PIN de Acesso definido com sucesso!');
                    this.render();
                    if (hadSeed)
                        this._sheet.close();
                    else
                        this.displayWordsModal(state);
                };
                let bioOk = false;
                try {
                    bioOk = !state.bio && (await BiometricsAdapter.isBiometricsAvailable());
                }
                catch (_) { }
                if (!bioOk) {
                    done();
                    return;
                }
                PinPad.renderBioOffer(box, {
                    onYes: async () => {
                        state.bio = await BiometricsAdapter.registerBiometrics();
                        this._storage.saveState(state);
                        done();
                    },
                    onNo: done
                });
            }
        });
    }
    static SECURITY_FIELDS = BackupService.SECURITY_FIELDS;
    static stripSecurityFields(state) {
        return BackupService.stripSecurityFields(state);
    }
    static keepLocalSecurity(imported, current) {
        return BackupService.keepLocalSecurity(imported, current);
    }
    async ensureSeed(state) {
        if (!state.seedWords || !state.seedHash) {
            const seed = await SecurityRecoveryService.generateSeed();
            state.seedWords = seed.words;
            state.seedHash = seed.hash;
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
        ${(state.seedWords || [])
            .map((w, i) => `
          <div style="font-size:13px;font-family:monospace;padding:4px 6px;background:rgba(255,255,255,0.06);border-radius:6px">
            <span style="color:var(--soft);font-size:11px">${i + 1}.</span> <b>${escapeHtml(w)}</b>
          </div>
        `)
            .join('')}
      </div>

      <div style="font-size:12px;color:var(--soft);margin-bottom:14px;word-break:break-all">
        Código Hash de Verificação: <b style="color:var(--ink);font-family:monospace">${escapeHtml(state.seedHash || '—')}</b>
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
                }
                catch (_) {
                    this._toast.show('Copie manualmente as palavras.');
                }
            };
        }
        const btnClose = document.querySelector('#btnCloseWordsForce');
        if (btnClose)
            btnClose.onclick = () => this._sheet.close();
    }
}
