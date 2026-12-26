import { api } from '../api.ts';
import {
  t,
  translateSeoCategory,
  translateSeoChecklistItem,
  translateSeoIssue,
} from '../i18n.ts';
import type { SeoAuditReport, SeoSettings, UserPublic } from '../types.ts';
import { esc } from '../utils.ts';

function buildGtagSnippet(gaId: string, gtmId: string): string {
  const cleanGa = gaId.trim().toUpperCase();
  const cleanGtm = gtmId.trim().toUpperCase();
  const lines: string[] = [];

  if (cleanGa) {
    lines.push(
      `<!-- Google tag (gtag.js) -->`,
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${cleanGa}"></script>`,
      `<script>`,
      `  window.dataLayer = window.dataLayer || [];`,
      `  function gtag(){dataLayer.push(arguments);}`,
      `  gtag('js', new Date());`,
      `  gtag('config', '${cleanGa}', { send_page_view: true });`,
      `</script>`,
    );
  }
  if (cleanGtm) {
    if (lines.length > 0) lines.push('');
    lines.push(
      `<!-- Google Tag Manager -->`,
      `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':`,
      `new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],`,
      `j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=`,
      `'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);`,
      `})(window,document,'script','dataLayer','${cleanGtm}');</script>`,
    );
  }
  if (lines.length === 0) {
    return t('seo.snippetEmpty');
  }
  return lines.join('\n');
}

function charBadgeHtml(len: number, min: number, max: number): string {
  const ok = len >= min && len <= max;
  return `<span class="char-badge ${ok ? 'ok' : 'warn'}">${esc(t('seo.charBadge', { len, min, max }))}</span>`;
}

function statusMeta(status: 'pass' | 'warn' | 'fail') {
  if (status === 'pass') return { icon: '✅', label: t('seo.statusPass'), cls: 'st-pass' };
  if (status === 'warn') return { icon: '⚠️', label: t('seo.statusWarn'), cls: 'st-warn' };
  return { icon: '❌', label: t('seo.statusFail'), cls: 'st-fail' };
}

