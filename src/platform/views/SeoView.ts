import { api } from '../api.ts';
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
    return `<!-- Masukkan Measurement ID GA4 (G-XXXXXXXXXX) atau GTM (GTM-XXXXXXX) di atas.\n     Server JedaGim akan menyuntikkan skrip resmi Google Tag otomatis ke setiap halaman. -->`;
  }
  return lines.join('\n');
}

function charBadgeHtml(len: number, min: number, max: number): string {
  const ok = len >= min && len <= max;
  return `<span class="char-badge ${ok ? 'ok' : 'warn'}">${len} / ${min}–${max} karakter</span>`;
}

function statusMeta(status: 'pass' | 'warn' | 'fail') {
  if (status === 'pass') return { icon: '✅', label: 'Terpenuhi', cls: 'st-pass' };
  if (status === 'warn') return { icon: '⚠️', label: 'Perlu Dilengkapi', cls: 'st-warn' };
  return { icon: '❌', label: 'Belum Diatur', cls: 'st-fail' };
}

export async function renderSeoPanel(
  container: HTMLElement,
  navigate: (path: string) => void,
) {
  container.innerHTML = `<div class="panel"><p class="muted-small">Memuat audit SEO & konfigurasi Google Tag...</p></div>`;

  const initial = await api.adminGetSeo();
  if (!initial.ok || !initial.settings || !initial.audit) {
    container.innerHTML = `<div class="alert alert-error">${esc(initial.error ?? 'Gagal memuat pengaturan SEO.')}</div>`;
    return;
  }

  let settings: SeoSettings = initial.settings;
  let audit: SeoAuditReport = initial.audit;

  const draw = (feedbackHtml = '') => {
    const scoreTone = audit.score >= 80 ? 'score-good' : audit.score >= 55 ? 'score-mid' : 'score-low';
    const checklistHtml = audit.checklist
      .map((item) => {
        const meta = statusMeta(item.status);
        return `
        <article class="seo-check-item ${meta.cls}">
          <div class="seo-check-head">
            <span class="seo-check-title">${meta.icon} <strong>${esc(item.title)}</strong></span>
            <div class="seo-check-badges">
              <span class="badge badge-ghost">${esc(item.category)}</span>
              <span class="badge ${item.status === 'pass' ? 'badge-green' : item.status === 'warn' ? 'badge-amber' : 'badge-red'}">${meta.label}</span>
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
            <strong>Daftar Gim yang Perlu Dilengkapi untuk SEO (${missingIssues.length})</strong>
            <button type="button" class="btn btn-xs btn-outline" id="seo-go-games">Buka Manajemen Gim →</button>
          </div>
          <div class="seo-issues-list">
            ${missingIssues
              .slice(0, 12)
              .map(
                (it) =>
                  `<span class="seo-issue-chip"><strong>${esc(it.title)}</strong> · ${esc(it.issue)}</span>`,
              )
              .join('')}
            ${missingIssues.length > 12 ? `<span class="seo-issue-chip">+${missingIssues.length - 12} gim lainnya</span>` : ''}
          </div>
        </div>`
        : '';

    container.innerHTML = `
      <div class="seo-stack">
        <section class="seo-score-card ${scoreTone}">
          <div class="seo-score-main">
            <div class="seo-score-num">${audit.score}<small>/100</small></div>
            <div class="seo-score-info">
              <h3>Skor Kesiapan SEO & Analytics</h3>
              <p>
                <strong>${audit.passCount}</strong> terpenuhi ·
                <strong>${audit.warnCount}</strong> perlu dilengkapi ·
                <strong>${audit.failCount}</strong> belum diatur
                (dari <strong>${audit.checklist.length}</strong> syarat indeksasi Google & analitik)
              </p>
              <div class="seo-progress"><span style="width:${audit.score}%"></span></div>
            </div>
          </div>
          <div class="seo-score-actions">
            <a class="btn btn-sm btn-outline" href="/sitemap.xml" target="_blank" rel="noopener noreferrer">🗺️ Lihat sitemap.xml</a>
            <a class="btn btn-sm btn-outline" href="/robots.txt" target="_blank" rel="noopener noreferrer">🤖 Lihat robots.txt</a>
          </div>
        </section>

        <form id="seo-form" class="seo-form-grid">
          <section class="panel">
            <h3>📊 Google Tag (GA4 / GTM) & Search Console</h3>
            <p class="muted-small" style="margin:0 0 12px">
              Nilai di sini otomatis disuntikkan server ke dalam <code>&lt;head&gt;</code> setiap halaman — tidak perlu edit kode HTML manual.
            </p>
            <div class="form-stack">
              <label class="field">
                <span>Google Tag / GA4 Measurement ID</span>
                <input type="text" id="seo-ga" value="${esc(settings.googleAnalyticsId)}" placeholder="Contoh: G-XXXXXXXXXX" autocomplete="off" />
              </label>

              <label class="field">
                <span>Google Tag Manager ID (opsional)</span>
                <input type="text" id="seo-gtm" value="${esc(settings.googleTagManagerId)}" placeholder="Contoh: GTM-XXXXXXX" autocomplete="off" />
              </label>

              <label class="field">
                <span>Kode Verifikasi Google Search Console</span>
                <input type="text" id="seo-gsc" value="${esc(settings.googleSiteVerification)}" placeholder="Nilai content=&quot;...&quot; dari tag google-site-verification" autocomplete="off" />
              </label>

              <div class="field">
                <span>Pratinjau Skrip Google Tag Otomatis</span>
                <pre class="code-box" id="seo-snippet-preview">${esc(buildGtagSnippet(settings.googleAnalyticsId, settings.googleTagManagerId))}</pre>
              </div>
            </div>
          </section>

          <section class="panel">
            <h3>🌐 Meta SEO Utama & Indeksasi</h3>
            <div class="form-stack">
              <label class="field">
                <span>URL Domain Kanonikal *</span>
                <input type="text" id="seo-url" required value="${esc(settings.siteUrl)}" placeholder="https://games.cultiv.id" />
              </label>

              <label class="field">
                <div class="field-head-row">
                  <span>Meta Title Beranda *</span>
                  <span id="seo-title-count">${charBadgeHtml(settings.siteTitle.length, 30, 65)}</span>
                </div>
                <input type="text" id="seo-title" maxlength="120" required value="${esc(settings.siteTitle)}" />
              </label>

              <label class="field">
                <div class="field-head-row">
                  <span>Meta Description Beranda *</span>
                  <span id="seo-desc-count">${charBadgeHtml(settings.siteDescription.length, 110, 160)}</span>
                </div>
                <textarea id="seo-desc" rows="3" maxlength="320" required>${esc(settings.siteDescription)}</textarea>
              </label>

              <label class="field">
                <span>Meta Keywords</span>
                <input type="text" id="seo-keywords" maxlength="300" value="${esc(settings.siteKeywords)}" />
              </label>

              <label class="field">
                <span>Default OG Image URL (Pratinjau Share Sosmed)</span>
                <input type="text" id="seo-og" value="${esc(settings.ogImageUrl)}" placeholder="https://.../cover.jpg" />
              </label>

              <label class="check-row">
                <input type="checkbox" id="seo-allow" ${settings.robotsAllowIndex ? 'checked' : ''} />
                <span>Izinkan Google & mesin pencari mengindeks situs (<code>index, follow</code>)</span>
              </label>
            </div>
          </section>

          <div class="seo-save-bar">
            <div id="seo-msg">${feedbackHtml}</div>
            <button type="submit" class="btn btn-primary btn-lg" id="seo-save-btn">Simpan Pengaturan SEO & Google Tag</button>
          </div>
        </form>

        <section class="panel">
          <h3>✅ Daftar Syarat SEO agar Website Tampil di Google (${audit.checklist.length} Item)</h3>
          <p class="muted-small" style="margin:0 0 14px">
            Checklist ini mengecek langsung konfigurasi server, meta tag, sitemap, robots.txt, serta kelengkapan data seluruh ${audit.totalVisibleGames} gim aktif.
          </p>
          ${issuesBlock}
          <div class="seo-checklist">${checklistHtml}</div>
        </section>

        <section class="panel">
          <h3>🚀 Panduan Cepat Daftar ke Google Search Console & Google Analytics</h3>
          <div class="seo-guide-grid">
            <div class="seo-guide-step">
              <span class="guide-num">1</span>
              <strong>Buat Properti GA4 (Google Tag)</strong>
              <p>Buka <code>analytics.google.com</code> → buat Web Data Stream untuk <code>${esc(settings.siteUrl)}</code> → salin <strong>Measurement ID (G-...)</strong> lalu tempel di formulir di atas.</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">2</span>
              <strong>Verifikasi Search Console</strong>
              <p>Buka <code>search.google.com/search-console</code> → pilih metode <strong>HTML Tag</strong> → salin nilai <code>content="..."</code> ke kolom <em>Kode Verifikasi</em>, simpan, lalu klik <strong>Verify</strong>.</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">3</span>
              <strong>Kirim Sitemap Dinamis</strong>
              <p>Di menu <strong>Sitemaps</strong> Search Console, masukkan <code>sitemap.xml</code> (alamat lengkap: <code>${esc(settings.siteUrl)}/sitemap.xml</code>) agar seluruh ${audit.totalVisibleGames} halaman gim cepat diindeks.</p>
            </div>
            <div class="seo-guide-step">
              <span class="guide-num">4</span>
              <strong>Pantau Event & Performa</strong>
              <p>Setelah Google Tag aktif, event <code>page_view</code> dan <code>play_game</code> (beserta <em>slug</em> & kategori gim) otomatis dikirim ke GA4 setiap pemain membuka gim.</p>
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
      saveBtn.textContent = 'Menyimpan...';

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
      saveBtn.textContent = 'Simpan Pengaturan SEO & Google Tag';

      if (!res.ok || !res.settings || !res.audit) {
        msgEl.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal menyimpan pengaturan SEO.')}</div>`;
        return;
      }

      settings = res.settings;
      audit = res.audit;
      draw(`<div class="alert alert-ok">Pengaturan SEO & Google Tag tersimpan! Perubahan langsung aktif di HTML server, /robots.txt, dan /sitemap.xml.</div>`);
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
          <h2>403 — Akses Khusus Admin</h2>
          <p>Halaman SEO & Google Tag Analytics hanya dapat diakses oleh akun Admin.</p>
          <div class="hero-actions" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="seo-back-home">← Kembali ke Daftar Gim</button>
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
          <h1>🔍 SEO & Google Tag Analytics</h1>
          <p>Checklist syarat indeksasi Google, sitemap & robots.txt dinamis, serta konfigurasi Google Tag (GA4 / GTM) langsung dari panel.</p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn btn-outline" id="seo-to-admin">← Dashboard Admin</button>
          <button type="button" class="btn btn-outline" id="seo-to-site">Lihat Portal</button>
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
