import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import './db.js';
import {
  countUmkmAds,
  deleteUmkm,
  getActiveRotation,
  listAllUmkmAdmin,
  recordImpressions,
  registerUmkm,
  updateUmkmStatus,
} from './umkmService.js';
import { getLeaderboard, startSession, submitScore } from './scoreService.js';
import { attachLiveHub } from './liveHub.js';
import {
  buildSessionCookie,
  changePassword,
  getUserByToken,
  listAllUsers,
  loginUser,
  logoutSession,
  parseSessionToken,
  registerUser,
  updateProfile,
  type PublicUser,
} from './authService.js';
import {
  createCategory,
  createGame,
  deleteCategory,
  deleteGame,
  getAdminOverview,
  getGameBySlug,
  incrementPlayCount,
  listAdminGames,
  listCategories,
  listPublicGames,
  updateGame,
} from './gameService.js';
import {
  buildRobotsTxt,
  buildSitemapXml,
  computeSeoAudit,
  getSeoSettings,
  renderPortalHtml,
  updateSeoSettings,
} from './seoService.js';
import {
  getAdsSettings,
  getPublicAdsConfig,
  updateAdsSettings,
} from './adsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const distDir = join(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';
const COOKIE_MAX_AGE_SEC = 30 * 24 * 60 * 60;

const fastify = Fastify({
  logger: false,
  bodyLimit: 1_048_576,
});

await fastify.register(cors, {
  origin: true,
  credentials: true,
});

const liveHub = attachLiveHub(fastify.server);

function getRequestToken(request: FastifyRequest): string | null {
  return parseSessionToken(request.headers.cookie, request.headers.authorization);
}

function getRequestUser(request: FastifyRequest): PublicUser | null {
  return getUserByToken(getRequestToken(request));
}

