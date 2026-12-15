// @ts-nocheck
import { APP_ICON } from '../assets/AppIcon.js';
import { PinPad } from '../components/PinPad.js';
import { BiometricsAdapter } from '../../infrastructure/security/BiometricsAdapter.js';
import { SecurityRecoveryService } from '../../infrastructure/security/SecurityRecoveryService.js';
import { PinLockPolicy } from '../../domain/models/PinLockPolicy.js';
import { PinGuardService } from '../../application/services/PinGuardService.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { DevicePlatform } from '../../infrastructure/platform/DevicePlatform.js';
import { DesktopSidebarController } from '../components/DesktopSidebarController.js';
import { DesktopAuthForm } from '../components/DesktopAuthForm.js';
// Ao voltar de segundo plano depois deste tempo, o PIN é pedido de novo.
const RELOCK_AFTER_MS = 120000;
const UI_STATE_KEY = 'fit_forca_ui_v1';
const UNLOCK_TS_KEY = 'fit_forca_unlock_ts';
function readSessionJson(key) {
    try {
        if (typeof sessionStorage === 'undefined')
            return {};
        const raw = sessionStorage.getItem(key);
        return raw ? JSON.parse(raw) || {} : {};
    }
    catch (_) {
        return {};
    }
}
function patchSessionJson(key, patch) {
    try {
        if (typeof sessionStorage === 'undefined')
            return;
        const next = { ...readSessionJson(key), ...patch };
        sessionStorage.setItem(key, JSON.stringify(next));
    }
    catch (_) { }
}
/**
 * Controller Central da Aplicação (Navegação, Ciclo de Vida, Coordenação de Views e Bloqueio por PIN)
 */
