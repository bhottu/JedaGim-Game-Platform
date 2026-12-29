import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { db } from './db.js';
import { getAdsSettings } from './adsService.js';
import { getGameBySlug } from './gameService.js';
import { safeDecodeURIComponent } from './security.js';

export interface SeoSettings {
  siteUrl: string;
  siteTitle: string;
  siteDescription: string;
  siteKeywords: string;
  ogImageUrl: string;
  googleAnalyticsId: string;
  googleTagManagerId: string;
  googleSiteVerification: string;
  robotsAllowIndex: boolean;
}

export type SeoChecklistStatus = 'pass' | 'warn' | 'fail';

export interface SeoChecklistItem {
  id: string;
  category: 'Teknis' | 'Konten' | 'Analitik' | 'Indeksasi';
  title: string;
  status: SeoChecklistStatus;
  summary: string;
  actionHint: string;
}

export interface SeoGameIssue {
  slug: string;
  title: string;
  issue: string;
}

export interface SeoAuditReport {
  score: number;
  passCount: number;
  warnCount: number;
  failCount: number;
  totalVisibleGames: number;
  gamesMissingDesc: SeoGameIssue[];
  gamesMissingThumb: SeoGameIssue[];
  checklist: SeoChecklistItem[];
}

const DEFAULT_SETTINGS: SeoSettings = {
  siteUrl: process.env.SITE_URL?.trim().replace(/\/+$/, '') || 'https://your-domain.com',
  siteTitle: 'JedaGim — Main 100+ Gim Web 3D & Arcade Gratis di Browser',
  siteDescription:
    'Mainkan 100+ gim web 3D, arcade, balapan, strategi, petualangan, dan kasual gratis langsung dari browser HP & desktop tanpa unduhan di JedaGim.',
  siteKeywords:
    'gim web gratis, game browser 3d, game online gratis, arcade browser, jedagim, main game tanpa download',
  ogImageUrl: 'https://freewebgames.io/data/image/game/minecraft.jpg',
  googleAnalyticsId: '',
  googleTagManagerId: '',
  googleSiteVerification: '',
  robotsAllowIndex: true,
};

const GA_ID_RE = /^(G-[A-Z0-9]{4,20}|AW-[0-9]{6,15}|GT-[A-Z0-9]{4,20})$/i;
const GTM_ID_RE = /^GTM-[A-Z0-9]{4,16}$/i;
const GSC_RE = /^[A-Za-z0-9._-]{8,128}$/;

const SETTINGS_KEY = 'seo_settings';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLd(obj: Record<string, unknown>): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function normalizeSiteUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const s = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!s) return { ok: false, error: 'URL Domain Kanonikal wajib diisi.' };
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return { ok: false, error: 'URL Domain harus memakai protokol https:// atau http://.' };
    }
    return { ok: true, url: `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '')}` };
  } catch {
    return { ok: false, error: 'Format URL Domain Kanonikal tidak valid (contoh: https://your-domain.com).' };
  }
}

