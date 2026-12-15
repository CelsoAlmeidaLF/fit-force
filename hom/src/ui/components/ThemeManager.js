// @ts-nocheck
import { DesignSystemThemeCatalog } from '../../domain/models/DesignSystemThemeCatalog.js';
/**
 * Tema do app:
 * - Modo de luz (`state.mode`): auto (segue o sistema), light ou dark.
 * - Design System (`state.dsTheme`): 00-original (Aero Blue) ou qualquer um dos 10 temas profissionais.
 * Aplica em <html data-mode data-ds-theme>, <meta name="theme-color"> e stops SVG (#gRing).
 */
export class ThemeManager {
    static MODES = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']];
    static THEME_COLOR = { light: '#DCEBFA', dark: '#0B1B33' };
    constructor(storage) {
        this._storage = storage;
        this._mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
        if (this._mq && this._mq.addEventListener) {
            this._mq.addEventListener('change', () => {
                if (this.mode === 'auto')
                    this.apply('auto');
            });
        }
    }
    get mode() {
        const m = this._storage.loadState().mode;
        return ThemeManager.MODES.some(x => x[0] === m) ? m : 'auto';
    }
    get dsTheme() {
        return DesignSystemThemeCatalog.normalize(this._storage.loadState().dsTheme);
    }
    get resolvedMode() {
        return ThemeManager.resolve(this.mode, !!(this._mq && this._mq.matches));
    }
    /** Resolve auto -> light|dark */
    static resolve(mode, systemDark) {
        return mode === 'auto' ? (systemDark ? 'dark' : 'light') : mode;
    }
    apply(mode = this.mode, dsTheme = this.dsTheme) {
        const r = ThemeManager.resolve(mode, !!(this._mq && this._mq.matches));
        const normTheme = DesignSystemThemeCatalog.normalize(dsTheme);
        if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.dataset.mode = r;
            DesignSystemThemeCatalog.applyToDocument(normTheme, r, document);
        }
    }
    set(mode) {
        const valid = ThemeManager.MODES.some(x => x[0] === mode) ? mode : 'auto';
        const st = this._storage.loadState();
        st.mode = valid;
        this._storage.saveState(st);
        this.apply(valid, st.dsTheme);
    }
    setDesignTheme(themeId) {
        const normTheme = DesignSystemThemeCatalog.normalize(themeId);
        const st = this._storage.loadState();
        st.dsTheme = normTheme;
        this._storage.saveState(st);
        this.apply(this.mode, normTheme);
        return DesignSystemThemeCatalog.getById(normTheme);
    }
}
