import type { SeoAuditReport, SeoChecklistItem, SeoSettings } from './types.ts';

export type Locale = 'id' | 'en';

const STORAGE_KEY = 'jedagim_lang';

const id = {
  // Nav & Footer
  'nav.aria': 'Navigasi utama',
  'nav.games': 'Daftar Gim',
  'nav.admin': 'Admin',
  'nav.seo': 'SEO',
  'nav.logout': 'Keluar',
  'nav.login': 'Masuk',
  'nav.register': 'Daftar',
  'nav.langAria': 'Pilih bahasa',
  'footer.tagline': 'Portal Gim Web Instan & UMKM',

  // Document titles
  'title.home': 'JedaGim — Portal Gim Web 3D & Arcade',
  'title.login': 'Masuk — JedaGim',
  'title.register': 'Daftar Akun — JedaGim',
  'title.profile': 'Profil & Pengaturan — JedaGim',
  'title.admin': 'Dashboard Admin — JedaGim',
  'title.seo': 'SEO & Google Tag Analytics — JedaGim',
  'title.play': '{title} — Main Gratis di JedaGim',

  // HomeView
  'home.catalogTitle': 'Katalog Gim',
  'home.loading': 'Memuat...',
  'home.loadingList': 'Memuat daftar gim...',
  'home.searchPlaceholder': 'Cari judul gim...',
  'home.searchAria': 'Cari gim',
  'home.heroEyebrow': 'Pilihan Utama · {category}',
  'home.playBtn': 'Mainkan',
  'home.addGameBtn': 'Tambah Gim',
  'home.signupFree': 'Daftar Gratis',
  'home.profileBtn': 'Profil',
  'home.heroPlayed': '{count} kali dimainkan',
  'home.allGames': 'Semua Gim',
  'home.countLabel': '{count} gim',
  'home.countShowing': 'Menampilkan {shown} dari {total} gim',
  'home.loadMore': 'Muat Lebih Banyak (+{count})',
  'home.loadingMore': 'Memuat gim lainnya...',
  'home.allLoaded': 'Semua {total} gim sudah ditampilkan',
  'home.emptyTitle': 'Tidak ada gim yang cocok',
  'home.emptyDesc': 'Pilih kategori lain atau hapus kata kunci pencarian.',
  'home.resetFilter': 'Tampilkan Semua Gim',
  'home.featuredTooltip': 'Pilihan Utama',
  'home.playsCount': '{count} main',
  'home.cardAria': 'Mainkan {title}',
  'home.soonTitle': 'Gim Baru Segera Hadir',
  'home.soonAdmin': 'Tambahkan gim web baru lewat URL iframe di Dashboard Admin.',
  'home.soonUser': 'Nantikan rilis gim arcade, petualangan, balapan, dan strategi berikutnya di JedaGim.',
  'home.loadError': 'Gagal memuat daftar gim.',

  // PlayView
  'play.preparing': 'Menyiapkan arena gim...',
  'play.unavailableTitle': 'Gim tidak tersedia',
  'play.unavailableDesc': 'Gim mungkin sedang disembunyikan oleh Admin atau tidak ditemukan.',
  'play.invalidUrl': 'URL gim tidak valid',
  'play.backHome': '← Kembali ke Daftar Gim',
  'play.allGames': 'Semua Gim',
  'play.reloadTitle': 'Muat ulang gim',
  'play.fullscreenTitle': 'Layar penuh',
  'play.newTabTitle': 'Buka di tab baru',
  'play.newTab': 'Tab Baru',

  // AuthView
  'auth.loginTitle': 'Masuk ke JedaGim',
  'auth.registerTitle': 'Daftar Akun Pemain',
  'auth.loginDesc': 'Masuk untuk mengakses daftar gim, menyimpan profil, dan preferensi bermain.',
  'auth.registerDesc': 'Buat akun gratis—setelah mendaftar langsung diarahkan ke halaman daftar gim!',
  'auth.nameLabel': 'Nama Tampilan (Nick Game)',
  'auth.namePlaceholder': 'Contoh: RakaOrbit',
  'auth.emailLabel': 'Email',
  'auth.emailPlaceholder': 'nama@email.com',
  'auth.passLabel': 'Kata Sandi',
  'auth.passPlaceholder': 'Minimal 6 karakter',
  'auth.loginBtn': 'Masuk & Lihat Daftar Gim',
  'auth.registerBtn': 'Daftar & Mulai Main',
  'auth.loginBusy': 'Memverifikasi...',
  'auth.registerBusy': 'Mendaftarkan...',
  'auth.noAccount': 'Belum punya akun?',
  'auth.registerNow': 'Daftar sekarang',
  'auth.hasAccount': 'Sudah punya akun?',
  'auth.loginHere': 'Masuk di sini',
  'auth.errorFallback': 'Gagal memproses akun.',

  // ProfileView
  'profile.title': 'Profil & Pengaturan',
  'profile.subtitle': 'Atur identitas bermain dan preferensi gim default Anda.',
  'profile.back': '← Kembali ke Gim',
  'profile.sectionUser': 'Profil Pengguna',
  'profile.roleAdmin': 'ADMIN',
  'profile.rolePlayer': 'PEMAIN',
  'profile.joined': 'Bergabung {date}',
  'profile.displayLabel': 'Nama Tampilan (otomatis dipakai di gim)',
  'profile.avatarLabel': 'Warna Avatar',
  'profile.avatarPickAria': 'Pilih warna {hex}',
  'profile.bioLabel': 'Bio Singkat',
  'profile.bioPlaceholder': 'Ceritakan gim favoritmu...',
  'profile.saveProfile': 'Simpan Profil',
  'profile.saveProfileErr': 'Gagal menyimpan profil.',
  'profile.saveProfileOk': 'Profil berhasil diperbarui!',
  'profile.sectionSettings': 'Pengaturan Gim & Akun',
  'profile.skyLabel': 'Mode Langit Default',
  'profile.skyDay': '☀️ Mode Siang',
  'profile.skyNight': '🌙 Mode Malam',
  'profile.touchLabel': 'Kontrol Mobile Default',
  'profile.touchDrag': 'Geser Layar (1 Tangan)',
  'profile.touchJoystick': 'Virtual Joystick',
  'profile.qualityLabel': 'Kualitas Grafis 3D',
  'profile.qualityAuto': 'Otomatis',
  'profile.qualityLow': 'Hemat Baterai',
  'profile.qualityHigh': 'Maksimal',
  'profile.soundLabel': 'Aktifkan efek suara & musik gim',
  'profile.saveSettings': 'Simpan Pengaturan',
  'profile.saveSettingsErr': 'Gagal menyimpan pengaturan.',
  'profile.saveSettingsOk': 'Pengaturan gim disimpan & langsung disinkronkan!',
  'profile.pwTitle': 'Keamanan — Ganti Kata Sandi',
  'profile.pwOld': 'Kata Sandi Lama',
  'profile.pwNew': 'Kata Sandi Baru (min. 6 karakter)',
  'profile.pwBtn': 'Perbarui Kata Sandi',
  'profile.pwErr': 'Gagal mengganti kata sandi.',
  'profile.pwOk': 'Kata sandi berhasil diperbarui!',

  // AdminView
  'admin.forbiddenTitle': '403 — Akses Khusus Admin',
  'admin.forbiddenDesc': 'Dashboard lengkap hanya dapat diakses oleh akun Admin. Akun pemain biasa hanya memiliki akses ke halaman Profil & Pengaturan.',
  'admin.backHome': '← Kembali ke Daftar Gim',
  'admin.openProfile': 'Buka Profil Saya',
  'admin.title': '🛡️ Dashboard Admin',
  'admin.subtitle': 'Kelola katalog gim (tampilkan/sembunyikan & tambah gim lewat URL embed), kategori, iklan UMKM, dan pengguna.',
  'admin.newGameBtn': '+ Tambah Gim (URL / Embed)',
  'admin.viewSiteBtn': 'Lihat Portal',
  'admin.kpiTotalGames': 'Total Gim',
  'admin.kpiVisible': 'Gim Tampil',
  'admin.kpiHidden': 'Disembunyikan',
  'admin.kpiPlays': 'Total Main',
  'admin.kpiUsers': 'Pengguna',
  'admin.kpiUmkm': 'UMKM Aktif / Impresi',
  'admin.tabGames': '🎮 Manajemen Gim',
  'admin.tabCategories': '🏷️ Kategori',
  'admin.tabUmkm': '🛰️ Iklan UMKM',
  'admin.tabUsers': '👥 Pengguna',
  'admin.tabSeo': '🔍 SEO & Google Tag',
  'admin.tabAds': '💰 Monetag & Banner',
  'admin.modalEditTitle': 'Edit Gim',
  'admin.modalNewTitle': 'Tambah Gim Baru (Embed URL / Internal)',
  'admin.fieldTitle': 'Judul Gim *',
  'admin.fieldTitlePh': 'Contoh: Flappy Meteor',
  'admin.fieldSlug': 'Slug URL (opsional)',
  'admin.fieldSlugPh': 'otomatis dari judul',
  'admin.fieldSource': 'Tipe Sumber',
  'admin.sourceEmbedOpt': '🌐 Embed URL (Iframe Eksternal)',
  'admin.sourceInternalOpt': '⚡ Internal (Path Lokal)',
  'admin.fieldCategory': 'Kategori',
  'admin.fieldUrl': 'URL Gim * (https://... untuk embed, atau /game-xxx.html untuk lokal)',
  'admin.fieldUrlPh': 'https://contoh-gim.com/play',
  'admin.fieldSub': 'Subtitle Singkat',
  'admin.fieldSubPh': 'Kalimat singkat di kartu gim',
  'admin.fieldDesc': 'Deskripsi Lengkap',
  'admin.fieldDescPh': 'Jelaskan cara main dan keseruan gim...',
  'admin.fieldThumb': 'URL Thumbnail (opsional)',
  'admin.fieldThumbPh': 'https://.../cover.webp',
  'admin.fieldBadge': 'Badge (opsional)',
  'admin.fieldBadgePh': 'POPULER / BARU',
  'admin.fieldColorOrder': 'Warna Aksen & Urutan',
  'admin.fieldVisible': 'Tampilkan di halaman utama (tidak di-hide)',
  'admin.fieldFeatured': 'Jadikan Gim Unggulan (Hero)',
  'admin.cancel': 'Batal',
  'admin.saveChanges': 'Simpan Perubahan',
  'admin.addGameSubmit': 'Tambahkan Gim',
  'admin.saveGameErr': 'Gagal menyimpan gim.',
  'admin.colGame': 'Gim',
  'admin.colCategory': 'Kategori',
  'admin.colSource': 'Sumber',
  'admin.colStatus': 'Status',
  'admin.colPlays': 'Main',
  'admin.colActions': 'Aksi',
  'admin.sourceInternal': 'INTERNAL',
  'admin.sourceEmbed': 'WEB EMBED',
  'admin.statusVisible': 'Tampil',
  'admin.statusHidden': 'Disembunyikan',
  'admin.actionHideTitle': 'Sembunyikan gim',
  'admin.actionShowTitle': 'Tampilkan gim',
  'admin.actionHideAria': 'Sembunyikan',
  'admin.actionShowAria': 'Tampilkan',
  'admin.actionUnfeatTitle': 'Hapus dari unggulan',
  'admin.actionFeatTitle': 'Jadikan unggulan',
  'admin.actionFeatAria': 'Toggle unggulan',
  'admin.actionPreviewTitle': 'Preview gim',
  'admin.actionPreviewAria': 'Preview',
  'admin.actionEditTitle': 'Edit gim',
  'admin.actionEditAria': 'Edit',
  'admin.actionDelTitle': 'Hapus gim',
  'admin.actionDelAria': 'Hapus',
  'admin.emptyGames': 'Belum ada gim.',
  'admin.noMatchingGames': 'Tidak ada gim yang cocok dengan filter saat ini.',
  'admin.searchGamesPh': 'Cari judul, slug, atau URL gim...',
  'admin.filterAllCats': 'Semua Kategori',
  'admin.filterAllStatus': 'Semua Status',
  'admin.pageInfo': 'Menampilkan {start}–{end} dari {total} gim',
  'admin.pageNum': 'Hal {page} / {totalPages}',
  'admin.prevPage': '← Sebelumnya',
  'admin.nextPage': 'Berikutnya →',
  'admin.confirmDelGame': 'Hapus "{title}" secara permanen?',
  'admin.catAddTitle': 'Tambah Kategori Baru',
  'admin.catName': 'Nama Kategori',
  'admin.catNamePh': 'Contoh: Puzzle',
  'admin.catIcon': 'Ikon Emoji',
  'admin.catOrder': 'Urutan',
  'admin.catSaveBtn': '+ Simpan Kategori',
  'admin.catListTitle': 'Daftar Kategori ({count})',
  'admin.catColName': 'Nama',
  'admin.catColSlug': 'Slug',
  'admin.catColGames': 'Gim',
  'admin.catColOrder': 'Urutan',
  'admin.catDelete': 'Hapus',
  'admin.catInUseTitle': 'Masih dipakai gim',
  'admin.catAddErr': 'Gagal menambah kategori.',
  'admin.catDelErr': 'Tidak bisa menghapus kategori.',
  'admin.umkmColBrand': 'Usaha & Slogan',
  'admin.umkmColImpr': 'Impresi',
  'admin.umkmActive': 'Aktif',
  'admin.umkmInactive': 'Nonaktif',
  'admin.umkmDeactivate': 'Nonaktifkan',
  'admin.umkmActivate': 'Aktifkan',
  'admin.umkmLink': 'Link',
  'admin.umkmDelete': 'Hapus',
  'admin.umkmEmpty': 'Belum ada UMKM.',
  'admin.umkmConfirmDel': 'Hapus iklan UMKM ini?',
  'admin.userColUser': 'Pengguna',
  'admin.userColRole': 'Role',
  'admin.userColJoined': 'Tanggal Daftar',
  'admin.userRoleAdmin': 'ADMIN',
  'admin.userRolePlayer': 'PEMAIN',

  // SeoView
  'seo.loading': 'Memuat audit SEO & konfigurasi Google Tag...',
  'seo.loadErr': 'Gagal memuat pengaturan SEO.',
  'seo.forbiddenDesc': 'Halaman SEO & Google Tag Analytics hanya dapat diakses oleh akun Admin.',
  'seo.pageTitle': '🔍 SEO & Google Tag Analytics',
  'seo.pageSubtitle': 'Checklist syarat indeksasi Google, sitemap & robots.txt dinamis, serta konfigurasi Google Tag (GA4 / GTM) langsung dari panel.',
  'seo.backAdmin': '← Dashboard Admin',
  'seo.viewSite': 'Lihat Portal',
  'seo.statusPass': 'Terpenuhi',
  'seo.statusWarn': 'Perlu Dilengkapi',
  'seo.statusFail': 'Belum Diatur',
  'seo.charBadge': '{len} / {min}–{max} karakter',
  'seo.scoreTitle': 'Skor Kesiapan SEO & Analytics',
  'seo.scorePass': 'terpenuhi',
  'seo.scoreWarn': 'perlu dilengkapi',
  'seo.scoreFail': 'belum diatur',
  'seo.scoreOf': '(dari <strong>{total}</strong> syarat indeksasi Google & analitik)',
  'seo.viewSitemap': '🗺️ Lihat sitemap.xml',
  'seo.viewRobots': '🤖 Lihat robots.txt',
  'seo.gtagTitle': '📊 Google Tag (GA4 / GTM) & Search Console',
  'seo.gtagDescPrefix': 'Nilai di sini otomatis disuntikkan server ke dalam',
  'seo.gtagDescSuffix': 'setiap halaman — tidak perlu edit kode HTML manual.',
  'seo.gaLabel': 'Google Tag / GA4 Measurement ID',
  'seo.gaPh': 'Contoh: G-XXXXXXXXXX',
  'seo.gtmLabel': 'Google Tag Manager ID (opsional)',
  'seo.gtmPh': 'Contoh: GTM-XXXXXXX',
  'seo.gscLabel': 'Kode Verifikasi Google Search Console',
  'seo.gscPh': 'Nilai content="..." dari tag google-site-verification',
  'seo.snippetLabel': 'Pratinjau Skrip Google Tag Otomatis',
  'seo.snippetEmpty': '<!-- Masukkan Measurement ID GA4 (G-XXXXXXXXXX) atau GTM (GTM-XXXXXXX) di atas.\n     Server JedaGim akan menyuntikkan skrip resmi Google Tag otomatis ke setiap halaman. -->',
  'seo.metaTitle': '🌐 Meta SEO Utama & Indeksasi',
  'seo.urlLabel': 'URL Domain Kanonikal *',
  'seo.metaTitleLabel': 'Meta Title Beranda *',
  'seo.metaDescLabel': 'Meta Description Beranda *',
  'seo.keywordsLabel': 'Meta Keywords',
  'seo.ogLabel': 'Default OG Image URL (Pratinjau Share Sosmed)',
  'seo.allowIndexPrefix': 'Izinkan Google & mesin pencari mengindeks situs',
  'seo.saveBtn': 'Simpan Pengaturan SEO & Google Tag',
  'seo.saving': 'Menyimpan...',
  'seo.saveErr': 'Gagal menyimpan pengaturan SEO.',
  'seo.saveOk': 'Pengaturan SEO & Google Tag tersimpan! Perubahan langsung aktif di HTML server, /robots.txt, dan /sitemap.xml.',
  'seo.checklistTitle': '✅ Daftar Syarat SEO agar Website Tampil di Google ({count} Item)',
  'seo.checklistDesc': 'Checklist ini mengecek langsung konfigurasi server, meta tag, sitemap, robots.txt, serta kelengkapan data seluruh {games} gim aktif.',
  'seo.issuesTitle': 'Daftar Gim yang Perlu Dilengkapi untuk SEO ({count})',
  'seo.issuesBtn': 'Buka Manajemen Gim →',
  'seo.issuesMore': '+{count} gim lainnya',
  'seo.guideTitle': '🚀 Panduan Cepat Daftar ke Google Search Console & Google Analytics',
  'seo.guide1Title': 'Buat Properti GA4 (Google Tag)',
  'seo.guide1Body': 'Buka <code>analytics.google.com</code> → buat Web Data Stream untuk <code>{siteUrl}</code> → salin <strong>Measurement ID (G-...)</strong> lalu tempel di formulir di atas.',
  'seo.guide2Title': 'Verifikasi Search Console',
  'seo.guide2Body': 'Buka <code>search.google.com/search-console</code> → pilih metode <strong>HTML Tag</strong> → salin nilai <code>content="..."</code> ke kolom <em>Kode Verifikasi</em>, simpan, lalu klik <strong>Verify</strong>.',
  'seo.guide3Title': 'Kirim Sitemap Dinamis',
  'seo.guide3Body': 'Di menu <strong>Sitemaps</strong> Search Console, masukkan <code>sitemap.xml</code> (alamat lengkap: <code>{siteUrl}/sitemap.xml</code>) agar seluruh {games} halaman gim cepat diindeks.',
  'seo.guide4Title': 'Pantau Event & Performa',
  'seo.guide4Body': 'Setelah Google Tag aktif, event <code>page_view</code> dan <code>play_game</code> (beserta <em>slug</em> & kategori gim) otomatis dikirim ke GA4 setiap pemain membuka gim.',

  // Monetag & Banner Ads
  'ads.badgeLabel': 'IKLAN',
  'ads.sponsored': 'SPONSOR',
  'ads.defaultBannerTitle': 'Sponsor JedaGim',
  'ads.defaultBannerCta': 'Kunjungi',
  'ads.adminSlotTitle': 'Slot Banner Atas Katalog (728×90 / 320×50)',
  'ads.adminSlotDesc': 'Hanya terlihat oleh Admin — isi kode banner atau tautan sponsor agar tampil ke pengunjung.',
  'ads.adminSlotBtn': 'Atur Monetag & Banner →',
  'ads.loading': 'Memuat pengaturan Monetag & slot banner...',
  'ads.loadErr': 'Gagal memuat pengaturan iklan.',
  'ads.statusMeta': 'Verifikasi Monetag',
  'ads.statusMetaSet': 'Terpasang',
  'ads.statusMetaEmpty': 'Belum Diatur',
  'ads.statusScript': 'Skrip In-Page Push',
  'ads.statusActive': 'Aktif',
  'ads.statusNotSet': 'Belum Diisi',
  'ads.statusOff': 'Nonaktif',
  'ads.statusTopBanner': 'Banner Atas Katalog',
  'ads.statusAntiPopup': 'Mode Anti Pop-Up',
  'ads.statusAntiPopupVal': 'Hanya Banner',
  'ads.monetagPanelTitle': '💰 Skrip Monetag.com (Hanya Banner / In-Page Push)',
  'ads.monetagPanelHint': 'Gunakan HANYA format In-Page Push (Banner) dari Monetag. Jangan masukkan skrip OnClick/Popunder, MultiTag, atau Vignette agar pemain tidak terganggu pop-up.',
  'ads.monetagEnable': 'Aktifkan injeksi skrip Monetag di halaman publik',
  'ads.monetagMetaLabel': 'Meta Tag Verifikasi Monetag (<meta name="monetag" content="...">)',
  'ads.monetagMetaPh': '333ef7349de6bd93acdd6148ca19f8f8',
  'ads.monetagMetaHint': 'Otomatis disuntikkan ke <head> pada semua halaman agar domain games.cultiv.id bisa diverifikasi di Monetag. Boleh tempel hash saja atau tag <meta> utuh.',
  'ads.monetagScriptLabel': 'Skrip Zona Monetag (In-Page Push Banner)',
  'ads.monetagScriptPh': '<script>(function(s){...})...</script>',
  'ads.monetagPlayToggle': 'Aktifkan juga skrip Monetag di halaman main (/play/:slug)',
  'ads.monetagSwLabel': 'Isi File sw.js Monetag (Opsional — dilayani otomatis di /sw.js)',
  'ads.monetagSwPh': '// Kosongkan jika verifikasi memakai Meta Tag di atas',
  'ads.bannerPanelTitle': '🖼️ Slot Banner Atas Katalog (Bawah Hero · 728×90 / 320×50)',
  'ads.bannerPanelHint': 'Tampil tepat di bawah Hero dan di atas Katalog Gim. Pengunjung hanya melihat slot ini bila kode HTML atau gambar/tautan banner sudah diisi.',
  'ads.bannerEnable': 'Aktifkan Slot Banner Atas Katalog',
  'ads.bannerHtmlLabel': 'Kode HTML / Skrip Banner (728×90 / 320×50 / Responsif)',
  'ads.bannerHtmlPh': '<!-- Tempel kode banner <script>, <ins>, atau <iframe> di sini -->',
  'ads.bannerOrDivider': 'Atau pakai Banner Gambar / Kartu Sponsor (jika kode HTML di atas kosong)',
  'ads.bannerImgLabel': 'URL Gambar Banner (opsional, ideal 728×90)',
  'ads.bannerImgPh': 'https://.../banner-728x90.webp',
  'ads.bannerLinkLabel': 'URL Tujuan Klik Banner (opsional)',
  'ads.bannerLinkPh': 'https://...',
  'ads.bannerTitleLabel': 'Judul Banner (opsional)',
  'ads.bannerTitlePh': 'Promo Spesial Partner',
  'ads.bannerCtaLabel': 'Teks Tombol CTA',
  'ads.bannerCtaPh': 'Lihat Detail',
  'ads.saveBtn': 'Simpan Pengaturan Monetag & Banner',
  'ads.saving': 'Menyimpan...',
  'ads.saveErr': 'Gagal menyimpan pengaturan Monetag & Banner.',
  'ads.saveOk': 'Pengaturan Monetag & Banner tersimpan! Meta tag & skrip langsung aktif di halaman publik.',
  'ads.guideTitle': '📋 Cara Aktivasi Monetag.com (Tanpa Pop-Up)',
  'ads.guide1Title': 'Deploy & Cek Meta Verifikasi',
  'ads.guide1Body': 'Kode verifikasi <code>{meta}</code> otomatis terpasang di <code>&lt;head&gt;</code> halaman utama setelah kode ini di-deploy ke server.',
  'ads.guide2Title': 'Verifikasi Domain di Monetag',
  'ads.guide2Body': 'Buka dashboard Monetag (<code>Site ID 3641973</code>) → pilih metode <strong>Insert code</strong> → klik <strong>Verify</strong> untuk mengaktifkan <code>games.cultiv.id</code>.',
  'ads.guide3Title': 'Buat Zona In-Page Push Saja',
  'ads.guide3Body': 'Klik <strong>+ Add zone</strong> → pilih <strong>In-Page Push (Banner)</strong>. Lewati <em>OnClick (Popunder)</em>, <em>MultiTag</em>, dan <em>Vignette</em> agar situs bebas pop-up.',
  'ads.guide4Title': 'Tempel Skrip di Panel Ini',
  'ads.guide4Body': 'Salin tag <code>&lt;script&gt;</code> zona In-Page Push lalu tempel ke kotak <strong>Skrip Zona Monetag</strong> di atas dan klik <strong>Simpan</strong>.',
};

