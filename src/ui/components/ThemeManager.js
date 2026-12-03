/**
 * Tema do app: auto (segue o sistema), light ou dark. Grava em state.mode (mesmo campo do app original)
 * e aplica em <html data-mode> + meta theme-color.
 */
export class ThemeManager {
  static MODES = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']];
  static THEME_COLOR = { light: '#DCEBFA', dark: '#0B1B33' };

  constructor(storage) {
    this._storage = storage;
    this._mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    if (this._mq && this._mq.addEventListener) {
      this._mq.addEventListener('change', () => { if (this.mode === 'auto') this.apply('auto'); });
    }
  }

  get mode() {
    const m = this._storage.loadState().mode;
    return ThemeManager.MODES.some(x => x[0] === m) ? m : 'auto';
  }

  /** Resolve auto -> light|dark */
  static resolve(mode, systemDark) {
    return mode === 'auto' ? (systemDark ? 'dark' : 'light') : mode;
  }

  apply(mode = this.mode) {
    const r = ThemeManager.resolve(mode, !!(this._mq && this._mq.matches));
    document.documentElement.dataset.mode = r;
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = ThemeManager.THEME_COLOR[r];
  }

  set(mode) {
    const st = this._storage.loadState();
    st.mode = mode;
    this._storage.saveState(st);
    this.apply(mode);
  }
}
