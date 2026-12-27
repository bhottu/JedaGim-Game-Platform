import { api } from '../api.ts';
import { t, translateBadge, translateCategoryName } from '../i18n.ts';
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
  container.innerHTML = `<div class="page-container"><div class="empty-card"><p>${esc(t('play.preparing'))}</p></div></div>`;

  const res = await api.getGame(slug);
  if (!res.ok || !res.game) {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-card">
          <div class="empty-icon">🔒</div>
          <h2>${esc(t('play.unavailableTitle'))}</h2>
          <p>${esc(res.error ?? t('play.unavailableDesc'))}</p>
          <button type="button" class="btn btn-primary" id="btn-back-home">${esc(t('play.backHome'))}</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-back-home')?.addEventListener('click', () => navigate('/'));
    return;
  }

  const game = res.game;
  const isInternal = game.sourceType === 'internal';
  const safeGameSrc = safeUrl(game.gameUrl);
  if (!safeGameSrc || (!isInternal && !safeGameSrc.startsWith('https://'))) {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-card">
          <h2>${esc(t('play.invalidUrl'))}</h2>
          <button type="button" class="btn btn-primary" id="btn-back-home">${esc(t('play.backHome'))}</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-back-home')?.addEventListener('click', () => navigate('/'));
    return;
  }

  document.title = t('title.play', { title: game.title });
  window.gtag?.('event', 'play_game', {
    game_slug: game.slug,
    game_title: game.title,
    game_category: game.categorySlug,
  });
  void api.recordPlay(game.slug);

  const iframeAttrs = isInternal
    ? `src="${esc(safeGameSrc)}" allow="fullscreen; gamepad; accelerometer; gyroscope; autoplay"`
    : `src="${esc(safeGameSrc)}" sandbox="allow-scripts allow-same-origin allow-pointer-lock" allow="fullscreen; gamepad; accelerometer; gyroscope; autoplay" referrerpolicy="no-referrer"`;
  const badgeTone = game.badge
    ? /POPULER|HOT|TRENDING|POPULAR/i.test(game.badge)
      ? 'badge-amber'
      : /BARU|NEW/i.test(game.badge)
        ? 'badge-green'
        : 'badge-cyan'
    : '';

  const categoryLabel = translateCategoryName(
    game.categorySlug,
    game.categoryName ?? game.categorySlug,
  );

  container.innerHTML = `
    <div class="theater-shell" id="theater-shell">
      <div class="theater-bar">
        <div class="theater-left">
          <button type="button" class="btn btn-sm btn-outline" id="t-back">${icons.back} ${esc(t('play.allGames'))}</button>
          <div class="theater-title-wrap">
            <strong>${esc(game.title)}</strong>
            ${game.badge ? `<span class="badge ${badgeTone}">${esc(translateBadge(game.badge))}</span>` : ''}
            <span class="badge badge-ghost hide-mobile">${esc(categoryLabel)}</span>
          </div>
        </div>
        <div class="theater-actions">
          <button type="button" class="btn btn-sm btn-outline" id="t-reload" title="${esc(t('play.reloadTitle'))}" aria-label="${esc(t('play.reloadTitle'))}">${icons.reload}</button>
          <button type="button" class="btn btn-sm btn-outline" id="t-full" title="${esc(t('play.fullscreenTitle'))}" aria-label="${esc(t('play.fullscreenTitle'))}">${icons.fullscreen}</button>
          <a class="btn btn-sm btn-outline" href="${esc(safeGameSrc)}" target="_blank" rel="noopener noreferrer" title="${esc(t('play.newTabTitle'))}">${icons.external} <span class="hide-mobile">${esc(t('play.newTab'))}</span></a>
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