export type TranslationKey = keyof typeof id;

const en: Record<TranslationKey, string> = {
  // Nav & Footer
  'nav.aria': 'Main navigation',
  'nav.games': 'Games',
  'nav.admin': 'Admin',
  'nav.seo': 'SEO',
  'nav.logout': 'Sign Out',
  'nav.login': 'Sign In',
  'nav.register': 'Sign Up',
  'nav.langAria': 'Select language',
  'footer.tagline': 'Instant Web Game Portal & SMEs',

  // Document titles
  'title.home': 'JedaGim — 3D & Arcade Web Game Portal',
  'title.login': 'Sign In — JedaGim',
  'title.register': 'Create Account — JedaGim',
  'title.profile': 'Profile & Settings — JedaGim',
  'title.admin': 'Admin Dashboard — JedaGim',
  'title.seo': 'SEO & Google Tag Analytics — JedaGim',
  'title.play': '{title} — Play Free on JedaGim',

  // HomeView
  'home.catalogTitle': 'Game Catalog',
  'home.loading': 'Loading...',
  'home.loadingList': 'Loading games...',
  'home.searchPlaceholder': 'Search game title...',
  'home.searchAria': 'Search games',
  'home.heroEyebrow': 'Featured · {category}',
  'home.playBtn': 'Play Now',
  'home.addGameBtn': 'Add Game',
  'home.signupFree': 'Sign Up Free',
  'home.profileBtn': 'Profile',
  'home.heroPlayed': '{count} plays',
  'home.allGames': 'All Games',
  'home.countLabel': '{count} games',
  'home.countShowing': 'Showing {shown} of {total} games',
  'home.loadMore': 'Load More (+{count})',
  'home.loadingMore': 'Loading more games...',
  'home.allLoaded': 'All {total} games loaded',
  'home.emptyTitle': 'No matching games found',
  'home.emptyDesc': 'Choose another category or clear your search query.',
  'home.resetFilter': 'Show All Games',
  'home.featuredTooltip': 'Featured',
  'home.playsCount': '{count} plays',
  'home.cardAria': 'Play {title}',
  'home.soonTitle': 'New Games Coming Soon',
  'home.soonAdmin': 'Add new web games via iframe URL in the Admin Dashboard.',
  'home.soonUser': 'Stay tuned for more arcade, adventure, racing, and strategy games on JedaGim.',
  'home.loadError': 'Failed to load game catalog.',

  // PlayView
  'play.preparing': 'Preparing game arena...',
  'play.unavailableTitle': 'Game unavailable',
  'play.unavailableDesc': 'This game may be hidden by an Admin or does not exist.',
  'play.invalidUrl': 'Invalid game URL',
  'play.backHome': '← Back to Games',
  'play.allGames': 'All Games',
  'play.reloadTitle': 'Reload game',
  'play.fullscreenTitle': 'Fullscreen',
  'play.newTabTitle': 'Open in new tab',
  'play.newTab': 'New Tab',

  // AuthView
  'auth.loginTitle': 'Sign In to JedaGim',
  'auth.registerTitle': 'Create Player Account',
  'auth.loginDesc': 'Sign in to access the game catalog, save your profile, and sync preferences.',
  'auth.registerDesc': 'Create a free account—you will be taken straight to the game catalog!',
  'auth.nameLabel': 'Display Name (In-Game Nick)',
  'auth.namePlaceholder': 'Example: RakaOrbit',
  'auth.emailLabel': 'Email',
  'auth.emailPlaceholder': 'name@email.com',
  'auth.passLabel': 'Password',
  'auth.passPlaceholder': 'Minimum 6 characters',
  'auth.loginBtn': 'Sign In & Browse Games',
  'auth.registerBtn': 'Sign Up & Start Playing',
  'auth.loginBusy': 'Verifying...',
  'auth.registerBusy': 'Creating account...',
  'auth.noAccount': "Don't have an account?",
  'auth.registerNow': 'Sign up now',
  'auth.hasAccount': 'Already have an account?',
  'auth.loginHere': 'Sign in here',
  'auth.errorFallback': 'Failed to process account.',

  // ProfileView
  'profile.title': 'Profile & Settings',
  'profile.subtitle': 'Customize your player identity and default game preferences.',
  'profile.back': '← Back to Games',
  'profile.sectionUser': 'User Profile',
  'profile.roleAdmin': 'ADMIN',
  'profile.rolePlayer': 'PLAYER',
  'profile.joined': 'Joined {date}',
  'profile.displayLabel': 'Display Name (used automatically in games)',
  'profile.avatarLabel': 'Avatar Color',
  'profile.avatarPickAria': 'Select color {hex}',
  'profile.bioLabel': 'Short Bio',
  'profile.bioPlaceholder': 'Tell us about your favorite games...',
  'profile.saveProfile': 'Save Profile',
  'profile.saveProfileErr': 'Failed to save profile.',
  'profile.saveProfileOk': 'Profile updated successfully!',
  'profile.sectionSettings': 'Game & Account Settings',
  'profile.skyLabel': 'Default Sky Mode',
  'profile.skyDay': '☀️ Day Mode',
  'profile.skyNight': '🌙 Night Mode',
  'profile.touchLabel': 'Default Mobile Control',
  'profile.touchDrag': 'Touch Drag (One Hand)',
  'profile.touchJoystick': 'Virtual Joystick',
  'profile.qualityLabel': '3D Graphics Quality',
  'profile.qualityAuto': 'Auto',
  'profile.qualityLow': 'Battery Saver',
  'profile.qualityHigh': 'High',
  'profile.soundLabel': 'Enable game sound effects & music',
  'profile.saveSettings': 'Save Settings',
  'profile.saveSettingsErr': 'Failed to save settings.',
  'profile.saveSettingsOk': 'Game settings saved & synced!',
  'profile.pwTitle': 'Security — Change Password',
  'profile.pwOld': 'Current Password',
  'profile.pwNew': 'New Password (min. 6 characters)',
  'profile.pwBtn': 'Update Password',
  'profile.pwErr': 'Failed to change password.',
  'profile.pwOk': 'Password updated successfully!',

  // AdminView
  'admin.forbiddenTitle': '403 — Admin Access Only',
  'admin.forbiddenDesc': 'The full dashboard is restricted to Admin accounts. Player accounts only have access to Profile & Settings.',
  'admin.backHome': '← Back to Games',
  'admin.openProfile': 'Open My Profile',
  'admin.title': '🛡️ Admin Dashboard',
  'admin.subtitle': 'Manage the game catalog (show/hide & add games via embed URL), categories, SME ads, and users.',
  'admin.newGameBtn': '+ Add Game (URL / Embed)',
  'admin.viewSiteBtn': 'View Portal',
  'admin.kpiTotalGames': 'Total Games',
  'admin.kpiVisible': 'Visible',
  'admin.kpiHidden': 'Hidden',
  'admin.kpiPlays': 'Total Plays',
  'admin.kpiUsers': 'Users',
  'admin.kpiUmkm': 'Active SMEs / Impr.',
  'admin.tabGames': '🎮 Manage Games',
  'admin.tabCategories': '🏷️ Categories',
  'admin.tabUmkm': '🛰️ SME Ads',
  'admin.tabUsers': '👥 Users',
  'admin.tabSeo': '🔍 SEO & Google Tag',
  'admin.tabAds': '💰 Monetag & Banners',
  'admin.modalEditTitle': 'Edit Game',
  'admin.modalNewTitle': 'Add New Game (Embed URL / Internal)',
  'admin.fieldTitle': 'Game Title *',
  'admin.fieldTitlePh': 'Example: Flappy Meteor',
  'admin.fieldSlug': 'URL Slug (optional)',
  'admin.fieldSlugPh': 'auto-generated from title',
  'admin.fieldSource': 'Source Type',
  'admin.sourceEmbedOpt': '🌐 Embed URL (External Iframe)',
  'admin.sourceInternalOpt': '⚡ Internal (Local Path)',
  'admin.fieldCategory': 'Category',
  'admin.fieldUrl': 'Game URL * (https://... for embed, or /game-xxx.html for local)',
  'admin.fieldUrlPh': 'https://example-game.com/play',
  'admin.fieldSub': 'Short Subtitle',
  'admin.fieldSubPh': 'Brief tagline for the game card',
  'admin.fieldDesc': 'Full Description',
  'admin.fieldDescPh': 'Describe gameplay and how to play...',
  'admin.fieldThumb': 'Thumbnail URL (optional)',
  'admin.fieldThumbPh': 'https://.../cover.webp',
  'admin.fieldBadge': 'Badge (optional)',
  'admin.fieldBadgePh': 'POPULAR / NEW',
  'admin.fieldColorOrder': 'Accent Color & Order',
  'admin.fieldVisible': 'Show on homepage (not hidden)',
  'admin.fieldFeatured': 'Set as Featured Game (Hero)',
  'admin.cancel': 'Cancel',
  'admin.saveChanges': 'Save Changes',
  'admin.addGameSubmit': 'Add Game',
  'admin.saveGameErr': 'Failed to save game.',
  'admin.colGame': 'Game',
  'admin.colCategory': 'Category',
  'admin.colSource': 'Source',
  'admin.colStatus': 'Status',
  'admin.colPlays': 'Plays',
  'admin.colActions': 'Actions',
  'admin.sourceInternal': 'INTERNAL',
  'admin.sourceEmbed': 'WEB EMBED',
  'admin.statusVisible': 'Visible',
  'admin.statusHidden': 'Hidden',
  'admin.actionHideTitle': 'Hide game',
  'admin.actionShowTitle': 'Show game',
  'admin.actionHideAria': 'Hide',
  'admin.actionShowAria': 'Show',
  'admin.actionUnfeatTitle': 'Remove from featured',
  'admin.actionFeatTitle': 'Mark as featured',
  'admin.actionFeatAria': 'Toggle featured',
  'admin.actionPreviewTitle': 'Preview game',
  'admin.actionPreviewAria': 'Preview',
  'admin.actionEditTitle': 'Edit game',
  'admin.actionEditAria': 'Edit',
  'admin.actionDelTitle': 'Delete game',
  'admin.actionDelAria': 'Delete',
  'admin.emptyGames': 'No games yet.',
  'admin.noMatchingGames': 'No games match the current filter.',
  'admin.searchGamesPh': 'Search title, slug, or game URL...',
  'admin.filterAllCats': 'All Categories',
  'admin.filterAllStatus': 'All Statuses',
  'admin.pageInfo': 'Showing {start}–{end} of {total} games',
  'admin.pageNum': 'Page {page} / {totalPages}',
  'admin.prevPage': '← Prev',
  'admin.nextPage': 'Next →',
  'admin.confirmDelGame': 'Permanently delete "{title}"?',
  'admin.catAddTitle': 'Add New Category',
  'admin.catName': 'Category Name',
  'admin.catNamePh': 'Example: Puzzle',
  'admin.catIcon': 'Emoji Icon',
  'admin.catOrder': 'Order',
  'admin.catSaveBtn': '+ Save Category',
  'admin.catListTitle': 'Categories ({count})',
  'admin.catColName': 'Name',
  'admin.catColSlug': 'Slug',
  'admin.catColGames': 'Games',
  'admin.catColOrder': 'Order',
  'admin.catDelete': 'Delete',
  'admin.catInUseTitle': 'Still used by games',
  'admin.catAddErr': 'Failed to add category.',
  'admin.catDelErr': 'Unable to delete category.',
  'admin.umkmColBrand': 'Business & Tagline',
  'admin.umkmColImpr': 'Impr.',
  'admin.umkmActive': 'Active',
  'admin.umkmInactive': 'Inactive',
  'admin.umkmDeactivate': 'Deactivate',
  'admin.umkmActivate': 'Activate',
  'admin.umkmLink': 'Link',
  'admin.umkmDelete': 'Delete',
  'admin.umkmEmpty': 'No SME ads yet.',
  'admin.umkmConfirmDel': 'Delete this SME ad?',
  'admin.userColUser': 'User',
  'admin.userColRole': 'Role',
  'admin.userColJoined': 'Joined',
  'admin.userRoleAdmin': 'ADMIN',
  'admin.userRolePlayer': 'PLAYER',

  // SeoView
  'seo.loading': 'Loading SEO audit & Google Tag settings...',
  'seo.loadErr': 'Failed to load SEO settings.',
  'seo.forbiddenDesc': 'The SEO & Google Tag Analytics page is restricted to Admin accounts.',
  'seo.pageTitle': '🔍 SEO & Google Tag Analytics',
  'seo.pageSubtitle': 'Google indexing checklist, dynamic sitemap & robots.txt, and Google Tag (GA4 / GTM) configuration.',
  'seo.backAdmin': '← Admin Dashboard',
  'seo.viewSite': 'View Portal',
  'seo.statusPass': 'Passed',
  'seo.statusWarn': 'Needs Attention',
  'seo.statusFail': 'Not Set',
  'seo.charBadge': '{len} / {min}–{max} chars',
  'seo.scoreTitle': 'SEO & Analytics Readiness Score',
  'seo.scorePass': 'passed',
  'seo.scoreWarn': 'needs attention',
  'seo.scoreFail': 'not set',
  'seo.scoreOf': '(of <strong>{total}</strong> Google indexing & analytics checks)',
  'seo.viewSitemap': '🗺️ View sitemap.xml',
  'seo.viewRobots': '🤖 View robots.txt',
  'seo.gtagTitle': '📊 Google Tag (GA4 / GTM) & Search Console',
  'seo.gtagDescPrefix': 'Values here are injected automatically into the server',
  'seo.gtagDescSuffix': 'on every page — no manual HTML edits needed.',
  'seo.gaLabel': 'Google Tag / GA4 Measurement ID',
  'seo.gaPh': 'Example: G-XXXXXXXXXX',
  'seo.gtmLabel': 'Google Tag Manager ID (optional)',
  'seo.gtmPh': 'Example: GTM-XXXXXXX',
  'seo.gscLabel': 'Google Search Console Verification Code',
  'seo.gscPh': 'Value of content="..." from google-site-verification tag',
  'seo.snippetLabel': 'Auto-Injected Google Tag Snippet Preview',
  'seo.snippetEmpty': '<!-- Enter your GA4 Measurement ID (G-XXXXXXXXXX) or GTM ID (GTM-XXXXXXX) above.\n     The JedaGim server will automatically inject the official Google Tag script on every page. -->',
  'seo.metaTitle': '🌐 Core SEO Meta & Indexing',
  'seo.urlLabel': 'Canonical Domain URL *',
  'seo.metaTitleLabel': 'Homepage Meta Title *',
  'seo.metaDescLabel': 'Homepage Meta Description *',
  'seo.keywordsLabel': 'Meta Keywords',
  'seo.ogLabel': 'Default OG Image URL (Social Share Preview)',
  'seo.allowIndexPrefix': 'Allow Google & search engines to index this site',
  'seo.saveBtn': 'Save SEO & Google Tag Settings',
  'seo.saving': 'Saving...',
  'seo.saveErr': 'Failed to save SEO settings.',
  'seo.saveOk': 'SEO & Google Tag settings saved! Changes are live in server HTML, /robots.txt, and /sitemap.xml.',
  'seo.checklistTitle': '✅ SEO Requirements for Google Search Visibility ({count} Items)',
  'seo.checklistDesc': 'This checklist inspects server config, meta tags, sitemap, robots.txt, and metadata across all {games} active games.',
  'seo.issuesTitle': 'Games Needing SEO Metadata ({count})',
  'seo.issuesBtn': 'Open Game Manager →',
  'seo.issuesMore': '+{count} more games',
  'seo.guideTitle': '🚀 Quick Setup Guide: Google Search Console & Analytics',
  'seo.guide1Title': 'Create a GA4 Property (Google Tag)',
  'seo.guide1Body': 'Open <code>analytics.google.com</code> → create a Web Data Stream for <code>{siteUrl}</code> → copy the <strong>Measurement ID (G-...)</strong> and paste it above.',
  'seo.guide2Title': 'Verify Search Console',
  'seo.guide2Body': 'Open <code>search.google.com/search-console</code> → choose the <strong>HTML Tag</strong> method → copy <code>content="..."</code> into <em>Verification Code</em>, save, then click <strong>Verify</strong>.',
  'seo.guide3Title': 'Submit Dynamic Sitemap',
  'seo.guide3Body': 'Under <strong>Sitemaps</strong> in Search Console, submit <code>sitemap.xml</code> (full URL: <code>{siteUrl}/sitemap.xml</code>) so all {games} game pages are indexed quickly.',
  'seo.guide4Title': 'Track Events & Performance',
  'seo.guide4Body': 'Once Google Tag is active, <code>page_view</code> and <code>play_game</code> events (with game <em>slug</em> & category) are sent to GA4 automatically.',

  // Monetag & Banner Ads
  'ads.badgeLabel': 'AD',
  'ads.sponsored': 'SPONSORED',
  'ads.defaultBannerTitle': 'JedaGim Partner',
  'ads.defaultBannerCta': 'Visit',
  'ads.adminSlotTitle': 'Top Catalog Banner Slot (728×90 / 320×50)',
  'ads.adminSlotDesc': 'Visible to Admins only — add banner code or a sponsor link to display this slot to visitors.',
  'ads.adminSlotBtn': 'Configure Monetag & Banner →',
  'ads.loading': 'Loading Monetag & banner slot settings...',
  'ads.loadErr': 'Failed to load ad settings.',
  'ads.statusMeta': 'Monetag Verification',
  'ads.statusMetaSet': 'Configured',
  'ads.statusMetaEmpty': 'Not Set',
  'ads.statusScript': 'In-Page Push Script',
  'ads.statusActive': 'Active',
  'ads.statusNotSet': 'Empty',
  'ads.statusOff': 'Disabled',
  'ads.statusTopBanner': 'Top Catalog Banner',
  'ads.statusAntiPopup': 'No Pop-Up Mode',
  'ads.statusAntiPopupVal': 'Banner Only',
  'ads.monetagPanelTitle': '💰 Monetag.com Script (Banner / In-Page Push Only)',
  'ads.monetagPanelHint': 'Use ONLY the In-Page Push (Banner) format from Monetag. Do not paste OnClick/Popunder, MultiTag, or Vignette scripts so players never get pop-ups.',
  'ads.monetagEnable': 'Enable Monetag script injection on public pages',
  'ads.monetagMetaLabel': 'Monetag Verification Meta Tag (<meta name="monetag" content="...">)',
  'ads.monetagMetaPh': '333ef7349de6bd93acdd6148ca19f8f8',
  'ads.monetagMetaHint': 'Automatically injected into <head> on all pages so games.cultiv.id can verify in Monetag. Paste either the hash or the full <meta> tag.',
  'ads.monetagScriptLabel': 'Monetag Zone Script (In-Page Push Banner)',
  'ads.monetagScriptPh': '<script>(function(s){...})...</script>',
  'ads.monetagPlayToggle': 'Also load Monetag script on game play pages (/play/:slug)',
  'ads.monetagSwLabel': 'Monetag sw.js File Content (Optional — served at /sw.js)',
  'ads.monetagSwPh': '// Leave empty if verifying with the Meta Tag above',
  'ads.bannerPanelTitle': '🖼️ Top Catalog Banner Slot (Below Hero · 728×90 / 320×50)',
  'ads.bannerPanelHint': 'Placed directly below the Featured Hero and above the Game Catalog. Visitors only see this slot once HTML code or an image/link banner is configured.',
  'ads.bannerEnable': 'Enable Top Catalog Banner Slot',
  'ads.bannerHtmlLabel': 'Banner HTML / Script Code (728×90 / 320×50 / Responsive)',
  'ads.bannerHtmlPh': '<!-- Paste banner <script>, <ins>, or <iframe> code here -->',
  'ads.bannerOrDivider': 'Or use an Image / Sponsor Card Banner (used when HTML code above is empty)',
  'ads.bannerImgLabel': 'Banner Image URL (optional, recommended 728×90)',
  'ads.bannerImgPh': 'https://.../banner-728x90.webp',
  'ads.bannerLinkLabel': 'Banner Click Destination URL (optional)',
  'ads.bannerLinkPh': 'https://...',
  'ads.bannerTitleLabel': 'Banner Headline (optional)',
  'ads.bannerTitlePh': 'Featured Partner Offer',
  'ads.bannerCtaLabel': 'CTA Button Label',
  'ads.bannerCtaPh': 'Learn More',
  'ads.saveBtn': 'Save Monetag & Banner Settings',
  'ads.saving': 'Saving...',
  'ads.saveErr': 'Failed to save Monetag & Banner settings.',
  'ads.saveOk': 'Monetag & Banner settings saved! Verification meta tag & banner slot are live immediately.',
  'ads.guideTitle': '📋 How to Activate Monetag.com (No Pop-Ups)',
  'ads.guide1Title': 'Deploy & Verify Meta Tag',
  'ads.guide1Body': 'Verification code <code>{meta}</code> is injected into <code>&lt;head&gt;</code> automatically once deployed to your server.',
  'ads.guide2Title': 'Verify Domain in Monetag',
  'ads.guide2Body': 'Open your Monetag dashboard (<code>Site ID 3641973</code>) → select <strong>Insert code</strong> → click <strong>Verify</strong> to activate <code>games.cultiv.id</code>.',
  'ads.guide3Title': 'Create In-Page Push Zone Only',
  'ads.guide3Body': 'Click <strong>+ Add zone</strong> → choose <strong>In-Page Push (Banner)</strong>. Skip <em>OnClick (Popunder)</em>, <em>MultiTag</em>, and <em>Vignette</em> to keep the site pop-up free.',
  'ads.guide4Title': 'Paste Script in This Panel',
  'ads.guide4Body': 'Copy the In-Page Push <code>&lt;script&gt;</code> tag, paste it into <strong>Monetag Zone Script</strong> above, and click <strong>Save</strong>.',
};

