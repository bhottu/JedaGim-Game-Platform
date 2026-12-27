import './portal.css';
import { api } from './api.ts';
import { getLocale, initLocale, setLocale, subscribeLocale, t, type Locale } from './i18n.ts';
import type { UserPublic } from './types.ts';
import { esc, getInitials, syncUserPrefsToGameStorage } from './utils.ts';
import { brandMarkSvg, icons } from './icons.ts';
import { renderHomeView } from './views/HomeView.ts';
import { renderPlayView } from './views/PlayView.ts';
import { renderAuthView } from './views/AuthView.ts';
import { renderProfileView } from './views/ProfileView.ts';
import { renderAdminView } from './views/AdminView.ts';
import { renderSeoPage } from './views/SeoView.ts';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const app = document.getElementById('app') as HTMLElement;
let currentUser: UserPublic | null = null;

app.innerHTML = `
  <header class="navbar" id="navbar"></header>
  <main class="main-slot" id="main-slot"></main>
  <footer class="footer" id="footer"></footer>
`;

const navbarEl = document.getElementById('navbar')!;
const mainEl = document.getElementById('main-slot')!;
const footerEl = document.getElementById('footer')!;

function renderFooter() {
  footerEl.innerHTML = `<div><strong>JedaGim</strong> · ${esc(t('footer.tagline'))}</div>`;
}

function renderNavbar() {
  const path = window.location.pathname;
  const isHome = path === '/';
  const isProfile = path === '/profil';
  const isAdmin = path === '/admin';
  const isSeo = path === '/admin/seo';
  const locale = getLocale();

  const rightHtml = currentUser
    ? `
      ${
        currentUser.role === 'admin'
          ? `<button type="button" class="nav-btn ${isAdmin ? 'active' : ''} nav-btn-admin" data-nav="/admin">${icons.shield} ${esc(t('nav.admin'))}</button>
             <button type="button" class="nav-btn hide-mobile ${isSeo ? 'active' : ''}" data-nav="/admin/seo">${icons.chart} ${esc(t('nav.seo'))}</button>`
          : ''
      }
      <button type="button" class="nav-user ${isProfile ? 'active' : ''}" data-nav="/profil">
        <span class="avatar-xs" style="background:${esc(currentUser.avatarColor)}">${esc(getInitials(currentUser.displayName))}</span>
        <span class="hide-mobile">${esc(currentUser.displayName)}</span>
      </button>
      <button type="button" class="nav-btn" id="nav-logout">${esc(t('nav.logout'))}</button>
    `
    : `
      <button type="button" class="nav-btn" data-nav="/login">${esc(t('nav.login'))}</button>
      <button type="button" class="btn btn-sm btn-primary" data-nav="/register">${esc(t('nav.register'))}</button>
    `;

  navbarEl.innerHTML = `
    <div class="nav-inner">
      <button type="button" class="brand-link" data-nav="/">
        <span class="brand-logo">${brandMarkSvg(26)}</span>
        <span class="brand-text">Jeda<strong>Gim</strong></span>
      </button>
      <nav class="nav-links" aria-label="${esc(t('nav.aria'))}">
        <button type="button" class="nav-btn hide-mobile ${isHome ? 'active' : ''}" data-nav="/">${esc(t('nav.games'))}</button>
        <div class="lang-switch" role="group" aria-label="${esc(t('nav.langAria'))}">
          <button type="button" class="lang-opt ${locale === 'id' ? 'active' : ''}" data-lang="id" aria-pressed="${locale === 'id'}" title="Bahasa Indonesia">ID</button>
          <button type="button" class="lang-opt ${locale === 'en' ? 'active' : ''}" data-lang="en" aria-pressed="${locale === 'en'}" title="English">EN</button>
        </div>
        ${rightHtml}
      </nav>
    </div>
  `;

  navbarEl.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-nav');
      if (target) navigate(target);
    });
  });

  navbarEl.querySelectorAll('[data-lang]').forEach((el) => {
    el.addEventListener('click', () => {
      const next = el.getAttribute('data-lang') as Locale | null;
      if (next === 'id' || next === 'en') {
        setLocale(next);
      }
    });
  });

  navbarEl.querySelector('#nav-logout')?.addEventListener('click', async () => {
    await api.logout();
    currentUser = null;
    navigate('/');
  });
}

function navigate(path: string, replace = false) {
  if (replace) {
    window.history.replaceState({}, '', path);
  } else if (window.location.pathname + window.location.search !== path) {
    window.history.pushState({}, '', path);
  }
  void renderRoute();
}

async function renderRoute() {
  const path = window.location.pathname;
  const isPlay = path.startsWith('/play/');
  navbarEl.classList.toggle('hidden', isPlay);
  footerEl.classList.toggle('hidden', isPlay);
  renderNavbar();
  renderFooter();
  window.scrollTo({ top: 0 });

  if (path === '/login') {
    document.title = t('title.login');
    if (currentUser) {
      navigate('/', true);
      return;
    }
    renderAuthView(
      mainEl,
      'login',
      (user) => {
        currentUser = user;
        syncUserPrefsToGameStorage(user);
        renderNavbar();
      },
      navigate,
    );
    return;
  }

  if (path === '/register') {
    document.title = t('title.register');
    if (currentUser) {
      navigate('/', true);
      return;
    }
    renderAuthView(
      mainEl,
      'register',
      (user) => {
        currentUser = user;
        syncUserPrefsToGameStorage(user);
        renderNavbar();
      },
      navigate,
    );
    return;
  }

  if (path === '/profil') {
    document.title = t('title.profile');
    renderProfileView(
      mainEl,
      currentUser,
      (updated) => {
        currentUser = updated;
        renderNavbar();
      },
      navigate,
    );
    return;
  }

  if (path === '/admin/seo') {
    document.title = t('title.seo');
    await renderSeoPage(mainEl, currentUser, navigate);
    window.gtag?.('event', 'page_view', { page_path: path, page_title: document.title });
    return;
  }

  if (path === '/admin') {
    document.title = t('title.admin');
    await renderAdminView(mainEl, currentUser, navigate);
    window.gtag?.('event', 'page_view', { page_path: path, page_title: document.title });
    return;
  }

  if (isPlay) {
    let rawSlug = path.slice('/play/'.length);
    try {
      rawSlug = decodeURIComponent(rawSlug);
    } catch {
      rawSlug = '';
    }
    const slug = rawSlug.replace(/\/+$/, '');
    await renderPlayView(mainEl, slug, currentUser, navigate);
    return;
  }

  document.title = t('title.home');
  await renderHomeView(mainEl, { user: currentUser, navigate });
  window.gtag?.('event', 'page_view', { page_path: path, page_title: document.title });
}

window.addEventListener('popstate', () => {
  void renderRoute();
});

async function boot() {
  initLocale();
  subscribeLocale(() => {
    void renderRoute();
  });
  const me = await api.me();
  if (me.ok && me.user) {
    currentUser = me.user;
    syncUserPrefsToGameStorage(currentUser);
  }
  await renderRoute();
}

void boot();
