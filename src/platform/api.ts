import type {
  AdminOverview,
  AdminUmkmItem,
  AdsSettings,
  CategoryItem,
  GameItem,
  PublicAdsConfig,
  SeoAuditReport,
  SeoSettings,
  UserPreferences,
  UserPublic,
} from './types.ts';

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T & { ok: boolean; error?: string }> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  });
  const data = (await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))) as T & {
    ok: boolean;
    error?: string;
  };
  return data;
}

export const api = {
  // Auth & Profile
  me: () => requestJson<{ user: UserPublic | null }>('/api/auth/me'),
  register: (payload: { email: string; password: string; displayName: string }) =>
    requestJson<{ user?: UserPublic }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    requestJson<{ user?: UserPublic }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => requestJson<{}>('/api/auth/logout', { method: 'POST' }),
  updateProfile: (payload: {
    displayName?: string;
    avatarColor?: string;
    bio?: string;
    preferences?: UserPreferences;
  }) =>
    requestJson<{ user?: UserPublic }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    requestJson<{}>('/api/profile/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Public Portal
  listCategories: () => requestJson<{ categories: CategoryItem[] }>('/api/categories'),
  listGames: (opts?: { category?: string; q?: string; limit?: number; offset?: number }) => {
    const params = new URLSearchParams();
    if (opts?.category && opts.category !== 'semua') params.set('category', opts.category);
    if (opts?.q?.trim()) params.set('q', opts.q.trim());
    if (opts?.limit !== undefined) params.set('limit', String(opts.limit));
    if (opts?.offset !== undefined) params.set('offset', String(opts.offset));
    const qs = params.toString();
    return requestJson<{
      games: GameItem[];
      total: number;
      limit: number;
      offset: number;
      hasMore: boolean;
    }>(`/api/games${qs ? `?${qs}` : ''}`);
  },
  getGame: (slug: string) =>
    requestJson<{ game?: GameItem }>(`/api/games/${encodeURIComponent(slug)}`),
  recordPlay: (slug: string) =>
    requestJson<{}>(`/api/games/${encodeURIComponent(slug)}/play`, { method: 'POST' }),

  // Admin
  adminOverview: () => requestJson<{ overview: AdminOverview }>('/api/admin/overview'),
  adminListGames: (opts?: {
    category?: string;
    status?: 'all' | 'visible' | 'hidden';
    q?: string;
    limit?: number;
    offset?: number;
  }) => {
    const params = new URLSearchParams();
    if (opts?.category && opts.category !== 'semua') params.set('category', opts.category);
    if (opts?.status && opts.status !== 'all') params.set('status', opts.status);
    if (opts?.q?.trim()) params.set('q', opts.q.trim());
    if (opts?.limit !== undefined) params.set('limit', String(opts.limit));
    if (opts?.offset !== undefined) params.set('offset', String(opts.offset));
    const qs = params.toString();
    return requestJson<{
      games: GameItem[];
      total: number;
      limit: number;
      offset: number;
      hasMore: boolean;
      categories: CategoryItem[];
    }>(`/api/admin/games${qs ? `?${qs}` : ''}`);
  },
  adminCreateGame: (payload: Record<string, unknown>) =>
    requestJson<{ game?: GameItem }>('/api/admin/games', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateGame: (id: string, payload: Record<string, unknown>) =>
    requestJson<{ game?: GameItem }>(`/api/admin/games/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminDeleteGame: (id: string) =>
    requestJson<{}>(`/api/admin/games/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminCreateCategory: (payload: { name: string; icon: string; sortOrder: number }) =>
    requestJson<{ category?: CategoryItem }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminDeleteCategory: (id: string) =>
    requestJson<{}>(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminListUmkm: () => requestJson<{ items: AdminUmkmItem[] }>('/api/admin/umkm'),
  adminToggleUmkm: (id: string, status: 'aktif' | 'nonaktif') =>
    requestJson<{ status?: 'aktif' | 'nonaktif' }>(`/api/admin/umkm/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  adminDeleteUmkm: (id: string) =>
    requestJson<{}>(`/api/admin/umkm/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminListUsers: () => requestJson<{ users: UserPublic[] }>('/api/admin/users'),
  adminGetSeo: () =>
    requestJson<{ settings: SeoSettings; audit: SeoAuditReport }>('/api/admin/seo'),
  adminUpdateSeo: (payload: Partial<SeoSettings>) =>
    requestJson<{ settings: SeoSettings; audit: SeoAuditReport }>('/api/admin/seo', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  publicSeo: () =>
    requestJson<{
      seo: {
        siteTitle: string;
        siteDescription: string;
        googleAnalyticsId: string;
        googleTagManagerId: string;
      };
    }>('/api/seo/public'),
  publicAds: () => requestJson<{ ads: PublicAdsConfig }>('/api/ads/public'),
  adminGetAds: () => requestJson<{ settings: AdsSettings }>('/api/admin/ads'),
  adminUpdateAds: (payload: Partial<AdsSettings>) =>
    requestJson<{ settings: AdsSettings }>('/api/admin/ads', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
