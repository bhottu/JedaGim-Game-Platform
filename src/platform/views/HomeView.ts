import { api } from '../api.ts';
import { categoryIconSvg, icons, orbitCoverArtSvg } from '../icons.ts';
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
  if (game.slug === 'lepas-landas' || game.sourceType === 'internal') {
    return `<div class="game-cover-art">${orbitCoverArtSvg()}</div>`;
  }
  return `
    <div class="game-cover-art cover-fallback">
      ${icons.gamepad}
      <span>${esc(game.title)}</span>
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
          <h2>Katalog Gim</h2>
          <span class="muted-count" id="catalog-count">Memuat...</span>
        </div>
        <div class="search-box">
          <span class="search-icon">${icons.search}</span>
          <input
            type="search"
            id="home-search"
            placeholder="Cari judul gim..."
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
      <section class="hero-card">
        <div class="hero-content">
          <span class="hero-eyebrow">Pilihan Utama · ${esc(featured.categoryName ?? featured.categorySlug)}</span>
          <h1 class="hero-title">${esc(featured.title)}</h1>
          <p class="hero-desc">${esc(featured.description || featured.subtitle)}</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-play="${esc(featured.slug)}">
              ${icons.play} Mainkan
            </button>
            ${
              deps.user?.role === 'admin'
                ? `<button type="button" class="btn btn-outline" id="hero-admin-add">${icons.plus} Tambah Gim</button>`
                : !deps.user
                  ? `<button type="button" class="btn btn-outline" id="hero-signup">Daftar Gratis</button>`
                  : `<button type="button" class="btn btn-outline" id="hero-profile">Profil</button>`
            }
            <span class="hero-stat">${fmtNum(featured.playCount)} kali dimainkan</span>
          </div>
        </div>
        <div class="hero-visual" data-play="${esc(featured.slug)}">
          ${renderCardVisual(featured)}
        </div>
      </section>
    `;

    heroEl.querySelectorAll('[data-play]').forEach((el) => {
      el.addEventListener('click', () => {
        const slug = el.getAttribute('data-play');
        if (slug) deps.navigate(`/play/${slug}`);
      });
    });
    heroEl.querySelector('#hero-admin-add')?.addEventListener('click', () => deps.navigate('/admin'));
    heroEl.querySelector('#hero-signup')?.addEventListener('click', () => deps.navigate('/register'));
    heroEl.querySelector('#hero-profile')?.addEventListener('click', () => deps.navigate('/profil'));
  };

  const drawCategories = () => {
    const totalVisible = categories.reduce((sum, c) => sum + c.gameCount, 0);
    const pills = [
      { slug: 'semua', name: 'Semua Gim', count: totalVisible },
      ...categories.map((c) => ({ slug: c.slug, name: c.name, count: c.gameCount })),
    ];
    stripEl.innerHTML = pills
      .map(
        (p) => `
        <button
          type="button"
          class="cat-pill ${activeCategory === p.slug ? 'active' : ''}"
          data-cat="${esc(p.slug)}"
        >
          <span class="cat-svg">${categoryIconSvg(p.slug)}</span>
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
    countEl.textContent = `${games.length} gim`;
    if (games.length === 0) {
      gridEl.innerHTML = `
        <div class="empty-card" style="grid-column:1/-1">
          <h3>Tidak ada gim yang cocok</h3>
          <p>Pilih kategori lain atau hapus kata kunci pencarian.</p>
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
        <article class="game-card" data-play="${esc(g.slug)}" role="button" tabindex="0" aria-label="Mainkan ${esc(g.title)}">
          <div class="game-cover">
            ${renderCardVisual(g)}
            ${
              g.badge || g.isFeatured
                ? `<div class="game-cover-top">
                    ${g.badge ? `<span class="badge ${getBadgeTone(g.badge)}">${esc(g.badge)}</span>` : '<span></span>'}
                    ${g.isFeatured ? `<span class="badge badge-gold" title="Pilihan Utama">${icons.star}</span>` : ''}
                  </div>`
                : ''
            }
            <span class="game-play-hover" aria-hidden="true">${icons.play}</span>
          </div>
          <div class="game-body">
            <h3 class="game-title">${esc(g.title)}</h3>
            <div class="game-cat-row">
              <span>${esc(g.categoryName ?? g.categorySlug)}</span>
              <span class="mono-dim">${fmtNum(g.playCount)} main</span>
            </div>
          </div>
        </article>`,
      )
      .join('');

    const comingSoonCard =
      activeCategory === 'semua' && !searchQuery && games.length <= 2
        ? `
        <article class="game-card game-card-soon">
          <div class="soon-body">
            <h3>Gim Baru Segera Hadir</h3>
            <p>
              ${
                deps.user?.role === 'admin'
                  ? 'Tambahkan gim web baru lewat URL iframe di Dashboard Admin.'
                  : 'Nantikan rilis gim arcade, petualangan, balapan, dan strategi berikutnya di JedaGim.'
              }
            </p>
            ${
              deps.user?.role === 'admin'
                ? `<button type="button" class="btn btn-outline btn-sm" id="soon-admin-btn">${icons.plus} Tambah Gim</button>`
                : ''
            }
          </div>
        </article>`
        : '';

    gridEl.innerHTML = cards + comingSoonCard;

    gridEl.querySelectorAll('.game-card[data-play]').forEach((el) => {
      const go = () => {
        const slug = el.getAttribute('data-play');
        if (slug) deps.navigate(`/play/${slug}`);
      };
      el.addEventListener('click', go);
      el.addEventListener('keydown', (ev) => {
        const key = (ev as KeyboardEvent).key;
        if (key === 'Enter' || key === ' ') {
          ev.preventDefault();
          go();
        }
      });
    });
    gridEl.querySelector('#soon-admin-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      deps.navigate('/admin');
    });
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
      gridEl.innerHTML = `<div class="empty-card" style="grid-column:1/-1"><p>Gagal memuat daftar gim.</p></div>`;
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