function requireUser(request: FastifyRequest, reply: FastifyReply): PublicUser | null {
  const user = getRequestUser(request);
  if (!user) {
    void reply.code(401).send({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    return null;
  }
  return user;
}

function requireAdmin(request: FastifyRequest, reply: FastifyReply): PublicUser | null {
  const user = requireUser(request, reply);
  if (!user) return null;
  if (user.role !== 'admin') {
    void reply.code(403).send({ ok: false, error: 'Akses ditolak. Khusus Admin.' });
    return null;
  }
  return user;
}

// ==================== HEALTH & EXISTING 3D GAME APIS ====================
fastify.get('/api/health', async () => {
  return {
    ok: true,
    service: 'jedagim-game-platform',
    umkmCount: countUmkmAds(),
    onlineCount: liveHub.getOnlineCount(),
    timestamp: Date.now(),
  };
});

fastify.get('/api/umkm/daftar', async () => getActiveRotation());

fastify.post('/api/umkm/impresi', async (request, reply) => {
  const body = (request.body ?? {}) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) {
    return reply.code(400).send({ ok: false, error: 'Daftar ID kosong.' });
  }
  const updated = recordImpressions(ids);
  return { ok: true, updated };
});

fastify.post('/api/umkm/daftar-baru', async (request, reply) => {
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = registerUmkm(body);
  if (!res.ok) return reply.code(400).send(res);
  return reply.code(201).send(res);
});

fastify.post('/api/mulai', async (request) => {
  const body = (request.body ?? {}) as { nickname?: unknown; vehicleId?: unknown };
  return startSession(body.nickname, body.vehicleId);
});

fastify.post('/api/skor', async (request, reply) => {
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = submitScore(body);
  if (!res.ok) return reply.code(400).send(res);
  return res;
});

fastify.get('/api/papan-skor', async (request) => {
  const query = (request.query ?? {}) as { periode?: unknown };
  return getLeaderboard(query.periode);
});

// ==================== AUTH & PLAYER PROFILE ====================
fastify.post('/api/auth/register', async (request, reply) => {
  const body = (request.body ?? {}) as { email?: unknown; password?: unknown; displayName?: unknown };
  const res = registerUser(body);
  if (!res.ok) return reply.code(400).send(res);
  reply.header('Set-Cookie', buildSessionCookie(res.token, COOKIE_MAX_AGE_SEC));
  return reply.code(201).send({ ok: true, user: res.user });
});

fastify.post('/api/auth/login', async (request, reply) => {
  const body = (request.body ?? {}) as { email?: unknown; password?: unknown };
  const res = loginUser(body);
  if (!res.ok) return reply.code(401).send(res);
  reply.header('Set-Cookie', buildSessionCookie(res.token, COOKIE_MAX_AGE_SEC));
  return { ok: true, user: res.user };
});

fastify.post('/api/auth/logout', async (request, reply) => {
  logoutSession(getRequestToken(request));
  reply.header('Set-Cookie', buildSessionCookie('', 0));
  return { ok: true };
});

fastify.get('/api/auth/me', async (request) => {
  const user = getRequestUser(request);
  return { ok: true, user };
});

fastify.patch('/api/profile', async (request, reply) => {
  const user = requireUser(request, reply);
  if (!user) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateProfile(user.id, body);
  if (!res.ok) return reply.code(400).send(res);
  return res;
});

fastify.post('/api/profile/password', async (request, reply) => {
  const user = requireUser(request, reply);
  if (!user) return;
  const body = (request.body ?? {}) as { currentPassword?: unknown; newPassword?: unknown };
  const res = changePassword(user.id, body.currentPassword, body.newPassword);
  if (!res.ok) return reply.code(400).send(res);
  return res;
});

// ==================== PUBLIC MULTI-GAME PORTAL ====================
fastify.get('/api/categories', async () => {
  return { ok: true, categories: listCategories(false) };
});

fastify.get('/api/games', async (request) => {
  const query = (request.query ?? {}) as { category?: string; q?: string };
  return {
    ok: true,
    games: listPublicGames({ category: query.category, q: query.q }),
  };
});

fastify.get('/api/games/:slug', async (request, reply) => {
  const params = request.params as { slug: string };
  const user = getRequestUser(request);
  const game = getGameBySlug(params.slug, user?.role === 'admin');
  if (!game) return reply.code(404).send({ ok: false, error: 'Gim tidak ditemukan atau sedang disembunyikan.' });
  return { ok: true, game };
});

fastify.post('/api/games/:slug/play', async (request, reply) => {
  const params = request.params as { slug: string };
  const game = getGameBySlug(params.slug, true);
  if (!game) return reply.code(404).send({ ok: false, error: 'Gim tidak ditemukan.' });
  incrementPlayCount(params.slug);
  return { ok: true };
});

// ==================== ADMIN-ONLY DASHBOARD APIS ====================
fastify.get('/api/admin/overview', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  return { ok: true, overview: getAdminOverview() };
});

fastify.get('/api/admin/games', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  return {
    ok: true,
    games: listAdminGames(),
    categories: listCategories(true),
  };
});

fastify.post('/api/admin/games', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = createGame(body);
  if (!res.ok) return reply.code(400).send(res);
  return reply.code(201).send(res);
});

fastify.patch('/api/admin/games/:id', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const params = request.params as { id: string };
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateGame(params.id, body);
  if (!res.ok) return reply.code(400).send(res);
  return res;
});

fastify.delete('/api/admin/games/:id', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const params = request.params as { id: string };
  const res = deleteGame(params.id);
  if (!res.ok) return reply.code(404).send(res);
  return res;
});

fastify.post('/api/admin/categories', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const body = (request.body ?? {}) as { name?: unknown; icon?: unknown; sortOrder?: unknown };
  const res = createCategory(body);
  if (!res.ok) return reply.code(400).send(res);
  return reply.code(201).send(res);
});

fastify.delete('/api/admin/categories/:id', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const params = request.params as { id: string };
  const res = deleteCategory(params.id);
  if (!res.ok) return reply.code(400).send(res);
  return res;
});

