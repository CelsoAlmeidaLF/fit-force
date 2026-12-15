/**
 * Detecção canônica de plataforma e viewport (Mobile vs Desktop).
 *
 * Regras de negócio & UX:
 * - Desktop (>= 1024px): layout horizontal, menu lateral responsivo (redimensionável + ocultar/exibir),
 *   autenticação por Usuário e Senha, SEM biometria e SEM botão de instalação PWA mobile.
 * - Mobile (< 1024px / Android & iOS): layout vertical, navegação inferior,
 *   autenticação por PIN + biometria opcional, e botão de instalação PWA mobile.
 */
export class DevicePlatform {
    static _bound = false;
    static isDesktopViewport() {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
            return false;
        return window.matchMedia('(min-width: 1024px)').matches;
    }
    static isMobileDevice() {
        if (typeof navigator === 'undefined')
            return false;
        const ua = navigator.userAgent || '';
        const isAndroidOrIos = /Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(ua);
        const isIpadOs = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1 && !this.isDesktopViewport();
        return isAndroidOrIos || isIpadOs;
    }
    /** Biometria é permitida apenas em dispositivos mobile (nunca em desktop/notebooks). */
    static isBiometricsAllowed() {
        return this.isMobileDevice() && !this.isDesktopViewport();
    }
    /** Botão de instalação no celular aparece apenas em Android ou iOS mobile (nunca em desktop). */
    static isPwaInstallAllowed() {
        return this.isMobileDevice() && !this.isDesktopViewport();
    }
    /** PIN funciona apenas em mobile; desktop utiliza Usuário e Senha. */
    static isPinAuthMode() {
        return !this.isDesktopViewport();
    }
    static applyPlatformClasses() {
        if (typeof document === 'undefined' || typeof window === 'undefined')
            return;
        const update = () => {
            const desktop = this.isDesktopViewport();
            const mobileDevice = this.isMobileDevice();
            const root = document.documentElement;
            root.classList.toggle('stk-desktop', desktop);
            root.classList.toggle('stk-mobile', !desktop);
            root.classList.toggle('stk-mobile-device', mobileDevice);
            root.dataset.platform = desktop ? 'desktop' : 'mobile';
        };
        update();
        if (!this._bound && typeof window.matchMedia === 'function') {
            this._bound = true;
            const mq = window.matchMedia('(min-width: 1024px)');
            if (typeof mq.addEventListener === 'function') {
                mq.addEventListener('change', update);
            }
            else if (typeof mq.addListener === 'function') {
                mq.addListener(update);
            }
        }
    }
}
