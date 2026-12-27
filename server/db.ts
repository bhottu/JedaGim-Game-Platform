import { mkdirSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SEED_GAMES } from './seedGames.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dataDir = join(__dirname, '..', 'server', 'data');
mkdirSync(dataDir, { recursive: true });

export const dbPath = join(dataDir, 'orbit.db');
export const db = new DatabaseSync(dbPath);

function hashSeedPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    nickname TEXT NOT NULL,
    vehicle_id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT,
    nickname TEXT NOT NULL,
    vehicle_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    elapsed_ms INTEGER NOT NULL,
    max_combo INTEGER NOT NULL DEFAULT 1,
    capsules INTEGER NOT NULL DEFAULT 0,
    is_special INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_scores_score ON scores(score DESC, elapsed_ms ASC);
  CREATE INDEX IF NOT EXISTS idx_scores_created ON scores(created_at DESC);

  CREATE TABLE IF NOT EXISTS umkm_ads (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    headline TEXT NOT NULL,
    tagline TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'UMKM',
    primary_color TEXT NOT NULL DEFAULT '#1d4ed8',
    accent_color TEXT NOT NULL DEFAULT '#38bdf8',
    link_url TEXT NOT NULL DEFAULT '',
    image_data TEXT,
    impressions INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'aktif',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    avatar_color TEXT NOT NULL DEFAULT '#38bdf8',
    bio TEXT NOT NULL DEFAULT '',
    preferences_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    icon TEXT NOT NULL DEFAULT '🎮',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    category_slug TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'embed',
    game_url TEXT NOT NULL,
    thumbnail_url TEXT NOT NULL DEFAULT '',
    accent_color TEXT NOT NULL DEFAULT '#38bdf8',
    badge TEXT NOT NULL DEFAULT '',
    is_visible INTEGER NOT NULL DEFAULT 1,
    is_featured INTEGER NOT NULL DEFAULT 0,
    play_count INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_games_visible ON games(is_visible, is_featured DESC, sort_order ASC);
  CREATE INDEX IF NOT EXISTS idx_games_cat_visible ON games(category_slug, is_visible, is_featured DESC, sort_order ASC);

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

const SEED_UMKM = [
  { id: 'umkm-kopi-bumi', name: 'Kopi Susu Bumi', headline: 'Kopi Aren Siap Orbit', tagline: 'Bekal wajib sebelum tembus atmosfer', category: 'Kuliner & Kopi', primary_color: '#7c2d12', accent_color: '#fbbf24', link_url: 'https://instagram.com' },
  { id: 'umkm-seblak-meteor', name: 'Seblak Meteor Teh Ani', headline: 'Pedasnya Tembus Atmosfer', tagline: 'Level 1 sampai level Karman Line', category: 'Kuliner', primary_color: '#991b1b', accent_color: '#fb923c', link_url: 'https://instagram.com' },
  { id: 'umkm-bakso-gravitasi', name: 'Bakso Gravitasi Mas Eko', headline: 'Urat Padat Tanpa Melayang', tagline: 'Kuah kaldu gurih hangat tiap malam', category: 'Kuliner', primary_color: '#065f46', accent_color: '#34d399', link_url: 'https://instagram.com' },
  { id: 'umkm-batik-nebula', name: 'Batik Nebula Solo', headline: 'Elegan Sampai Luar Angkasa', tagline: 'Batik tulis modern buatan perajin lokal', category: 'Fashion', primary_color: '#312e81', accent_color: '#c084fc', link_url: 'https://instagram.com' },
  { id: 'umkm-dimsum-stratosfer', name: 'Dimsum Stratosfer', headline: 'Hangat di Ketinggian 10KM', tagline: 'Mentai lumer & chili oil nampol', category: 'Kuliner', primary_color: '#0f766e', accent_color: '#fde047', link_url: 'https://instagram.com' },
  { id: 'umkm-martabak-komet', name: 'Martabak Komet 88', headline: 'Tebal Lumer Anti Galau', tagline: 'Topping penuh tanpa pelit keju', category: 'Kuliner', primary_color: '#581c87', accent_color: '#facc15', link_url: 'https://instagram.com' },
  { id: 'umkm-keripik-orbit', name: 'Keripik Singkong Orbit', headline: 'Renyah Teman Lembur', tagline: 'Balado jeruk & keju asin autentik', category: 'Camilan', primary_color: '#9a3412', accent_color: '#fdba74', link_url: 'https://instagram.com' },
  { id: 'umkm-sate-bulan', name: 'Sate Taichan Bulan', headline: 'Sambal Nendang Se-Galaksi', tagline: 'Daging juicy panggang arang asli', category: 'Kuliner', primary_color: '#881337', accent_color: '#fda4af', link_url: 'https://instagram.com' },
  { id: 'umkm-cendol-galaksi', name: 'Es Cendol Galaksi', headline: 'Segar Sebelum Lepas Landas', tagline: 'Gula aren asli tanpa pemanis buatan', category: 'Minuman', primary_color: '#14532d', accent_color: '#86efac', link_url: 'https://instagram.com' },
  { id: 'umkm-sambal-roa', name: 'Sambal Roa Antariksa', headline: 'Bikin Nasi Cepat Habis', tagline: 'Ikan roa asap asli Manado', category: 'Oleh-Oleh', primary_color: '#7f1d1d', accent_color: '#f87171', link_url: 'https://instagram.com' },
  { id: 'umkm-roti-roket', name: 'Roti Bakar Roket', headline: 'Cokelat Keju Langsung Ngegas', tagline: 'Buka sore sampai dini hari', category: 'Kuliner', primary_color: '#1e3a8a', accent_color: '#60a5fa', link_url: 'https://instagram.com' },
  { id: 'umkm-kue-stasiun', name: 'Kue Balok Stasiun', headline: 'Lumer Sebelum Docking', tagline: 'Panggang segar tiap lima menit', category: 'Camilan', primary_color: '#713f12', accent_color: '#facc15', link_url: 'https://instagram.com' },
];

const SEED_SCORES = [
  { nickname: 'RakaOrbit', vehicle_id: 'hoverboard-ion', score: 13240, elapsed_ms: 48200, max_combo: 7, capsules: 6, is_special: 0 },
  { nickname: 'NadiaSky', vehicle_id: 'jetpack-rakitan', score: 12610, elapsed_ms: 52900, max_combo: 6, capsules: 5, is_special: 0 },
  { nickname: 'DikaElpiji', vehicle_id: 'kapsul-elpiji', score: 11980, elapsed_ms: 56400, max_combo: 5, capsules: 4, is_special: 0 },
  { nickname: 'SalsaBDG', vehicle_id: 'hoverboard-ion', score: 11520, elapsed_ms: 55100, max_combo: 4, capsules: 4, is_special: 0 },
  { nickname: 'BimaSBY', vehicle_id: 'jetpack-rakitan', score: 11180, elapsed_ms: 60800, max_combo: 4, capsules: 3, is_special: 0 },
  { nickname: 'TariJKT', vehicle_id: 'kargo-umkm', score: 10940, elapsed_ms: 54700, max_combo: 5, capsules: 3, is_special: 1 },
  { nickname: 'FajarMDN', vehicle_id: 'kapsul-elpiji', score: 10610, elapsed_ms: 64300, max_combo: 3, capsules: 2, is_special: 0 },
  { nickname: 'CacaAstro', vehicle_id: 'jetpack-rakitan', score: 10250, elapsed_ms: 69100, max_combo: 3, capsules: 2, is_special: 0 },
];

const SEED_CATEGORIES = [
  { id: 'cat-aksi-3d', name: 'Aksi 3D', slug: 'aksi-3d', icon: '🚀', sort_order: 1 },
  { id: 'cat-arcade', name: 'Arcade', slug: 'arcade', icon: '🕹️', sort_order: 2 },
  { id: 'cat-petualangan', name: 'Petualangan', slug: 'petualangan', icon: '🧭', sort_order: 3 },
  { id: 'cat-balapan', name: 'Balapan', slug: 'balapan', icon: '⚡', sort_order: 4 },
  { id: 'cat-strategi', name: 'Strategi', slug: 'strategi', icon: '♟️', sort_order: 5 },
  { id: 'cat-kasual', name: 'Kasual', slug: 'kasual', icon: '✨', sort_order: 6 },
];

if (Number(db.prepare('SELECT COUNT(*) AS cnt FROM umkm_ads').get()?.cnt ?? 0) === 0) {
  const ins = db.prepare(`
    INSERT INTO umkm_ads (id, name, headline, tagline, category, primary_color, accent_color, link_url, image_data, impressions, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, 'aktif', ?)
  `);
  const now = Date.now();
  for (const item of SEED_UMKM) {
    ins.run(item.id, item.name, item.headline, item.tagline, item.category, item.primary_color, item.accent_color, item.link_url, now);
  }
}

if (Number(db.prepare('SELECT COUNT(*) AS cnt FROM scores').get()?.cnt ?? 0) === 0) {
  const ins = db.prepare(`
    INSERT INTO scores (session_id, nickname, vehicle_id, score, elapsed_ms, max_combo, capsules, is_special, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = Date.now();
  SEED_SCORES.forEach((s, idx) => {
    ins.run(`seed-${idx}`, s.nickname, s.vehicle_id, s.score, s.elapsed_ms, s.max_combo, s.capsules, s.is_special, now - (idx + 1) * 3600 * 1000);
  });
}

if (Number(db.prepare('SELECT COUNT(*) AS cnt FROM categories').get()?.cnt ?? 0) === 0) {
  const ins = db.prepare(`
    INSERT INTO categories (id, name, slug, icon, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const now = Date.now();
  for (const c of SEED_CATEGORIES) {
    ins.run(c.id, c.name, c.slug, c.icon, c.sort_order, now);
  }
}

if (Number(db.prepare('SELECT COUNT(*) AS cnt FROM games').get()?.cnt ?? 0) === 0) {
  const now = Date.now();
  const ins = db.prepare(`
    INSERT INTO games (
      id, slug, title, subtitle, description, category_slug, source_type, game_url,
      thumbnail_url, accent_color, badge, is_visible, is_featured, play_count, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `);
  for (const g of SEED_GAMES) {
    ins.run(
      g.id,
      g.slug,
      g.title,
      g.subtitle,
      g.description,
      g.category_slug,
      g.source_type,
      g.game_url,
      g.thumbnail_url,
      g.accent_color,
      g.badge,
      g.is_visible,
      g.is_featured,
      g.sort_order,
      now,
      now,
    );
  }
}

// Purge expired and legacy plaintext session tokens on startup
db.prepare(`DELETE FROM auth_sessions WHERE expires_at < ? OR token NOT LIKE 'sha256:%'`).run(Date.now());

if (Number(db.prepare('SELECT COUNT(*) AS cnt FROM users').get()?.cnt ?? 0) === 0) {
  const now = Date.now();
  const adminEmail = process.env.ADMIN_EMAIL?.trim() || 'admin@jedagim.id';
  const envPass = process.env.ADMIN_PASSWORD?.trim() ?? '';
  const generatedRandom = envPass.length < 10;
  const adminPassword = generatedRandom ? randomBytes(18).toString('base64url') : envPass;
  const ins = db.prepare(`
    INSERT INTO users (id, email, password_hash, display_name, role, avatar_color, bio, preferences_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  ins.run(
    'user-admin-seed',
    adminEmail,
    hashSeedPassword(adminPassword),
    'Admin JedaGim',
    'admin',
    '#fbbf24',
    'Pengelola portal gim JedaGim.',
    JSON.stringify({ timeOfDay: 'night', touchMode: 'drag', quality: 'auto', sound: true }),
    now,
  );
  if (generatedRandom) {
    console.warn(
      `[SECURITY] First-boot admin created (${adminEmail}) with one-time password: ${adminPassword} — change it immediately via /profil or set ADMIN_PASSWORD env (min 10 chars).`,
    );
  }
}