const translations: Record<Locale, Record<TranslationKey, string>> = { id, en };

let currentLocale: Locale = 'id';
const listeners = new Set<(locale: Locale) => void>();

export function initLocale(): Locale {
  let detected: Locale = 'id';
  try {
    const params = new URLSearchParams(window.location.search);
    const qp = params.get('lang');
    if (qp === 'en' || qp === 'id') {
      detected = qp;
      localStorage.setItem(STORAGE_KEY, qp);
    } else {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'id') {
        detected = saved;
      }
    }
  } catch {
    detected = 'id';
  }
  currentLocale = detected;
  document.documentElement.lang = currentLocale;
  return currentLocale;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function getIntlLocale(): 'id-ID' | 'en-US' {
  return currentLocale === 'en' ? 'en-US' : 'id-ID';
}

export function setLocale(next: Locale) {
  if (next !== 'id' && next !== 'en') return;
  if (next === currentLocale) return;
  currentLocale = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage issues
  }
  document.documentElement.lang = next;
  listeners.forEach((fn) => fn(next));
}

export function subscribeLocale(listener: (locale: Locale) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function t(key: TranslationKey, vars?: Record<string, string | number>): string {
  const raw = translations[currentLocale][key] ?? translations.id[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

const EN_CATEGORY_MAP: Record<string, string> = {
  'aksi-3d': '3D Action',
  arcade: 'Arcade',
  petualangan: 'Adventure',
  balapan: 'Racing',
  strategi: 'Strategy',
  kasual: 'Casual',
};

export function translateCategoryName(slug: string, fallbackName: string): string {
  if (currentLocale === 'en') {
    return EN_CATEGORY_MAP[slug] ?? fallbackName;
  }
  return fallbackName;
}

export function translateBadge(badge: string): string {
  if (currentLocale !== 'en' || !badge) return badge;
  const upper = badge.trim().toUpperCase();
  if (upper === 'POPULER') return 'POPULAR';
  if (upper === 'BARU') return 'NEW';
  if (upper === 'UNGGULAN') return 'FEATURED';
  return badge;
}

const EN_SEO_CATEGORY_MAP: Record<string, string> = {
  Teknis: 'Technical',
  Konten: 'Content',
  Analitik: 'Analytics',
  Indeksasi: 'Indexing',
};

export function translateSeoCategory(cat: string): string {
  if (currentLocale === 'en') {
    return EN_SEO_CATEGORY_MAP[cat] ?? cat;
  }
  return cat;
}

export function translateSeoIssue(issue: string): string {
  if (currentLocale !== 'en') return issue;
  if (issue === 'Deskripsi kosong') return 'Empty description';
  if (issue === 'Thumbnail kosong') return 'Missing thumbnail';
  const shortMatch = issue.match(/^Deskripsi terlalu singkat \((\d+) karakter\)$/);
  if (shortMatch) {
    return `Description too short (${shortMatch[1]} chars)`;
  }
  return issue;
}

export function translateSeoChecklistItem(
  item: SeoChecklistItem,
  settings: SeoSettings,
  audit: SeoAuditReport,
): SeoChecklistItem {
  if (currentLocale !== 'en') return item;

  const isHttps = item.status === 'pass';
  const titleLen = settings.siteTitle.length;
  const descLen = settings.siteDescription.length;
  const analyticsIds = [settings.googleAnalyticsId, settings.googleTagManagerId].filter(Boolean).join(' + ');

  switch (item.id) {
    case 'https-canonical':
      return {
        ...item,
        title: 'HTTPS Canonical Domain Active',
        summary: isHttps
          ? `Canonical URL is set to ${settings.siteUrl} (secure HTTPS).`
          : `Current domain (${settings.siteUrl}) does not use public HTTPS yet.`,
        actionHint: 'Set the Canonical Domain URL to https://games.cultiv.id with no trailing slash.',
      };
    case 'meta-title':
      return {
        ...item,
        title: 'Ideal Meta Title Length (30–65 chars)',
        summary: `Currently ${titleLen} chars: "${settings.siteTitle}".`,
        actionHint: 'Use 30–65 characters so the title is not truncated in Google search results.',
      };
    case 'meta-description':
      return {
        ...item,
        title: 'Ideal Meta Description Length (110–160 chars)',
        summary: `Currently ${descLen} characters.`,
        actionHint: 'Write a 110–160 character summary highlighting free browser games with no downloads.',
      };
    case 'sitemap-xml':
      return {
        ...item,
        title: 'Dynamic XML Sitemap (/sitemap.xml)',
        summary: `/sitemap.xml automatically includes the homepage + ${audit.totalVisibleGames} game pages (/play/:slug).`,
        actionHint: 'Submit sitemap.xml in Google Search Console after verifying your domain.',
      };
    case 'robots-txt':
      return {
        ...item,
        title: 'robots.txt & Google Indexing Permission',
        summary: settings.robotsAllowIndex
          ? 'Google is allowed to index public pages and pointed to /sitemap.xml.'
          : 'Indexing is currently DISABLED (Disallow: /). Google will not list this site.',
        actionHint: 'Enable the search engine indexing checkbox when the site is ready for public search.',
      };
    case 'open-graph':
      return {
        ...item,
        title: 'Automatic Open Graph & Twitter Card',
        summary: settings.ogImageUrl
          ? 'og:title, og:description, og:image, and Twitter Card tags are injected by the server.'
          : 'Default OG Image is empty (shared homepage links have no preview thumbnail).',
        actionHint: 'Set Default OG Image URL to a 1200×630px image or top game cover.',
      };
    case 'json-ld':
      return {
        ...item,
        title: 'Structured Data Schema (JSON-LD)',
        summary: 'WebSite (homepage) and VideoGame (/play/:slug) schemas are injected automatically.',
        actionHint: 'Validate output in Google Rich Results Test once the domain is live.',
      };
    case 'private-noindex':
      return {
        ...item,
        title: 'noindex Protection for Private Pages',
        summary: '/admin, /admin/seo, /login, /register, and /profil automatically receive noindex, nofollow.',
        actionHint: 'Keeps private pages out of Google search results.',
      };
    case 'game-descriptions':
      return {
        ...item,
        title: 'Unique Description on All Games (≥ 40 chars)',
        summary:
          audit.gamesMissingDesc.length === 0
            ? `All ${audit.totalVisibleGames} visible games have SEO-ready descriptions.`
            : `${audit.gamesMissingDesc.length} of ${audit.totalVisibleGames} games are missing full descriptions.`,
        actionHint: 'Add descriptions for those games in the Manage Games tab.',
      };
    case 'game-thumbnails':
      return {
        ...item,
        title: 'Thumbnails Present on All Embed Games',
        summary:
          audit.gamesMissingThumb.length === 0
            ? 'All embed games have thumbnails for catalog cards & og:image.'
            : `${audit.gamesMissingThumb.length} embed games are missing thumbnail URLs.`,
        actionHint: 'Add valid thumbnail URLs in the Manage Games tab.',
      };
    case 'gsc-verification':
      return {
        ...item,
        title: 'Google Search Console Verification',
        summary: settings.googleSiteVerification
          ? 'google-site-verification meta tag is automatically injected into <head>.'
          : 'Not set yet. Google Search Console is required to monitor indexing & submit sitemaps.',
        actionHint: 'Copy the content="..." value from the HTML Tag verification method in Search Console.',
      };
    case 'google-tag':
      return {
        ...item,
        title: 'Google Tag / GA4 Analytics Installed',
        summary: analyticsIds
          ? `Active: ${analyticsIds} (automatic page_view & play_game events).`
          : 'No GA4 Measurement ID (G-...) or Google Tag Manager ID (GTM-...) configured yet.',
        actionHint: 'Create a property at analytics.google.com and paste your G-XXXXXXXXXX ID above.',
      };
    default:
      return item;
  }
}
