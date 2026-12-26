import './portal.css';
import { api } from './api.ts';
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
  <footer class="footer" id="footer">
    <div><strong>JedaGim</strong> · Portal Gim Web Instan & UMKM</div>
  </footer>
`;

const navbarEl = document.getElementById('navbar')!;
const mainEl = document.getElementById('main-slot')!;
const footerEl = document.getElementById('footer')!;

function renderNavbar() {
  const path = window.location.pathname;
  const isHome = path === '/';
  const isProfile = path === '/profil';
  const isAdmin = path === '/admin';
  const isSeo = path === '/admin/seo';

  const rightHtml = currentUser
    ? `
      ${
        currentUser.role === 'admin'
          ? `<button type="button" class="nav-btn ${isAdmin ? 'active' : ''} nav-btn-admin" data-nav="/admin">${icons.shield} Admin</button>
             <button type="button" class="nav-btn hide-mobile ${isSeo ? 'active' : ''}" data-nav="/admin/seo">${icons.chart} SEO</button>`
          : ''
      }
      <button type="button" class="nav-user ${isProfile ? 'active' : ''}" data-nav="/profil">
        <span class="avatar-xs" style="background:${esc(currentUser.avatarColor)}">${esc(getInitials(currentUser.displayName))}</span>
        <span class="hide-mobile">${esc(currentUser.displayName)}</span>
      </button>
      <button type="button" class="nav-btn" id="nav-logout">Keluar</button>
    `
    : `
      <button type="button" class="nav-btn" data-nav="/login">Masuk</button>
      <button type="button" class="btn btn-sm btn-primary" data-nav="/register">Daftar</button>
    `;

  navbarEl.innerHTML = `
    <div class="nav-inner">
      <button type="button" class="brand-link" data-nav="/">
        <span class="brand-logo">${brandMarkSvg(26)}</span>
        <span class="brand-text">Jeda<strong>Gim</strong></span>
      </button>
      <nav class="nav-links" aria-label="Navigasi utama">
        <button type="button" class="nav-btn hide-mobile ${isHome ? 'active' : ''}" data-nav="/">Daftar Gim</button>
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

  navbarEl.querySelector('#nav-logout')?.addEventListener('click', async () => {
    await api.logout();
    currentUser = null;
    navigate('/');
  });
}

function navigate(path: string, replace = false) {
  if (replace) {
    window.history.replaceState({}, '', path);
  } else if (window.location.pathname !== path) {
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
  window.scrollTo({ top: 0 });

  if (path === '/login') {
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
    await renderSeoPage(mainEl, currentUser, navigate);
    window.gtag?.('event', 'page_view', { page_path: path, page_title: document.title });
    return;
  }

  if (path === '/admin') {
    await renderAdminView(mainEl, currentUser, navigate);
    window.gtag?.('event', 'page_view', { page_path: path, page_title: document.title });
    return;
  }

  if (isPlay) {
    const slug = decodeURIComponent(path.slice('/play/'.length)).replace(/\/+$/, '');
    await renderPlayView(mainEl, slug, currentUser, navigate);
    return;
  }

  await renderHomeView(mainEl, { user: currentUser, navigate });
  window.gtag?.('event', 'page_view', { page_path: path, page_title: document.title });
}

window.addEventListener('popstate', () => {
  void renderRoute();
});

async function boot() {
  const me = await api.me();
  if (me.ok && me.user) {
    currentUser = me.user;
    syncUserPrefsToGameStorage(currentUser);
  }
  await renderRoute();
}

void boot();
