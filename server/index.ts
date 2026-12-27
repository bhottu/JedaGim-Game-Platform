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
  invalidateSitemapCache,
  renderPortalHtml,
  updateSeoSettings,
} from './seoService.js';
import {
  getAdsSettings,
  getPublicAdsConfig,
  updateAdsSettings,
} from './adsService.js';
import {
  createRateLimiter,
  getClientIp,
  isAllowedOrigin,
  isSecureProxyRequest,
  logSecurityEvent,
  type RateLimiter,
} from './security.js';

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
  origin: (origin, cb) => {
    if (!origin) {
      cb(null, false);
      return;
    }
    cb(null, isAllowedOrigin(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
});

// Rate limiters (keyed by proxy-verified client IP or user ID)
const loginIpLimiter = createRateLimiter({ max: 12, windowMs: 15 * 60_000 });
const loginAccountLimiter = createRateLimiter({ max: 8, windowMs: 15 * 60_000 });
const registerLimiter = createRateLimiter({ max: 5, windowMs: 60 * 60_000 });
const passwordChangeLimiter = createRateLimiter({ max: 5, windowMs: 15 * 60_000 });
const umkmSubmitLimiter = createRateLimiter({ max: 3, windowMs: 24 * 60 * 60_000 });
const scoreStartLimiter = createRateLimiter({ max: 20, windowMs: 5 * 60_000 });
const scoreSubmitLimiter = createRateLimiter({ max: 20, windowMs: 5 * 60_000 });
const impressionLimiter = createRateLimiter({ max: 30, windowMs: 60_000 });
const playCountLimiter = createRateLimiter({ max: 40, windowMs: 60_000 });

function enforceRateLimit(
  limiter: RateLimiter,
  key: string,
  reply: FastifyReply,
  eventName: string,
): boolean {
  const result = limiter.check(key);
  if (!result.allowed) {
    reply.header('Retry-After', String(result.retryAfterSec));
    logSecurityEvent(eventName, { retryAfterSec: result.retryAfterSec });
    void reply.code(429).send({
      ok: false,
      error: `Terlalu banyak permintaan. Coba lagi dalam ${result.retryAfterSec} detik.`,
    });
    return false;
  }
  return true;
}

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

// CSRF & Origin guard on all state-changing API routes (blocks sibling *.cultiv.id & foreign origins)
fastify.addHook('onRequest', async (request, reply) => {
  const path = request.url.split('?')[0] || '/';
  if (!path.startsWith('/api/') || !MUTATING_METHODS.has(request.method)) {
    return;
  }
  const secFetchSite =
    typeof request.headers['sec-fetch-site'] === 'string'
      ? request.headers['sec-fetch-site'].toLowerCase()
      : '';
  const originHeader =
    typeof request.headers.origin === 'string' ? request.headers.origin : undefined;

  if (originHeader && !isAllowedOrigin(originHeader)) {
    logSecurityEvent('csrf_origin_blocked', { method: request.method, path, origin: originHeader });
    return reply.code(403).send({ ok: false, error: 'Origin tidak diizinkan.' });
  }
  if (!originHeader && secFetchSite === 'cross-site') {
    logSecurityEvent('csrf_fetch_site_blocked', { method: request.method, path, secFetchSite });
    return reply.code(403).send({ ok: false, error: 'Permintaan lintas situs ditolak.' });
  }
});

// HTTP Security Headers (anti-clickjacking, MIME-sniffing, referrer & HSTS)
fastify.addHook('onSend', async (request, reply, payload) => {
  const cleanPath = (request.url.split('?')[0] || '/').replace(/\/+$/, '') || '/';
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  reply.header('X-Permitted-Cross-Domain-Policies', 'none');

  if (isSecureProxyRequest(request.protocol, request.socket.remoteAddress, request.headers)) {
    reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const isPrivateRoute =
    cleanPath === '/admin' ||
    cleanPath.startsWith('/admin/') ||
    cleanPath === '/profil' ||
    cleanPath === '/login' ||
    cleanPath === '/register';

  if (isPrivateRoute) {
    reply.header('X-Frame-Options', 'DENY');
    reply.header(
      'Content-Security-Policy',
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
    );
  } else if (!cleanPath.startsWith('/api/') && !cleanPath.startsWith('/ws/')) {
    reply.header('X-Frame-Options', 'SAMEORIGIN');
    reply.header('Content-Security-Policy', "frame-ancestors 'self'");
  }

  return payload;
});

fastify.setErrorHandler((err, request, reply) => {
  const statusCode =
    typeof (err as { statusCode?: number }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500;
  logSecurityEvent('http_error', {
    statusCode,
    method: request.method,
    path: (request.url.split('?')[0] || '/').slice(0, 120),
    message: err instanceof Error ? err.message : 'Unknown error',
  });
  if (statusCode >= 500) {
    void reply.code(500).send({ ok: false, error: 'Terjadi kesalahan internal server.' });
    return;
  }
  void reply.code(statusCode).send({ ok: false, error: err instanceof Error ? err.message : 'Permintaan tidak valid.' });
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
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  if (!enforceRateLimit(impressionLimiter, ip, reply, 'rate_limit_impresi')) return;
  const body = (request.body ?? {}) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) {
    return reply.code(400).send({ ok: false, error: 'Daftar ID kosong.' });
  }
  const updated = recordImpressions(ids);
  return { ok: true, updated };
});

fastify.post('/api/umkm/daftar-baru', async (request, reply) => {
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  if (!enforceRateLimit(umkmSubmitLimiter, ip, reply, 'rate_limit_umkm_register')) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = registerUmkm(body);
  if (!res.ok) return reply.code(400).send(res);
  logSecurityEvent('umkm_submitted_pending', { ip, id: res.ad.id, name: res.ad.name });
  return reply.code(201).send(res);
});

fastify.post('/api/mulai', async (request, reply) => {
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  if (!enforceRateLimit(scoreStartLimiter, ip, reply, 'rate_limit_game_start')) return;
  const body = (request.body ?? {}) as { nickname?: unknown; vehicleId?: unknown };
  return startSession(body.nickname, body.vehicleId);
});

fastify.post('/api/skor', async (request, reply) => {
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  if (!enforceRateLimit(scoreSubmitLimiter, ip, reply, 'rate_limit_score_submit')) return;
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
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  if (!enforceRateLimit(registerLimiter, ip, reply, 'rate_limit_register')) return;
  const body = (request.body ?? {}) as { email?: unknown; password?: unknown; displayName?: unknown };
  const res = await registerUser(body);
  if (!res.ok) return reply.code(400).send(res);
  const secure = isSecureProxyRequest(request.protocol, request.socket.remoteAddress, request.headers);
  reply.header('Set-Cookie', buildSessionCookie(res.token, COOKIE_MAX_AGE_SEC, secure));
  logSecurityEvent('auth_register', { ip, userId: res.user.id });
  return reply.code(201).send({ ok: true, user: res.user });
});

fastify.post('/api/auth/login', async (request, reply) => {
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  const body = (request.body ?? {}) as { email?: unknown; password?: unknown };
  const emailKey = String(body.email ?? '').trim().toLowerCase().slice(0, 120);
  if (!enforceRateLimit(loginIpLimiter, ip, reply, 'rate_limit_login_ip')) return;
  if (emailKey && !enforceRateLimit(loginAccountLimiter, `${ip}:${emailKey}`, reply, 'rate_limit_login_account')) return;
  const res = await loginUser(body);
  if (!res.ok) {
    logSecurityEvent('auth_login_failed', { ip, email: emailKey });
    return reply.code(401).send(res);
  }
  const secure = isSecureProxyRequest(request.protocol, request.socket.remoteAddress, request.headers);
  reply.header('Set-Cookie', buildSessionCookie(res.token, COOKIE_MAX_AGE_SEC, secure));
  logSecurityEvent('auth_login_ok', { ip, userId: res.user.id, role: res.user.role });
  return { ok: true, user: res.user };
});

fastify.post('/api/auth/logout', async (request, reply) => {
  logoutSession(getRequestToken(request));
  const secure = isSecureProxyRequest(request.protocol, request.socket.remoteAddress, request.headers);
  reply.header('Set-Cookie', buildSessionCookie('', 0, secure));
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
  if (!enforceRateLimit(passwordChangeLimiter, user.id, reply, 'rate_limit_password_change')) return;
  const body = (request.body ?? {}) as { currentPassword?: unknown; newPassword?: unknown };
  const res = await changePassword(user.id, body.currentPassword, body.newPassword);
  if (!res.ok) {
    logSecurityEvent('auth_password_change_failed', { userId: user.id });
    return reply.code(400).send(res);
  }
  const secure = isSecureProxyRequest(request.protocol, request.socket.remoteAddress, request.headers);
  reply.header('Set-Cookie', buildSessionCookie(res.token, COOKIE_MAX_AGE_SEC, secure));
  logSecurityEvent('auth_password_changed', { userId: user.id });
  return { ok: true };
});

// ==================== PUBLIC MULTI-GAME PORTAL ====================
fastify.get('/api/categories', async () => {
  return { ok: true, categories: listCategories(false) };
});

fastify.get('/api/games', async (request) => {
  const query = (request.query ?? {}) as {
    category?: string;
    q?: string;
    limit?: string;
    offset?: string;
  };
  const result = listPublicGames({
    category: query.category,
    q: query.q,
    limit: query.limit !== undefined ? Number(query.limit) : undefined,
    offset: query.offset !== undefined ? Number(query.offset) : undefined,
  });
  return {
    ok: true,
    ...result,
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
  const ip = getClientIp(request.socket.remoteAddress, request.headers);
  if (!enforceRateLimit(playCountLimiter, ip, reply, 'rate_limit_play_count')) return;
  const params = request.params as { slug: string };
  const game = getGameBySlug(params.slug, false);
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
  const query = (request.query ?? {}) as {
    category?: string;
    status?: string;
    q?: string;
    limit?: string;
    offset?: string;
  };
  const status: 'all' | 'visible' | 'hidden' =
    query.status === 'visible' || query.status === 'hidden' ? query.status : 'all';
  const result = listAdminGames({
    category: query.category,
    status,
    q: query.q,
    limit: query.limit !== undefined ? Number(query.limit) : undefined,
    offset: query.offset !== undefined ? Number(query.offset) : undefined,
  });
  return {
    ok: true,
    ...result,
    categories: listCategories(true),
  };
});

fastify.post('/api/admin/games', async (request, reply) => {
  const admin = requireAdmin(request, reply);
  if (!admin) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = createGame(body);
  if (!res.ok) return reply.code(400).send(res);
  invalidateSitemapCache();
  logSecurityEvent('admin_game_created', { adminId: admin.id, gameId: res.game.id, slug: res.game.slug });
  return reply.code(201).send(res);
});

fastify.patch('/api/admin/games/:id', async (request, reply) => {
  const admin = requireAdmin(request, reply);
  if (!admin) return;
  const params = request.params as { id: string };
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateGame(params.id, body);
  if (!res.ok) return reply.code(400).send(res);
  invalidateSitemapCache();
  logSecurityEvent('admin_game_updated', { adminId: admin.id, gameId: params.id });
  return res;
});

fastify.delete('/api/admin/games/:id', async (request, reply) => {
  const admin = requireAdmin(request, reply);
  if (!admin) return;
  const params = request.params as { id: string };
  const res = deleteGame(params.id);
  if (!res.ok) return reply.code(404).send(res);
  invalidateSitemapCache();
  logSecurityEvent('admin_game_deleted', { adminId: admin.id, gameId: params.id });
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
  const admin = requireAdmin(request, reply);
  if (!admin) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateSeoSettings(body);
  if (!res.ok) return reply.code(400).send(res);
  logSecurityEvent('admin_seo_updated', { adminId: admin.id });
  return { ok: true, settings: res.settings, audit: computeSeoAudit() };
});

// ==================== MONETAG & BANNER ADS ====================
fastify.get('/sw.js', async (_request, reply) => {
  if (process.env.ALLOW_CUSTOM_SW_JS !== 'true') {
    return reply.code(404).type('text/plain; charset=utf-8').send('Not Found');
  }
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
  const admin = requireAdmin(request, reply);
  if (!admin) return;
  const body = (request.body ?? {}) as Record<string, unknown>;
  const res = updateAdsSettings(body);
  if (!res.ok) return reply.code(400).send(res);
  logSecurityEvent('admin_ads_updated', {
    adminId: admin.id,
    monetagEnabled: res.settings.monetagEnabled,
    topBannerEnabled: res.settings.topBannerEnabled,
  });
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
    const isAdmin = getRequestUser(request)?.role === 'admin';
    return reply
      .type('text/html; charset=utf-8')
      .send(renderPortalHtml(distDir, request.url, { isAdmin }));
  });

  fastify.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/') || request.url.startsWith('/ws/')) {
      return reply.code(404).send({ ok: false, error: 'Endpoint tidak ditemukan.' });
    }
    const cleanPath = request.url.split('?')[0] || '/';
    if (/\.[a-zA-Z0-9]{1,8}$/.test(cleanPath) && !cleanPath.endsWith('.html')) {
      return reply.code(404).send({ ok: false, error: 'File tidak ditemukan.' });
    }
    const isAdmin = getRequestUser(request)?.role === 'admin';
    return reply
      .type('text/html; charset=utf-8')
      .send(renderPortalHtml(distDir, cleanPath, { isAdmin }));
  });
} else {
  fastify.get('/', async () => ({
    ok: true,
    message: 'API JedaGim berjalan. Jalankan npm run build untuk menyajikan frontend dist/.',
  }));
}

await fastify.listen({ port: PORT, host: HOST });
console.log(`🚀 JedaGim siap di http://localhost:${PORT}`);
