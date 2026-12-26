import { api } from '../api.ts';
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
          <h1>${isLogin ? 'Masuk ke JedaGim' : 'Daftar Akun Pemain'}</h1>
          <p>
            ${
              isLogin
                ? 'Masuk untuk mengakses daftar gim, menyimpan profil, dan preferensi bermain.'
                : 'Buat akun gratis—setelah mendaftar langsung diarahkan ke halaman daftar gim!'
            }
          </p>
        </div>

        <form id="auth-form" class="form-stack">
          ${
            !isLogin
              ? `
            <label class="field">
              <span>Nama Tampilan (Nick Game)</span>
              <input type="text" id="auth-name" maxlength="28" required placeholder="Contoh: RakaOrbit" autocomplete="name" />
            </label>`
              : ''
          }
          <label class="field">
            <span>Email</span>
            <input type="email" id="auth-email" required placeholder="nama@email.com" autocomplete="email" />
          </label>
          <label class="field">
            <span>Kata Sandi</span>
            <input type="password" id="auth-pass" required minlength="6" placeholder="Minimal 6 karakter" autocomplete="${isLogin ? 'current-password' : 'new-password'}" />
          </label>
          <div id="auth-msg"></div>
          <button type="submit" class="btn btn-primary btn-block btn-lg" id="auth-submit">
            ${isLogin ? 'Masuk & Lihat Daftar Gim' : 'Daftar & Mulai Main'}
          </button>
        </form>

        <div class="auth-switch">
          ${
            isLogin
              ? `Belum punya akun? <button type="button" class="link-btn" id="switch-mode">Daftar sekarang</button>`
              : `Sudah punya akun? <button type="button" class="link-btn" id="switch-mode">Masuk di sini</button>`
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
    submitBtn.textContent = isLogin ? 'Memverifikasi...' : 'Mendaftarkan...';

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
    submitBtn.textContent = isLogin ? 'Masuk & Lihat Daftar Gim' : 'Daftar & Mulai Main';

    if (!res.ok || !res.user) {
      msgEl.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal memproses akun.')}</div>`;
      return;
    }

    onAuthSuccess(res.user);
    // Redirect player straight to the main multi-game catalog page after login/register
    navigate('/');
  });
}
