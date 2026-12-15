// @ts-nocheck
import { DevicePlatform } from '../../infrastructure/platform/DevicePlatform.js';
const SVG_CHEVRONS_LEFT = '<svg class="fi" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>';
const SVG_CHEVRONS_RIGHT = '<svg class="fi" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>';
const SVG_PANEL_CLOSE = '<svg class="fi" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="m16 15-3-3 3-3"/></svg>';
const SVG_PANEL_OPEN = '<svg class="fi" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="m14 9 3 3-3 3"/></svg>';
/**
 * Controlador do Menu Lateral Responsivo em Desktop (>= 1024px):
 * - Botão 2.1: Diminuir e aumentar o tamanho da sidebar (compacto 76px <-> expandido 248px).
 * - Botão 2.2: Ocultar e exibir completamente o menu lateral de navegação.
 * Em Mobile (< 1024px), os controles desktop ficam ocultos e a navegação inferior permanece intacta.
 */
export class DesktopSidebarController {
    static init(storageKey = 'stk_fit_sidebar_v1') {
        DevicePlatform.applyPlatformClasses();
        if (typeof document === 'undefined')
            return;
        const nav = document.querySelector('nav');
        const bar = nav ? nav.querySelector('.bar') : null;
        if (!nav || !bar)
            return;
        // Garante atributos de tooltip nos links para o modo compacto
        bar.querySelectorAll('a[data-v]').forEach(link => {
            const label = (link.textContent || '').trim();
            if (label && !link.getAttribute('title')) {
                link.setAttribute('title', label);
            }
            if (!link.querySelector('.nav-lbl')) {
                const iconSpan = link.querySelector('span');
                const textNodes = Array.from(link.childNodes).filter(n => n.nodeType === 3 && n.textContent.trim());
                textNodes.forEach(n => {
                    const span = document.createElement('span');
                    span.className = 'nav-lbl';
                    span.textContent = n.textContent.trim();
                    link.replaceChild(span, n);
                });
                if (iconSpan)
                    iconSpan.classList.add('nav-ic');
            }
        });
        // Injeta botões de controle do menu lateral na barra superior (header.top) em Desktop
        const headerTop = document.querySelector('header.top');
        if (headerTop && !headerTop.querySelector('.stk-top-sb-ctrls')) {
            const topCtrls = document.createElement('div');
            topCtrls.className = 'stk-top-sb-ctrls';
            topCtrls.innerHTML = `
        <button type="button" class="ib stk-top-sb-btn" id="stkSbHide" aria-label="Ocultar ou exibir menu lateral" title="Ocultar menu lateral">
          ${SVG_PANEL_CLOSE}
        </button>
        <button type="button" class="ib stk-top-sb-btn" id="stkSbResize" aria-label="Diminuir ou aumentar menu lateral" title="Diminuir menu lateral">
          ${SVG_CHEVRONS_LEFT}
        </button>
      `;
            headerTop.insertBefore(topCtrls, headerTop.firstChild);
        }
        // Restaura estado persistido
        let state = { compact: false, hidden: false };
        try {
            const raw = localStorage.getItem(storageKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                state.compact = !!parsed.compact;
                state.hidden = !!parsed.hidden;
            }
        }
        catch (_) { }
        const save = () => {
            try {
                localStorage.setItem(storageKey, JSON.stringify(state));
            }
            catch (_) { }
        };
        const syncUi = () => {
            const root = document.documentElement;
            root.classList.toggle('stk-sidebar-compact', state.compact);
            root.classList.toggle('stk-sidebar-hidden', state.hidden);
            const resizeBtn = document.querySelector('#stkSbResize');
            if (resizeBtn) {
                resizeBtn.innerHTML = state.compact ? SVG_CHEVRONS_RIGHT : SVG_CHEVRONS_LEFT;
                resizeBtn.setAttribute('title', state.compact ? 'Aumentar menu lateral' : 'Diminuir menu lateral');
                resizeBtn.setAttribute('aria-expanded', String(!state.compact));
                resizeBtn.hidden = state.hidden;
            }
            const hideBtn = document.querySelector('#stkSbHide');
            if (hideBtn) {
                hideBtn.innerHTML = state.hidden ? SVG_PANEL_OPEN : SVG_PANEL_CLOSE;
                hideBtn.setAttribute('title', state.hidden ? 'Exibir menu lateral' : 'Ocultar menu lateral');
                hideBtn.setAttribute('aria-pressed', String(!state.hidden));
            }
        };
        const resizeBtn = document.querySelector('#stkSbResize');
        if (resizeBtn) {
            resizeBtn.onclick = () => {
                state.compact = !state.compact;
                save();
                // Injeta Barra de Ferramentas Desktop na topbar (header.top) conforme o app
                if (headerTop && !headerTop.querySelector('.stk-desk-toolbar')) {
                    const isSmart = !!document.querySelector('#v-inicio');
                    const toolbar = document.createElement('div');
                    toolbar.className = 'stk-desk-toolbar';
                    toolbar.setAttribute('role', 'toolbar');
                    toolbar.setAttribute('aria-label', 'Ferramentas rápidas');
                    if (isSmart) {
                        toolbar.innerHTML = `
          <button type="button" class="stk-tool-btn pri" data-tool="comida"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"/></svg><span>Refeição</span></button>
          <button type="button" class="stk-tool-btn" data-tool="peso"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="3"/><path d="M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z"/></svg><span>Peso</span></button>
          <button type="button" class="stk-tool-btn" data-tool="treino"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg><span>Treino</span></button>
          <button type="button" class="stk-tool-btn" data-tool="agua"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7"/></svg><span>Água</span></button>
        `;
                    }
                    else {
                        toolbar.innerHTML = `
          <button type="button" class="stk-tool-btn pri" data-tool="nova-ficha"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg><span>Nova ficha</span></button>
          <button type="button" class="stk-tool-btn" data-tool="registrar-treino"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg><span>Registrar treino</span></button>
          <button type="button" class="stk-tool-btn" data-tool="status-musculos"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v6"/><path d="m16 21-.59-1.27A32.6 32.6 0 0012 14a32.6 32.6 0 00-3.41 5.73L8 21"/><path d="M5 6s3.5 2 7 2 7-2 7-2"/><circle cx="12" cy="4" r="1" fill="currentColor"/></svg><span>Status muscular</span></button>
        `;
                    }
                    const gear = headerTop.querySelector('#gear');
                    if (gear)
                        headerTop.insertBefore(toolbar, gear);
                    else
                        headerTop.appendChild(toolbar);
                    toolbar.addEventListener('click', e => {
                        const btn = e.target && e.target.closest ? e.target.closest('[data-tool]') : null;
                        if (!btn)
                            return;
                        const tool = btn.getAttribute('data-tool');
                        if (tool === 'comida' || tool === 'peso' || tool === 'treino') {
                            const target = document.querySelector(`.quick [data-add="${tool}"]`);
                            if (target)
                                target.click();
                        }
                        else if (tool === 'agua') {
                            const target = document.querySelector('#qWater');
                            if (target)
                                target.click();
                        }
                        else if (tool === 'nova-ficha') {
                            const target = document.querySelector('#hojeNewFicha');
                            if (target)
                                target.click();
                        }
                        else if (tool === 'registrar-treino') {
                            const target = document.querySelector('#hNew');
                            if (target)
                                target.click();
                        }
                        else if (tool === 'status-musculos') {
                            const target = document.querySelector('#stAll');
                            if (target)
                                target.click();
                        }
                    });
                }
                syncUi();
                // Acessibilidade M3 Dialog: tecla Escape fecha modal/sheet aberto no Desktop
                if (typeof window !== 'undefined' && !window.__stkEscBound) {
                    window.__stkEscBound = true;
                    window.addEventListener('keydown', e => {
                        if (e.key === 'Escape') {
                            const scrim = document.querySelector('#scrim');
                            const sheet = document.querySelector('#sheet');
                            if (sheet && (sheet.classList.contains('on') || sheet.classList.contains('open') || sheet.classList.contains('show'))) {
                                if (scrim && typeof scrim.click === 'function')
                                    scrim.click();
                            }
                        }
                    });
                }
            };
        }
        const hideBtn = document.querySelector('#stkSbHide');
        if (hideBtn) {
            hideBtn.onclick = () => {
                state.hidden = !state.hidden;
                save();
                // Injeta Barra de Ferramentas Desktop na topbar (header.top) conforme o app
                if (headerTop && !headerTop.querySelector('.stk-desk-toolbar')) {
                    const isSmart = !!document.querySelector('#v-inicio');
                    const toolbar = document.createElement('div');
                    toolbar.className = 'stk-desk-toolbar';
                    toolbar.setAttribute('role', 'toolbar');
                    toolbar.setAttribute('aria-label', 'Ferramentas rápidas');
                    if (isSmart) {
                        toolbar.innerHTML = `
          <button type="button" class="stk-tool-btn pri" data-tool="comida"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"/></svg><span>Refeição</span></button>
          <button type="button" class="stk-tool-btn" data-tool="peso"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="3"/><path d="M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z"/></svg><span>Peso</span></button>
          <button type="button" class="stk-tool-btn" data-tool="treino"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg><span>Treino</span></button>
          <button type="button" class="stk-tool-btn" data-tool="agua"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7"/></svg><span>Água</span></button>
        `;
                    }
                    else {
                        toolbar.innerHTML = `
          <button type="button" class="stk-tool-btn pri" data-tool="nova-ficha"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg><span>Nova ficha</span></button>
          <button type="button" class="stk-tool-btn" data-tool="registrar-treino"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg><span>Registrar treino</span></button>
          <button type="button" class="stk-tool-btn" data-tool="status-musculos"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v6"/><path d="m16 21-.59-1.27A32.6 32.6 0 0012 14a32.6 32.6 0 00-3.41 5.73L8 21"/><path d="M5 6s3.5 2 7 2 7-2 7-2"/><circle cx="12" cy="4" r="1" fill="currentColor"/></svg><span>Status muscular</span></button>
        `;
                    }
                    const gear = headerTop.querySelector('#gear');
                    if (gear)
                        headerTop.insertBefore(toolbar, gear);
                    else
                        headerTop.appendChild(toolbar);
                    toolbar.addEventListener('click', e => {
                        const btn = e.target && e.target.closest ? e.target.closest('[data-tool]') : null;
                        if (!btn)
                            return;
                        const tool = btn.getAttribute('data-tool');
                        if (tool === 'comida' || tool === 'peso' || tool === 'treino') {
                            const target = document.querySelector(`.quick [data-add="${tool}"]`);
                            if (target)
                                target.click();
                        }
                        else if (tool === 'agua') {
                            const target = document.querySelector('#qWater');
                            if (target)
                                target.click();
                        }
                        else if (tool === 'nova-ficha') {
                            const target = document.querySelector('#hojeNewFicha');
                            if (target)
                                target.click();
                        }
                        else if (tool === 'registrar-treino') {
                            const target = document.querySelector('#hNew');
                            if (target)
                                target.click();
                        }
                        else if (tool === 'status-musculos') {
                            const target = document.querySelector('#stAll');
                            if (target)
                                target.click();
                        }
                    });
                }
                syncUi();
                // Acessibilidade M3 Dialog: tecla Escape fecha modal/sheet aberto no Desktop
                if (typeof window !== 'undefined' && !window.__stkEscBound) {
                    window.__stkEscBound = true;
                    window.addEventListener('keydown', e => {
                        if (e.key === 'Escape') {
                            const scrim = document.querySelector('#scrim');
                            const sheet = document.querySelector('#sheet');
                            if (sheet && (sheet.classList.contains('on') || sheet.classList.contains('open') || sheet.classList.contains('show'))) {
                                if (scrim && typeof scrim.click === 'function')
                                    scrim.click();
                            }
                        }
                    });
                }
            };
        }
        // Injeta Barra de Ferramentas Desktop na topbar (header.top) conforme o app
        if (headerTop && !headerTop.querySelector('.stk-desk-toolbar')) {
            const isSmart = !!document.querySelector('#v-inicio');
            const toolbar = document.createElement('div');
            toolbar.className = 'stk-desk-toolbar';
            toolbar.setAttribute('role', 'toolbar');
            toolbar.setAttribute('aria-label', 'Ferramentas rápidas');
            if (isSmart) {
                toolbar.innerHTML = `
          <button type="button" class="stk-tool-btn pri" data-tool="comida"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"/></svg><span>Refeição</span></button>
          <button type="button" class="stk-tool-btn" data-tool="peso"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="3"/><path d="M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z"/></svg><span>Peso</span></button>
          <button type="button" class="stk-tool-btn" data-tool="treino"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg><span>Treino</span></button>
          <button type="button" class="stk-tool-btn" data-tool="agua"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7"/></svg><span>Água</span></button>
        `;
            }
            else {
                toolbar.innerHTML = `
          <button type="button" class="stk-tool-btn pri" data-tool="nova-ficha"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg><span>Nova ficha</span></button>
          <button type="button" class="stk-tool-btn" data-tool="registrar-treino"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg><span>Registrar treino</span></button>
          <button type="button" class="stk-tool-btn" data-tool="status-musculos"><svg class="fi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v6"/><path d="m16 21-.59-1.27A32.6 32.6 0 0012 14a32.6 32.6 0 00-3.41 5.73L8 21"/><path d="M5 6s3.5 2 7 2 7-2 7-2"/><circle cx="12" cy="4" r="1" fill="currentColor"/></svg><span>Status muscular</span></button>
        `;
            }
            const gear = headerTop.querySelector('#gear');
            if (gear)
                headerTop.insertBefore(toolbar, gear);
            else
                headerTop.appendChild(toolbar);
            toolbar.addEventListener('click', e => {
                const btn = e.target && e.target.closest ? e.target.closest('[data-tool]') : null;
                if (!btn)
                    return;
                const tool = btn.getAttribute('data-tool');
                if (tool === 'comida' || tool === 'peso' || tool === 'treino') {
                    const target = document.querySelector(`.quick [data-add="${tool}"]`);
                    if (target)
                        target.click();
                }
                else if (tool === 'agua') {
                    const target = document.querySelector('#qWater');
                    if (target)
                        target.click();
                }
                else if (tool === 'nova-ficha') {
                    const target = document.querySelector('#hojeNewFicha');
                    if (target)
                        target.click();
                }
                else if (tool === 'registrar-treino') {
                    const target = document.querySelector('#hNew');
                    if (target)
                        target.click();
                }
                else if (tool === 'status-musculos') {
                    const target = document.querySelector('#stAll');
                    if (target)
                        target.click();
                }
            });
        }
        syncUi();
        // Acessibilidade M3 Dialog: tecla Escape fecha modal/sheet aberto no Desktop
        if (typeof window !== 'undefined' && !window.__stkEscBound) {
            window.__stkEscBound = true;
            window.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    const scrim = document.querySelector('#scrim');
                    const sheet = document.querySelector('#sheet');
                    if (sheet && (sheet.classList.contains('on') || sheet.classList.contains('open') || sheet.classList.contains('show'))) {
                        if (scrim && typeof scrim.click === 'function')
                            scrim.click();
                    }
                }
            });
        }
    }
}
