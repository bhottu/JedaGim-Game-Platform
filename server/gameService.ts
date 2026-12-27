import { randomBytes } from 'node:crypto';
import { db } from './db.js';

export type GameSourceType = 'internal' | 'embed';

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sortOrder: number;
  gameCount: number;
}

export interface GameRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  categorySlug: string;
  categoryName?: string;
  categoryIcon?: string;
  sourceType: GameSourceType;
  gameUrl: string;
  thumbnailUrl: string;
  accentColor: string;
  badge: string;
  isVisible: boolean;
  isFeatured: boolean;
  playCount: number;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const ALLOWED_INTERNAL_GAME_PATHS = new Set(['/game-orbit.html']);

function escapeLike(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function validateSafeGameUrl(
  raw: unknown,
  sourceType: GameSourceType = 'embed',
): { ok: true; url: string } | { ok: false; error: string } {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, error: 'URL gim wajib diisi.' };
  if (s.length > 500) return { ok: false, error: 'URL gim terlalu panjang.' };
  if (sourceType === 'internal') {
    if (ALLOWED_INTERNAL_GAME_PATHS.has(s)) {
      return { ok: true, url: s };
    }
    return {
      ok: false,
      error: 'Path gim internal tidak diizinkan (hanya /game-orbit.html).',
    };
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:') {
      return { ok: true, url: parsed.toString() };
    }
    return { ok: false, error: 'URL gim embed wajib memakai protokol https://.' };
  } catch {
    return { ok: false, error: 'Format URL gim tidak valid (contoh: https://contoh.com/game).' };
  }
}

export function validateThumbnailUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: true, url: '' };
  if (s.startsWith('/') && !s.startsWith('//')) return { ok: true, url: s };
  if (s.startsWith('data:image/')) {
    if (s.length > 620_000 || !DATA_IMAGE_RE.test(s)) {
      return { ok: false, error: 'Thumbnail data URL harus PNG/JPG/WebP maksimal ~450 KB.' };
    }
    return { ok: true, url: s };
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:') {
      return { ok: true, url: parsed.toString() };
    }
    return { ok: false, error: 'URL thumbnail wajib memakai protokol https://.' };
  } catch {
    return { ok: false, error: 'URL thumbnail tidak valid.' };
  }
}

function mapGame(row: Record<string, unknown>): GameRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subtitle: String(row.subtitle ?? ''),
    description: String(row.description ?? ''),
    categorySlug: String(row.category_slug),
    categoryName: row.category_name ? String(row.category_name) : undefined,
    categoryIcon: row.category_icon ? String(row.category_icon) : undefined,
    sourceType: row.source_type === 'internal' ? 'internal' : 'embed',
    gameUrl: String(row.game_url),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    accentColor: String(row.accent_color ?? '#38bdf8'),
    badge: String(row.badge ?? ''),
    isVisible: Number(row.is_visible) === 1,
    isFeatured: Number(row.is_featured) === 1,
    playCount: Number(row.play_count ?? 0),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function listCategories(includeHiddenCounts = false): CategoryRecord[] {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.icon, c.sort_order,
              COUNT(CASE WHEN ${includeHiddenCounts ? '1=1' : 'g.is_visible = 1'} THEN g.id END) AS game_count
       FROM categories c
       LEFT JOIN games g ON g.category_slug = c.slug
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`,
    )
    .all();

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    icon: String(r.icon ?? '🎮'),
    sortOrder: Number(r.sort_order ?? 0),
    gameCount: Number(r.game_count ?? 0),
  }));
}

export function createCategory(input: { name?: unknown; icon?: unknown; sortOrder?: unknown }) {
  const name = String(input.name ?? '').trim().slice(0, 28);
  const icon = String(input.icon ?? '🎮').trim().slice(0, 8) || '🎮';
  const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.round(Number(input.sortOrder)) : 10;

  if (name.length < 2) return { ok: false as const, error: 'Nama kategori minimal 2 karakter.' };
  const slug = slugify(name);
  if (!slug) return { ok: false as const, error: 'Nama kategori tidak valid.' };

  const dup = db.prepare(`SELECT id FROM categories WHERE slug = ? OR lower(name) = lower(?)`).get(slug, name);
  if (dup) return { ok: false as const, error: 'Kategori sudah ada.' };

  const id = `cat-${randomBytes(5).toString('hex')}`;
  db.prepare(
    `INSERT INTO categories (id, name, slug, icon, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, name, slug, icon, sortOrder, Date.now());

  return {
    ok: true as const,
    category: { id, name, slug, icon, sortOrder, gameCount: 0 } satisfies CategoryRecord,
  };
}

