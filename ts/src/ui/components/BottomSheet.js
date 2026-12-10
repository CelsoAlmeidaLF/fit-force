// @ts-nocheck
/**
 * Componente Reutilizável de Modal Bottom Sheet
 */
export class BottomSheet {
    constructor(scrimElement, sheetElement) {
        this._scrim = scrimElement;
        this._sheet = sheetElement;
        this._body = sheetElement ? sheetElement.querySelector('#shBody, #shB') : null;
        this._isOpen = false;
        this._onCloseCallback = null;
        this._dismissible = true;
        if (this._scrim) {
            this._scrim.addEventListener('click', () => { if (this._dismissible)
                this.close(); });
        }
    }
    get body() {
        return this._body;
    }
    isOpen() {
        return this._isOpen;
    }
    open(contentHtml, onCloseOrOpts = null) {
        if (!this._sheet || !this._scrim)
            return;
        if (typeof onCloseOrOpts === 'function') {
            this._onCloseCallback = onCloseOrOpts;
            this._dismissible = true;
        }
        else if (onCloseOrOpts && typeof onCloseOrOpts === 'object') {
            this._onCloseCallback = typeof onCloseOrOpts.onClose === 'function' ? onCloseOrOpts.onClose : null;
            this._dismissible = onCloseOrOpts.dismissible !== false;
        }
        else {
            this._onCloseCallback = null;
            this._dismissible = true;
        }
        if (this._body) {
            this._body.innerHTML = contentHtml;
        }
        this._scrim.classList.add('on');
        this._sheet.classList.add('on');
        this._isOpen = true;
        document.body.style.overflow = 'hidden';
    }
    close() {
        if (!this._isOpen || !this._sheet || !this._scrim)
            return;
        this._scrim.classList.remove('on');
        this._sheet.classList.remove('on');
        this._isOpen = false;
        this._dismissible = true;
        document.body.style.overflow = '';
        if (this._onCloseCallback) {
            const cb = this._onCloseCallback;
            this._onCloseCallback = null;
            cb();
        }
    }
}
