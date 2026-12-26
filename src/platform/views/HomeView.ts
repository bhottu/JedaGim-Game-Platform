import { api } from '../api.ts';
import type { CategoryItem, GameItem, UserPublic } from '../types.ts';
import { esc, fmtNum, safeThumb } from '../utils.ts';

export interface HomeViewDeps {
  user: UserPublic | null;
  navigate: (path: string) => void;
}

function getBadgeTone(badge: string): string {
  if (/POPULER|HOT|TRENDING/i.test(badge)) return 'badge-amber';
  if (/BARU|NEW/i.test(badge)) return 'badge-green';
  return 'badge-cyan';
}

function renderCardVisual(game: GameItem): string {
  const thumb = safeThumb(game.thumbnailUrl);
  if (thumb) {
    return `<img class="game-cover-img" src="${esc(thumb)}" alt="${esc(game.title)}" loading="lazy" />`;
  }
  const icon = game.categoryIcon || (game.sourceType === 'internal' ? '🚀' : '🎮');
  return `
    <div class="game-cover-art" style="background:
      radial-gradient(circle at 24% 28%, ${esc(game.accentColor)}66 0%, transparent 52%),
      radial-gradient(circle at 80% 72%, rgba(251, 191, 36, 0.32) 0%, transparent 48%),
      linear-gradient(135deg, #07122b 0%, #0f1e45 60%, #061024 100%);">
      <div class="cover-stars"></div>
      <span class="cover-icon">${esc(icon)}</span>
    </div>
  `;
}

