import { db } from './db.js';

export interface AdsSettings {
  monetagEnabled: boolean;
  monetagVerificationMeta: string;
  monetagBannerScript: string;
  monetagSwJs: string;
  topBannerEnabled: boolean;
  topBannerHtml: string;
  topBannerImageUrl: string;
  topBannerLinkUrl: string;
  topBannerTitle: string;
  topBannerCta: string;
  showOnPlayPage: boolean;
}

export interface PublicAdsConfig {
  monetagEnabled: boolean;
  hasMonetagScript: boolean;
  topBannerEnabled: boolean;
  topBannerHtml: string;
  topBannerImageUrl: string;
  topBannerLinkUrl: string;
  topBannerTitle: string;
  topBannerCta: string;
  showOnPlayPage: boolean;
}

const SETTINGS_KEY = 'ads_settings';
const VERIFY_TOKEN_RE = /^[A-Za-z0-9._-]{8,128}$/;

// Pre-populated with the games.cultiv.id Monetag Site ID 3641973 verification hash
const DEFAULT_ADS_SETTINGS: AdsSettings = {
  monetagEnabled: true,
  monetagVerificationMeta: '333ef7349de6bd93acdd6148ca19f8f8',
  monetagBannerScript: '',
  monetagSwJs: '',
  topBannerEnabled: true,
  topBannerHtml: '',
  topBannerImageUrl: '',
  topBannerLinkUrl: '',
  topBannerTitle: '',
  topBannerCta: '',
  showOnPlayPage: false,
};

function extractMonetagMetaContent(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  return trimmed;
}

function validateOptionalUrl(raw: unknown, label: string): { ok: true; url: string } | { ok: false; error: string } {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: true, url: '' };
  if (s.length > 800) {
    return { ok: false, error: `${label} terlalu panjang (maks. 800 karakter).` };
  }
  if (s.startsWith('/') && !s.startsWith('//')) {
    return { ok: true, url: s };
  }
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return { ok: true, url: u.toString() };
    }
    return { ok: false, error: `${label} harus menggunakan protokol https:// atau http://.` };
  } catch {
    return { ok: false, error: `Format ${label} tidak valid.` };
  }
}

export function getAdsSettings(): AdsSettings {
  try {
    const row = db.prepare(`SELECT value FROM site_settings WHERE key = ?`).get(SETTINGS_KEY);
    if (!row || typeof row.value !== 'string') {
      return { ...DEFAULT_ADS_SETTINGS };
    }
    const parsed = JSON.parse(row.value) as Partial<AdsSettings>;
    return {
      monetagEnabled:
        typeof parsed.monetagEnabled === 'boolean'
          ? parsed.monetagEnabled
          : DEFAULT_ADS_SETTINGS.monetagEnabled,
      monetagVerificationMeta:
        typeof parsed.monetagVerificationMeta === 'string'
          ? parsed.monetagVerificationMeta.trim()
          : DEFAULT_ADS_SETTINGS.monetagVerificationMeta,
      monetagBannerScript:
        typeof parsed.monetagBannerScript === 'string'
          ? parsed.monetagBannerScript.trim()
          : DEFAULT_ADS_SETTINGS.monetagBannerScript,
      monetagSwJs:
        typeof parsed.monetagSwJs === 'string'
          ? parsed.monetagSwJs.trim()
          : DEFAULT_ADS_SETTINGS.monetagSwJs,
      topBannerEnabled:
        typeof parsed.topBannerEnabled === 'boolean'
          ? parsed.topBannerEnabled
          : DEFAULT_ADS_SETTINGS.topBannerEnabled,
      topBannerHtml:
        typeof parsed.topBannerHtml === 'string'
          ? parsed.topBannerHtml.trim()
          : DEFAULT_ADS_SETTINGS.topBannerHtml,
      topBannerImageUrl:
        typeof parsed.topBannerImageUrl === 'string'
          ? parsed.topBannerImageUrl.trim()
          : DEFAULT_ADS_SETTINGS.topBannerImageUrl,
      topBannerLinkUrl:
        typeof parsed.topBannerLinkUrl === 'string'
          ? parsed.topBannerLinkUrl.trim()
          : DEFAULT_ADS_SETTINGS.topBannerLinkUrl,
      topBannerTitle:
        typeof parsed.topBannerTitle === 'string'
          ? parsed.topBannerTitle.trim()
          : DEFAULT_ADS_SETTINGS.topBannerTitle,
      topBannerCta:
        typeof parsed.topBannerCta === 'string'
          ? parsed.topBannerCta.trim()
          : DEFAULT_ADS_SETTINGS.topBannerCta,
      showOnPlayPage:
        typeof parsed.showOnPlayPage === 'boolean'
          ? parsed.showOnPlayPage
          : DEFAULT_ADS_SETTINGS.showOnPlayPage,
    };
  } catch {
    return { ...DEFAULT_ADS_SETTINGS };
  }
}

