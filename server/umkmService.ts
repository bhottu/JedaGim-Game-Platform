import { randomBytes } from 'node:crypto';
import { db } from './db.js';

export const ROTATION_INTERVAL_MS = 300_000; // 5 menit
const ACTIVE_SLOTS = 4;

export interface ServerUmkmAd {
  id: string;
  name: string;
  headline: string;
  tagline: string;
  category: string;
  primaryColor: string;
  accentColor: string;
  linkUrl: string;
  imageData: string | null;
  impressions: number;
}

function mapRow(row: Record<string, unknown>): ServerUmkmAd {
  return {
    id: String(row.id),
    name: String(row.name),
    headline: String(row.headline),
    tagline: String(row.tagline ?? ''),
    category: String(row.category ?? 'UMKM'),
    primaryColor: String(row.primary_color ?? '#1d4ed8'),
    accentColor: String(row.accent_color ?? '#38bdf8'),
    linkUrl: String(row.link_url ?? ''),
    imageData: row.image_data ? String(row.image_data) : null,
    impressions: Number(row.impressions ?? 0),
  };
}

export function getActiveRotation() {
  const metaRows = db
    .prepare(
      `SELECT id, name
       FROM umkm_ads
       WHERE status = 'aktif'
       ORDER BY created_at ASC, id ASC`,
    )
    .all();

  const total = metaRows.length;
  const now = Date.now();
  const slot = Math.floor(now / ROTATION_INTERVAL_MS);
  const sisaMs = ROTATION_INTERVAL_MS - (now % ROTATION_INTERVAL_MS);

  if (total === 0) {
    return {
      ok: true,
      ikut: 0,
      intervalMs: ROTATION_INTERVAL_MS,
      sisaMs,
      aktif: [] as ServerUmkmAd[],
      berikut: [] as Array<{ id: string; name: string }>,
    };
  }

  const count = Math.min(ACTIVE_SLOTS, total);
  const startIdx = (slot * count) % total;
  const activeIds: string[] = [];
  for (let i = 0; i < count; i++) {
    activeIds.push(String(metaRows[(startIdx + i) % total].id));
  }

  const placeholders = activeIds.map(() => '?').join(', ');
  const activeRows = db
    .prepare(
      `SELECT id, name, headline, tagline, category, primary_color, accent_color, link_url, image_data, impressions
       FROM umkm_ads
       WHERE id IN (${placeholders})`,
    )
    .all(...activeIds);

  const byId = new Map<string, ServerUmkmAd>();
  for (const r of activeRows) {
    const mapped = mapRow(r);
    byId.set(mapped.id, mapped);
  }
  const aktif: ServerUmkmAd[] = [];
  for (const id of activeIds) {
    const item = byId.get(id);
    if (item) aktif.push(item);
  }

  const nextStart = ((slot + 1) * count) % total;
  const berikut: Array<{ id: string; name: string }> = [];
  for (let i = 0; i < Math.min(4, total); i++) {
    const nextMeta = metaRows[(nextStart + i) % total];
    berikut.push({ id: String(nextMeta.id), name: String(nextMeta.name) });
  }

  return {
    ok: true,
    ikut: total,
    intervalMs: ROTATION_INTERVAL_MS,
    sisaMs,
    aktif,
    berikut,
  };
}

export function countUmkmAds(): number {
  const row = db.prepare(`SELECT COUNT(*) AS cnt FROM umkm_ads WHERE status = 'aktif'`).get();
  return Number(row?.cnt ?? 0);
}

export function recordImpressions(ids: string[]): number {
  const stmt = db.prepare(`UPDATE umkm_ads SET impressions = impressions + 1 WHERE id = ?`);
  let updated = 0;
  for (const id of ids.slice(0, 30)) {
    if (typeof id === 'string' && id.trim().length > 0 && id.length <= 64) {
      const res = stmt.run(id.trim());
      updated += Number(res.changes ?? 0);
    }
  }
  return updated;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

function normalizeLinkUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('@') && trimmed.length >= 2 && trimmed.length <= 35) {
    const handle = trimmed.slice(1).replace(/[^a-zA-Z0-9._]/g, '');
    return handle ? `https://instagram.com/${handle}` : '';
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }
  return '';
}

export interface RegisterUmkmInput {
  name?: unknown;
  headline?: unknown;
  tagline?: unknown;
  category?: unknown;
  primaryColor?: unknown;
  accentColor?: unknown;
  linkUrl?: unknown;
  imageData?: unknown;
}