fastify.get('/api/admin/umkm', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  return { ok: true, items: listAllUmkmAdmin() };
});

fastify.patch('/api/admin/umkm/:id', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const params = request.params as { id: string };
  const body = (request.body ?? {}) as { status?: unknown };
  const res = updateUmkmStatus(params.id, body.status);
  if (!res.ok) return reply.code(404).send(res);
  return res;
});

fastify.delete('/api/admin/umkm/:id', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const params = request.params as { id: string };
  const res = deleteUmkm(params.id);
  if (!res.ok) return reply.code(404).send(res);
  return res;
});

fastify.get('/api/admin/users', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  return { ok: true, users: listAllUsers() };
});

// ==================== SEO & GOOGLE TAG ANALYTICS ====================
fastify.get('/robots.txt', async (_request, reply) => {
  return reply.type('text/plain; charset=utf-8').send(buildRobotsTxt());
});

fastify.get('/sitemap.xml', async (_request, reply) => {
  return reply.type('application/xml; charset=utf-8').send(buildSitemapXml());
});

fastify.get('/api/seo/public', async () => {
  const s = getSeoSettings();
  return {
    ok: true,
    seo: {
      siteTitle: s.siteTitle,
      siteDescription: s.siteDescription,
      googleAnalyticsId: s.googleAnalyticsId,
      googleTagManagerId: s.googleTagManagerId,
    },
  };
});

fastify.get('/api/admin/seo', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  return { ok: true, settings: getSeoSettings(), audit: computeSeoAudit() };
});

fastify.patch('/api/admin/seo', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateSeoSettings(body);
  if (!res.ok) return reply.code(400).send(res);
  return { ok: true, settings: res.settings, audit: computeSeoAudit() };
});

// ==================== MONETAG & BANNER ADS ====================
fastify.get('/sw.js', async (_request, reply) => {
  const ads = getAdsSettings();
  if (!ads.monetagSwJs) {
    return reply.code(404).type('text/plain; charset=utf-8').send('Not Found');
  }
  return reply
    .header('Cache-Control', 'no-cache')
    .type('application/javascript; charset=utf-8')
    .send(ads.monetagSwJs);
});

fastify.get('/api/ads/public', async () => {
  return { ok: true, ads: getPublicAdsConfig() };
});

fastify.get('/api/admin/ads', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  return { ok: true, settings: getAdsSettings() };
});

fastify.patch('/api/admin/ads', async (request, reply) => {
  if (!requireAdmin(request, reply)) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateAdsSettings(body);
  if (!res.ok) return reply.code(400).send(res);
  return { ok: true, settings: res.settings };
});

// ==================== STATIC & SPA FALLBACK ====================
if (existsSync(join(distDir, 'index.html'))) {
  await fastify.register(fastifyStatic, {
    root: distDir,
    prefix: '/',
    index: false,
  });

  fastify.get('/', async (request, reply) => {
    return reply.type('text/html; charset=utf-8').send(renderPortalHtml(distDir, request.url));
  });

  fastify.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/') || request.url.startsWith('/ws/')) {
      return reply.code(404).send({ ok: false, error: 'Endpoint tidak ditemukan.' });
    }
    const cleanPath = request.url.split('?')[0] || '/';
    if (/\.[a-zA-Z0-9]{1,8}$/.test(cleanPath) && !cleanPath.endsWith('.html')) {
      return reply.code(404).send({ ok: false, error: 'File tidak ditemukan.' });
    }
    return reply.type('text/html; charset=utf-8').send(renderPortalHtml(distDir, cleanPath));
  });
} else {
  fastify.get('/', async () => ({
    ok: true,
    message: 'API JedaGim berjalan. Jalankan npm run build untuk menyajikan frontend dist/.',
  }));
}

await fastify.listen({ port: PORT, host: HOST });
console.log(`🚀 JedaGim siap di http://localhost:${PORT}`);