export function deleteCategory(id: string) {
  const row = db.prepare(`SELECT id, slug, name FROM categories WHERE id = ?`).get(id);
  if (!row) return { ok: false as const, error: 'Kategori tidak ditemukan.' };
  const used = db.prepare(`SELECT COUNT(*) AS cnt FROM games WHERE category_slug = ?`).get(String(row.slug));
  if (Number(used?.cnt ?? 0) > 0) {
    return {
      ok: false as const,
      error: `Kategori "${String(row.name)}" masih dipakai oleh gim. Pindahkan atau hapus gim terlebih dahulu.`,
    };
  }
  db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
  return { ok: true as const };
}

export interface PaginatedGamesResult {
  games: GameRecord[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export function listPublicGames(opts: {
  category?: string;
  q?: string;
  limit?: number;
  offset?: number;
} = {}): PaginatedGamesResult {
  const clauses = ['g.is_visible = 1'];
  const params: Array<string | number> = [];

  if (opts.category && opts.category !== 'semua') {
    clauses.push('g.category_slug = ?');
    params.push(opts.category.trim());
  }
  if (opts.q && opts.q.trim()) {
    const bounded = opts.q.trim().toLowerCase().slice(0, 80);
    const like = `%${escapeLike(bounded)}%`;
    clauses.push(
      "(lower(g.title) LIKE ? ESCAPE '\\' OR lower(g.subtitle) LIKE ? ESCAPE '\\' OR lower(g.description) LIKE ? ESCAPE '\\')",
    );
    params.push(like, like, like);
  }

  const rawLimit = Number(opts.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(60, Math.round(rawLimit)) : 30;
  const rawOffset = Number(opts.offset);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.round(rawOffset) : 0;

  const whereSql = clauses.join(' AND ');
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM games g WHERE ${whereSql}`)
    .get(...params);
  const total = Number(countRow?.cnt ?? 0);

  const rows = db
    .prepare(
      `SELECT g.*, c.name AS category_name, c.icon AS category_icon
       FROM games g
       LEFT JOIN categories c ON c.slug = g.category_slug
       WHERE ${whereSql}
       ORDER BY g.is_featured DESC, g.sort_order ASC, g.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);

  const games = rows.map((row) => {
    const mapped = mapGame(row);
    if (mapped.description.length > 180) {
      mapped.description = mapped.description.slice(0, 180).trimEnd() + '…';
    }
    return mapped;
  });

  return {
    games,
    total,
    limit,
    offset,
    hasMore: offset + games.length < total,
  };
}

export function listAdminGames(opts: {
  category?: string;
  status?: 'all' | 'visible' | 'hidden';
  q?: string;
  limit?: number;
  offset?: number;
} = {}): PaginatedGamesResult {
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (opts.category && opts.category !== 'semua') {
    clauses.push('g.category_slug = ?');
    params.push(opts.category.trim());
  }
  if (opts.status === 'visible') {
    clauses.push('g.is_visible = 1');
  } else if (opts.status === 'hidden') {
    clauses.push('g.is_visible = 0');
  }
  if (opts.q && opts.q.trim()) {
    const bounded = opts.q.trim().toLowerCase().slice(0, 80);
    const like = `%${escapeLike(bounded)}%`;
    clauses.push(
      "(lower(g.title) LIKE ? ESCAPE '\\' OR lower(g.slug) LIKE ? ESCAPE '\\' OR lower(g.game_url) LIKE ? ESCAPE '\\')",
    );
    params.push(like, like, like);
  }

  const rawLimit = Number(opts.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.round(rawLimit)) : 25;
  const rawOffset = Number(opts.offset);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.round(rawOffset) : 0;

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM games g ${whereSql}`)
    .get(...params);
  const total = Number(countRow?.cnt ?? 0);

  const rows = db
    .prepare(
      `SELECT g.*, c.name AS category_name, c.icon AS category_icon
       FROM games g
       LEFT JOIN categories c ON c.slug = g.category_slug
       ${whereSql}
       ORDER BY g.sort_order ASC, g.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);

  const games = rows.map(mapGame);
  return {
    games,
    total,
    limit,
    offset,
    hasMore: offset + games.length < total,
  };
}

export function getGameBySlug(slug: string, allowHidden = false): GameRecord | null {
  const row = db
    .prepare(
      `SELECT g.*, c.name AS category_name, c.icon AS category_icon
       FROM games g
       LEFT JOIN categories c ON c.slug = g.category_slug
       WHERE g.slug = ? ${allowHidden ? '' : 'AND g.is_visible = 1'}`,
    )
    .get(slug.trim());
  return row ? mapGame(row) : null;
}

export function incrementPlayCount(slug: string) {
  db.prepare(`UPDATE games SET play_count = play_count + 1 WHERE slug = ?`).run(slug.trim());
}

export interface CreateGameInput {
  title?: unknown;
  slug?: unknown;
  subtitle?: unknown;
  description?: unknown;
  categorySlug?: unknown;
  sourceType?: unknown;
  gameUrl?: unknown;
  thumbnailUrl?: unknown;
  accentColor?: unknown;
  badge?: unknown;
  isVisible?: unknown;
  isFeatured?: unknown;
  sortOrder?: unknown;
}

export function createGame(input: CreateGameInput) {
  const title = String(input.title ?? '').trim().slice(0, 64);
  if (title.length < 2) return { ok: false as const, error: 'Judul gim minimal 2 karakter.' };

  const sourceType: GameSourceType = input.sourceType === 'internal' ? 'internal' : 'embed';
  const urlCheck = validateSafeGameUrl(input.gameUrl, sourceType);
  if (!urlCheck.ok) return urlCheck;

  const thumbCheck = validateThumbnailUrl(input.thumbnailUrl);
  if (!thumbCheck.ok) return thumbCheck;

  const categorySlug = String(input.categorySlug ?? 'arcade').trim() || 'arcade';
  const catExists = db.prepare(`SELECT slug FROM categories WHERE slug = ?`).get(categorySlug);
  if (!catExists) return { ok: false as const, error: 'Kategori yang dipilih tidak ditemukan.' };

  let slug = slugify(String(input.slug ?? '').trim() || title);
  if (!slug) slug = `gim-${randomBytes(3).toString('hex')}`;
  if (db.prepare(`SELECT id FROM games WHERE slug = ?`).get(slug)) {
    slug = `${slug}-${randomBytes(2).toString('hex')}`;
  }

  const subtitle = String(input.subtitle ?? '').trim().slice(0, 90);
  const description = String(input.description ?? '').trim().slice(0, 500);
  const accentRaw = String(input.accentColor ?? '#38bdf8').trim();
  const accentColor = HEX_RE.test(accentRaw) ? accentRaw : '#38bdf8';
  const badge = String(input.badge ?? '').trim().slice(0, 24);
  const isVisible = input.isVisible === false ? 0 : 1;
  const isFeatured = input.isFeatured === true ? 1 : 0;
  const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.round(Number(input.sortOrder)) : 10;

  const id = `game-${randomBytes(6).toString('hex')}`;
  const now = Date.now();

  db.prepare(
    `INSERT INTO games (
      id, slug, title, subtitle, description, category_slug, source_type, game_url,
      thumbnail_url, accent_color, badge, is_visible, is_featured, play_count, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
  ).run(
    id,
    slug,
    title,
    subtitle,
    description,
    categorySlug,
    sourceType,
    urlCheck.url,
    thumbCheck.url,
    accentColor,
    badge,
    isVisible,
    isFeatured,
    sortOrder,
    now,
    now,
  );

  const created = getGameBySlug(slug, true);
  return { ok: true as const, game: created! };
}

export function updateGame(id: string, input: CreateGameInput) {
  const row = db.prepare(`SELECT * FROM games WHERE id = ?`).get(id);
  if (!row) return { ok: false as const, error: 'Gim tidak ditemukan.' };
  const current = mapGame(row);

  const title = input.title !== undefined ? String(input.title).trim().slice(0, 64) : current.title;
  if (title.length < 2) return { ok: false as const, error: 'Judul gim minimal 2 karakter.' };

  let slug = current.slug;
  if (input.slug !== undefined && String(input.slug).trim()) {
    const candidate = slugify(String(input.slug));
    if (candidate && candidate !== current.slug) {
      const clash = db.prepare(`SELECT id FROM games WHERE slug = ? AND id != ?`).get(candidate, id);
      if (clash) return { ok: false as const, error: 'Slug sudah dipakai gim lain.' };
      slug = candidate;
    }
  }

  const sourceType: GameSourceType =
    input.sourceType !== undefined
      ? input.sourceType === 'internal'
        ? 'internal'
        : 'embed'
      : current.sourceType;

  let gameUrl = current.gameUrl;
  if (input.gameUrl !== undefined || sourceType !== current.sourceType) {
    const urlCheck = validateSafeGameUrl(input.gameUrl ?? current.gameUrl, sourceType);
    if (!urlCheck.ok) return urlCheck;
    gameUrl = urlCheck.url;
  }

  let thumbnailUrl = current.thumbnailUrl;
  if (input.thumbnailUrl !== undefined) {
    const thumbCheck = validateThumbnailUrl(input.thumbnailUrl);
    if (!thumbCheck.ok) return thumbCheck;
    thumbnailUrl = thumbCheck.url;
  }

  let categorySlug = current.categorySlug;
  if (input.categorySlug !== undefined) {
    const candidate = String(input.categorySlug).trim();
    if (!db.prepare(`SELECT slug FROM categories WHERE slug = ?`).get(candidate)) {
      return { ok: false as const, error: 'Kategori tidak valid.' };
    }
    categorySlug = candidate;
  }
  const subtitle = input.subtitle !== undefined ? String(input.subtitle).trim().slice(0, 90) : current.subtitle;
  const description = input.description !== undefined ? String(input.description).trim().slice(0, 500) : current.description;
  const accentRaw = input.accentColor !== undefined ? String(input.accentColor).trim() : current.accentColor;
  const accentColor = HEX_RE.test(accentRaw) ? accentRaw : current.accentColor;
  const badge = input.badge !== undefined ? String(input.badge).trim().slice(0, 24) : current.badge;
  const isVisible = input.isVisible !== undefined ? (input.isVisible ? 1 : 0) : current.isVisible ? 1 : 0;
  const isFeatured = input.isFeatured !== undefined ? (input.isFeatured ? 1 : 0) : current.isFeatured ? 1 : 0;
  const sortOrder =
    input.sortOrder !== undefined && Number.isFinite(Number(input.sortOrder))
      ? Math.round(Number(input.sortOrder))
      : current.sortOrder;

  db.prepare(
    `UPDATE games
     SET slug = ?, title = ?, subtitle = ?, description = ?, category_slug = ?, source_type = ?,
         game_url = ?, thumbnail_url = ?, accent_color = ?, badge = ?, is_visible = ?, is_featured = ?,
         sort_order = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    slug,
    title,
    subtitle,
    description,
    categorySlug,
    sourceType,
    gameUrl,
    thumbnailUrl,
    accentColor,
    badge,
    isVisible,
    isFeatured,
    sortOrder,
    Date.now(),
    id,
  );

  return { ok: true as const, game: getGameBySlug(slug, true)! };
}

export function deleteGame(id: string) {
  const res = db.prepare(`DELETE FROM games WHERE id = ?`).run(id);
  if (Number(res.changes ?? 0) === 0) {
    return { ok: false as const, error: 'Gim tidak ditemukan.' };
  }
  return { ok: true as const };
}

export function getAdminOverview() {
  const gamesRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN is_visible = 1 THEN 1 ELSE 0 END) AS visible,
              SUM(CASE WHEN is_visible = 0 THEN 1 ELSE 0 END) AS hidden,
              SUM(play_count) AS plays
       FROM games`,
    )
    .get();
  const usersRow = db.prepare(`SELECT COUNT(*) AS total FROM users`).get();
  const umkmRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'aktif' THEN 1 ELSE 0 END) AS active,
              SUM(impressions) AS impressions
       FROM umkm_ads`,
    )
    .get();
  const scoresRow = db.prepare(`SELECT COUNT(*) AS total FROM scores`).get();

  return {
    totalGames: Number(gamesRow?.total ?? 0),
    visibleGames: Number(gamesRow?.visible ?? 0),
    hiddenGames: Number(gamesRow?.hidden ?? 0),
    totalPlays: Number(gamesRow?.plays ?? 0),
    totalUsers: Number(usersRow?.total ?? 0),
    totalUmkm: Number(umkmRow?.total ?? 0),
    activeUmkm: Number(umkmRow?.active ?? 0),
    totalImpressions: Number(umkmRow?.impressions ?? 0),
    totalScores: Number(scoresRow?.total ?? 0),
  };
}