export async function renderHomeView(container: HTMLElement, deps: HomeViewDeps) {
  let activeCategory = 'semua';
  let searchQuery = '';
  let categories: CategoryItem[] = [];
  let games: GameItem[] = [];

  container.innerHTML = `
    <div class="page-container">
      <div id="home-hero"></div>

      <section class="catalog-toolbar">
        <div class="catalog-heading">
          <h2>Daftar Gim</h2>
          <span class="muted-count" id="catalog-count">Memuat...</span>
        </div>
        <div class="search-box">
          <span class="search-icon">🔍</span>
          <input
            type="search"
            id="home-search"
            placeholder="Cari judul atau deskripsi gim..."
            aria-label="Cari gim"
          />
        </div>
      </section>

      <div class="category-strip" id="category-strip"></div>

      <div class="games-grid" id="games-grid">
        <div class="skeleton-card">Memuat daftar gim...</div>
      </div>
    </div>
  `;

  const heroEl = container.querySelector('#home-hero')!;
  const stripEl = container.querySelector('#category-strip')!;
  const gridEl = container.querySelector('#games-grid')!;
  const countEl = container.querySelector('#catalog-count')!;
  const searchEl = container.querySelector('#home-search') as HTMLInputElement;

  const drawHero = () => {
    const featured = games.find((g) => g.isFeatured) ?? games[0] ?? null;
    if (!featured) {
      heroEl.innerHTML = '';
      return;
    }
    heroEl.innerHTML = `
      <section class="hero-card" style="--accent:${esc(featured.accentColor)}">
        <div class="hero-glow"></div>
        <div class="hero-content">
          <div class="hero-badges">
            <span class="badge badge-gold">★ GIM UNGGULAN</span>
            ${featured.badge ? `<span class="badge ${getBadgeTone(featured.badge)}">${esc(featured.badge)}</span>` : ''}
            <span class="badge badge-ghost">${esc(featured.categoryIcon ?? '🎮')} ${esc(featured.categoryName ?? featured.categorySlug)}</span>
          </div>
          <h1 class="hero-title">${esc(featured.title)}</h1>
          <p class="hero-desc">${esc(featured.description || featured.subtitle)}</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary btn-lg" data-play="${esc(featured.slug)}">
              ▶ Mainkan Sekarang
            </button>
            ${
              deps.user?.role === 'admin'
                ? `<button type="button" class="btn btn-outline" id="hero-admin-add">+ Tambah Gim via URL</button>`
                : !deps.user
                  ? `<button type="button" class="btn btn-outline" id="hero-signup">Daftar & Simpan Profil</button>`
                  : `<button type="button" class="btn btn-outline" id="hero-profile">Profil & Pengaturan</button>`
            }
          </div>
          <div class="hero-meta">
            <span>🎮 ${fmtNum(featured.playCount)}× dimainkan</span>
            <span>⚡ Langsung di Browser</span>
            <span>📱 Mobile & Desktop</span>
          </div>
        </div>
        <div class="hero-visual">
          ${renderCardVisual(featured)}
        </div>
      </section>
    `;

    heroEl.querySelector('[data-play]')?.addEventListener('click', (e) => {
      const slug = (e.currentTarget as HTMLElement).getAttribute('data-play');
      if (slug) deps.navigate(`/play/${slug}`);
    });
    heroEl.querySelector('#hero-admin-add')?.addEventListener('click', () => deps.navigate('/admin'));
    heroEl.querySelector('#hero-signup')?.addEventListener('click', () => deps.navigate('/register'));
    heroEl.querySelector('#hero-profile')?.addEventListener('click', () => deps.navigate('/profil'));
  };

  const drawCategories = () => {
    const totalVisible = categories.reduce((sum, c) => sum + c.gameCount, 0);
    const pills = [
      { slug: 'semua', icon: '🌌', name: 'Semua Gim', count: totalVisible },
      ...categories.map((c) => ({ slug: c.slug, icon: c.icon, name: c.name, count: c.gameCount })),
    ];
    stripEl.innerHTML = pills
      .map(
        (p) => `
        <button
          type="button"
          class="cat-pill ${activeCategory === p.slug ? 'active' : ''}"
          data-cat="${esc(p.slug)}"
        >
          <span>${esc(p.icon)}</span>
          <span>${esc(p.name)}</span>
          <small>${p.count}</small>
        </button>`,
      )
      .join('');

    stripEl.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.getAttribute('data-cat') || 'semua';
        drawCategories();
        void refreshGames();
      });
    });
  };

  const drawGrid = () => {
    countEl.textContent = `${games.length} gim tersedia`;
    if (games.length === 0) {
      gridEl.innerHTML = `
        <div class="empty-card">
          <div class="empty-icon">🛸</div>
          <h3>Belum ada gim di kategori ini</h3>
          <p>Coba pilih kategori lain atau hapus kata kunci pencarian.</p>
          <button type="button" class="btn btn-outline" id="btn-reset-filter">Tampilkan Semua Gim</button>
        </div>
      `;
      gridEl.querySelector('#btn-reset-filter')?.addEventListener('click', () => {
        activeCategory = 'semua';
        searchQuery = '';
        searchEl.value = '';
        drawCategories();
        void refreshGames();
      });
      return;
    }

    const cards = games
      .map(
        (g) => `
        <article class="game-card" style="--accent:${esc(g.accentColor)}">
          <div class="game-cover" data-play="${esc(g.slug)}">
            ${renderCardVisual(g)}
            ${
              g.badge || g.isFeatured
                ? `<div class="game-cover-top">
                    ${g.badge ? `<span class="badge ${getBadgeTone(g.badge)}">${esc(g.badge)}</span>` : '<span></span>'}
                    ${g.isFeatured ? '<span class="badge badge-gold">★</span>' : ''}
                  </div>`
                : ''
            }
          </div>
          <div class="game-body">
            <div class="game-cat-row">
              <span>${esc(g.categoryIcon ?? '🎮')} ${esc(g.categoryName ?? g.categorySlug)}</span>
              <span class="mono-dim">${fmtNum(g.playCount)} main</span>
            </div>
            <h3 class="game-title">${esc(g.title)}</h3>
            <p class="game-sub">${esc(g.subtitle || g.description)}</p>
            <button type="button" class="btn btn-primary btn-block" data-play="${esc(g.slug)}">
              ▶ Mainkan
            </button>
          </div>
        </article>`,
      )
      .join('');

    const comingSoonCard =
      activeCategory === 'semua' && !searchQuery && games.length <= 2
        ? `
        <article class="game-card game-card-soon">
          <div class="soon-body">
            <div class="soon-icon">✨</div>
            <h3>Gim Baru Segera Hadir</h3>
            <p>
              ${
                deps.user?.role === 'admin'
                  ? 'Anda bisa langsung menambahkan gim web-based baru lewat URL iframe di Dashboard Admin.'
                  : 'Nantikan rilis gim arcade, petualangan, balapan, dan strategi berikutnya di JedaGim.'
              }
            </p>
            ${
              deps.user?.role === 'admin'
                ? `<button type="button" class="btn btn-outline" id="soon-admin-btn">+ Tambah Gim via URL</button>`
                : `<span class="badge badge-ghost">Roadmap Portal</span>`
            }
          </div>
        </article>`
        : '';

    gridEl.innerHTML = cards + comingSoonCard;

    gridEl.querySelectorAll('[data-play]').forEach((el) => {
      el.addEventListener('click', () => {
        const slug = el.getAttribute('data-play');
        if (slug) deps.navigate(`/play/${slug}`);
      });
    });
    gridEl.querySelector('#soon-admin-btn')?.addEventListener('click', () => deps.navigate('/admin'));
  };

  const refreshGames = async () => {
    const res = await api.listGames({ category: activeCategory, q: searchQuery });
    if (res.ok) {
      games = res.games;
      if (activeCategory === 'semua' && !searchQuery) {
        drawHero();
      }
      drawGrid();
    } else {
      gridEl.innerHTML = `<div class="empty-card"><p>Gagal memuat daftar gim.</p></div>`;
    }
  };

  let searchDebounce: number | null = null;
  searchEl.addEventListener('input', () => {
    searchQuery = searchEl.value.trim();
    if (searchDebounce !== null) window.clearTimeout(searchDebounce);
    searchDebounce = window.setTimeout(() => void refreshGames(), 200);
  });

  const [catRes, gameRes] = await Promise.all([api.listCategories(), api.listGames()]);
  if (catRes.ok) categories = catRes.categories;
  if (gameRes.ok) games = gameRes.games;

  drawHero();
  drawCategories();
  drawGrid();
}