export function getSeoSettings(): SeoSettings {
  try {
    const row = db.prepare(`SELECT value FROM site_settings WHERE key = ?`).get(SETTINGS_KEY);
    if (!row || typeof row.value !== 'string') {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(row.value) as Partial<SeoSettings>;
    return {
      siteUrl: typeof parsed.siteUrl === 'string' && parsed.siteUrl.trim() ? parsed.siteUrl.trim() : DEFAULT_SETTINGS.siteUrl,
      siteTitle: typeof parsed.siteTitle === 'string' && parsed.siteTitle.trim() ? parsed.siteTitle.trim() : DEFAULT_SETTINGS.siteTitle,
      siteDescription:
        typeof parsed.siteDescription === 'string' && parsed.siteDescription.trim()
          ? parsed.siteDescription.trim()
          : DEFAULT_SETTINGS.siteDescription,
      siteKeywords:
        typeof parsed.siteKeywords === 'string' ? parsed.siteKeywords.trim() : DEFAULT_SETTINGS.siteKeywords,
      ogImageUrl:
        typeof parsed.ogImageUrl === 'string' ? parsed.ogImageUrl.trim() : DEFAULT_SETTINGS.ogImageUrl,
      googleAnalyticsId:
        typeof parsed.googleAnalyticsId === 'string' && GA_ID_RE.test(parsed.googleAnalyticsId.trim())
          ? parsed.googleAnalyticsId.trim().toUpperCase()
          : '',
      googleTagManagerId:
        typeof parsed.googleTagManagerId === 'string' && GTM_ID_RE.test(parsed.googleTagManagerId.trim())
          ? parsed.googleTagManagerId.trim().toUpperCase()
          : '',
      googleSiteVerification:
        typeof parsed.googleSiteVerification === 'string' && GSC_RE.test(parsed.googleSiteVerification.trim())
          ? parsed.googleSiteVerification.trim()
          : '',
      robotsAllowIndex: parsed.robotsAllowIndex !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSeoSettings(input: Partial<Record<keyof SeoSettings, unknown>>) {
  const current = getSeoSettings();

  let siteUrl = current.siteUrl;
  if (input.siteUrl !== undefined) {
    const check = normalizeSiteUrl(input.siteUrl);
    if (!check.ok) return check;
    siteUrl = check.url;
  }

  const siteTitle =
    input.siteTitle !== undefined ? String(input.siteTitle).trim().slice(0, 120) : current.siteTitle;
  if (siteTitle.length < 10) {
    return { ok: false as const, error: 'Meta Title minimal 10 karakter.' };
  }

  const siteDescription =
    input.siteDescription !== undefined
      ? String(input.siteDescription).trim().slice(0, 320)
      : current.siteDescription;
  if (siteDescription.length < 20) {
    return { ok: false as const, error: 'Meta Description minimal 20 karakter.' };
  }

  const siteKeywords =
    input.siteKeywords !== undefined ? String(input.siteKeywords).trim().slice(0, 300) : current.siteKeywords;

  let ogImageUrl = current.ogImageUrl;
  if (input.ogImageUrl !== undefined) {
    const rawOg = String(input.ogImageUrl).trim();
    if (!rawOg) {
      ogImageUrl = '';
    } else if (rawOg.startsWith('/') && !rawOg.startsWith('//')) {
      ogImageUrl = rawOg;
    } else {
      try {
        const parsed = new URL(rawOg);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return { ok: false as const, error: 'URL OG Image harus memakai https://, http://, atau path lokal /...' };
        }
        ogImageUrl = parsed.toString();
      } catch {
        return { ok: false as const, error: 'Format URL OG Image tidak valid.' };
      }
    }
  }

  let googleAnalyticsId = current.googleAnalyticsId;
  if (input.googleAnalyticsId !== undefined) {
    const rawGa = String(input.googleAnalyticsId).trim().toUpperCase();
    if (rawGa && !GA_ID_RE.test(rawGa)) {
      return {
        ok: false as const,
        error: 'Format Google Tag / GA4 ID tidak valid (contoh: G-XXXXXXXXXX, GT-XXXXXXX, atau AW-XXXXXXXXX).',
      };
    }
    googleAnalyticsId = rawGa;
  }

  let googleTagManagerId = current.googleTagManagerId;
  if (input.googleTagManagerId !== undefined) {
    const rawGtm = String(input.googleTagManagerId).trim().toUpperCase();
    if (rawGtm && !GTM_ID_RE.test(rawGtm)) {
      return {
        ok: false as const,
        error: 'Format Google Tag Manager ID tidak valid (contoh: GTM-XXXXXXX).',
      };
    }
    googleTagManagerId = rawGtm;
  }

  let googleSiteVerification = current.googleSiteVerification;
  if (input.googleSiteVerification !== undefined) {
    const rawGsc = String(input.googleSiteVerification).trim();
    if (rawGsc && !GSC_RE.test(rawGsc)) {
      return {
        ok: false as const,
        error: 'Kode verifikasi Google Search Console hanya boleh berisi huruf, angka, titik, underscore, atau strip (8–128 karakter).',
      };
    }
    googleSiteVerification = rawGsc;
  }

  const robotsAllowIndex =
    input.robotsAllowIndex !== undefined ? Boolean(input.robotsAllowIndex) : current.robotsAllowIndex;

  const next: SeoSettings = {
    siteUrl,
    siteTitle,
    siteDescription,
    siteKeywords,
    ogImageUrl,
    googleAnalyticsId,
    googleTagManagerId,
    googleSiteVerification,
    robotsAllowIndex,
  };

  db.prepare(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(SETTINGS_KEY, JSON.stringify(next), Date.now());

  invalidateSitemapCache();
  return { ok: true as const, settings: next };
}

export function computeSeoAudit(): SeoAuditReport {
  const settings = getSeoSettings();

  const rows = db
    .prepare(
      `SELECT slug, title, description, thumbnail_url, source_type
       FROM games
       WHERE is_visible = 1
       ORDER BY sort_order ASC, title ASC`,
    )
    .all();

  const gamesMissingDesc: SeoGameIssue[] = [];
  const gamesMissingThumb: SeoGameIssue[] = [];

  for (const r of rows) {
    const slug = String(r.slug);
    const title = String(r.title);
    const desc = String(r.description ?? '').trim();
    const thumb = String(r.thumbnail_url ?? '').trim();
    const sourceType = String(r.source_type ?? 'embed');

    if (desc.length < 40) {
      gamesMissingDesc.push({
        slug,
        title,
        issue: desc.length === 0 ? 'Deskripsi kosong' : `Deskripsi terlalu singkat (${desc.length} karakter)`,
      });
    }
    if (sourceType === 'embed' && !thumb) {
      gamesMissingThumb.push({ slug, title, issue: 'Thumbnail kosong' });
    }
  }

  const isHttpsDomain =
    settings.siteUrl.startsWith('https://') &&
    !/^https:\/\/(localhost|127\.0\.0\.1)/i.test(settings.siteUrl);

  const titleLen = settings.siteTitle.length;
  const descLen = settings.siteDescription.length;
  const hasAnalytics = Boolean(settings.googleAnalyticsId || settings.googleTagManagerId);
  const hasGsc = Boolean(settings.googleSiteVerification);

  const checklist: SeoChecklistItem[] = [
    {
      id: 'https-canonical',
      category: 'Teknis',
      title: 'Domain Kanonikal HTTPS Aktif',
      status: isHttpsDomain ? 'pass' : 'fail',
      summary: isHttpsDomain
        ? `Canonical diatur ke ${settings.siteUrl} (HTTPS aman).`
        : `Domain saat ini (${settings.siteUrl}) belum memakai HTTPS publik.`,
      actionHint: 'Pastikan URL Domain Kanonikal memakai https://your-domain.com tanpa slash di akhir.',
    },
    {
      id: 'meta-title',
      category: 'Konten',
      title: 'Panjang Meta Title Ideal (30–65 karakter)',
      status: titleLen >= 30 && titleLen <= 65 ? 'pass' : 'warn',
      summary: `Saat ini ${titleLen} karakter: "${settings.siteTitle}".`,
      actionHint: 'Gunakan 30–65 karakter agar judul tidak terpotong di hasil pencarian Google.',
    },
    {
      id: 'meta-description',
      category: 'Konten',
      title: 'Panjang Meta Description Ideal (110–160 karakter)',
      status: descLen >= 110 && descLen <= 160 ? 'pass' : 'warn',
      summary: `Saat ini ${descLen} karakter.`,
      actionHint: 'Tulis ringkasan 110–160 karakter berisi kata kunci gim web gratis tanpa unduhan.',
    },
    {
      id: 'sitemap-xml',
      category: 'Teknis',
      title: 'Sitemap XML Dinamis (/sitemap.xml)',
      status: rows.length > 0 ? 'pass' : 'warn',
      summary: `Endpoint /sitemap.xml otomatis memuat beranda + ${rows.length} URL halaman gim (/play/:slug).`,
      actionHint: 'Kirim URL sitemap.xml ke Google Search Console setelah domain diverifikasi.',
    },
    {
      id: 'robots-txt',
      category: 'Indeksasi',
      title: 'File robots.txt & Izin Indeks Google',
      status: settings.robotsAllowIndex ? 'pass' : 'fail',
      summary: settings.robotsAllowIndex
        ? 'Google diizinkan mengindeks halaman publik & diarahkan ke /sitemap.xml.'
        : 'Indeksasi sedang DIMATIKAN (Disallow: /). Google tidak akan menampilkan situs ini.',
      actionHint: 'Aktifkan centang izin indeksasi mesin pencari saat situs siap dipublikasikan.',
    },
    {
      id: 'open-graph',
      category: 'Konten',
      title: 'Open Graph & Twitter Card Otomatis',
      status: settings.ogImageUrl ? 'pass' : 'warn',
      summary: settings.ogImageUrl
        ? 'Tag og:title, og:description, og:image, dan Twitter Card otomatis diinjeksi server.'
        : 'OG Image default belum diisi (tautan beranda tidak punya thumbnail pratinjau).',
      actionHint: 'Isi Default OG Image URL dengan gambar 1200×630px atau cover gim terbaik.',
    },
    {
      id: 'json-ld',
      category: 'Teknis',
      title: 'Structured Data Schema JSON-LD',
      status: 'pass',
      summary: 'Schema WebSite (beranda) dan VideoGame (setiap halaman /play/:slug) sudah otomatis disuntikkan.',
      actionHint: 'Uji hasilnya di Google Rich Results Test setelah domain online.',
    },
    {
      id: 'private-noindex',
      category: 'Indeksasi',
      title: 'Proteksi noindex untuk Halaman Privat',
      status: 'pass',
      summary: 'Halaman /admin, /admin/seo, /login, /register, dan /profil otomatis diberi meta noindex, nofollow.',
      actionHint: 'Menjaga halaman sensitif tidak muncul di hasil pencarian Google.',
    },
    {
      id: 'game-descriptions',
      category: 'Konten',
      title: 'Deskripsi Unik di Semua Gim (≥ 40 karakter)',
      status: gamesMissingDesc.length === 0 ? 'pass' : 'warn',
      summary:
        gamesMissingDesc.length === 0
          ? `Seluruh ${rows.length} gim tampil sudah memiliki deskripsi yang baik untuk SEO.`
          : `${gamesMissingDesc.length} dari ${rows.length} gim belum punya deskripsi lengkap.`,
      actionHint: 'Lengkapi deskripsi gim tersebut melalui tab Manajemen Gim agar mudah diindeks.',
    },
    {
      id: 'game-thumbnails',
      category: 'Konten',
      title: 'Thumbnail Lengkap di Semua Gim Embed',
      status: gamesMissingThumb.length === 0 ? 'pass' : 'warn',
      summary:
        gamesMissingThumb.length === 0
          ? `Seluruh gim embed memiliki thumbnail untuk kartu katalog & og:image.`
          : `${gamesMissingThumb.length} gim embed belum memiliki URL thumbnail.`,
      actionHint: 'Tambahkan URL thumbnail yang valid di tab Manajemen Gim.',
    },
    {
      id: 'gsc-verification',
      category: 'Indeksasi',
      title: 'Verifikasi Google Search Console',
      status: hasGsc ? 'pass' : 'warn',
      summary: hasGsc
        ? 'Kode meta google-site-verification sudah terpasang otomatis di <head>.'
        : 'Belum diisi. Google Search Console wajib untuk memantau indeksasi & mengirim sitemap.',
      actionHint: 'Salin nilai content="..." dari metode verifikasi HTML Tag di Google Search Console.',
    },
    {
      id: 'google-tag',
      category: 'Analitik',
      title: 'Google Tag / GA4 Analytics Terpasang',
      status: hasAnalytics ? 'pass' : 'fail',
      summary: hasAnalytics
        ? `Aktif: ${[settings.googleAnalyticsId, settings.googleTagManagerId].filter(Boolean).join(' + ')} (event page_view & play_game otomatis).`
        : 'Belum ada Measurement ID GA4 (G-...) atau Google Tag Manager (GTM-...).',
      actionHint: 'Buat properti di analytics.google.com, lalu tempel ID G-XXXXXXXXXX pada formulir di atas.',
    },
  ];

  let passCount = 0;
  let warnCount = 0;
  let failCount = 0;
  let earned = 0;
  const maxPoints = checklist.length * 10;

  for (const item of checklist) {
    if (item.status === 'pass') {
      passCount++;
      earned += 10;
    } else if (item.status === 'warn') {
      warnCount++;
      earned += 5;
    } else {
      failCount++;
    }
  }

  return {
    score: Math.round((earned / maxPoints) * 100),
    passCount,
    warnCount,
    failCount,
    totalVisibleGames: rows.length,
    gamesMissingDesc,
    gamesMissingThumb,
    checklist,
  };
}

export function buildRobotsTxt(): string {
  const settings = getSeoSettings();
  if (!settings.robotsAllowIndex) {
    return 'User-agent: *\nDisallow: /\n';
  }
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /profil',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /api/',
    'Disallow: /ws/',
    '',
    `Sitemap: ${settings.siteUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

const SITEMAP_CACHE_TTL_MS = 5 * 60_000;
let cachedSitemapXml = '';
let cachedSitemapAt = 0;

export function invalidateSitemapCache() {
  cachedSitemapXml = '';
  cachedSitemapAt = 0;
}

export function buildSitemapXml(): string {
  const now = Date.now();
  if (cachedSitemapXml && now - cachedSitemapAt < SITEMAP_CACHE_TTL_MS) {
    return cachedSitemapXml;
  }

  const settings = getSeoSettings();
  const rows = db
    .prepare(
      `SELECT slug, updated_at
       FROM games
       WHERE is_visible = 1
       ORDER BY is_featured DESC, sort_order ASC, slug ASC`,
    )
    .all();

  const today = new Date().toISOString().slice(0, 10);
  const urls: string[] = [
    `  <url>\n    <loc>${escapeXml(settings.siteUrl)}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
  ];

  for (const r of rows) {
    const slug = String(r.slug);
    const updatedMs = Number(r.updated_at ?? now);
    const lastmod = Number.isFinite(updatedMs) && updatedMs > 0
      ? new Date(updatedMs).toISOString().slice(0, 10)
      : today;
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${settings.siteUrl}/play/${encodeURIComponent(slug)}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`,
    );
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');

  cachedSitemapXml = xml;
  cachedSitemapAt = now;
  return xml;
}

let cachedHtmlPath = '';
let cachedHtmlMtime = 0;
let cachedHtmlContent = '';

function readBaseIndexHtml(distDir: string): string {
  const indexPath = join(distDir, 'index.html');
  if (!existsSync(indexPath)) {
    return '<!doctype html><html lang="id"><head><meta charset="UTF-8" /><title>JedaGim</title></head><body><div id="app"></div></body></html>';
  }
  const st = statSync(indexPath);
  if (cachedHtmlPath !== indexPath || cachedHtmlMtime !== st.mtimeMs) {
    cachedHtmlPath = indexPath;
    cachedHtmlMtime = st.mtimeMs;
    cachedHtmlContent = readFileSync(indexPath, 'utf-8');
  }
  return cachedHtmlContent;
}

export function renderPortalHtml(
  distDir: string,
  rawPathname: string,
  opts?: { isAdmin?: boolean },
): string {
  const pathname = (rawPathname.split('?')[0] || '/').replace(/\/+$/, '') || '/';
  const settings = getSeoSettings();
  const ads = getAdsSettings();
  let html = readBaseIndexHtml(distDir);

  const isPrivate =
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/profil';

  let title = settings.siteTitle;
  let description = settings.siteDescription;
  let canonical = `${settings.siteUrl}/`;
  let ogImage = settings.ogImageUrl;
  let ogType = 'website';
  let robots = settings.robotsAllowIndex && !isPrivate ? 'index, follow' : 'noindex, nofollow';
  let jsonLd: Record<string, unknown> | null = null;

  if (pathname === '/admin/seo') {
    title = 'SEO & Google Tag Analytics — JedaGim';
    canonical = `${settings.siteUrl}/admin/seo`;
  } else if (pathname === '/admin') {
    title = 'Dashboard Admin — JedaGim';
    canonical = `${settings.siteUrl}/admin`;
  } else if (pathname === '/login') {
    title = 'Masuk — JedaGim';
    canonical = `${settings.siteUrl}/login`;
  } else if (pathname === '/register') {
    title = 'Daftar Akun — JedaGim';
    canonical = `${settings.siteUrl}/register`;
  } else if (pathname === '/profil') {
    title = 'Profil & Pengaturan — JedaGim';
    canonical = `${settings.siteUrl}/profil`;
  } else if (pathname.startsWith('/play/')) {
    const decodedSlug = safeDecodeURIComponent(pathname.slice('/play/'.length));
    const slug = (decodedSlug ?? '').replace(/\/+$/, '');
    const game = slug ? getGameBySlug(slug, false) : null;
    if (game) {
      title = `${game.title} — Main Gratis di JedaGim`;
      description = (game.description || game.subtitle || settings.siteDescription).slice(0, 300);
      canonical = `${settings.siteUrl}/play/${encodeURIComponent(game.slug)}`;
      ogImage = game.thumbnailUrl || settings.ogImageUrl;
      ogType = 'article';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'VideoGame',
        name: game.title,
        description,
        url: canonical,
        image: ogImage || undefined,
        genre: game.categoryName || game.categorySlug,
        gamePlatform: ['Web Browser', 'Desktop', 'Mobile'],
        applicationCategory: 'Game',
        operatingSystem: 'Any',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'IDR',
        },
        publisher: {
          '@type': 'Organization',
          name: 'JedaGim',
          url: settings.siteUrl,
        },
      };
    } else {
      robots = 'noindex, nofollow';
    }
  } else if (pathname === '/') {
    jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'JedaGim',
      url: `${settings.siteUrl}/`,
      description: settings.siteDescription,
      inLanguage: 'id-ID',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${settings.siteUrl}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    };
  }

  // Strip static <title> and default <meta name="description"> to avoid duplicates
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '');
  html = html.replace(/<meta\s+name="description"[\s\S]*?\/>/i, '');

  const headParts: string[] = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    settings.siteKeywords
      ? `<meta name="keywords" content="${escapeHtml(settings.siteKeywords)}" />`
      : '',
    `<meta name="robots" content="${escapeHtml(robots)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:site_name" content="JedaGim" />`,
    `<meta property="og:type" content="${escapeHtml(ogType)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:locale" content="id_ID" />`,
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />` : '',
    settings.googleSiteVerification
      ? `<meta name="google-site-verification" content="${escapeHtml(settings.googleSiteVerification)}" />`
      : '',
    ads.monetagVerificationMeta
      ? `<meta name="monetag" content="${escapeHtml(ads.monetagVerificationMeta)}" />`
      : '',
    jsonLd ? `<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>` : '',
  ];

  // Official Google Tag (GA4 / Google Ads / GT)
  if (settings.googleAnalyticsId && GA_ID_RE.test(settings.googleAnalyticsId)) {
    const id = settings.googleAnalyticsId;
    headParts.push(
      `<!-- Google tag (gtag.js) -->`,
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}',{send_page_view:true});</script>`,
    );
  }

  // Official Google Tag Manager
  if (settings.googleTagManagerId && GTM_ID_RE.test(settings.googleTagManagerId)) {
    const gtm = settings.googleTagManagerId;
    headParts.push(
      `<!-- Google Tag Manager -->`,
      `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');</script>`,
    );
  }

  const injectedHead = headParts.filter(Boolean).join('\n    ');
  html = html.replace('</head>', () => `    ${injectedHead}\n  </head>`);

  if (settings.googleTagManagerId && GTM_ID_RE.test(settings.googleTagManagerId)) {
    const gtm = settings.googleTagManagerId;
    html = html.replace(
      '<body>',
      () =>
        `<body>\n    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${gtm}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`,
    );
  }

  // Inject Monetag non-popup banner script (In-Page Push) ONLY on public pages for non-Admin viewers
  const allowMonetagOnPath =
    !isPrivate &&
    opts?.isAdmin !== true &&
    (pathname === '/' || (pathname.startsWith('/play/') && ads.showOnPlayPage));
  if (ads.monetagEnabled && ads.monetagBannerScript && allowMonetagOnPath) {
    const scriptBlock = ads.monetagBannerScript;
    html = html.replace(
      '</body>',
      () => `    <!-- Monetag Banner Script -->\n    ${scriptBlock}\n  </body>`,
    );
  }

  return html;
}
