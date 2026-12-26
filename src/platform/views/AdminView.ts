import { api } from '../api.ts';
import { t, translateCategoryName } from '../i18n.ts';
import { icons } from '../icons.ts';
import type {
  AdminOverview,
  AdminUmkmItem,
  CategoryItem,
  GameItem,
  UserPublic,
} from '../types.ts';
import { esc, fmtDate, fmtNum, getInitials, safeThumb, safeUrl } from '../utils.ts';
import { renderAdsAdminPanel } from './AdsAdminView.ts';
import { renderSeoPanel } from './SeoView.ts';

type AdminTab = 'games' | 'categories' | 'umkm' | 'users' | 'ads' | 'seo';

export async function renderAdminView(
  container: HTMLElement,
  user: UserPublic | null,
  navigate: (path: string) => void,
) {
  if (!user) {
    navigate('/login');
    return;
  }
  if (user.role !== 'admin') {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-card">
          <div class="empty-icon">🛡️</div>
          <h2>${esc(t('admin.forbiddenTitle'))}</h2>
          <p>${esc(t('admin.forbiddenDesc'))}</p>
          <div class="hero-actions" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="go-home">${esc(t('admin.backHome'))}</button>
            <button type="button" class="btn btn-outline" id="go-prof">${esc(t('admin.openProfile'))}</button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#go-home')?.addEventListener('click', () => navigate('/'));
    container.querySelector('#go-prof')?.addEventListener('click', () => navigate('/profil'));
    return;
  }

  const qpTab = new URLSearchParams(window.location.search).get('tab');
  let activeTab: AdminTab =
    qpTab === 'ads' || qpTab === 'monetag'
      ? 'ads'
      : qpTab === 'categories' || qpTab === 'umkm' || qpTab === 'users' || qpTab === 'seo'
        ? qpTab
        : 'games';
  let overview: AdminOverview | null = null;
  let games: GameItem[] = [];
  let categories: CategoryItem[] = [];
  let umkmItems: AdminUmkmItem[] = [];
  let users: UserPublic[] = [];
  let editingGame: GameItem | null = null;
  let showGameForm = false;

  container.innerHTML = `
    <div class="page-container">
      <div class="page-head">
        <div>
          <h1>${esc(t('admin.title'))}</h1>
          <p>${esc(t('admin.subtitle'))}</p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn btn-primary" id="adm-new-game">${esc(t('admin.newGameBtn'))}</button>
          <button type="button" class="btn btn-outline" id="adm-view-site">${esc(t('admin.viewSiteBtn'))}</button>
        </div>
      </div>

      <div class="kpi-grid" id="adm-kpis"></div>

      <div class="admin-tabs">
        <button type="button" class="tab-pill ${activeTab === 'games' ? 'active' : ''}" data-tab="games">${esc(t('admin.tabGames'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'categories' ? 'active' : ''}" data-tab="categories">${esc(t('admin.tabCategories'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'umkm' ? 'active' : ''}" data-tab="umkm">${esc(t('admin.tabUmkm'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'users' ? 'active' : ''}" data-tab="users">${esc(t('admin.tabUsers'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'ads' ? 'active' : ''}" data-tab="ads">${esc(t('admin.tabAds'))}</button>
        <button type="button" class="tab-pill ${activeTab === 'seo' ? 'active' : ''}" data-tab="seo">${esc(t('admin.tabSeo'))}</button>
      </div>

      <div id="adm-content"></div>
      <div id="adm-modal-host"></div>
    </div>
  `;

  const kpisEl = container.querySelector('#adm-kpis')!;
  const contentEl = container.querySelector('#adm-content')!;
  const modalHost = container.querySelector('#adm-modal-host')!;

  container.querySelector('#adm-view-site')?.addEventListener('click', () => navigate('/'));
  container.querySelector('#adm-new-game')?.addEventListener('click', () => {
    editingGame = null;
    showGameForm = true;
    openGameModal();
  });

  const drawKpis = () => {
    if (!overview) return;
    kpisEl.innerHTML = `
      <div class="kpi-card"><span>${esc(t('admin.kpiTotalGames'))}</span><strong>${fmtNum(overview.totalGames)}</strong></div>
      <div class="kpi-card kpi-green"><span>${esc(t('admin.kpiVisible'))}</span><strong>${fmtNum(overview.visibleGames)}</strong></div>
      <div class="kpi-card kpi-amber"><span>${esc(t('admin.kpiHidden'))}</span><strong>${fmtNum(overview.hiddenGames)}</strong></div>
      <div class="kpi-card"><span>${esc(t('admin.kpiPlays'))}</span><strong>${fmtNum(overview.totalPlays)}</strong></div>
      <div class="kpi-card"><span>${esc(t('admin.kpiUsers'))}</span><strong>${fmtNum(overview.totalUsers)}</strong></div>
      <div class="kpi-card"><span>${esc(t('admin.kpiUmkm'))}</span><strong>${overview.activeUmkm} / ${fmtNum(overview.totalImpressions)}</strong></div>
    `;
  };

  const refreshAll = async () => {
    const [ovRes, gRes, uRes, usrRes] = await Promise.all([
      api.adminOverview(),
      api.adminListGames(),
      api.adminListUmkm(),
      api.adminListUsers(),
    ]);
    if (ovRes.ok) overview = ovRes.overview;
    if (gRes.ok) {
      games = gRes.games;
      categories = gRes.categories;
    }
    if (uRes.ok) umkmItems = uRes.items;
    if (usrRes.ok) users = usrRes.users;
    drawKpis();
    drawActiveTab();
  };

  const openGameModal = () => {
    if (!showGameForm) {
      modalHost.innerHTML = '';
      return;
    }
    const g = editingGame;
    const defaultCat = g?.categorySlug ?? categories[0]?.slug ?? 'arcade';
    const isEmbed = (g?.sourceType ?? 'embed') === 'embed';

    modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card modal-lg">
          <div class="modal-head">
            <h3>${esc(g ? t('admin.modalEditTitle') : t('admin.modalNewTitle'))}</h3>
            <button type="button" class="btn btn-sm btn-outline" id="gm-close">✕</button>
          </div>
          <form id="gm-form" class="form-stack">
            <div class="form-row-2">
              <label class="field">
                <span>${esc(t('admin.fieldTitle'))}</span>
                <input type="text" id="gm-title" maxlength="64" required value="${esc(g?.title ?? '')}" placeholder="${esc(t('admin.fieldTitlePh'))}" />
              </label>
              <label class="field">
                <span>${esc(t('admin.fieldSlug'))}</span>
                <input type="text" id="gm-slug" maxlength="48" value="${esc(g?.slug ?? '')}" placeholder="${esc(t('admin.fieldSlugPh'))}" />
              </label>
            </div>

            <div class="form-row-2">
              <label class="field">
                <span>${esc(t('admin.fieldSource'))}</span>
                <select id="gm-source">
                  <option value="embed" ${isEmbed ? 'selected' : ''}>${esc(t('admin.sourceEmbedOpt'))}</option>
                  <option value="internal" ${!isEmbed ? 'selected' : ''}>${esc(t('admin.sourceInternalOpt'))}</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(t('admin.fieldCategory'))}</span>
                <select id="gm-cat">
                  ${categories
                    .map(
                      (c) =>
                        `<option value="${esc(c.slug)}" ${c.slug === defaultCat ? 'selected' : ''}>${esc(c.icon)} ${esc(translateCategoryName(c.slug, c.name))}</option>`,
                    )
                    .join('')}
                </select>
              </label>
            </div>

            <label class="field">
              <span>${esc(t('admin.fieldUrl'))}</span>
              <input type="text" id="gm-url" required value="${esc(g?.gameUrl ?? '')}" placeholder="${esc(t('admin.fieldUrlPh'))}" />
            </label>

            <label class="field">
              <span>${esc(t('admin.fieldSub'))}</span>
              <input type="text" id="gm-sub" maxlength="90" value="${esc(g?.subtitle ?? '')}" placeholder="${esc(t('admin.fieldSubPh'))}" />
            </label>

            <label class="field">
              <span>${esc(t('admin.fieldDesc'))}</span>
              <textarea id="gm-desc" rows="3" maxlength="500" placeholder="${esc(t('admin.fieldDescPh'))}">${esc(g?.description ?? '')}</textarea>
            </label>

            <div class="form-row-3">
              <label class="field">
                <span>${esc(t('admin.fieldThumb'))}</span>
                <input type="text" id="gm-thumb" value="${esc(g?.thumbnailUrl ?? '')}" placeholder="${esc(t('admin.fieldThumbPh'))}" />
              </label>
              <label class="field">
                <span>${esc(t('admin.fieldBadge'))}</span>
                <input type="text" id="gm-badge" maxlength="24" value="${esc(g?.badge ?? '')}" placeholder="${esc(t('admin.fieldBadgePh'))}" />
              </label>
              <label class="field">
                <span>${esc(t('admin.fieldColorOrder'))}</span>
                <div class="inline-pair">
                  <input type="color" id="gm-color" value="${esc(g?.accentColor ?? '#38bdf8')}" style="width:48px;padding:2px" />
                  <input type="number" id="gm-order" value="${g?.sortOrder ?? 10}" style="width:74px" />
                </div>
              </label>
            </div>

            <div class="check-group">
              <label class="check-row">
                <input type="checkbox" id="gm-visible" ${(g ? g.isVisible : true) ? 'checked' : ''} />
                <span>${esc(t('admin.fieldVisible'))}</span>
              </label>
              <label class="check-row">
                <input type="checkbox" id="gm-featured" ${g?.isFeatured ? 'checked' : ''} />
                <span>${esc(t('admin.fieldFeatured'))}</span>
              </label>
            </div>

            <div id="gm-msg"></div>
            <div class="modal-actions">
              <button type="button" class="btn btn-outline" id="gm-cancel">${esc(t('admin.cancel'))}</button>
              <button type="submit" class="btn btn-primary">${esc(g ? t('admin.saveChanges') : t('admin.addGameSubmit'))}</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const close = () => {
      showGameForm = false;
      editingGame = null;
      modalHost.innerHTML = '';
    };
    modalHost.querySelector('#gm-close')?.addEventListener('click', close);
    modalHost.querySelector('#gm-cancel')?.addEventListener('click', close);

    modalHost.querySelector('#gm-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = modalHost.querySelector('#gm-msg')!;
      const payload = {
        title: (modalHost.querySelector('#gm-title') as HTMLInputElement).value.trim(),
        slug: (modalHost.querySelector('#gm-slug') as HTMLInputElement).value.trim(),
        sourceType: (modalHost.querySelector('#gm-source') as HTMLSelectElement).value,
        categorySlug: (modalHost.querySelector('#gm-cat') as HTMLSelectElement).value,
        gameUrl: (modalHost.querySelector('#gm-url') as HTMLInputElement).value.trim(),
        subtitle: (modalHost.querySelector('#gm-sub') as HTMLInputElement).value.trim(),
        description: (modalHost.querySelector('#gm-desc') as HTMLTextAreaElement).value.trim(),
        thumbnailUrl: (modalHost.querySelector('#gm-thumb') as HTMLInputElement).value.trim(),
        badge: (modalHost.querySelector('#gm-badge') as HTMLInputElement).value.trim(),
        accentColor: (modalHost.querySelector('#gm-color') as HTMLInputElement).value,
        sortOrder: Number((modalHost.querySelector('#gm-order') as HTMLInputElement).value || 10),
        isVisible: (modalHost.querySelector('#gm-visible') as HTMLInputElement).checked,
        isFeatured: (modalHost.querySelector('#gm-featured') as HTMLInputElement).checked,
      };
      const res = g
        ? await api.adminUpdateGame(g.id, payload)
        : await api.adminCreateGame(payload);
      if (!res.ok) {
        msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('admin.saveGameErr'))}</div>`;
        return;
      }
      close();
      await refreshAll();
    });
  };

  const drawGamesTab = () => {
    const rows = games
      .map((g) => {
        const thumb = safeThumb(g.thumbnailUrl);
        return `
        <tr class="${g.isVisible ? '' : 'row-hidden'}">
          <td>
            <div class="tbl-game-cell">
              ${
                thumb
                  ? `<img class="tbl-thumb" src="${esc(thumb)}" alt="" />`
                  : `<div class="tbl-thumb-fallback" style="background:${esc(g.accentColor)}33;border-color:${esc(g.accentColor)}">${icons.gamepad}</div>`
              }
              <div class="tbl-game-meta">
                <strong class="tbl-game-title" title="${esc(g.title)}">${esc(g.title)}</strong>
                <div class="muted-small mono-dim tbl-game-url" title="/play/${esc(g.slug)} · ${esc(g.gameUrl)}">/play/${esc(g.slug)} · ${esc(g.gameUrl)}</div>
              </div>
            </div>
          </td>
          <td>${esc(translateCategoryName(g.categorySlug, g.categoryName ?? g.categorySlug))}</td>
          <td><span class="badge ${g.sourceType === 'internal' ? 'badge-cyan' : 'badge-amber'}">${esc(g.sourceType === 'internal' ? t('admin.sourceInternal') : t('admin.sourceEmbed'))}</span></td>
          <td>
            <span class="badge ${g.isVisible ? 'badge-green' : 'badge-red'}">
              ${esc(g.isVisible ? t('admin.statusVisible') : t('admin.statusHidden'))}
            </span>
            ${g.isFeatured ? '<span class="badge badge-gold">★</span>' : ''}
          </td>
          <td class="num">${fmtNum(g.playCount)}</td>
          <td class="actions-col">
            <div class="tbl-actions">
              <button type="button" class="btn btn-icon ${g.isVisible ? 'btn-outline' : 'btn-icon-hidden'}" data-toggle-vis="${esc(g.id)}" data-vis="${g.isVisible ? '1' : '0'}" title="${esc(g.isVisible ? t('admin.actionHideTitle') : t('admin.actionShowTitle'))}" aria-label="${esc(g.isVisible ? t('admin.actionHideAria') : t('admin.actionShowAria'))}">
                ${g.isVisible ? icons.eye : icons.eyeOff}
              </button>
              <button type="button" class="btn btn-icon btn-outline ${g.isFeatured ? 'btn-icon-star' : ''}" data-toggle-feat="${esc(g.id)}" data-feat="${g.isFeatured ? '1' : '0'}" title="${esc(g.isFeatured ? t('admin.actionUnfeatTitle') : t('admin.actionFeatTitle'))}" aria-label="${esc(t('admin.actionFeatAria'))}">
                ${g.isFeatured ? icons.star : icons.starOutline}
              </button>
              <button type="button" class="btn btn-icon btn-outline" data-preview="${esc(g.slug)}" title="${esc(t('admin.actionPreviewTitle'))}" aria-label="${esc(t('admin.actionPreviewAria'))}">
                ${icons.play}
              </button>
              <button type="button" class="btn btn-icon btn-outline" data-edit="${esc(g.id)}" title="${esc(t('admin.actionEditTitle'))}" aria-label="${esc(t('admin.actionEditAria'))}">
                ${icons.edit}
              </button>
              <button type="button" class="btn btn-icon btn-danger" data-del="${esc(g.id)}" data-title="${esc(g.title)}" title="${esc(t('admin.actionDelTitle'))}" aria-label="${esc(t('admin.actionDelAria'))}">
                ${icons.trash}
              </button>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    contentEl.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table class="data-table data-table-games">
            <thead>
              <tr>
                <th>${esc(t('admin.colGame'))}</th>
                <th>${esc(t('admin.colCategory'))}</th>
                <th>${esc(t('admin.colSource'))}</th>
                <th>${esc(t('admin.colStatus'))}</th>
                <th class="num">${esc(t('admin.colPlays'))}</th>
                <th class="actions-col">${esc(t('admin.colActions'))}</th>
              </tr>
            </thead>
            <tbody>${rows || `<tr><td colspan="6" style="text-align:center;padding:24px">${esc(t('admin.emptyGames'))}</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    `;

    contentEl.querySelectorAll('[data-toggle-vis]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-vis')!;
        const isVis = btn.getAttribute('data-vis') === '1';
        await api.adminUpdateGame(id, { isVisible: !isVis });
        await refreshAll();
      });
    });
    contentEl.querySelectorAll('[data-toggle-feat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-feat')!;
        const isFeat = btn.getAttribute('data-feat') === '1';
        await api.adminUpdateGame(id, { isFeatured: !isFeat });
        await refreshAll();
      });
    });
    contentEl.querySelectorAll('[data-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.getAttribute('data-preview')!;
        navigate(`/play/${slug}`);
      });
    });
    contentEl.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-edit')!;
        editingGame = games.find((x) => x.id === id) ?? null;
        showGameForm = Boolean(editingGame);
        openGameModal();
      });
    });
    contentEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del')!;
        const title = btn.getAttribute('data-title') ?? 'gim ini';
        if (!window.confirm(t('admin.confirmDelGame', { title }))) return;
        await api.adminDeleteGame(id);
        await refreshAll();
      });
    });
  };

  const drawCategoriesTab = () => {
    const rows = categories
      .map(
        (c) => `
        <tr>
          <td><strong>${esc(c.icon)} ${esc(translateCategoryName(c.slug, c.name))}</strong></td>
          <td class="mono-dim">${esc(c.slug)}</td>
          <td class="num">${c.gameCount}</td>
          <td class="num">${c.sortOrder}</td>
          <td>
            <button type="button" class="btn btn-xs btn-danger" data-del-cat="${esc(c.id)}" ${c.gameCount > 0 ? `disabled title="${esc(t('admin.catInUseTitle'))}"` : ''}>
              ${esc(t('admin.catDelete'))}
            </button>
          </td>
        </tr>`,
      )
      .join('');

    contentEl.innerHTML = `
      <div class="profile-grid">
        <section class="panel">
          <h3>${esc(t('admin.catAddTitle'))}</h3>
          <form id="cat-form" class="form-stack">
            <label class="field">
              <span>${esc(t('admin.catName'))}</span>
              <input type="text" id="cat-name" maxlength="28" required placeholder="${esc(t('admin.catNamePh'))}" />
            </label>
            <div class="form-row-2">
              <label class="field">
                <span>${esc(t('admin.catIcon'))}</span>
                <input type="text" id="cat-icon" maxlength="8" value="🧩" />
              </label>
              <label class="field">
                <span>${esc(t('admin.catOrder'))}</span>
                <input type="number" id="cat-order" value="${categories.length + 1}" />
              </label>
            </div>
            <div id="cat-msg"></div>
            <button type="submit" class="btn btn-primary">${esc(t('admin.catSaveBtn'))}</button>
          </form>
        </section>

        <section class="panel">
          <h3>${esc(t('admin.catListTitle', { count: categories.length }))}</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>${esc(t('admin.catColName'))}</th><th>${esc(t('admin.catColSlug'))}</th><th class="num">${esc(t('admin.catColGames'))}</th><th class="num">${esc(t('admin.catColOrder'))}</th><th>${esc(t('admin.colActions'))}</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    contentEl.querySelector('#cat-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = contentEl.querySelector('#cat-msg')!;
      const res = await api.adminCreateCategory({
        name: (contentEl.querySelector('#cat-name') as HTMLInputElement).value.trim(),
        icon: (contentEl.querySelector('#cat-icon') as HTMLInputElement).value.trim() || '🎮',
        sortOrder: Number((contentEl.querySelector('#cat-order') as HTMLInputElement).value || 10),
      });
      if (!res.ok) {
        msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? t('admin.catAddErr'))}</div>`;
        return;
      }
      await refreshAll();
    });

    contentEl.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-cat')!;
        const res = await api.adminDeleteCategory(id);
        if (!res.ok) window.alert(res.error ?? t('admin.catDelErr'));
        await refreshAll();
      });
    });
  };

  const drawUmkmTab = () => {
    const rows = umkmItems
      .map(
        (u) => `
        <tr class="${u.status === 'aktif' ? '' : 'row-hidden'}">
          <td>
            <div class="tbl-game-cell">
              <div class="umkm-dot" style="background:linear-gradient(${esc(u.accentColor)},${esc(u.primaryColor)})"></div>
              <div>
                <strong>${esc(u.name)}</strong>
                <div class="muted-small">${esc(u.headline)}</div>
              </div>
            </div>
          </td>
          <td>${esc(u.category)}</td>
          <td class="num">${fmtNum(u.impressions)}</td>
          <td>
            <span class="badge ${u.status === 'aktif' ? 'badge-green' : 'badge-red'}">${esc(u.status === 'aktif' ? t('admin.umkmActive') : t('admin.umkmInactive'))}</span>
          </td>
          <td>
            <div class="tbl-actions">
              <button type="button" class="btn btn-xs btn-outline" data-umkm-toggle="${esc(u.id)}" data-st="${u.status}">
                ${esc(u.status === 'aktif' ? t('admin.umkmDeactivate') : t('admin.umkmActivate'))}
              </button>
              ${
                safeUrl(u.linkUrl)
                  ? `<a class="btn btn-xs btn-outline" href="${esc(safeUrl(u.linkUrl))}" target="_blank" rel="noopener noreferrer">${esc(t('admin.umkmLink'))}</a>`
                  : ''
              }
              <button type="button" class="btn btn-xs btn-danger" data-umkm-del="${esc(u.id)}">${esc(t('admin.umkmDelete'))}</button>
            </div>
          </td>
        </tr>`,
      )
      .join('');

    contentEl.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>${esc(t('admin.umkmColBrand'))}</th><th>${esc(t('admin.colCategory'))}</th><th class="num">${esc(t('admin.umkmColImpr'))}</th><th>${esc(t('admin.colStatus'))}</th><th>${esc(t('admin.colActions'))}</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="5" style="text-align:center;padding:24px">${esc(t('admin.umkmEmpty'))}</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    `;

    contentEl.querySelectorAll('[data-umkm-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-umkm-toggle')!;
        const st = btn.getAttribute('data-st') === 'aktif' ? 'nonaktif' : 'aktif';
        await api.adminToggleUmkm(id, st);
        await refreshAll();
      });
    });
    contentEl.querySelectorAll('[data-umkm-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-umkm-del')!;
        if (!window.confirm(t('admin.umkmConfirmDel'))) return;
        await api.adminDeleteUmkm(id);
        await refreshAll();
      });
    });
  };

  const drawUsersTab = () => {
    const rows = users
      .map(
        (u) => `
        <tr>
          <td>
            <div class="tbl-game-cell">
              <div class="avatar-sm" style="background:${esc(u.avatarColor)}">${esc(getInitials(u.displayName))}</div>
              <div>
                <strong>${esc(u.displayName)}</strong>
                <div class="muted-small">${esc(u.email)}</div>
              </div>
            </div>
          </td>
          <td><span class="badge ${u.role === 'admin' ? 'badge-gold' : 'badge-cyan'}">${esc(u.role === 'admin' ? t('admin.userRoleAdmin') : t('admin.userRolePlayer'))}</span></td>
          <td class="mono-dim">${esc(fmtDate(u.createdAt))}</td>
        </tr>`,
      )
      .join('');

    contentEl.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>${esc(t('admin.userColUser'))}</th><th>${esc(t('admin.userColRole'))}</th><th>${esc(t('admin.userColJoined'))}</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  };

  const drawActiveTab = () => {
    container.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === activeTab);
    });
    if (activeTab === 'games') drawGamesTab();
    else if (activeTab === 'categories') drawCategoriesTab();
    else if (activeTab === 'umkm') drawUmkmTab();
    else if (activeTab === 'ads') void renderAdsAdminPanel(contentEl as HTMLElement);
    else if (activeTab === 'seo') void renderSeoPanel(contentEl as HTMLElement, navigate);
    else drawUsersTab();
  };

  container.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = (btn.getAttribute('data-tab') as AdminTab) || 'games';
      drawActiveTab();
    });
  });

  await refreshAll();
}
