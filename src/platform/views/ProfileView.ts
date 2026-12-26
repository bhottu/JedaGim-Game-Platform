import { api } from '../api.ts';
import { t } from '../i18n.ts';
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
          <h1>${esc(t('profile.title'))}</h1>
          <p>${esc(t('profile.subtitle'))}</p>
        </div>
        <button type="button" class="btn btn-outline" id="p-back">${esc(t('profile.back'))}</button>
      </div>

      <div class="profile-grid">
        <section class="panel">
          <h2>${esc(t('profile.sectionUser'))}</h2>
          <div class="avatar-preview-row">
            <div class="avatar-lg" id="p-avatar-circle" style="background:${esc(selectedColor)}">
              ${esc(getInitials(user.displayName))}
            </div>
            <div>
              <strong id="p-name-preview">${esc(user.displayName)}</strong>
              <div class="muted-small">${esc(user.email)}</div>
              <div class="badge-row">
                <span class="badge ${user.role === 'admin' ? 'badge-gold' : 'badge-cyan'}">
                  ${user.role === 'admin' ? `🛡️ ${esc(t('profile.roleAdmin'))}` : `🎮 ${esc(t('profile.rolePlayer'))}`}
                </span>
                <span class="badge badge-ghost">${esc(t('profile.joined', { date: fmtDate(user.createdAt) }))}</span>
              </div>
            </div>
          </div>

          <form id="profile-form" class="form-stack">
            <label class="field">
              <span>${esc(t('profile.displayLabel'))}</span>
              <input type="text" id="p-display" maxlength="28" required value="${esc(user.displayName)}" />
            </label>

            <div class="field">
              <span>${esc(t('profile.avatarLabel'))}</span>
              <div class="swatch-row" id="p-swatches">
                ${AVATAR_COLORS.map(
                  (hex) => `
                  <button
                    type="button"
                    class="color-swatch ${selectedColor.toLowerCase() === hex.toLowerCase() ? 'active' : ''}"
                    data-color="${hex}"
                    style="background:${hex}"
                    aria-label="${esc(t('profile.avatarPickAria', { hex }))}"
                  ></button>`,
                ).join('')}
              </div>
            </div>

            <label class="field">
              <span>${esc(t('profile.bioLabel'))}</span>
              <textarea id="p-bio" rows="3" maxlength="140" placeholder="${esc(t('profile.bioPlaceholder'))}">${esc(user.bio)}</textarea>
            </label>

            <div id="p-msg"></div>
            <button type="submit" class="btn btn-primary">${esc(t('profile.saveProfile'))}</button>
          </form>
        </section>

        <section class="panel">
          <h2>${esc(t('profile.sectionSettings'))}</h2>
          <form id="settings-form" class="form-stack">
            <label class="field">
              <span>${esc(t('profile.skyLabel'))}</span>
              <select id="s-time">
                <option value="day" ${user.preferences.timeOfDay !== 'night' ? 'selected' : ''}>${esc(t('profile.skyDay'))}</option>
                <option value="night" ${user.preferences.timeOfDay === 'night' ? 'selected' : ''}>${esc(t('profile.skyNight'))}</option>
              </select>
            </label>
            <label class="field">
              <span>${esc(t('profile.touchLabel'))}</span>
              <select id="s-touch">
                <option value="drag" ${user.preferences.touchMode !== 'joystick' ? 'selected' : ''}>${esc(t('profile.touchDrag'))}</option>
                <option value="joystick" ${user.preferences.touchMode === 'joystick' ? 'selected' : ''}>${esc(t('profile.touchJoystick'))}</option>
              </select>
            </label>
            <label class="field">
              <span>${esc(t('profile.qualityLabel'))}</span>
              <select id="s-quality">
                <option value="auto" ${user.preferences.quality === 'auto' || !user.preferences.quality ? 'selected' : ''}>${esc(t('profile.qualityAuto'))}</option>
                <option value="low" ${user.preferences.quality === 'low' ? 'selected' : ''}>${esc(t('profile.qualityLow'))}</option>
                <option value="high" ${user.preferences.quality === 'high' ? 'selected' : ''}>${esc(t('profile.qualityHigh'))}</option>
              </select>
            </label>
            <label class="check-row">
              <input type="checkbox" id="s-sound" ${user.preferences.sound !== false ? 'checked' : ''} />
              <span>${esc(t('profile.soundLabel'))}</span>
            </label>
            <div id="s-msg"></div>
            <button type="submit" class="btn btn-primary">${esc(t('profile.saveSettings'))}</button>
          </form>

          <hr class="panel-divider" />

          <h3>${esc(t('profile.pwTitle'))}</h3>
          <form id="pass-form" class="form-stack">
            <label class="field">
              <span>${esc(t('profile.pwOld'))}</span>
              <input type="password" id="pw-cur" required />
            </label>
            <label class="field">
              <span>${esc(t('profile.pwNew'))}</span>
              <input type="password" id="pw-new" minlength="6" required />
            </label>
            <div id="pw-msg"></div>
            <button type="submit" class="btn btn-outline">${esc(t('profile.pwBtn'))}</button>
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
      msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('profile.saveProfileErr'))}</div>`;
      return;
    }
    syncUserPrefsToGameStorage(res.user);
    onUserUpdated(res.user);
    msg.innerHTML = `<div class="alert alert-ok">${esc(t('profile.saveProfileOk'))}</div>`;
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
      msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('profile.saveSettingsErr'))}</div>`;
      return;
    }
    syncUserPrefsToGameStorage(res.user);
    onUserUpdated(res.user);
    msg.innerHTML = `<div class="alert alert-ok">${esc(t('profile.saveSettingsOk'))}</div>`;
  });

  container.querySelector('#pass-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = container.querySelector('#pw-msg')!;
    const cur = (container.querySelector('#pw-cur') as HTMLInputElement).value;
    const next = (container.querySelector('#pw-new') as HTMLInputElement).value;
    const res = await api.changePassword({ currentPassword: cur, newPassword: next });
    if (!res.ok) {
      msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('profile.pwErr'))}</div>`;
      return;
    }
    (container.querySelector('#pass-form') as HTMLFormElement).reset();
    msg.innerHTML = `<div class="alert alert-ok">${esc(t('profile.pwOk'))}</div>`;
  });
}
