import { api } from '../api.ts';
import { icons } from '../icons.ts';
import type {
  AdminOverview,
  AdminUmkmItem,
  CategoryItem,
  GameItem,
  UserPublic,
} from '../types.ts';
import { esc, fmtDate, fmtNum, getInitials, safeThumb, safeUrl } from '../utils.ts';
import { renderSeoPanel } from './SeoView.ts';

type AdminTab = 'games' | 'categories' | 'umkm' | 'users' | 'seo';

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
          <h2>403 — Akses Khusus Admin</h2>
          <p>Dashboard lengkap hanya dapat diakses oleh akun Admin. Akun pemain biasa hanya memiliki akses ke halaman Profil & Pengaturan.</p>
          <div class="hero-actions" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="go-home">← Kembali ke Daftar Gim</button>
            <button type="button" class="btn btn-outline" id="go-prof">Buka Profil Saya</button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#go-home')?.addEventListener('click', () => navigate('/'));
    container.querySelector('#go-prof')?.addEventListener('click', () => navigate('/profil'));
    return;
  }

  let activeTab: AdminTab = 'games';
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
          <h1>🛡️ Dashboard Admin</h1>
          <p>Kelola katalog gim (tampilkan/sembunyikan & tambah gim lewat URL embed), kategori, iklan UMKM, dan pengguna.</p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn btn-primary" id="adm-new-game">+ Tambah Gim (URL / Embed)</button>
          <button type="button" class="btn btn-outline" id="adm-view-site">Lihat Portal</button>
        </div>
      </div>

      <div class="kpi-grid" id="adm-kpis"></div>

      <div class="admin-tabs">
        <button type="button" class="tab-pill active" data-tab="games">🎮 Manajemen Gim</button>
        <button type="button" class="tab-pill" data-tab="categories">🏷️ Kategori</button>
        <button type="button" class="tab-pill" data-tab="umkm">🛰️ Iklan UMKM</button>
        <button type="button" class="tab-pill" data-tab="users">👥 Pengguna</button>
        <button type="button" class="tab-pill" data-tab="seo">🔍 SEO & Google Tag</button>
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
      <div class="kpi-card"><span>Total Gim</span><strong>${fmtNum(overview.totalGames)}</strong></div>
      <div class="kpi-card kpi-green"><span>Gim Tampil</span><strong>${fmtNum(overview.visibleGames)}</strong></div>
      <div class="kpi-card kpi-amber"><span>Disembunyikan</span><strong>${fmtNum(overview.hiddenGames)}</strong></div>
      <div class="kpi-card"><span>Total Main</span><strong>${fmtNum(overview.totalPlays)}</strong></div>
      <div class="kpi-card"><span>Pengguna</span><strong>${fmtNum(overview.totalUsers)}</strong></div>
      <div class="kpi-card"><span>UMKM Aktif / Impresi</span><strong>${overview.activeUmkm} / ${fmtNum(overview.totalImpressions)}</strong></div>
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
            <h3>${g ? 'Edit Gim' : 'Tambah Gim Baru (Embed URL / Internal)'}</h3>
            <button type="button" class="btn btn-sm btn-outline" id="gm-close">✕</button>
          </div>
          <form id="gm-form" class="form-stack">
            <div class="form-row-2">
              <label class="field">
                <span>Judul Gim *</span>
                <input type="text" id="gm-title" maxlength="64" required value="${esc(g?.title ?? '')}" placeholder="Contoh: Flappy Meteor" />
              </label>
              <label class="field">
                <span>Slug URL (opsional)</span>
                <input type="text" id="gm-slug" maxlength="48" value="${esc(g?.slug ?? '')}" placeholder="otomatis dari judul" />
              </label>
            </div>

            <div class="form-row-2">
              <label class="field">
                <span>Tipe Sumber</span>
                <select id="gm-source">
                  <option value="embed" ${isEmbed ? 'selected' : ''}>🌐 Embed URL (Iframe Eksternal)</option>
                  <option value="internal" ${!isEmbed ? 'selected' : ''}>⚡ Internal (Path Lokal)</option>
                </select>
              </label>
              <label class="field">
                <span>Kategori</span>
                <select id="gm-cat">
                  ${categories
                    .map(
                      (c) =>
                        `<option value="${esc(c.slug)}" ${c.slug === defaultCat ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`,
                    )
                    .join('')}
                </select>
              </label>
            </div>

            <label class="field">
              <span>URL Gim * (https://... untuk embed, atau /game-xxx.html untuk lokal)</span>
              <input type="text" id="gm-url" required value="${esc(g?.gameUrl ?? '')}" placeholder="https://contoh-gim.com/play" />
            </label>

            <label class="field">
              <span>Subtitle Singkat</span>
              <input type="text" id="gm-sub" maxlength="90" value="${esc(g?.subtitle ?? '')}" placeholder="Kalimat singkat di kartu gim" />
            </label>

            <label class="field">
              <span>Deskripsi Lengkap</span>
              <textarea id="gm-desc" rows="3" maxlength="500" placeholder="Jelaskan cara main dan keseruan gim...">${esc(g?.description ?? '')}</textarea>
            </label>

            <div class="form-row-3">
              <label class="field">
                <span>URL Thumbnail (opsional)</span>
                <input type="text" id="gm-thumb" value="${esc(g?.thumbnailUrl ?? '')}" placeholder="https://.../cover.webp" />
              </label>
              <label class="field">
                <span>Badge (opsional)</span>
                <input type="text" id="gm-badge" maxlength="24" value="${esc(g?.badge ?? '')}" placeholder="POPULER / BARU" />
              </label>
              <label class="field">
                <span>Warna Aksen & Urutan</span>
                <div class="inline-pair">
                  <input type="color" id="gm-color" value="${esc(g?.accentColor ?? '#38bdf8')}" style="width:48px;padding:2px" />
                  <input type="number" id="gm-order" value="${g?.sortOrder ?? 10}" style="width:74px" />
                </div>
              </label>
            </div>

            <div class="check-group">
              <label class="check-row">
                <input type="checkbox" id="gm-visible" ${(g ? g.isVisible : true) ? 'checked' : ''} />
                <span>Tampilkan di halaman utama (tidak di-hide)</span>
              </label>
              <label class="check-row">
                <input type="checkbox" id="gm-featured" ${g?.isFeatured ? 'checked' : ''} />
                <span>Jadikan Gim Unggulan (Hero)</span>
              </label>
            </div>

            <div id="gm-msg"></div>
            <div class="modal-actions">
              <button type="button" class="btn btn-outline" id="gm-cancel">Batal</button>
              <button type="submit" class="btn btn-primary">${g ? 'Simpan Perubahan' : 'Tambahkan Gim'}</button>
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
        msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal menyimpan gim.')}</div>`;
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
          <td>${esc(g.categoryName ?? g.categorySlug)}</td>
          <td><span class="badge ${g.sourceType === 'internal' ? 'badge-cyan' : 'badge-amber'}">${g.sourceType === 'internal' ? 'INTERNAL' : 'WEB EMBED'}</span></td>
          <td>
            <span class="badge ${g.isVisible ? 'badge-green' : 'badge-red'}">
              ${g.isVisible ? 'Tampil' : 'Disembunyikan'}
            </span>
            ${g.isFeatured ? '<span class="badge badge-gold">★</span>' : ''}
          </td>
          <td class="num">${fmtNum(g.playCount)}</td>
          <td class="actions-col">
            <div class="tbl-actions">
              <button type="button" class="btn btn-icon ${g.isVisible ? 'btn-outline' : 'btn-icon-hidden'}" data-toggle-vis="${esc(g.id)}" data-vis="${g.isVisible ? '1' : '0'}" title="${g.isVisible ? 'Sembunyikan gim' : 'Tampilkan gim'}" aria-label="${g.isVisible ? 'Sembunyikan' : 'Tampilkan'}">
                ${g.isVisible ? icons.eye : icons.eyeOff}
              </button>
              <button type="button" class="btn btn-icon btn-outline ${g.isFeatured ? 'btn-icon-star' : ''}" data-toggle-feat="${esc(g.id)}" data-feat="${g.isFeatured ? '1' : '0'}" title="${g.isFeatured ? 'Hapus dari unggulan' : 'Jadikan unggulan'}" aria-label="Toggle unggulan">
                ${g.isFeatured ? icons.star : icons.starOutline}
              </button>
              <button type="button" class="btn btn-icon btn-outline" data-preview="${esc(g.slug)}" title="Preview gim" aria-label="Preview">
                ${icons.play}
              </button>
              <button type="button" class="btn btn-icon btn-outline" data-edit="${esc(g.id)}" title="Edit gim" aria-label="Edit">
                ${icons.edit}
              </button>
              <button type="button" class="btn btn-icon btn-danger" data-del="${esc(g.id)}" data-title="${esc(g.title)}" title="Hapus gim" aria-label="Hapus">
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
                <th>Gim</th>
                <th>Kategori</th>
                <th>Sumber</th>
                <th>Status</th>
                <th class="num">Main</th>
                <th class="actions-col">Aksi</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="6" style="text-align:center;padding:24px">Belum ada gim.</td></tr>'}</tbody>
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
        if (!window.confirm(`Hapus "${title}" secara permanen?`)) return;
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
          <td><strong>${esc(c.icon)} ${esc(c.name)}</strong></td>
          <td class="mono-dim">${esc(c.slug)}</td>
          <td class="num">${c.gameCount}</td>
          <td class="num">${c.sortOrder}</td>
          <td>
            <button type="button" class="btn btn-xs btn-danger" data-del-cat="${esc(c.id)}" ${c.gameCount > 0 ? 'disabled title="Masih dipakai gim"' : ''}>
              Hapus
            </button>
          </td>
        </tr>`,
      )
      .join('');

    contentEl.innerHTML = `
      <div class="profile-grid">
        <section class="panel">
          <h3>Tambah Kategori Baru</h3>
          <form id="cat-form" class="form-stack">
            <label class="field">
              <span>Nama Kategori</span>
              <input type="text" id="cat-name" maxlength="28" required placeholder="Contoh: Puzzle" />
            </label>
            <div class="form-row-2">
              <label class="field">
                <span>Ikon Emoji</span>
                <input type="text" id="cat-icon" maxlength="8" value="🧩" />
              </label>
              <label class="field">
                <span>Urutan</span>
                <input type="number" id="cat-order" value="${categories.length + 1}" />
              </label>
            </div>
            <div id="cat-msg"></div>
            <button type="submit" class="btn btn-primary">+ Simpan Kategori</button>
          </form>
        </section>

        <section class="panel">
          <h3>Daftar Kategori (${categories.length})</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Nama</th><th>Slug</th><th class="num">Gim</th><th class="num">Urutan</th><th>Aksi</th></tr></thead>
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
        msg.innerHTML = `<div class="alert alert-error">${esc(res.error ?? 'Gagal menambah kategori.')}</div>`;
        return;
      }
      await refreshAll();
    });

    contentEl.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-cat')!;
        const res = await api.adminDeleteCategory(id);
        if (!res.ok) window.alert(res.error ?? 'Tidak bisa menghapus kategori.');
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
            <span class="badge ${u.status === 'aktif' ? 'badge-green' : 'badge-red'}">${u.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</span>
          </td>
          <td>
            <div class="tbl-actions">
              <button type="button" class="btn btn-xs btn-outline" data-umkm-toggle="${esc(u.id)}" data-st="${u.status}">
                ${u.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
              ${
                safeUrl(u.linkUrl)
                  ? `<a class="btn btn-xs btn-outline" href="${esc(safeUrl(u.linkUrl))}" target="_blank" rel="noopener noreferrer">Link</a>`
                  : ''
              }
              <button type="button" class="btn btn-xs btn-danger" data-umkm-del="${esc(u.id)}">Hapus</button>
            </div>
          </td>
        </tr>`,
      )
      .join('');

    contentEl.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Usaha & Slogan</th><th>Kategori</th><th class="num">Impresi</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" style="text-align:center;padding:24px">Belum ada UMKM.</td></tr>'}</tbody>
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
        if (!window.confirm('Hapus iklan UMKM ini?')) return;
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
          <td><span class="badge ${u.role === 'admin' ? 'badge-gold' : 'badge-cyan'}">${u.role === 'admin' ? 'ADMIN' : 'PEMAIN'}</span></td>
          <td class="mono-dim">${esc(fmtDate(u.createdAt))}</td>
        </tr>`,
      )
      .join('');

    contentEl.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Pengguna</th><th>Role</th><th>Tanggal Daftar</th></tr></thead>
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