export async function renderSeoPanel(
  container: HTMLElement,
  navigate: (path: string) => void,
) {
  container.innerHTML = `<div class="panel"><p class="muted-small">${esc(t('seo.loading'))}</p></div>`;

  const initial = await api.adminGetSeo();
  if (!initial.ok || !initial.settings || !initial.audit) {
    container.innerHTML = `<div class="alert alert-error">${esc(initial.error ?? t('seo.loadErr'))}</div>`;
    return;
  }

  let settings: SeoSettings = initial.settings;
  let audit: SeoAuditReport = initial.audit;

  const draw = (feedbackHtml = '') => {
    const scoreTone = audit.score >= 80 ? 'score-good' : audit.score >= 55 ? 'score-mid' : 'score-low';
    const checklistHtml = audit.checklist
      .map((rawItem) => {
        const item = translateSeoChecklistItem(rawItem, settings, audit);
        const meta = statusMeta(item.status);
        return `
        <article class="seo-check-item ${meta.cls}">
          <div class="seo-check-head">
            <span class="seo-check-title">${meta.icon} <strong>${esc(item.title)}</strong></span>
            <div class="seo-check-badges">
              <span class="badge badge-ghost">${esc(translateSeoCategory(item.category))}</span>
              <span class="badge ${item.status === 'pass' ? 'badge-green' : item.status === 'warn' ? 'badge-amber' : 'badge-red'}">${esc(meta.label)}</span>
            </div>
          </div>
          <p class="seo-check-sum">${esc(item.summary)}</p>
          ${item.status !== 'pass' ? `<p class="seo-check-hint">💡 ${esc(item.actionHint)}</p>` : ''}
        </article>`;
      })
      .join('');

    const missingIssues = [...audit.gamesMissingDesc, ...audit.gamesMissingThumb];
    const issuesBlock =
      missingIssues.length > 0
        ? `
        <div class="seo-issues-box">
          <div class="seo-issues-head">
            <strong>${esc(t('seo.issuesTitle', { count: missingIssues.length }))}</strong>
            <button type="button" class="btn btn-xs btn-outline" id="seo-go-games">${esc(t('seo.issuesBtn'))}</button>
          </div>
          <div class="seo-issues-list">
            ${missingIssues
              .slice(0, 12)
              .map(
                (it) =>
                  `<span class="seo-issue-chip"><strong>${esc(it.title)}</strong> · ${esc(translateSeoIssue(it.issue))}</span>`,
              )
              .join('')}
            ${missingIssues.length > 12 ? `<span class="seo-issue-chip">${esc(t('seo.issuesMore', { count: missingIssues.length - 12 }))}</span>` : ''}
          </div>
        </div>`
        : '';

    const safeSiteUrl = esc(settings.siteUrl);

    container.innerHTML = `
      <div class="seo-stack">
        <section class="seo-score-card ${scoreTone}">
          <div class="seo-score-main">
            <div class="seo-score-num">${audit.score}<small>/100</small></div>
            <div class="seo-score-info">
              <h3>${esc(t('seo.scoreTitle'))}</h3>
              <p>
                <strong>${audit.passCount}</strong> ${esc(t('seo.scorePass'))} ·
                <strong>${audit.warnCount}</strong> ${esc(t('seo.scoreWarn'))} ·
                <strong>${audit.failCount}</strong> ${esc(t('seo.scoreFail'))}
                ${t('seo.scoreOf', { total: audit.checklist.length })}
              </p>
              <div class="seo-progress"><span style="width:${audit.score}%"></span></div>
            </div>
          </div>
          <div class="seo-score-actions">
            <a class="btn btn-sm btn-outline" href="/sitemap.xml" target="_blank" rel="noopener noreferrer">${esc(t('seo.viewSitemap'))}</a>
            <a class="btn btn-sm btn-outline" href="/robots.txt" target="_blank" rel="noopener noreferrer">${esc(t('seo.viewRobots'))}</a>
          </div>
        </section>

        <form id="seo-form" class="seo-form-grid">
          <section class="panel">
            <h3>${esc(t('seo.gtagTitle'))}</h3>
            <p class="muted-small" style="margin:0 0 12px">
              ${esc(t('seo.gtagDescPrefix'))} <code>&lt;head&gt;</code> ${esc(t('seo.gtagDescSuffix'))}
            </p>
            <div class="form-stack">
              <label class="field">
                <span>${esc(t('seo.gaLabel'))}</span>
                <input type="text" id="seo-ga" value="${esc(settings.googleAnalyticsId)}" placeholder="${esc(t('seo.gaPh'))}" autocomplete="off" />
              </label>

              <label class="field">
                <span>${esc(t('seo.gtmLabel'))}</span>
                <input type="text" id="seo-gtm" value="${esc(settings.googleTagManagerId)}" placeholder="${esc(t('seo.gtmPh'))}" autocomplete="off" />
              </label>

              <label class="field">
                <span>${esc(t('seo.gscLabel'))}</span>
                <input type="text" id="seo-gsc" value="${esc(settings.googleSiteVerification)}" placeholder="${esc(t('seo.gscPh'))}" autocomplete="off" />
              </label>

              <div class="field">
                <span>${esc(t('seo.snippetLabel'))}</span>
                <pre class="code-box" id="seo-snippet-preview">${esc(buildGtagSnippet(settings.googleAnalyticsId, settings.googleTagManagerId))}</pre>
              </div>
            </div>
          </section>

          <section class="panel">
            <h3>${esc(t('seo.metaTitle'))}</h3>
            <div class="form-stack">
              <label class="field">
                <span>${esc(t('seo.urlLabel'))}</span>
                <input type="text" id="seo-url" required value="${esc(settings.siteUrl)}" placeholder="https://games.cultiv.id" />
              </label>

              <label class="field">
                <div class="field-head-row">
                  <span>${esc(t('seo.metaTitleLabel'))}</span>
                  <span id="seo-title-count">${charBadgeHtml(settings.siteTitle.length, 30, 65)}</span>
                </div>
                <input type="text" id="seo-title" maxlength="120" required value="${esc(settings.siteTitle)}" />
              </label>

              <label class="field">
                <div class="field-head-row">
                  <span>${esc(t('seo.metaDescLabel'))}</span>
                  <span id="seo-desc-count">${charBadgeHtml(settings.siteDescription.length, 110, 160)}</span>
                </div>
                <textarea id="seo-desc" rows="3" maxlength="320" required>${esc(settings.siteDescription)}</textarea>
              </label>

              <label class="field">
                <span>${esc(t('seo.keywordsLabel'))}</span>
                <input type="text" id="seo-keywords" maxlength="300" value="${esc(settings.siteKeywords)}" />
              </label>

              <label class="field">
                <span>${esc(t('seo.ogLabel'))}</span>
                <input type="text" id="seo-og" value="${esc(settings.ogImageUrl)}" placeholder="https://.../cover.jpg" />
              </label>

              <label class="check-row">
                <input type="checkbox" id="seo-allow" ${settings.robotsAllowIndex ? 'checked' : ''} />
                <span>${esc(t('seo.allowIndexPrefix'))} (<code>index, follow</code>)</span>
              </label>
            </div>
          </section>

          <div class="seo-save-bar">
            <div id="seo-msg">${feedbackHtml}</div>
            <button type="submit" class="btn btn-primary btn-lg" id="seo-save-btn">${esc(t('seo.saveBtn'))}</button>
          </div>
        </form>

        <section class="panel">
          <h3>${esc(t('seo.checklistTitle', { count: audit.checklist.length }))}</h3>
          <p class="muted-small" style="margin:0 0 14px">
            ${esc(t('seo.checklistDesc', { games: audit.totalVisibleGames }))}
          </p>
          ${issuesBlock}
          <div class="seo-checklist">${checklistHtml}</div>
        </section>

        <section class="panel">
          <h3>${esc(t('seo.guideTitle'))}</h3>
          <div class="seo-guide-grid">
            <div class="seo-guide-step">
              <span class="guide-num">1</span>
              <strong>${esc(t('seo.guide1Title'))}</strong>
              <p>${t('seo.guide1Body', { siteUrl: safeSiteUrl })}</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">2</span>
              <strong>${esc(t('seo.guide2Title'))}</strong>
              <p>${t('seo.guide2Body')}</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">3</span>
              <strong>${esc(t('seo.guide3Title'))}</strong>
              <p>${t('seo.guide3Body', { siteUrl: safeSiteUrl, games: audit.totalVisibleGames })}</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">4</span>
              <strong>${esc(t('seo.guide4Title'))}</strong>
              <p>${t('seo.guide4Body')}</p>
            </div>
          </div>
        </section>
      </div>
    `;

    const gaInput = container.querySelector('#seo-ga') as HTMLInputElement;
    const gtmInput = container.querySelector('#seo-gtm') as HTMLInputElement;
    const titleInput = container.querySelector('#seo-title') as HTMLInputElement;
    const descInput = container.querySelector('#seo-desc') as HTMLTextAreaElement;
    const snippetEl = container.querySelector('#seo-snippet-preview')!;
    const titleCountEl = container.querySelector('#seo-title-count')!;
    const descCountEl = container.querySelector('#seo-desc-count')!;

    const refreshPreview = () => {
      snippetEl.textContent = buildGtagSnippet(gaInput.value, gtmInput.value);
    };
    gaInput.addEventListener('input', refreshPreview);
    gtmInput.addEventListener('input', refreshPreview);
    titleInput.addEventListener('input', () => {
      titleCountEl.innerHTML = charBadgeHtml(titleInput.value.trim().length, 30, 65);
    });
    descInput.addEventListener('input', () => {
      descCountEl.innerHTML = charBadgeHtml(descInput.value.trim().length, 110, 160);
    });

    container.querySelector('#seo-go-games')?.addEventListener('click', () => {
      navigate('/admin');
    });

    container.querySelector('#seo-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = container.querySelector('#seo-save-btn') as HTMLButtonElement;
      const msgEl = container.querySelector('#seo-msg')!;
      saveBtn.disabled = true;
      saveBtn.textContent = t('seo.saving');

      const payload: Partial<SeoSettings> = {
        siteUrl: (container.querySelector('#seo-url') as HTMLInputElement).value.trim(),
        siteTitle: titleInput.value.trim(),
        siteDescription: descInput.value.trim(),
        siteKeywords: (container.querySelector('#seo-keywords') as HTMLInputElement).value.trim(),
        ogImageUrl: (container.querySelector('#seo-og') as HTMLInputElement).value.trim(),
        googleAnalyticsId: gaInput.value.trim(),
        googleTagManagerId: gtmInput.value.trim(),
        googleSiteVerification: (container.querySelector('#seo-gsc') as HTMLInputElement).value.trim(),
        robotsAllowIndex: (container.querySelector('#seo-allow') as HTMLInputElement).checked,
      };

      const res = await api.adminUpdateSeo(payload);
      saveBtn.disabled = false;
      saveBtn.textContent = t('seo.saveBtn');

      if (!res.ok || !res.settings || !res.audit) {
        msgEl.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('seo.saveErr'))}</div>`;
        return;
      }

      settings = res.settings;
      audit = res.audit;
      draw(`<div class="alert alert-ok">${esc(t('seo.saveOk'))}</div>`);
    });
  };

  draw();
}

export async function renderSeoPage(
  container: HTMLElement,
  user: UserPublic | null,
  navigate: (path: string) => void,
) {
  if (!user) {
    navigate('/login');
    return;
  }
  if (user.role !== 'admin') {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-card">
          <div class="empty-icon">🛡️</div>
          <h2>${esc(t('admin.forbiddenTitle'))}</h2>
          <p>${esc(t('seo.forbiddenDesc'))}</p>
          <div class="hero-actions" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="seo-back-home">${esc(t('admin.backHome'))}</button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#seo-back-home')?.addEventListener('click', () => navigate('/'));
    return;
  }

  container.innerHTML = `
    <div class="page-container">
      <div class="page-head">
        <div>
          <h1>${esc(t('seo.pageTitle'))}</h1>
          <p>${esc(t('seo.pageSubtitle'))}</p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn btn-outline" id="seo-to-admin">${esc(t('seo.backAdmin'))}</button>
          <button type="button" class="btn btn-outline" id="seo-to-site">${esc(t('seo.viewSite'))}</button>
        </div>
      </div>
      <div id="seo-page-body"></div>
    </div>
  `;

  container.querySelector('#seo-to-admin')?.addEventListener('click', () => navigate('/admin'));
  container.querySelector('#seo-to-site')?.addEventListener('click', () => navigate('/'));

  const bodyEl = container.querySelector('#seo-page-body') as HTMLElement;
  await renderSeoPanel(bodyEl, navigate);
}
