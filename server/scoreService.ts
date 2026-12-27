import { randomUUID } from 'node:crypto';
import { db } from './db.js';

const ALLOWED_VEHICLES = new Set([
  'jetpack-rakitan',
  'hoverboard-ion',
  'kapsul-elpiji',
  'kargo-umkm',
]);

const SPECIAL_VEHICLE = 'kargo-umkm';
const BASE_STARTING_SCORE = 12000;
const SPECIAL_MAX_BONUS = 2000;
const MIN_REAL_FLIGHT_MS = 17_000;
const MAX_REAL_FLIGHT_MS = 900_000;

const staleSessionsTimer = setInterval(() => {
  try {
    db.prepare(`DELETE FROM sessions WHERE started_at < ?`).run(Date.now() - 24 * 60 * 60 * 1000);
  } catch {
    // Ignore transient DB errors
  }
}, 60 * 60_000);
staleSessionsTimer.unref?.();

export function sanitizeNickname(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9 _.-]/g, '')
    .slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Pilot Anonim';
}

export function startSession(rawNickname: unknown, rawVehicleId: unknown) {
  const nickname = sanitizeNickname(rawNickname);
  const vehicleId =
    typeof rawVehicleId === 'string' && ALLOWED_VEHICLES.has(rawVehicleId)
      ? rawVehicleId
      : 'jetpack-rakitan';
  const sessionId = randomUUID();
  const startedAt = Date.now();

  db.prepare(
    `INSERT INTO sessions (id, nickname, vehicle_id, started_at, completed)
     VALUES (?, ?, ?, ?, 0)`,
  ).run(sessionId, nickname, vehicleId, startedAt);

  return {
    ok: true,
    sessionId,
    nickname,
    vehicleId,
    startedAt,
  };
}

export interface SubmitScoreInput {
  sessionId?: unknown;
  nickname?: unknown;
  vehicleId?: unknown;
  score?: unknown;
  elapsedMs?: unknown;
  maxCombo?: unknown;
  capsules?: unknown;
}

export function submitScore(input: SubmitScoreInput) {
  const sessionId = typeof input.sessionId === 'string' ? input.sessionId.trim() : '';
  const elapsedMs = Math.round(Number(input.elapsedMs));
  const rawScore = Math.round(Number(input.score));
  const maxCombo = Math.max(1, Math.min(8, Math.round(Number(input.maxCombo ?? 1))));
  const capsules = Math.max(0, Math.min(10, Math.round(Number(input.capsules ?? 0))));

  if (!Number.isFinite(elapsedMs) || elapsedMs < 18_000 || elapsedMs > 600_000) {
    return {
      ok: false as const,
      error: 'Durasi penerbangan tidak valid (anti-cheat: minimal 18 detik).',
    };
  }
  if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > 28_000) {
    return {
      ok: false as const,
      error: 'Skor berada di luar batas wajar.',
    };
  }

  if (!sessionId) {
    return {
      ok: false as const,
      error: 'Sesi permainan tidak valid. Mulai permainan dari lobi.',
    };
  }

  const session = db
    .prepare(`SELECT id, nickname, vehicle_id, started_at, completed FROM sessions WHERE id = ?`)
    .get(sessionId);

  if (!session) {
    return {
      ok: false as const,
      error: 'Sesi permainan tidak ditemukan atau sudah kedaluwarsa.',
    };
  }
  if (Number(session.completed) === 1) {
    return {
      ok: false as const,
      error: 'Sesi ini sudah pernah dikirim ke papan skor.',
    };
  }

  const realElapsedMs = Date.now() - Number(session.started_at);
  if (!Number.isFinite(realElapsedMs) || realElapsedMs < MIN_REAL_FLIGHT_MS || realElapsedMs > MAX_REAL_FLIGHT_MS) {
    return {
      ok: false as const,
      error: 'Durasi sesi server tidak valid (anti-cheat).',
    };
  }

  const upd = db.prepare(`UPDATE sessions SET completed = 1 WHERE id = ? AND completed = 0`).run(sessionId);
  if (Number(upd.changes ?? 0) !== 1) {
    return {
      ok: false as const,
      error: 'Sesi ini sudah pernah dikirim ke papan skor.',
    };
  }

  const nickname = String(session.nickname);
  const vehicleId = String(session.vehicle_id);

  const isSpecial = vehicleId === SPECIAL_VEHICLE;
  let score = rawScore;
  if (isSpecial) {
    const timeCap = Math.max(0, BASE_STARTING_SCORE - Math.round((elapsedMs / 1000) * 28));
    score = Math.min(score, timeCap + SPECIAL_MAX_BONUS);
  }

  const createdAt = Date.now();
  const insertRes = db
    .prepare(
      `INSERT INTO scores (
        session_id, nickname, vehicle_id, score, elapsed_ms, max_combo, capsules, is_special, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(sessionId || null, nickname, vehicleId, score, elapsedMs, maxCombo, capsules, isSpecial ? 1 : 0, createdAt);

  const rankRow = db
    .prepare(
      `SELECT COUNT(*) + 1 AS rnk
       FROM scores
       WHERE score > ? OR (score = ? AND elapsed_ms < ?)`,
    )
    .get(score, score, elapsedMs);

  const rank = Number(rankRow?.rnk ?? 1);

  return {
    ok: true as const,
    rank,
    entry: {
      id: Number(insertRes.lastInsertRowid),
      rank,
      nickname,
      vehicleId,
      score,
      elapsedMs,
      maxCombo,
      capsules,
      isSpecial,
      createdAt,
    },
  };
}

export function getLeaderboard(periodRaw: unknown) {
  const period: 'hari-ini' | 'sepanjang-masa' =
    periodRaw === 'hari-ini' ? 'hari-ini' : 'sepanjang-masa';

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const rows =
    period === 'hari-ini'
      ? db
          .prepare(
            `SELECT id, nickname, vehicle_id, score, elapsed_ms, max_combo, capsules, is_special, created_at
             FROM scores
             WHERE created_at >= ?
             ORDER BY score DESC, elapsed_ms ASC
             LIMIT 50`,
          )
          .all(startOfDay)
      : db
          .prepare(
            `SELECT id, nickname, vehicle_id, score, elapsed_ms, max_combo, capsules, is_special, created_at
             FROM scores
             ORDER BY score DESC, elapsed_ms ASC
             LIMIT 50`,
          )
          .all();

  const stats = db
    .prepare(`SELECT COUNT(*) AS runs, COUNT(DISTINCT nickname) AS players FROM scores`)
    .get();

  const entries = rows.map((r, idx) => ({
    rank: idx + 1,
    id: Number(r.id),
    nickname: String(r.nickname),
    vehicleId: String(r.vehicle_id),
    score: Number(r.score),
    elapsedMs: Number(r.elapsed_ms),
    maxCombo: Number(r.max_combo),
    capsules: Number(r.capsules),
    isSpecial: Number(r.is_special) === 1,
    createdAt: Number(r.created_at),
  }));

  return {
    ok: true,
    period,
    totalRuns: Number(stats?.runs ?? 0),
    totalPlayers: Number(stats?.players ?? 0),
    entries,
  };
}
