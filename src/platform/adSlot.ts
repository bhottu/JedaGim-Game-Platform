import { t } from './i18n.ts';
import type { PublicAdsConfig } from './types.ts';
import { esc, safeThumb, safeUrl } from './utils.ts';

function injectHtmlWithExecutableScripts(target: HTMLElement, html: string) {
  target.innerHTML = html;
  const scripts = Array.from(target.querySelectorAll('script'));
  for (const oldScript of scripts) {
    const fresh = document.createElement('script');
    for (const attr of Array.from(oldScript.attributes)) {
      fresh.setAttribute(attr.name, attr.value);
    }
    fresh.textContent = oldScript.textContent;
    oldScript.replaceWith(fresh);
  }
}

export function mountTopBannerSlot(
  host: HTMLElement,
  ads: PublicAdsConfig | null,
  isAdmin: boolean,
  navigate: (path: string) => void,
) {
  host.innerHTML = '';
  if (!ads || !ads.topBannerEnabled) {
    host.classList.add('hidden');
    return;
  }

  const rawHtml = (ads.topBannerHtml || '').trim();
  const imgUrl = safeThumb(ads.topBannerImageUrl || '');
  const linkUrl = safeUrl(ads.topBannerLinkUrl || '');
  const title = (ads.topBannerTitle || '').trim();
  const cta = (ads.topBannerCta || '').trim();

  // 1) Custom HTML / script banner snippet (728x90 / 320x50 / responsive)
  if (rawHtml) {
    host.classList.remove('hidden');
    host.innerHTML = `
      <aside class="ad-banner-wrap" aria-label="${esc(t('ads.badgeLabel'))}">
        <div class="ad-banner-slot">
          <span class="ad-banner-label">${esc(t('ads.badgeLabel'))}</span>
          <div class="ad-banner-canvas" id="top-banner-canvas"></div>
        </div>
      </aside>
    `;
    const canvas = host.querySelector('#top-banner-canvas') as HTMLElement | null;
    if (canvas) {
      injectHtmlWithExecutableScripts(canvas, rawHtml);
    }
    return;
  }

  // 2) Image or link sponsor banner card
  if (imgUrl || linkUrl) {
    host.classList.remove('hidden');
    if (imgUrl) {
      const innerImg = `<img class="ad-banner-img" src="${esc(imgUrl)}" alt="${esc(title || t('ads.defaultBannerTitle'))}" loading="lazy" />`;
      host.innerHTML = `
        <aside class="ad-banner-wrap" aria-label="${esc(t('ads.sponsored'))}">
          <div class="ad-banner-slot ad-banner-media">
            <span class="ad-banner-label">${esc(t('ads.badgeLabel'))}</span>
            ${
              linkUrl
                ? `<a class="ad-banner-img-link" href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer sponsored">${innerImg}</a>`
                : innerImg
            }
          </div>
        </aside>
      `;
      return;
    }

    host.innerHTML = `
      <aside class="ad-banner-wrap" aria-label="${esc(t('ads.sponsored'))}">
        <a class="ad-banner-slot ad-banner-link-card" href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer sponsored">
          <span class="ad-banner-label">${esc(t('ads.sponsored'))}</span>
          <span class="ad-banner-copy">
            <strong>${esc(title || t('ads.defaultBannerTitle'))}</strong>
          </span>
          <span class="btn btn-sm btn-outline ad-banner-cta">${esc(cta || t('ads.defaultBannerCta'))} ↗</span>
        </a>
      </aside>
    `;
    return;
  }

  // 3) Empty slot: show clean setup preview ONLY to logged-in Admins
  if (isAdmin) {
    host.classList.remove('hidden');
    host.innerHTML = `
      <aside class="ad-banner-wrap">
        <div class="ad-banner-slot ad-slot-admin-empty">
          <div class="ad-admin-meta">
            <span class="badge badge-amber">${esc(t('ads.badgeLabel'))}</span>
            <div>
              <strong>${esc(t('ads.adminSlotTitle'))}</strong>
              <div class="muted-small">${esc(t('ads.adminSlotDesc'))}</div>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-outline" id="ad-slot-cfg-btn">
            ${esc(t('ads.adminSlotBtn'))}
          </button>
        </div>
      </aside>
    `;
    host.querySelector('#ad-slot-cfg-btn')?.addEventListener('click', () => {
      navigate('/admin?tab=ads');
    });
    return;
  }

  // Regular players see nothing until Admin configures actual banner content
  host.classList.add('hidden');
}
