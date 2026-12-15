// @ts-nocheck
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
const SVG_EYE = '<svg class="fi" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>';
const SVG_EYE_OFF = '<svg class="fi" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>';
/**
 * Formulário de Autenticação Desktop (Usuário + Senha com toggle SVG eye/eye-off).
 * Substitui o PIN numérico em dispositivos Desktop (>= 1024px).
 */
export class DesktopAuthForm {
    static render(container, opts) {
        const mode = opts.mode || 'verify'; // 'create' | 'verify'
        const isCreate = mode === 'create';
        const title = escapeHtml(opts.title || 'Acesso Desktop');
        const sub = escapeHtml(opts.sub ||
            (isCreate
                ? 'Crie um usuário e uma senha para proteger seus dados neste computador.'
                : 'Informe seu usuário e senha para desbloquear.'));
        const defaultUser = escapeHtml(opts.defaultUsername || '');
        container.innerHTML = `
      <form class="stk-desktop-auth" id="stkDesktopAuthForm" novalidate>
        <h3 class="pp-t">${title}</h3>
        <p class="pp-s">${sub}</p>

        <div class="stk-auth-field">
          <label for="stkAuthUser">Usuário</label>
          <input type="text" id="stkAuthUser" autocomplete="username" placeholder="Digite seu usuário" value="${defaultUser}" required>
        </div>

        <div class="stk-auth-field">
          <label for="stkAuthPass">Senha</label>
          <div class="stk-pass-wrap">
            <input type="password" id="stkAuthPass" autocomplete="${isCreate ? 'new-password' : 'current-password'}" placeholder="${isCreate ? 'Mínimo 6 caracteres' : 'Digite sua senha'}" required>
            <button type="button" class="stk-pass-toggle" data-target="stkAuthPass" aria-label="Mostrar senha" title="Mostrar senha">${SVG_EYE}</button>
          </div>
        </div>

        ${isCreate
            ? `
          <div class="stk-auth-field">
            <label for="stkAuthPass2">Confirmar senha</label>
            <div class="stk-pass-wrap">
              <input type="password" id="stkAuthPass2" autocomplete="new-password" placeholder="Repita a senha" required>
              <button type="button" class="stk-pass-toggle" data-target="stkAuthPass2" aria-label="Mostrar confirmação de senha" title="Mostrar senha">${SVG_EYE}</button>
            </div>
          </div>
        `
            : ''}

        <div class="pp-e" id="stkAuthErr" role="alert"></div>

        <button type="submit" class="btn pri block" id="stkAuthSubmit">
          ${isCreate ? 'Salvar credenciais e entrar' : 'Entrar'}
        </button>

        ${opts.onForgot && !isCreate
            ? '<button type="button" class="link" id="stkAuthForgot" style="margin:12px auto 0;display:block">Esqueci minha senha (usar 12 palavras)</button>'
            : ''}
        ${opts.onCancel
            ? '<button type="button" class="link" id="stkAuthCancel" style="margin:10px auto 0;display:block">Cancelar</button>'
            : ''}
      </form>
    `;
        // Toggle de visibilidade de senha (SVG eye / eye-off)
        container.querySelectorAll('.stk-pass-toggle').forEach(btn => {
            btn.onclick = () => {
                const targetId = btn.getAttribute('data-target');
                const input = container.querySelector('#' + targetId);
                if (!input)
                    return;
                const show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                btn.innerHTML = show ? SVG_EYE_OFF : SVG_EYE;
                btn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
                btn.setAttribute('title', show ? 'Ocultar senha' : 'Mostrar senha');
            };
        });
        const form = container.querySelector('#stkDesktopAuthForm');
        const userEl = container.querySelector('#stkAuthUser');
        const passEl = container.querySelector('#stkAuthPass');
        const pass2El = container.querySelector('#stkAuthPass2');
        const errEl = container.querySelector('#stkAuthErr');
        const submitBtn = container.querySelector('#stkAuthSubmit');
        if (userEl && !userEl.value)
            userEl.focus();
        else if (passEl)
            passEl.focus();
        const forgotBtn = container.querySelector('#stkAuthForgot');
        if (forgotBtn && opts.onForgot)
            forgotBtn.onclick = () => opts.onForgot();
        const cancelBtn = container.querySelector('#stkAuthCancel');
        if (cancelBtn && opts.onCancel)
            cancelBtn.onclick = () => opts.onCancel();
        form.onsubmit = async (e) => {
            e.preventDefault();
            errEl.textContent = '';
            const username = (userEl.value || '').trim();
            const password = passEl.value || '';
            if (username.length < 3) {
                errEl.textContent = 'Informe um usuário com pelo menos 3 caracteres.';
                userEl.focus();
                return;
            }
            if (isCreate) {
                if (password.length < 6) {
                    errEl.textContent = 'A senha deve ter pelo menos 6 caracteres.';
                    passEl.focus();
                    return;
                }
                if (pass2El && password !== pass2El.value) {
                    errEl.textContent = 'As senhas não conferem.';
                    pass2El.focus();
                    return;
                }
            }
            else if (!password) {
                errEl.textContent = 'Digite sua senha.';
                passEl.focus();
                return;
            }
            submitBtn.disabled = true;
            try {
                const res = await opts.onSubmit({ username, password });
                if (res && res.ok === false) {
                    errEl.textContent = res.message || 'Usuário ou senha inválidos.';
                    passEl.value = '';
                    passEl.focus();
                }
            }
            catch (err) {
                errEl.textContent = (err && err.message) || 'Não foi possível autenticar.';
            }
            finally {
                submitBtn.disabled = false;
            }
        };
    }
}