export function getPublicAdsConfig(): PublicAdsConfig {
  const s = getAdsSettings();
  return {
    monetagEnabled: s.monetagEnabled,
    hasMonetagScript: Boolean(s.monetagBannerScript),
    topBannerEnabled: s.topBannerEnabled,
    topBannerHtml: s.topBannerEnabled ? s.topBannerHtml : '',
    topBannerImageUrl: s.topBannerEnabled ? s.topBannerImageUrl : '',
    topBannerLinkUrl: s.topBannerEnabled ? s.topBannerLinkUrl : '',
    topBannerTitle: s.topBannerEnabled ? s.topBannerTitle : '',
    topBannerCta: s.topBannerEnabled ? s.topBannerCta : '',
    showOnPlayPage: s.showOnPlayPage,
  };
}

export function updateAdsSettings(input: Record<string, unknown>) {
  const current = getAdsSettings();

  const monetagEnabled =
    input.monetagEnabled !== undefined ? Boolean(input.monetagEnabled) : current.monetagEnabled;

  let monetagVerificationMeta = current.monetagVerificationMeta;
  if (input.monetagVerificationMeta !== undefined) {
    const cleaned = extractMonetagMetaContent(String(input.monetagVerificationMeta ?? ''));
    if (cleaned && !VERIFY_TOKEN_RE.test(cleaned)) {
      return {
        ok: false as const,
        error:
          'Kode verifikasi Monetag tidak valid. Masukkan isi content="..." (huruf/angka 8–128 karakter) atau tempel tag <meta name="monetag" content="..."> utuh.',
      };
    }
    monetagVerificationMeta = cleaned;
  }

  let monetagBannerScript = current.monetagBannerScript;
  if (input.monetagBannerScript !== undefined) {
    const raw = String(input.monetagBannerScript ?? '').trim();
    if (raw.length > 16_000) {
      return { ok: false as const, error: 'Skrip Monetag terlalu panjang (maks. 16.000 karakter).' };
    }
    if (raw && !/<script\b/i.test(raw)) {
      return {
        ok: false as const,
        error: 'Skrip Monetag harus berupa tag <script>...</script> yang disalin dari dashboard Monetag.',
      };
    }
    monetagBannerScript = raw;
  }

  let monetagSwJs = current.monetagSwJs;
  if (input.monetagSwJs !== undefined) {
    const raw = String(input.monetagSwJs ?? '').trim();
    if (raw.length > 32_000) {
      return { ok: false as const, error: 'Isi file sw.js terlalu panjang (maks. 32.000 karakter).' };
    }
    monetagSwJs = raw;
  }

  const topBannerEnabled =
    input.topBannerEnabled !== undefined ? Boolean(input.topBannerEnabled) : current.topBannerEnabled;

  let topBannerHtml = current.topBannerHtml;
  if (input.topBannerHtml !== undefined) {
    const raw = String(input.topBannerHtml ?? '').trim();
    if (raw.length > 20_000) {
      return { ok: false as const, error: 'Kode HTML banner terlalu panjang (maks. 20.000 karakter).' };
    }
    topBannerHtml = raw;
  }

  let topBannerImageUrl = current.topBannerImageUrl;
  if (input.topBannerImageUrl !== undefined) {
    const check = validateOptionalUrl(input.topBannerImageUrl, 'URL Gambar Banner');
    if (!check.ok) return check;
    topBannerImageUrl = check.url;
  }

  let topBannerLinkUrl = current.topBannerLinkUrl;
  if (input.topBannerLinkUrl !== undefined) {
    const check = validateOptionalUrl(input.topBannerLinkUrl, 'URL Tujuan Banner');
    if (!check.ok) return check;
    topBannerLinkUrl = check.url;
  }

  const topBannerTitle =
    input.topBannerTitle !== undefined
      ? String(input.topBannerTitle ?? '').trim().slice(0, 90)
      : current.topBannerTitle;

  const topBannerCta =
    input.topBannerCta !== undefined
      ? String(input.topBannerCta ?? '').trim().slice(0, 32)
      : current.topBannerCta;

  const showOnPlayPage =
    input.showOnPlayPage !== undefined ? Boolean(input.showOnPlayPage) : current.showOnPlayPage;

  const next: AdsSettings = {
    monetagEnabled,
    monetagVerificationMeta,
    monetagBannerScript,
    monetagSwJs,
    topBannerEnabled,
    topBannerHtml,
    topBannerImageUrl,
    topBannerLinkUrl,
    topBannerTitle,
    topBannerCta,
    showOnPlayPage,
  };

  db.prepare(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(SETTINGS_KEY, JSON.stringify(next), Date.now());

  return { ok: true as const, settings: next };
}