export class AppController {
    constructor({ todayController, musclesController, trainingController, weekController, settingsController, proController = null, restTimerService, bottomSheet, toast }) {
        this._today = todayController;
        this._muscles = musclesController;
        this._training = trainingController;
        this._week = weekController;
        this._settings = settingsController;
        this._pro = proController;
        this._timer = restTimerService;
        this._sheet = bottomSheet;
        this._toast = toast;
        this._storage = this._settings._storage;
        this._currentTab = null;
        this._hasRenderedOnce = false;
        this._unlocked = false;
        this._locked = false;
        this._hiddenAt = 0;
        try {
            if (typeof sessionStorage !== 'undefined') {
                const ts = Number(sessionStorage.getItem(UNLOCK_TS_KEY) || 0);
                if (ts > 0 && Date.now() - ts < RELOCK_AFTER_MS) {
                    this._unlocked = true;
                }
            }
        }
        catch (_) { }
        // Antes de qualquer view salvar algo: sem estado persistido = primeiro acesso neste aparelho.
        this._firstRun =
            typeof this._storage.hasPersistedState === 'function' ? !this._storage.hasPersistedState() : false;
    }
    init() {
        // 1. Inicializar Ícone da Aplicação e Layout Responsivo Desktop/Mobile
        DesktopSidebarController.init('stk_fit_force_sidebar_v1');
        const appIconEl = document.querySelector('#appIc');
        if (appIconEl) {
            appIconEl.src = APP_ICON;
        }
        // 2. Restaurar estado de sessão das subviews antes de inicializar
        const savedUi = readSessionJson(UI_STATE_KEY);
        if (savedUi.trainSub && ['hoje', 'fichas', 'hist', 'ex'].includes(savedUi.trainSub)) {
            this._training._activeSubtab = savedUi.trainSub;
        }
        if (typeof savedUi.exCat === 'string')
            this._training._exCat = savedUi.exCat;
        if (typeof savedUi.exQuery === 'string')
            this._training._exQuery = savedUi.exQuery;
        if (typeof savedUi.musCat === 'string')
            this._muscles._category = savedUi.musCat;
        if (typeof savedUi.musReg === 'string')
            this._muscles._region = savedUi.musReg;
        if (typeof savedUi.musQuery === 'string')
            this._muscles._query = savedUi.musQuery;
        // 3. Inicializar Subcontrollers
        this._today.init();
        this._muscles.init();
        this._training.init();
        this._week.init();
        this._settings.init();
        if (this._pro) {
            this._pro.init();
            window.addEventListener('stk-profile-changed', () => this._pro.syncNavVisibility());
        }
        // 4. Configurar Navegação por Abas, Sub-rotas e Persistência de Rolagem
        window.addEventListener('hashchange', () => this.handleHashChange());
        const navLinks = document.querySelectorAll('nav a[data-v]');
        navLinks.forEach(link => {
            link.addEventListener('click', e => {
                const view = link.dataset.v;
                if (view) {
                    e.preventDefault();
                    const proSub = link.dataset.proSub;
                    const targetHash = proSub
                        ? `gestao/${proSub}`
                        : view === 'treino' && this._training._activeSubtab
                            ? `treino/${this._training._activeSubtab}`
                            : view;
                    window.location.hash = targetHash;
                }
            });
        });
        const touchActivity = () => {
            if (this._unlocked) {
                try {
                    sessionStorage.setItem(UNLOCK_TS_KEY, String(Date.now()));
                }
                catch (_) { }
            }
        };
        ['pointerdown', 'keydown', 'touchstart'].forEach(ev => {
            window.addEventListener(ev, touchActivity, { passive: true });
        });
        window.addEventListener('scroll', () => {
            if (!this._locked && this._hasRenderedOnce) {
                patchSessionJson(UI_STATE_KEY, { scrollY: window.scrollY || 0 });
            }
        }, { passive: true });
        // 4. O descanso aparece só no cartão "Descanso" do treino (LiveWorkoutView); sem faixa extra no topo.
        // 5. Bloqueio por PIN: decide antes de renderizar qualquer dado (nada de views por trás do bloqueio)
        document.addEventListener('visibilitychange', () => this._onVisibility());
        this.checkAppLock();
    }
    _onVisibility() {
        if (document.hidden) {
            this._hiddenAt = Date.now();
            return;
        }
        const away = this._hiddenAt ? Date.now() - this._hiddenAt : 0;
        this._hiddenAt = 0;
        const st = this._storage.loadState();
        if (away > RELOCK_AFTER_MS && st.pin && st.lockEnabled !== false) {
            this._unlocked = false;
            try {
                sessionStorage.removeItem(UNLOCK_TS_KEY);
            }
            catch (_) { }
            try {
                this._sheet.close();
            }
            catch (_) { }
            this.checkAppLock();
        }
    }
    _setLocked(on) {
        this._locked = on;
        const lockEl = document.querySelector('#lock');
        if (lockEl)
            lockEl.hidden = !on;
        ['.app', 'nav'].forEach(sel => {
            const el = document.querySelector(sel);
            if (!el)
                return;
            el.toggleAttribute('inert', on);
            el.style.visibility = on ? 'hidden' : '';
            if (on)
                el.setAttribute('aria-hidden', 'true');
            else
                el.removeAttribute('aria-hidden');
        });
    }
    _release() {
        this._setLocked(false);
        this.handleHashChange();
    }
    _fmtWait(ms) {
        const sec = Math.ceil(ms / 1000);
        return sec >= 60 ? `${Math.ceil(sec / 60)} min` : `${sec} s`;
    }
    _lockMode(state) {
        if (this._unlocked || state.lockEnabled === false)
            return 'none';
        if (DevicePlatform.isDesktopViewport()) {
            return state.desktopAuth && state.desktopAuth.passHash ? 'verify' : 'create';
        }
        // PIN obrigatório em mobile; só quem já desligou o bloqueio (lockEnabled=false) segue sem ele.
        return state.pin ? 'verify' : 'create';
    }
    checkAppLock() {
        const lockEl = document.querySelector('#lock');
        if (!lockEl) {
            this.handleHashChange();
            return;
        }
        const state = this._storage.loadState();
        if (this._firstRun && !state.pin) {
            // Marca persistente: recarregar no meio da criação não libera o app.
            state.pinPending = true;
            this._storage.saveState(state);
        }
        this._firstRun = false;
        const mode = this._lockMode(state);
        if (mode === 'none') {
            this._release();
            return;
        }
        this._setLocked(true);
        if (mode === 'verify')
            this._renderVerify(lockEl);
        else
            this._renderCreate(lockEl);
    }
    _renderVerify(lockEl) {
        const box = lockEl.querySelector('.lockc');
        const state = this._storage.loadState();
        if (DevicePlatform.isDesktopViewport()) {
            DesktopAuthForm.render(box, {
                mode: 'verify',
                title: 'Fit Força',
                sub: 'Informe seu usuário e senha para desbloquear.',
                defaultUsername: (state.desktopAuth && state.desktopAuth.username) || '',
                onSubmit: async ({ username, password }) => {
                    const st = this._storage.loadState();
                    const auth = st.desktopAuth;
                    const sameUser = auth && username.toLowerCase() === String(auth.username || '').toLowerCase();
                    const ok = sameUser && (await BiometricsAdapter.verifyPassword(password, auth.passHash));
                    if (!ok)
                        return { ok: false, message: 'Usuário ou senha inválidos.' };
                    await this._afterAuth(lockEl, 'Acesso liberado.');
                    return { ok: true };
                },
                onForgot: () => this.promptRecoverPin(lockEl)
            });
            return;
        }
        const allowBio = !!state.bio && DevicePlatform.isBiometricsAllowed();
        const tryBio = async () => {
            if (!DevicePlatform.isBiometricsAllowed())
                return;
            const ok = await BiometricsAdapter.authenticateBiometrics(this._storage.loadState().bio);
            if (ok) {
                PinGuardService.registerSuccess(this._storage);
                await this._afterAuth(lockEl, 'Acesso biométrico confirmado.');
            }
        };
        PinPad.render(box, {
            mode: 'verify',
            title: 'Fit Força',
            sub: 'Digite seu PIN para desbloquear.',
            ...PinGuardService.padOptions(this._storage),
            bio: allowBio,
            onBio: tryBio,
            onOk: async (v) => {
                const st = this._storage.loadState();
                PinLockPolicy.registerSuccess(st);
                if (BiometricsAdapter.isLegacyPinRecord(st.pin)) {
                    // Migra o PIN do formato antigo (SHA-256 simples) para PBKDF2 com sal, sem pedir nada ao usuário.
                    try {
                        st.pin = await BiometricsAdapter.createPinRecord(v);
                        st.pinLen = v.length;
                    }
                    catch (_) { }
                }
                this._storage.saveState(st);
                await this._afterAuth(lockEl, 'Acesso liberado.');
            },
            onForgot: () => this.promptRecoverPin(lockEl)
        });
        if (allowBio)
            setTimeout(tryBio, 350);
    }
    _finishUnlock(msg) {
        this._unlocked = true;
        try {
            sessionStorage.setItem(UNLOCK_TS_KEY, String(Date.now()));
        }
        catch (_) { }
        PinPad.clearActive();
        this._release();
        if (msg)
            this._toast.show(msg);
    }
    /** Depois de provar o PIN (ou a biometria): se as 12 palavras ainda não foram guardadas, mostra-as antes de entrar. */
    async _afterAuth(lockEl, msg) {
        const st = this._storage.loadState();
        if (!st.seedWords || !st.seedHash) {
            // Veio do bkp com PIN mas sem semente: gera agora e exige a confirmação uma única vez.
            try {
                st.seedPending = true;
                await this._settings.ensureSeed(st);
                this._storage.saveState(st);
            }
            catch (e) {
                delete st.seedPending;
            }
        }
        if (st.seedPending && st.seedWords && st.seedHash) {
            PinPad.clearActive();
            this._renderWords(lockEl, () => this._finishUnlock(msg));
            return;
        }
        this._finishUnlock(msg);
    }
    /**
     * Tela das 12 palavras. Só é chamada depois do PIN (criado agora ou verificado);
     * a pendência fica persistida (seedPending) até o clique em "Guardei as palavras".
     * Sem botão de copiar: nada vai para área de transferência, console ou URL.
     */
    _renderWords(lockEl, next) {
        const box = lockEl.querySelector('.lockc');
        const st = this._storage.loadState();
        const words = st.seedWords || [];
        const credLabel = DevicePlatform.isDesktopViewport() ? 'a senha' : 'o PIN';
        box.innerHTML = `
      <div class="pp" style="width:100%">
        <h3 class="pp-t">Guarde suas 12 palavras</h3>
        <p class="pp-s">Elas são a única forma de recuperar o acesso se você esquecer ${credLabel}. Anote em papel, na ordem, e guarde em lugar seguro. Não tire print nem envie por mensagem.</p>
        <div id="seedWordsGrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%;margin:14px 0 10px;text-align:left">
          ${words.map((w, i) => `<div style="font-size:13px;font-family:monospace;padding:4px 6px;background:var(--glass-strong);border-radius:6px"><span style="color:var(--soft);font-size:11px">${i + 1}.</span> <b>${escapeHtml(w)}</b></div>`).join('')}
        </div>
        <div style="font-size:12px;color:var(--soft);margin-bottom:14px;word-break:break-all">Código de verificação: <b style="font-family:monospace">${escapeHtml(st.seedHash || '')}</b></div>
        <button type="button" class="btn pri" id="btnWordsSaved">Guardei as palavras</button>
      </div>`;
        box.querySelector('#btnWordsSaved').onclick = () => {
            const fresh = this._storage.loadState();
            delete fresh.seedPending;
            this._storage.saveState(fresh);
            next();
        };
    }
    _renderCreate(lockEl) {
        const box = lockEl.querySelector('.lockc');
        if (DevicePlatform.isDesktopViewport()) {
            DesktopAuthForm.render(box, {
                mode: 'create',
                title: 'Crie seu acesso Desktop',
                sub: 'Defina um usuário e senha para proteger seus treinos neste computador.',
                onSubmit: async ({ username, password }) => {
                    const st = this._storage.loadState();
                    st.desktopAuth = {
                        username,
                        passHash: await BiometricsAdapter.createPasswordRecord(password)
                    };
                    st.lockEnabled = true;
                    delete st.pinPending;
                    delete st.pinOfferDismissed;
                    st.seedPending = true;
                    await this._settings.ensureSeed(st);
                    this._storage.saveState(st);
                    this._renderWords(lockEl, () => {
                        this._finishUnlock('Usuário e senha definidos. Seu app está protegido.');
                    });
                    return { ok: true };
                }
            });
            return;
        }
        PinPad.renderCreationFlow(box, {
            title: 'Crie seu PIN',
            sub: 'Ele protege seus treinos e será pedido sempre que abrir o app.',
            onDone: async (pin) => {
                try {
                    const st = this._storage.loadState();
                    st.pin = await BiometricsAdapter.createPinRecord(pin);
                    st.pinLen = pin.length;
                    st.lockEnabled = true;
                    delete st.pinPending;
                    delete st.pinOfferDismissed;
                    PinLockPolicy.registerSuccess(st);
                    st.seedPending = true;
                    await this._settings.ensureSeed(st);
                    this._storage.saveState(st);
                }
                catch (e) {
                    this._toast.show('Não foi possível salvar o PIN: ' + e.message);
                    this._renderCreate(lockEl);
                    return;
                }
                PinPad.clearActive();
                this._renderWords(lockEl, async () => {
                    let bioOk = false;
                    try {
                        bioOk = await BiometricsAdapter.isBiometricsAvailable();
                    }
                    catch (_) { }
                    if (!bioOk) {
                        this._finishUnlock('PIN definido. Seu app está protegido.');
                        return;
                    }
                    PinPad.renderBioOffer(box, {
                        onYes: async () => {
                            const id = await BiometricsAdapter.registerBiometrics();
                            const st = this._storage.loadState();
                            st.bio = id;
                            this._storage.saveState(st);
                            this._finishUnlock('PIN definido. Seu app está protegido.');
                        },
                        onNo: () => this._finishUnlock('PIN definido. Seu app está protegido.')
                    });
                });
            }
        });
    }
    promptRecoverPin(lockEl) {
        const state = this._storage.loadState();
        this._sheet.open(`
      <h3 style="margin-top:0">Recuperação de Acesso</h3>
      <p style="font-size:13px;color:var(--soft);margin-bottom:12px">
        Cole as suas 12 palavras na ordem correta ou digite o código Hash de 12 caracteres do seu Certificado de Segurança:
      </p>

      <div class="f" style="margin-bottom:12px">
        <textarea id="inpRecoverySecret" rows="3" style="width:100%;resize:none;font-family:monospace;font-size:13px" placeholder="ex: borbulha lotado gradual ... ou XXXX-XXXX-XXXX" spellcheck="false" autocomplete="off"></textarea>
      </div>

      <div id="recError" style="color:var(--bad);font-size:12px;margin-bottom:12px;min-height:16px"></div>

      <button type="button" class="btn pri block" id="btnValidateRecovery">Validar e Redefinir PIN</button>
      <button type="button" class="btn sec block" id="btnCancelRecovery" style="margin-top:8px">Voltar</button>
    `);
        const btnCancel = document.querySelector('#btnCancelRecovery');
        if (btnCancel) {
            btnCancel.onclick = () => {
                this._sheet.close();
                this._renderVerify(lockEl);
            };
        }
        const btnValidate = document.querySelector('#btnValidateRecovery');
        if (btnValidate) {
            btnValidate.onclick = async () => {
                const inp = document.querySelector('#inpRecoverySecret');
                const errEl = document.querySelector('#recError');
                if (!inp)
                    return;
                const val = inp.value.trim();
                const res = await SecurityRecoveryService.verifyRecoveryInput(val, state.seedHash, state.seedWords);
                if (!res.ok) {
                    if (errEl)
                        errEl.textContent = res.message || 'Segredo incorreto.';
                    return;
                }
                // Segredo válido! Permite criar um novo PIN imediatamente
                this._sheet.open(`
          <h3 style="margin-top:0;color:var(--accent)">Segredo Validado!</h3>
          <p style="font-size:13px;color:var(--soft)">Defina seu novo PIN de 4 a 6 dígitos:</p>
          <div id="pinBoxNew"></div>
        `);
                const boxNew = document.querySelector('#pinBoxNew');
                if (boxNew) {
                    PinPad.renderCreationFlow(boxNew, {
                        onDone: async (newPin) => {
                            const fresh = this._storage.loadState();
                            fresh.pin = await BiometricsAdapter.createPinRecord(newPin);
                            fresh.pinLen = newPin.length;
                            fresh.lockEnabled = true;
                            delete fresh.seedPending; // quem recupera pelas palavras já as tem
                            PinLockPolicy.registerSuccess(fresh);
                            this._storage.saveState(fresh);
                            this._unlocked = true;
                            PinPad.clearActive();
                            this._sheet.close();
                            this._release();
                            this._toast.show('Novo PIN redefinido com sucesso! Acesso liberado.');
                        }
                    });
                }
            };
        }
    }
    handleHashChange() {
        // Bloqueado: não renderiza nem troca de aba (mudar o #hash não contorna o PIN).
        if (this._locked)
            return;
        const savedUi = readSessionJson(UI_STATE_KEY);
        const hasExplicitHash = Boolean(window.location.hash && window.location.hash !== '#');
        const raw = hasExplicitHash
            ? window.location.hash.replace(/^#\/?/, '').trim()
            : (savedUi.fullHash || savedUi.tab || 'hoje');
        const [rawTab, rawSub] = raw.split('/');
        const validTabs = ['hoje', 'musculos', 'treino', 'semana', 'gestao', 'config'];
        const activeTab = validTabs.includes(rawTab) ? rawTab : 'hoje';
        if (activeTab === 'treino' && rawSub && ['hoje', 'fichas', 'hist', 'ex'].includes(rawSub)) {
            this._training._activeSubtab = rawSub;
        }
        const prevTab = this._currentTab;
        const switchedTab = prevTab !== null && prevTab !== activeTab;
        this._currentTab = activeTab;
        const rawParts = (window.location.hash || '').replace(/^#/, '').split('/');
        const proSubFromHash = activeTab === 'gestao' ? (rawParts[1] || '').toLowerCase() : '';
        if (proSubFromHash && this._pro)
            this._pro.setSubtab(proSubFromHash);
        const canonicalHash = activeTab === 'treino'
            ? `treino/${this._training._activeSubtab || 'hoje'}`
            : activeTab === 'gestao' && this._pro
                ? `gestao/${this._pro._subtab || 'alunos'}`
                : activeTab;
        patchSessionJson(UI_STATE_KEY, {
            tab: activeTab,
            trainSub: this._training._activeSubtab || 'hoje',
            fullHash: canonicalHash
        });
        try {
            if (typeof history !== 'undefined' && history.replaceState && window.location.hash !== '#' + canonicalHash) {
                history.replaceState(null, '', '#' + canonicalHash);
            }
        }
        catch (_) { }
        // Atualizar Barra Inferior
        document.querySelectorAll('nav a[data-v]').forEach(a => {
            a.classList.toggle('on', a.dataset.v === activeTab);
        });
        // Atualizar Botão Gear no Topo
        const gearBtn = document.querySelector('#gear');
        if (gearBtn) {
            gearBtn.classList.toggle('on', activeTab === 'config');
        }
        // Alternar Seções com classe .on e display
        validTabs.forEach(tab => {
            const section = document.querySelector(`#v-${tab}`);
            if (section) {
                const isMatch = tab === activeTab;
                section.classList.toggle('on', isMatch);
                section.style.display = isMatch ? 'block' : 'none';
            }
        });
        // Chamar render da View ativa
        if (activeTab === 'hoje') {
            this._today.render();
        }
        else if (activeTab === 'musculos') {
            this._muscles.render();
        }
        else if (activeTab === 'treino') {
            this._training.render();
        }
        else if (activeTab === 'semana') {
            this._week.render();
        }
        else if (activeTab === 'gestao' && this._pro) {
            this._pro.render();
        }
        else if (activeTab === 'config') {
            this._settings.render();
        }
        if (!this._hasRenderedOnce) {
            this._hasRenderedOnce = true;
            const savedScroll = Number(savedUi.scrollY) || 0;
            if (savedScroll > 0) {
                requestAnimationFrame(() => window.scrollTo({ top: savedScroll, behavior: 'instant' }));
            }
        }
        else if (switchedTab) {
            patchSessionJson(UI_STATE_KEY, { scrollY: 0 });
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
    }
}
