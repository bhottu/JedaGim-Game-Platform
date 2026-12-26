import { api } from '../api.ts';
import { t } from '../i18n.ts';
import type { UserPublic } from '../types.ts';
import { brandMarkSvg } from '../icons.ts';
import { esc } from '../utils.ts';

export function renderAuthView(
  container: HTMLElement,
  mode: 'login' | 'register',
  onAuthSuccess: (user: UserPublic) => void,
  navigate: (path: string) => void,
) {
  const isLogin = mode === 'login';

  container.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-head">
          <div class="brand-mark">${brandMarkSvg(40)}</div>
          <h1>${esc(isLogin ? t('auth.loginTitle') : t('auth.registerTitle'))}</h1>
          <p>${esc(isLogin ? t('auth.loginDesc') : t('auth.registerDesc'))}</p>
        </div>

        <form id="auth-form" class="form-stack">
          ${
            !isLogin
              ? `
            <label class="field">
              <span>${esc(t('auth.nameLabel'))}</span>
              <input type="text" id="auth-name" maxlength="28" required placeholder="${esc(t('auth.namePlaceholder'))}" autocomplete="name" />
            </label>`
              : ''
          }
          <label class="field">
            <span>${esc(t('auth.emailLabel'))}</span>
            <input type="email" id="auth-email" required placeholder="${esc(t('auth.emailPlaceholder'))}" autocomplete="email" />
          </label>
          <label class="field">
            <span>${esc(t('auth.passLabel'))}</span>
            <input type="password" id="auth-pass" required minlength="6" placeholder="${esc(t('auth.passPlaceholder'))}" autocomplete="${isLogin ? 'current-password' : 'new-password'}" />
          </label>
          <div id="auth-msg"></div>
          <button type="submit" class="btn btn-primary btn-block btn-lg" id="auth-submit">
            ${esc(isLogin ? t('auth.loginBtn') : t('auth.registerBtn'))}
          </button>
        </form>

        <div class="auth-switch">
          ${
            isLogin
              ? `${esc(t('auth.noAccount'))} <button type="button" class="link-btn" id="switch-mode">${esc(t('auth.registerNow'))}</button>`
              : `${esc(t('auth.hasAccount'))} <button type="button" class="link-btn" id="switch-mode">${esc(t('auth.loginHere'))}</button>`
          }
        </div>
      </div>
    </div>
  `;

  container.querySelector('#switch-mode')?.addEventListener('click', () => {
    navigate(isLogin ? '/register' : '/login');
  });

  const emailEl = container.querySelector('#auth-email') as HTMLInputElement;
  const passEl = container.querySelector('#auth-pass') as HTMLInputElement;
  const msgEl = container.querySelector('#auth-msg')!;
  const submitBtn = container.querySelector('#auth-submit') as HTMLButtonElement;

  container.querySelector('#auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    msgEl.innerHTML = '';
    submitBtn.disabled = true;
    submitBtn.textContent = isLogin ? t('auth.loginBusy') : t('auth.registerBusy');

    const email = emailEl.value.trim();
    const password = passEl.value;
    const res = isLogin
      ? await api.login({ email, password })
      : await api.register({
          email,
          password,
          displayName: (container.querySelector('#auth-name') as HTMLInputElement).value.trim(),
        });

    submitBtn.disabled = false;
    submitBtn.textContent = isLogin ? t('auth.loginBtn') : t('auth.registerBtn');

    if (!res.ok || !res.user) {
      msgEl.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('auth.errorFallback'))}</div>`;
      return;
    }

    onAuthSuccess(res.user);
    // Redirect player straight to the main multi-game catalog page after login/register
    navigate('/');
  });
}
