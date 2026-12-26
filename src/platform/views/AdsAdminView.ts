import { api } from '../api.ts';
import { t } from '../i18n.ts';
import type { AdsSettings } from '../types.ts';
import { esc } from '../utils.ts';

export async function renderAdsAdminPanel(container: HTMLElement) {
  container.innerHTML = `<div class="panel"><p class="muted-small">${esc(t('ads.loading'))}</p></div>`;

  const initial = await api.adminGetAds();
  if (!initial.ok || !initial.settings) {
    container.innerHTML = `<div class="alert alert-error">${esc(initial.error ?? t('ads.loadErr'))}</div>`;
    return;
  }

  let settings: AdsSettings = initial.settings;

  const draw = (feedbackHtml = '') => {
    const hasMeta = Boolean(settings.monetagVerificationMeta);
    const hasScript = Boolean(settings.monetagBannerScript);
    const scriptState = !settings.monetagEnabled
      ? { cls: 'badge-red', label: t('ads.statusOff') }
      : hasScript
        ? { cls: 'badge-green', label: t('ads.statusActive') }
        : { cls: 'badge-amber', label: t('ads.statusNotSet') };

    const hasTopContent = Boolean(
      settings.topBannerHtml || settings.topBannerImageUrl || settings.topBannerLinkUrl,
    );
    const topState = !settings.topBannerEnabled
      ? { cls: 'badge-red', label: t('ads.statusOff') }
      : hasTopContent
        ? { cls: 'badge-green', label: t('ads.statusActive') }
        : { cls: 'badge-amber', label: t('ads.statusNotSet') };

    const safeMeta = esc(settings.monetagVerificationMeta || '333ef7349de6bd93acdd6148ca19f8f8');

    container.innerHTML = `
      <div class="seo-stack">
        <section class="ads-status-strip">
          <div class="ads-stat-box">
            <span>${esc(t('ads.statusMeta'))}</span>
            <span class="badge ${hasMeta ? 'badge-green' : 'badge-amber'}">${esc(hasMeta ? t('ads.statusMetaSet') : t('ads.statusMetaEmpty'))}</span>
          </div>
          <div class="ads-stat-box">
            <span>${esc(t('ads.statusScript'))}</span>
            <span class="badge ${scriptState.cls}">${esc(scriptState.label)}</span>
          </div>
          <div class="ads-stat-box">
            <span>${esc(t('ads.statusTopBanner'))}</span>
            <span class="badge ${topState.cls}">${esc(topState.label)}</span>
          </div>
          <div class="ads-stat-box">
            <span>${esc(t('ads.statusAntiPopup'))}</span>
            <span class="badge badge-cyan">${esc(t('ads.statusAntiPopupVal'))}</span>
          </div>
        </section>

        <form id="ads-form" class="seo-form-grid">
          <section class="panel">
            <h3>${esc(t('ads.monetagPanelTitle'))}</h3>
            <div class="alert alert-warn" style="margin:0 0 14px">
              ${esc(t('ads.monetagPanelHint'))}
            </div>
            <div class="form-stack">
              <label class="check-row">
                <input type="checkbox" id="ads-monetag-enabled" ${settings.monetagEnabled ? 'checked' : ''} />
                <span>${esc(t('ads.monetagEnable'))}</span>
              </label>

              <label class="field">
                <span>${esc(t('ads.monetagMetaLabel'))}</span>
                <input
                  type="text"
                  id="ads-monetag-meta"
                  value="${esc(settings.monetagVerificationMeta)}"
                  placeholder="${esc(t('ads.monetagMetaPh'))}"
                  autocomplete="off"
                />
                <small class="muted-small">${esc(t('ads.monetagMetaHint'))}</small>
              </label>

              <label class="field">
                <span>${esc(t('ads.monetagScriptLabel'))}</span>
                <textarea
                  id="ads-monetag-script"
                  class="code-textarea"
                  rows="5"
                  placeholder="${esc(t('ads.monetagScriptPh'))}"
                >${esc(settings.monetagBannerScript)}</textarea>
              </label>

              <label class="check-row">
                <input type="checkbox" id="ads-show-play" ${settings.showOnPlayPage ? 'checked' : ''} />
                <span>${esc(t('ads.monetagPlayToggle'))}</span>
              </label>

              <label class="field">
                <span>${esc(t('ads.monetagSwLabel'))}</span>
                <textarea
                  id="ads-monetag-sw"
                  class="code-textarea"
                  rows="3"
                  placeholder="${esc(t('ads.monetagSwPh'))}"
                >${esc(settings.monetagSwJs)}</textarea>
              </label>
            </div>
          </section>

          <section class="panel">
            <h3>${esc(t('ads.bannerPanelTitle'))}</h3>
            <p class="muted-small" style="margin:0 0 12px">${esc(t('ads.bannerPanelHint'))}</p>
            <div class="form-stack">
              <label class="check-row">
                <input type="checkbox" id="ads-top-enabled" ${settings.topBannerEnabled ? 'checked' : ''} />
                <span>${esc(t('ads.bannerEnable'))}</span>
              </label>

              <label class="field">
                <span>${esc(t('ads.bannerHtmlLabel'))}</span>
                <textarea
                  id="ads-top-html"
                  class="code-textarea"
                  rows="5"
                  placeholder="${esc(t('ads.bannerHtmlPh'))}"
                >${esc(settings.topBannerHtml)}</textarea>
              </label>

              <div class="muted-small" style="padding-top:4px;border-top:1px solid var(--border)">
                ${esc(t('ads.bannerOrDivider'))}
              </div>

              <label class="field">
                <span>${esc(t('ads.bannerImgLabel'))}</span>
                <input
                  type="text"
                  id="ads-top-img"
                  value="${esc(settings.topBannerImageUrl)}"
                  placeholder="${esc(t('ads.bannerImgPh'))}"
                />
              </label>

              <label class="field">
                <span>${esc(t('ads.bannerLinkLabel'))}</span>
                <input
                  type="text"
                  id="ads-top-link"
                  value="${esc(settings.topBannerLinkUrl)}"
                  placeholder="${esc(t('ads.bannerLinkPh'))}"
                />
              </label>

              <div class="form-row-2">
                <label class="field">
                  <span>${esc(t('ads.bannerTitleLabel'))}</span>
                  <input
                    type="text"
                    id="ads-top-title"
                    maxlength="90"
                    value="${esc(settings.topBannerTitle)}"
                    placeholder="${esc(t('ads.bannerTitlePh'))}"
                  />
                </label>
                <label class="field">
                  <span>${esc(t('ads.bannerCtaLabel'))}</span>
                  <input
                    type="text"
                    id="ads-top-cta"
                    maxlength="32"
                    value="${esc(settings.topBannerCta)}"
                    placeholder="${esc(t('ads.bannerCtaPh'))}"
                  />
                </label>
              </div>
            </div>
          </section>

          <div class="seo-save-bar">
            <div id="ads-msg">${feedbackHtml}</div>
            <button type="submit" class="btn btn-primary btn-lg" id="ads-save-btn">${esc(t('ads.saveBtn'))}</button>
          </div>
        </form>

        <section class="panel">
          <h3>${esc(t('ads.guideTitle'))}</h3>
          <div class="seo-guide-grid">
            <div class="seo-guide-step">
              <span class="guide-num">1</span>
              <strong>${esc(t('ads.guide1Title'))}</strong>
              <p>${t('ads.guide1Body', { meta: safeMeta })}</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">2</span>
              <strong>${esc(t('ads.guide2Title'))}</strong>
              <p>${t('ads.guide2Body')}</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">3</span>
              <strong>${esc(t('ads.guide3Title'))}</strong>
              <p>${t('ads.guide3Body')}</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">4</span>
              <strong>${esc(t('ads.guide4Title'))}</strong>
              <p>${t('ads.guide4Body')}</p>
            </div>
          </div>
        </section>
      </div>
    `;

    container.querySelector('#ads-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = container.querySelector('#ads-save-btn') as HTMLButtonElement;
      const msgEl = container.querySelector('#ads-msg')!;
      saveBtn.disabled = true;
      saveBtn.textContent = t('ads.saving');

      const payload: Partial<AdsSettings> = {
        monetagEnabled: (container.querySelector('#ads-monetag-enabled') as HTMLInputElement).checked,
        monetagVerificationMeta: (container.querySelector('#ads-monetag-meta') as HTMLInputElement).value.trim(),
        monetagBannerScript: (container.querySelector('#ads-monetag-script') as HTMLTextAreaElement).value.trim(),
        monetagSwJs: (container.querySelector('#ads-monetag-sw') as HTMLTextAreaElement).value.trim(),
        showOnPlayPage: (container.querySelector('#ads-show-play') as HTMLInputElement).checked,
        topBannerEnabled: (container.querySelector('#ads-top-enabled') as HTMLInputElement).checked,
        topBannerHtml: (container.querySelector('#ads-top-html') as HTMLTextAreaElement).value.trim(),
        topBannerImageUrl: (container.querySelector('#ads-top-img') as HTMLInputElement).value.trim(),
        topBannerLinkUrl: (container.querySelector('#ads-top-link') as HTMLInputElement).value.trim(),
        topBannerTitle: (container.querySelector('#ads-top-title') as HTMLInputElement).value.trim(),
        topBannerCta: (container.querySelector('#ads-top-cta') as HTMLInputElement).value.trim(),
      };

      const res = await api.adminUpdateAds(payload);
      saveBtn.disabled = false;
      saveBtn.textContent = t('ads.saveBtn');

      if (!res.ok || !res.settings) {
        msgEl.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('ads.saveErr'))}</div>`;
        return;
      }

      settings = res.settings;
      draw(`<div class="alert alert-ok">${esc(t('ads.saveOk'))}</div>`);
    });
  };

  draw();
}
