import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { db } from './db.js';

export type UserRole = 'admin' | 'user';

export interface UserPreferences {
  timeOfDay?: 'day' | 'night';
  touchMode?: 'drag' | 'joystick';
  quality?: 'auto' | 'low' | 'high';
  sound?: boolean;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  avatarColor: string;
  bio: string;
  preferences: UserPreferences;
  createdAt: number;
}

const SESSION_COOKIE_NAME = 'orbit_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function parsePrefs(raw: unknown): UserPreferences {
  try {
    const parsed = JSON.parse(String(raw ?? '{}')) as Record<string, unknown>;
    return {
      timeOfDay: parsed.timeOfDay === 'night' ? 'night' : 'day',
      touchMode: parsed.touchMode === 'joystick' ? 'joystick' : 'drag',
      quality: parsed.quality === 'low' || parsed.quality === 'high' ? parsed.quality : 'auto',
      sound: parsed.sound !== false,
    };
  } catch {
    return { timeOfDay: 'day', touchMode: 'drag', quality: 'auto', sound: true };
  }
}

function mapUser(row: Record<string, unknown>): PublicUser {
  return {
    id: String(row.id),
    email: String(row.email),
    displayName: String(row.display_name),
    role: row.role === 'admin' ? 'admin' : 'user',
    avatarColor: String(row.avatar_color ?? '#38bdf8'),
    bio: String(row.bio ?? ''),
    preferences: parsePrefs(row.preferences_json),
    createdAt: Number(row.created_at),
  };
}

export function parseSessionToken(cookieHeader?: string, authHeader?: string): string | null {
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t.length >= 16) return t;
  }
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const val = decodeURIComponent(pair.slice(idx + 1).trim());
      if (val.length >= 16) return val;
    }
  }
  return null;
}

export function buildSessionCookie(token: string, maxAgeSec: number): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`;
}

export function createSession(userId: string): string {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare(
    `INSERT INTO auth_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
  ).run(token, userId, now + SESSION_TTL_MS, now);
  return token;
}

export function logoutSession(token: string | null) {
  if (!token) return;
  db.prepare(`DELETE FROM auth_sessions WHERE token = ?`).run(token);
}

export function getUserByToken(token: string | null): PublicUser | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.avatar_color, u.bio, u.preferences_json, u.created_at, s.expires_at
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    db.prepare(`DELETE FROM auth_sessions WHERE token = ?`).run(token);
    return null;
  }
  return mapUser(row);
}

export function registerUser(input: { email?: unknown; password?: unknown; displayName?: unknown }) {
  const email = String(input.email ?? '').trim().toLowerCase();
  const password = String(input.password ?? '');
  const displayName = String(input.displayName ?? '').trim().slice(0, 28);

  if (!EMAIL_RE.test(email) || email.length > 120) {
    return { ok: false as const, error: 'Format email tidak valid.' };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false as const, error: 'Kata sandi minimal 6 karakter.' };
  }
  if (displayName.length < 2) {
    return { ok: false as const, error: 'Nama tampilan minimal 2 karakter.' };
  }

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    return { ok: false as const, error: 'Email sudah terdaftar. Silakan masuk.' };
  }

  const id = `usr-${randomBytes(8).toString('hex')}`;
  const now = Date.now();
  const defaultPrefs: UserPreferences = {
    timeOfDay: 'day',
    touchMode: 'drag',
    quality: 'auto',
    sound: true,
  };
  const palette = ['#38bdf8', '#2dd4bf', '#a78bfa', '#fb923c', '#f472b6', '#4ade80'];
  const avatarColor = palette[Math.floor(Math.random() * palette.length)];

  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, avatar_color, bio, preferences_json, created_at)
     VALUES (?, ?, ?, ?, 'user', ?, '', ?, ?)`,
  ).run(id, email, hashPassword(password), displayName, avatarColor, JSON.stringify(defaultPrefs), now);

  const token = createSession(id);
  const user: PublicUser = {
    id,
    email,
    displayName,
    role: 'user',
    avatarColor,
    bio: '',
    preferences: defaultPrefs,
    createdAt: now,
  };
  return { ok: true as const, token, user };
}

export function loginUser(input: { email?: unknown; password?: unknown }) {
  const email = String(input.email ?? '').trim().toLowerCase();
  const password = String(input.password ?? '');

  if (!email || !password) {
    return { ok: false as const, error: 'Email dan kata sandi wajib diisi.' };
  }

  const row = db
    .prepare(
      `SELECT id, email, password_hash, display_name, role, avatar_color, bio, preferences_json, created_at
       FROM users
       WHERE email = ?`,
    )
    .get(email);

  if (!row || !verifyPassword(password, String(row.password_hash))) {
    return { ok: false as const, error: 'Email atau kata sandi salah.' };
  }

  const user = mapUser(row);
  const token = createSession(user.id);
  return { ok: true as const, token, user };
}

export function updateProfile(
  userId: string,
  input: { displayName?: unknown; avatarColor?: unknown; bio?: unknown; preferences?: unknown },
) {
  const row = db
    .prepare(
      `SELECT id, email, display_name, role, avatar_color, bio, preferences_json, created_at
       FROM users WHERE id = ?`,
    )
    .get(userId);
  if (!row) return { ok: false as const, error: 'Pengguna tidak ditemukan.' };

  const current = mapUser(row);
  const displayName =
    input.displayName !== undefined
      ? String(input.displayName).trim().slice(0, 28)
      : current.displayName;
  if (displayName.length < 2) {
    return { ok: false as const, error: 'Nama tampilan minimal 2 karakter.' };
  }

  const rawColor = input.avatarColor !== undefined ? String(input.avatarColor).trim() : current.avatarColor;
  const avatarColor = HEX_RE.test(rawColor) ? rawColor : current.avatarColor;

  const bio =
    input.bio !== undefined ? String(input.bio).trim().slice(0, 140) : current.bio;

  const mergedPrefs =
    input.preferences && typeof input.preferences === 'object'
      ? parsePrefs(JSON.stringify({ ...current.preferences, ...(input.preferences as Record<string, unknown>) }))
      : current.preferences;

  db.prepare(
    `UPDATE users SET display_name = ?, avatar_color = ?, bio = ?, preferences_json = ? WHERE id = ?`,
  ).run(displayName, avatarColor, bio, JSON.stringify(mergedPrefs), userId);

  return {
    ok: true as const,
    user: {
      ...current,
      displayName,
      avatarColor,
      bio,
      preferences: mergedPrefs,
    },
  };
}

export function changePassword(userId: string, currentPassword: unknown, newPassword: unknown) {
  const cur = String(currentPassword ?? '');
  const next = String(newPassword ?? '');
  if (next.length < 6 || next.length > 128) {
    return { ok: false as const, error: 'Kata sandi baru minimal 6 karakter.' };
  }
  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(userId);
  if (!row) return { ok: false as const, error: 'Pengguna tidak ditemukan.' };
  if (!verifyPassword(cur, String(row.password_hash))) {
    return { ok: false as const, error: 'Kata sandi lama tidak cocok.' };
  }
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(next), userId);
  return { ok: true as const };
}

export function listAllUsers(): PublicUser[] {
  const rows = db
    .prepare(
      `SELECT id, email, display_name, role, avatar_color, bio, preferences_json, created_at
       FROM users
       ORDER BY created_at DESC`,
    )
    .all();
  return rows.map(mapUser);
}
