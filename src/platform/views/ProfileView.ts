import { api } from '../api.ts';
import type { UserPublic } from '../types.ts';
import { esc, fmtDate, getInitials, syncUserPrefsToGameStorage } from '../utils.ts';

const AVATAR_COLORS = ['#38bdf8', '#2dd4bf', '#a78bfa', '#fbbf24', '#fb923c', '#f472b6'];

export function renderProfileView(
  container: HTMLElement,
  user: UserPublic | null,
  onUserUpdated: (user: UserPublic) => void,
  navigate: (path: string) => void,
) {
  if (!user) {
    navigate('/login');
    return;
  }

  let selectedColor = user.avatarColor || '#38bdf8';

  container.innerHTML = `
    <div class="page-container narrow">
      <div class="page-head">
        <div>
          <h1>Profil & Pengaturan</h1>
          <p>Atur identitas bermain dan preferensi gim default Anda.</p>
        </div>
        <button type="button" class="btn btn-outline" id="p-back">← Kembali ke Gim</button>
      </div>

      <div class="profile-grid">
        <section class="panel">
          <h2>Profil Pengguna</h2>
          <div class="avatar-preview-row">
            <div class="avatar-lg" id="p-avatar-circle" style="background:${esc(selectedColor)}">
              ${esc(getInitials(user.displayName))}
            </div>
            <div>
              <strong id="p-name-preview">${esc(user.displayName)}</strong>
              <div class="muted-small">${esc(user.email)}</div>
              <div class="badge-row">
                <span class="badge ${user.role === 'admin' ? 'badge-gold' : 'badge-cyan'}">
                  ${user.role === 'admin' ? '🛡️ ADMIN' : '🎮 PEMAIN'}
                </span>
                <span class="badge badge-ghost">Bergabung ${esc(fmtDate(user.createdAt))}</span>
              </div>
            </div>
          </div>

          <form id="profile-form" class="form-stack">
            <label class="field">
              <span>Nama Tampilan (otomatis dipakai di gim)</span>
              <input type="text" id="p-display" maxlength="28" required value="${esc(user.displayName)}" />
            </label>

            <div class="field">
              <span>Warna Avatar</span>
              <div class="swatch-row" id="p-swatches">
                ${AVATAR_COLORS.map(
                  (hex) => `
                  <button
                    type="button"
                    class="color-swatch ${selectedColor.toLowerCase() === hex.toLowerCase() ? 'active' : ''}"
                    data-color="${hex}"
                    style="background:${hex}"
                    aria-label="Pilih warna ${hex}"
                  ></button>`,
                ).join('')}
              </div>
            </div>

            <label class="field">
              <span>Bio Singkat</span>
              <textarea id="p-bio" rows="3" maxlength="140" placeholder="Ceritakan gim favoritmu...">${esc(user.bio)}</textarea>
            </label>

            <div id="p-msg"></div>
            <button type="submit" class="btn btn-primary">Simpan Profil</button>
          </form>
        </section>

        <section class="panel">
          <h2>Pengaturan Gim & Akun</h2>
          <form id="settings-form" class="form-stack">
            <label class="field">
              <span>Mode Langit Default</span>
              <select id="s-time">
                <option value="day" ${user.preferences.timeOfDay !== 'night' ? 'selected' : ''}>☀️ Mode Siang</option>
                <option value="night" ${user.preferences.timeOfDay === 'night' ? 'selected' : ''}>🌙 Mode Malam</option>
              </select>
            </label>
            <label class="field">
              <span>Kontrol Mobile Default</span>
              <select id="s-touch">
                <option value="drag" ${user.preferences.touchMode !== 'joystick' ? 'selected' : ''}>Geser Layar (1 Tangan)</option>
                <option value="joystick" ${user.preferences.touchMode === 'joystick' ? 'selected' : ''}>Virtual Joystick</option>
              </select>
            </label>
            <label class="field">
              <span>Kualitas Grafis 3D</span>
              <select id="s-quality">
                <option value="auto" ${user.preferences.quality === 'auto' || !user.preferences.quality ? 'selected' : ''}>Otomatis</option>
                <option value="low" ${user.preferences.quality === 'low' ? 'selected' : ''}>Hemat Baterai</option>
                <option value="high" ${user.preferences.quality === 'high' ? 'selected' : ''}>Maksimal</option>
              </select>
            </label>
            <label class="check-row">
              <input type="checkbox" id="s-sound" ${user.preferences.sound !== false ? 'checked' : ''} />
              <span>Aktifkan efek suara & musik gim</span>
            </label>
            <div id="s-msg"></div>
            <button type="submit" class="btn btn-primary">Simpan Pengaturan</button>
          </form>

          <hr class="panel-divider" />

          <h3>Keamanan — Ganti Kata Sandi</h3>
          <form id="pass-form" class="form-stack">
            <label class="field">
              <span>Kata Sandi Lama</span>
              <input type="password" id="pw-cur" required />
            </label>
            <label class="field">
              <span>Kata Sandi Baru (min. 6 karakter)</span>
              <input type="password" id="pw-new" minlength="6" required />
            </label>
            <div id="pw-msg"></div>
            <button type="submit" class="btn btn-outline">Perbarui Kata Sandi</button>
          </form>
        </section>
      </div>
    </div>
  `;

  container.querySelector('#p-back')?.addEventListener('click', () => navigate('/'));

  const avatarCircle = container.querySelector('#p-avatar-circle') as HTMLElement;
  const namePreview = container.querySelector('#p-name-preview') as HTMLElement;
  const nameInput = container.querySelector('#p-display') as HTMLInputElement;

  nameInput.addEventListener('input', () => {
    const val = nameInput.value.trim() || user.displayName;
    namePreview.textContent = val;
    avatarCircle.textContent = getInitials(val);
  });

  container.querySelectorAll('[data-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedColor = btn.getAttribute('data-color') || '#38bdf8';
      avatarCircle.style.background = selectedColor;
      container.querySelectorAll('[data-color]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  container.querySelector('#profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = container.querySelector('#p-msg')!;
    const res = await api.updateProfile({
      displayName: nameInput.value.trim(),
      avatarColor: selectedColor,
      bio: (container.querySelector('#p-bio') as HTMLTextAreaElement).value.trim(),
    });
    if (!res.ok || !res.user) {
      msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal menyimpan profil.')}</div>`;
      return;
    }
    syncUserPrefsToGameStorage(res.user);
    onUserUpdated(res.user);
    msg.innerHTML = `<div class="alert alert-ok">Profil berhasil diperbarui!</div>`;
  });

  container.querySelector('#settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = container.querySelector('#s-msg')!;
    const res = await api.updateProfile({
      preferences: {
        timeOfDay: (container.querySelector('#s-time') as HTMLSelectElement).value as 'day' | 'night',
        touchMode: (container.querySelector('#s-touch') as HTMLSelectElement).value as 'drag' | 'joystick',
        quality: (container.querySelector('#s-quality') as HTMLSelectElement).value as 'auto' | 'low' | 'high',
        sound: (container.querySelector('#s-sound') as HTMLInputElement).checked,
      },
    });
    if (!res.ok || !res.user) {
      msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal menyimpan pengaturan.')}</div>`;
      return;
    }
    syncUserPrefsToGameStorage(res.user);
    onUserUpdated(res.user);
    msg.innerHTML = `<div class="alert alert-ok">Pengaturan gim disimpan & langsung disinkronkan!</div>`;
  });

  container.querySelector('#pass-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = container.querySelector('#pw-msg')!;
    const cur = (container.querySelector('#pw-cur') as HTMLInputElement).value;
    const next = (container.querySelector('#pw-new') as HTMLInputElement).value;
    const res = await api.changePassword({ currentPassword: cur, newPassword: next });
    if (!res.ok) {
      msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal mengganti kata sandi.')}</div>`;
      return;
    }
    (container.querySelector('#pass-form') as HTMLFormElement).reset();
    msg.innerHTML = `<div class="alert alert-ok">Kata sandi berhasil diperbarui!</div>`;
  });
}