export function registerUmkm(input: RegisterUmkmInput) {
  const name = String(input.name ?? '').trim();
  const headline = String(input.headline ?? '').trim();
  const tagline = String(input.tagline ?? '').trim().slice(0, 50);
  const category = String(input.category ?? 'UMKM Lokal').trim().slice(0, 24) || 'UMKM Lokal';
  const primaryColor = String(input.primaryColor ?? '#1d4ed8').trim();
  const accentColor = String(input.accentColor ?? '#38bdf8').trim();
  const rawLink = typeof input.linkUrl === 'string' ? input.linkUrl : '';
  const linkUrl = normalizeLinkUrl(rawLink);
  const rawImage = typeof input.imageData === 'string' ? input.imageData.trim() : '';

  if (name.length < 2 || name.length > 32) {
    return { ok: false as const, error: 'Nama usaha harus 2–32 karakter.' };
  }
  if (headline.length < 2 || headline.length > 42) {
    return { ok: false as const, error: 'Slogan banner harus 2–42 karakter.' };
  }
  const wordCount = headline.split(/\s+/).filter(Boolean).length;
  if (wordCount > 5) {
    return {
      ok: false as const,
      error: 'Slogan maksimal 5 kata agar mudah terbaca saat melesat di orbit.',
    };
  }
  if (!HEX_COLOR_RE.test(primaryColor) || !HEX_COLOR_RE.test(accentColor)) {
    return { ok: false as const, error: 'Format warna hex tidak valid.' };
  }

  let imageData: string | null = null;
  if (rawImage.length > 0) {
    if (rawImage.length > 420_000 || !DATA_IMAGE_RE.test(rawImage)) {
      return {
        ok: false as const,
        error: 'Logo harus berupa PNG/JPG/WebP maksimal ~300 KB.',
      };
    }
    imageData = rawImage;
  }

  const pendingCount = Number(
    db.prepare(`SELECT COUNT(*) AS cnt FROM umkm_ads WHERE status = 'nonaktif'`).get()?.cnt ?? 0,
  );
  if (pendingCount >= 200) {
    return {
      ok: false as const,
      error: 'Antrean moderasi UMKM sedang penuh. Silakan coba beberapa saat lagi.',
    };
  }

  const id = `umkm-${randomBytes(6).toString('hex')}`;
  const createdAt = Date.now();

  // Require Admin moderation before public UMKM submissions go live
  db.prepare(
    `INSERT INTO umkm_ads (
      id, name, headline, tagline, category, primary_color, accent_color, link_url, image_data, impressions, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'nonaktif', ?)`,
  ).run(id, name, headline, tagline, category, primaryColor, accentColor, linkUrl, imageData, createdAt);

  return {
    ok: true as const,
    pendingModeration: true,
    ad: {
      id,
      name,
      headline,
      tagline,
      category,
      primaryColor,
      accentColor,
      linkUrl,
      imageData,
      impressions: 0,
    } satisfies ServerUmkmAd,
  };
}

export interface AdminUmkmRecord extends ServerUmkmAd {
  status: 'aktif' | 'nonaktif';
  createdAt: number;
}

export function listAllUmkmAdmin(): AdminUmkmRecord[] {
  const rows = db
    .prepare(
      `SELECT id, name, headline, tagline, category, primary_color, accent_color, link_url, NULL AS image_data, impressions, status, created_at
       FROM umkm_ads
       ORDER BY created_at DESC
       LIMIT 200`,
    )
    .all();
  return rows.map((row) => ({
    ...mapRow(row),
    status: row.status === 'nonaktif' ? 'nonaktif' : 'aktif',
    createdAt: Number(row.created_at ?? 0),
  }));
}

export function updateUmkmStatus(id: string, status: unknown) {
  const normalized = status === 'nonaktif' ? 'nonaktif' : 'aktif';
  const res = db.prepare(`UPDATE umkm_ads SET status = ? WHERE id = ?`).run(normalized, id);
  if (Number(res.changes ?? 0) === 0) {
    return { ok: false as const, error: 'UMKM tidak ditemukan.' };
  }
  return { ok: true as const, status: normalized };
}

export function deleteUmkm(id: string) {
  const res = db.prepare(`DELETE FROM umkm_ads WHERE id = ?`).run(id);
  if (Number(res.changes ?? 0) === 0) {
    return { ok: false as const, error: 'UMKM tidak ditemukan.' };
  }
  return { ok: true as const };
}
