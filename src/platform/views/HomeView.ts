import { mountTopBannerSlot } from '../adSlot.ts';
import { api } from '../api.ts';
import { t, translateBadge, translateCategoryName } from '../i18n.ts';
import { categoryIconSvg, icons, orbitCoverArtSvg } from '../icons.ts';
import type { CategoryItem, GameItem, PublicAdsConfig, UserPublic } from '../types.ts';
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

const PAGE_SIZE = 30;

export async function renderHomeView(container: HTMLElement, deps: HomeViewDeps) {
  let activeCategory = 'semua';
  let searchQuery = '';
  let categories: CategoryItem[] = [];
  let games: GameItem[] = [];
  let heroGame: GameItem | null = null;
  let totalGames = 0;
  let hasMore = false;
  let isLoadingMore = false;
  let loadFailed = false;
  let requestSeq = 0;
  let adsConfig: PublicAdsConfig | null = null;

  container.innerHTML = `
    <div class="page-container">
      <div id="home-hero"></div>
      <div id="home-top-banner" class="hidden"></div>

      <section class="catalog-toolbar">
        <div class="catalog-heading">
          <h2>${esc(t('home.catalogTitle'))}</h2>
          <span class="muted-count" id="catalog-count">${esc(t('home.loading'))}</span>
        </div>
        <div class="search-box">
          <span class="search-icon">${icons.search}</span>
          <input
            type="search"
            id="home-search"
            placeholder="${esc(t('home.searchPlaceholder'))}"
            aria-label="${esc(t('home.searchAria'))}"
          />
        </div>
      </section>

      <div class="category-strip" id="category-strip"></div>

      <div class="games-grid" id="games-grid">
        <div class="skeleton-card">${esc(t('home.loadingList'))}</div>
      </div>

      <div class="catalog-load-more" id="catalog-load-more"></div>
    </div>
  `;

  const heroEl = container.querySelector('#home-hero')!;
  const topBannerEl = container.querySelector('#home-top-banner') as HTMLElement;
  const stripEl = container.querySelector('#category-strip')!;
  const gridEl = container.querySelector('#games-grid')!;
  const loadMoreEl = container.querySelector('#catalog-load-more')!;
  const countEl = container.querySelector('#catalog-count')!;
  const searchEl = container.querySelector('#home-search') as HTMLInputElement;

  const drawHero = () => {
    const featured = heroGame ?? games.find((g) => g.isFeatured) ?? games[0] ?? null;
    if (!featured) {
      heroEl.innerHTML = '';
      return;
    }
    const featuredCat = translateCategoryName(
      featured.categorySlug,
      featured.categoryName ?? featured.categorySlug,
    );
    heroEl.innerHTML = `
      <section class="hero-card">
        <div class="hero-content">
          <span class="hero-eyebrow">${esc(t('home.heroEyebrow', { category: featuredCat }))}</span>
          <h1 class="hero-title">${esc(featured.title)}</h1>
          <p class="hero-desc">${esc(featured.description || featured.subtitle)}</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-play="${esc(featured.slug)}">
              ${icons.play} ${esc(t('home.playBtn'))}
            </button>
            ${
              deps.user?.role === 'admin'
                ? `<button type="button" class="btn btn-outline" id="hero-admin-add">${icons.plus} ${esc(t('home.addGameBtn'))}</button>`
                : !deps.user
                  ? `<button type="button" class="btn btn-outline" id="hero-signup">${esc(t('home.signupFree'))}</button>`
                  : `<button type="button" class="btn btn-outline" id="hero-profile">${esc(t('home.profileBtn'))}</button>`
            }
            <span class="hero-stat">${esc(t('home.heroPlayed', { count: fmtNum(featured.playCount) }))}</span>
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
      { slug: 'semua', name: t('home.allGames'), count: totalVisible },
      ...categories.map((c) => ({
        slug: c.slug,
        name: translateCategoryName(c.slug, c.name),
        count: c.gameCount,
      })),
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

  const updateCountLabel = () => {
    countEl.textContent =
      games.length < totalGames
        ? t('home.countShowing', { shown: fmtNum(games.length), total: fmtNum(totalGames) })
        : t('home.countLabel', { count: fmtNum(totalGames) });
  };

  const renderGameCardHtml = (g: GameItem): string => `
    <article class="game-card" data-play="${esc(g.slug)}" role="button" tabindex="0" aria-label="${esc(t('home.cardAria', { title: g.title }))}">
      <div class="game-cover">
        ${renderCardVisual(g)}
        ${
          g.badge || g.isFeatured
            ? `<div class="game-cover-top">
                ${g.badge ? `<span class="badge ${getBadgeTone(g.badge)}">${esc(translateBadge(g.badge))}</span>` : '<span></span>'}
                ${g.isFeatured ? `<span class="badge badge-gold" title="${esc(t('home.featuredTooltip'))}">${icons.star}</span>` : ''}
              </div>`
            : ''
        }
        <span class="game-play-hover" aria-hidden="true">${icons.play}</span>
      </div>
      <div class="game-body">
        <h3 class="game-title">${esc(g.title)}</h3>
        <div class="game-cat-row">
          <span>${esc(translateCategoryName(g.categorySlug, g.categoryName ?? g.categorySlug))}</span>
          <span class="mono-dim">${esc(t('home.playsCount', { count: fmtNum(g.playCount) }))}</span>
        </div>
      </div>
    </article>`;

  const bindGameCard = (el: Element) => {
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
  };

  const drawLoadMore = () => {
    if (games.length === 0) {
      loadMoreEl.innerHTML = '';
      return;
    }
    if (loadFailed) {
      loadMoreEl.innerHTML = `<span class="load-more-note">${esc(t('home.loadError'))}</span>`;
      return;
    }
    if (isLoadingMore) {
      loadMoreEl.innerHTML = `
        <div class="scroll-loader" aria-live="polite">
          <span class="scroll-spinner" aria-hidden="true"></span>
          <span>${esc(t('home.loadingMore'))}</span>
        </div>
      `;
      return;
    }
    if (hasMore) {
      loadMoreEl.innerHTML = `<span class="load-more-note">${esc(t('home.countShowing', { shown: fmtNum(games.length), total: fmtNum(totalGames) }))}</span>`;
      return;
    }
    if (totalGames > PAGE_SIZE) {
      loadMoreEl.innerHTML = `<span class="load-more-note">${esc(t('home.allLoaded', { total: fmtNum(totalGames) }))}</span>`;
      return;
    }
    loadMoreEl.innerHTML = '';
  };

  const drawGrid = () => {
    updateCountLabel();
    if (games.length === 0) {
      gridEl.innerHTML = `
        <div class="empty-card" style="grid-column:1/-1">
          <h3>${esc(t('home.emptyTitle'))}</h3>
          <p>${esc(t('home.emptyDesc'))}</p>
          <button type="button" class="btn btn-outline" id="btn-reset-filter">${esc(t('home.resetFilter'))}</button>
        </div>
      `;
      gridEl.querySelector('#btn-reset-filter')?.addEventListener('click', () => {
        activeCategory = 'semua';
        searchQuery = '';
        searchEl.value = '';
        drawCategories();
        void refreshGames();
      });
      drawLoadMore();
      return;
    }

    const cards = games.map(renderGameCardHtml).join('');

    const comingSoonCard =
      activeCategory === 'semua' && !searchQuery && games.length <= 2
        ? `
        <article class="game-card game-card-soon">
          <div class="soon-body">
            <h3>${esc(t('home.soonTitle'))}</h3>
            <p>
              ${esc(deps.user?.role === 'admin' ? t('home.soonAdmin') : t('home.soonUser'))}
            </p>
            ${
              deps.user?.role === 'admin'
                ? `<button type="button" class="btn btn-outline btn-sm" id="soon-admin-btn">${icons.plus} ${esc(t('home.addGameBtn'))}</button>`
                : ''
            }
          </div>
        </article>`
        : '';

    gridEl.innerHTML = cards + comingSoonCard;
    gridEl.querySelectorAll('.game-card[data-play]').forEach(bindGameCard);
    gridEl.querySelector('#soon-admin-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      deps.navigate('/admin');
    });
    drawLoadMore();
  };

  const appendGameCards = (newItems: GameItem[]) => {
    if (newItems.length === 0) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = newItems.map(renderGameCardHtml).join('');
    tpl.content.querySelectorAll('.game-card[data-play]').forEach(bindGameCard);
    gridEl.appendChild(tpl.content);
  };

  const refreshGames = async () => {
    const seq = ++requestSeq;
    isLoadingMore = false;
    loadFailed = false;
    const res = await api.listGames({
      category: activeCategory,
      q: searchQuery,
      limit: PAGE_SIZE,
      offset: 0,
    });
    if (seq !== requestSeq) return;
    if (res.ok) {
      games = res.games;
      totalGames = res.total ?? res.games.length;
      hasMore = Boolean(res.hasMore);
      if (activeCategory === 'semua' && !searchQuery) {
        heroGame = games.find((g) => g.isFeatured) ?? games[0] ?? null;
        drawHero();
      }
      drawGrid();
      maybeAutoloadNext();
    } else {
      gridEl.innerHTML = `<div class="empty-card" style="grid-column:1/-1"><p>${esc(t('home.loadError'))}</p></div>`;
      loadMoreEl.innerHTML = '';
    }
  };

  const loadMoreGames = async () => {
    if (isLoadingMore || !hasMore || loadFailed) return;
    const seq = ++requestSeq;
    isLoadingMore = true;
    drawLoadMore();

    const res = await api.listGames({
      category: activeCategory,
      q: searchQuery,
      limit: PAGE_SIZE,
      offset: games.length,
    });
    if (seq !== requestSeq) return;
    isLoadingMore = false;

    if (res.ok) {
      const seen = new Set(games.map((g) => g.id));
      const added: GameItem[] = [];
      for (const item of res.games) {
        if (!seen.has(item.id)) {
          games.push(item);
          added.push(item);
          seen.add(item.id);
        }
      }
      totalGames = res.total ?? games.length;
      hasMore = Boolean(res.hasMore) && res.games.length > 0;
      appendGameCards(added);
      updateCountLabel();
      drawLoadMore();
      maybeAutoloadNext();
    } else {
      loadFailed = true;
      drawLoadMore();
    }
  };

  let scrollObserver: IntersectionObserver | null = null;
  const maybeAutoloadNext = () => {
    if (!hasMore || isLoadingMore || loadFailed) return;
    if (!loadMoreEl.isConnected) {
      scrollObserver?.disconnect();
      return;
    }
    const rect = loadMoreEl.getBoundingClientRect();
    if (rect.top <= window.innerHeight + 420) {
      void loadMoreGames();
    }
  };

  if (typeof IntersectionObserver !== 'undefined') {
    scrollObserver = new IntersectionObserver(
      (entries) => {
        if (!loadMoreEl.isConnected) {
          scrollObserver?.disconnect();
          return;
        }
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreGames();
        }
      },
      { rootMargin: '420px 0px', threshold: 0 },
    );
    scrollObserver.observe(loadMoreEl);
  }

  let searchDebounce: number | null = null;
  searchEl.addEventListener('input', () => {
    searchQuery = searchEl.value.trim();
    if (searchDebounce !== null) window.clearTimeout(searchDebounce);
    searchDebounce = window.setTimeout(() => void refreshGames(), 200);
  });

  const [catRes, gameRes, adsRes] = await Promise.all([
    api.listCategories(),
    api.listGames({ limit: PAGE_SIZE, offset: 0 }),
    api.publicAds(),
  ]);
  if (catRes.ok) categories = catRes.categories;
  if (gameRes.ok) {
    games = gameRes.games;
    totalGames = gameRes.total ?? gameRes.games.length;
    hasMore = Boolean(gameRes.hasMore);
    heroGame = games.find((g) => g.isFeatured) ?? games[0] ?? null;
  }
  if (adsRes.ok) adsConfig = adsRes.ads;

  drawHero();
  mountTopBannerSlot(topBannerEl, adsConfig, deps.user?.role === 'admin', deps.navigate);
  drawCategories();
  drawGrid();
  maybeAutoloadNext();
}
