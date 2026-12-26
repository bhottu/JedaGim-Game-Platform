# JedaGim — Portal Multi-Gim Web 3D & Arcade

Platform portal web yang menampung **50 gim web-based** siap main dalam satu halaman utama lengkap dengan **kategori gim**, **autentikasi pemain**, **Profil & Pengaturan pengguna**, **Dashboard Admin lengkap** (tampilkan/sembunyikan gim & **tambah gim via URL embed/iframe**), serta gim orisinal 3D **LEPAS LANDAS! — Kabur ke Orbit** (dengan Mode Siang/Malam, Aurora Borealis, dan satelit iklan **UMKM Go To Space**).

## Fitur Platform
- **Halaman Utama (`/`)**: Banner gim unggulan, pencarian langsung, filter 6 kategori, dan grid **50 gim aktif** (`is_visible = 1`) — termasuk 1 gim 3D lokal dan 49 gim web populer terkurasi.
- **Autentikasi (`/login`, `/register`)**: Setelah masuk atau daftar, pemain langsung diarahkan ke halaman utama daftar gim.
- **Dashboard Pengguna (`/profil`)**: Khusus untuk **Profil** (nama tampilan, warna avatar, bio) dan **Pengaturan** (preferensi mode siang/malam, kontrol mobile, grafis, suara, serta ganti kata sandi). Preferensi otomatis tersinkron ke gim 3D.
- **Dashboard Admin (`/admin`)**: Hanya bisa diakses akun ber-role `admin` (`403` untuk pemain biasa):
  - **Manajemen Gim**: Tambah gim baru lewat **URL Embed (Iframe)** atau path lokal, Edit, Hapus, toggle **Tampilkan / Sembunyikan (`is_visible`)**, dan toggle **Unggulan (`is_featured`)**.
  - **Kategori Gim**: Tambah & hapus kategori yang tidak sedang dipakai gim.
  - **Iklan UMKM**: Pantau impresi, aktifkan/nonaktifkan, atau hapus iklan UMKM.
  - **Pengguna**: Daftar pengguna terdaftar dan perannya.
- **Pemain Gim Universal (`/play/:slug`)**: Iframe responsif layar penuh dengan tombol Muat Ulang, Fullscreen, dan Buka di Tab Baru (sandbox aman untuk gim eksternal).

## Konfigurasi Environment
Atur variabel environment sebelum menjalankan server untuk instalasi produksi pertama:
- `PORT` — port server HTTP (default: `3001`)
- `ADMIN_EMAIL` — email akun Admin awal yang dibuat saat database SQLite masih kosong
- `ADMIN_PASSWORD` — kata sandi akun Admin awal *(wajib diganti sebelum produksi)*

## Menjalankan Proyek
```powershell
npm install
npm run typecheck
npm run build
npm start
```
Akses di **`http://localhost:3001`** (atau atur port lain, misalnya `$env:PORT="3002"; npm start`).

Untuk mode pengembangan *hot-reload*:
```powershell
npm run dev
```

## Endpoint API Utama
- **Auth & Profil:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/profile`, `POST /api/profile/password`
- **Portal Publik:** `GET /api/categories`, `GET /api/games`, `GET /api/games/:slug`, `POST /api/games/:slug/play`
- **Admin (RBAC):** `GET /api/admin/overview`, `GET/POST /api/admin/games`, `PATCH/DELETE /api/admin/games/:id`, `POST /api/admin/categories`, `DELETE /api/admin/categories/:id`, `GET /api/admin/umkm`, `PATCH/DELETE /api/admin/umkm/:id`, `GET /api/admin/users`
- **Gim 3D & UMKM:** `GET /api/health`, `GET /api/umkm/daftar`, `POST /api/umkm/impresi`, `POST /api/umkm/daftar-baru`, `POST /api/mulai`, `POST /api/skor`, `GET /api/papan-skor`, `WS /ws/live`
