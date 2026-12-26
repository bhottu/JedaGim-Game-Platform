import { api } from '../api.ts';
import type { UserPublic } from '../types.ts';
import { icons } from '../icons.ts';
import { esc, safeUrl, syncUserPrefsToGameStorage } from '../utils.ts';

export async function renderPlayView(
  container: HTMLElement,
  slug: string,
  user: UserPublic | null,
  navigate: (path: string) => void,
) {
  syncUserPrefsToGameStorage(user);
  container.innerHTML = `<div class="page-container"><div class="empty-card"><p>Menyiapkan arena gim...</p></div></div>`;

  const res = await api.getGame(slug);
  if (!res.ok || !res.game) {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-card">
          <div class="empty-icon">🔒</div>
          <h2>Gim tidak tersedia</h2>
          <p>${esc(res.error ?? 'Gim mungkin sedang disembunyikan oleh Admin atau tidak ditemukan.')}</p>
          <button type="button" class="btn btn-primary" id="btn-back-home">← Kembali ke Daftar Gim</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-back-home')?.addEventListener('click', () => navigate('/'));
    return;
  }

  const game = res.game;
  const safeGameSrc = safeUrl(game.gameUrl);
  if (!safeGameSrc) {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-card">
          <h2>URL gim tidak valid</h2>
          <button type="button" class="btn btn-primary" id="btn-back-home">← Kembali ke Daftar Gim</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-back-home')?.addEventListener('click', () => navigate('/'));
    return;
  }

  document.title = `${game.title} — Main Gratis di JedaGim`;
  window.gtag?.('event', 'play_game', {
    game_slug: game.slug,
    game_title: game.title,
    game_category: game.categorySlug,
  });
  void api.recordPlay(game.slug);

  const isInternal = game.sourceType === 'internal';
  const iframeAttrs = isInternal
    ? `src="${esc(safeGameSrc)}" allow="fullscreen; gamepad; accelerometer; gyroscope; autoplay"`
    : `src="${esc(safeGameSrc)}" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups" allow="fullscreen; gamepad; accelerometer; gyroscope; autoplay" referrerpolicy="no-referrer-when-downgrade"`;
  const badgeTone = game.badge
    ? /POPULER|HOT|TRENDING/i.test(game.badge)
      ? 'badge-amber'
      : /BARU|NEW/i.test(game.badge)
        ? 'badge-green'
        : 'badge-cyan'
    : '';

  container.innerHTML = `
    <div class="theater-shell" id="theater-shell">
      <div class="theater-bar">
        <div class="theater-left">
          <button type="button" class="btn btn-sm btn-outline" id="t-back">${icons.back} Semua Gim</button>
          <div class="theater-title-wrap">
            <strong>${esc(game.title)}</strong>
            ${game.badge ? `<span class="badge ${badgeTone}">${esc(game.badge)}</span>` : ''}
            <span class="badge badge-ghost hide-mobile">${esc(game.categoryName ?? game.categorySlug)}</span>
          </div>
        </div>
        <div class="theater-actions">
          <button type="button" class="btn btn-sm btn-outline" id="t-reload" title="Muat ulang gim" aria-label="Muat ulang gim">${icons.reload}</button>
          <button type="button" class="btn btn-sm btn-outline" id="t-full" title="Layar penuh" aria-label="Layar penuh">${icons.fullscreen}</button>
          <a class="btn btn-sm btn-outline" href="${esc(safeGameSrc)}" target="_blank" rel="noopener noreferrer" title="Buka di tab baru">${icons.external} <span class="hide-mobile">Tab Baru</span></a>
        </div>
      </div>
      <div class="theater-frame-wrap">
        <iframe id="game-iframe" class="theater-iframe" title="${esc(game.title)}" ${iframeAttrs}></iframe>
      </div>
    </div>
  `;

  const shell = container.querySelector('#theater-shell') as HTMLElement;
  const iframe = container.querySelector('#game-iframe') as HTMLIFrameElement;

  container.querySelector('#t-back')?.addEventListener('click', () => navigate('/'));
  container.querySelector('#t-reload')?.addEventListener('click', () => {
    iframe.src = safeGameSrc;
  });
  container.querySelector('#t-full')?.addEventListener('click', () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void shell.requestFullscreen?.().catch(() => {});
    }
  });
}
