# Portal Web SPMB (`PMB-APP`)

Aplikasi web **Sistem Penerimaan Murid Baru (SPMB)** full-stack yang dibangun dengan **Laravel for Rust** (`laravel-rust 0.5`), **Inertia v3 + React 19 + TypeScript + Tailwind CSS v4**, **PostgreSQL 19**, dan **Redis 8** (Pub/Sub notifikasi real-time).

Dirancang khusus untuk kebutuhan sekolah & madrasah dengan fokus pada **aset 100% offline (tanpa CDN eksternal)**, alur pendaftaran ramah pengguna pedesaan, **mode gratis secara default (`Rp 0`)**, keamanan berlapis, dan deploy produksi Linux Docker yang terisolasi dari konflik port.

---

## Fitur Utama (`v1.30.0`)

- **Portal Publik & CMS Dinamis (`/`)**
  - Hero slider, banner informasi, alur & periode pendaftaran, program unggulan, linimasa tahapan, FAQ, widget bantuan WhatsApp, dan kustomisasi tipografi (8 font web lokal + unggah font kustom `.woff2`/`.ttf`).
  - SEO & Open Graph server-side (`robots.txt`, `sitemap.xml`, JSON-LD `School`/`WebSite`/`FAQPage`, generator kartu OG 1200×630 offline).
  - Bagian **Lokasi Sekolah** berbasis Google Maps **Click-to-Load** (default offline sampai tombol peta diklik, mendukung tempel `<iframe>`, URL embed HTTPS, koordinat, dan petunjuk arah).
- **Portal Calon Murid (`/daftar`, `/login`, `/portal`)**
  - Pendaftaran fleksibel ramah siswa SMP/MTs (tidak wajib email, dukungan nomor WA orang tua/wali dengan batas konfigurabel, draft otomatis, pemulihan akun & OTP WhatsApp opsional).
  - Formulir pendaftaran kustom (Form Builder), unggah berkas, validasi numerik ketat, pemilih tanggal ramah sentuh, cetak/unduh formulir PDF lengkap maupun kosongan dengan Kop & Logo kustom.
  - Alur pembayaran **opsional** (default gratis `Rp 0` — langkah pembayaran dilewati otomatis bila nonaktif).
- **Panel Administrasi Panitia (`/panitia/auth`, `/admin`)**
  - Login terisolasi penuh dari jalur pendaftar (dukungan Username/Email/NIP + Sandi, OTP WhatsApp, lupa sandi, wajib ganti sandi awal).
  - **Multi-Admin & RBAC Granular** lengkap dengan pembatasan jurusan (`scoped_major_id`) dan catatan **`audit_logs`** (dengan filter otomatis, pagination kustom, dan izin hapus log terpisah).
  - **Backup & Pemulihan Database (`/admin/backups`):** buat backup manual `.sql.gz`, unduh, hapus, jadwal backup harian otomatis + retensi, sinkron dengan folder `$SPMB_BACKUPS_DIR`, serta fitur **Restore dari Panel Web khusus Super Admin** dengan backup darurat pra-restore otomatis & transaksi atomik.
  - Master Tahun Ajaran & Gelombang, Jurusan, Jalur Seleksi, matriks kuota & bobot nilai, verifikasi berkas, simulasi perangkingan, finalisasi kelulusan, daftar ulang, ekspor PDF/Excel.
  - **Lonceng Notifikasi Real-Time** berbasis Server-Sent Events (SSE) + Redis Pub/Sub lintas container (dengan fallback polling otomatis).
  - Integrasi **OpenWA hybrid** (LAN maupun domain publik HTTPS) asinkron lewat Queue beserta notifikasi pendaftar baru (nomor khusus & grup WA).
  - Kontrol **Mode Terang / Mode Gelap** mandiri + kunci tema global sekolah.
- **Keamanan & Isolasi Ekosistem**
  - Proteksi anti-embedding penuh (`X-Frame-Options: DENY`, CSP `frame-ancestors 'none'; object-src 'none'`, `COOP`/`CORP: same-origin`).
  - Pondasi **Hybrid API Whitelist** untuk ekosistem mandiri berbasis API (`API_CORS_ALLOWED_ORIGINS` + `API_ALLOWED_CIDRS` *fail-closed* + `Throttle`).
  - `session lastview` aman (validasi anti *open redirect* & isolasi lintas role), proteksi CSRF, rate limiting, dan header keamanan lengkap.

---

## Teknologi

| Lapisan | Stack |
| --- | --- |
| Backend | Rust (`>= 1.99`), `laravel-rust 0.5`, Tokio |
| Frontend | Inertia v3, React 19, TypeScript, Tailwind CSS v4, Chart.js, Lucide Icons |
| Aset & Font | 100% lokal (8 paket `@fontsource/*`, tanpa CDN eksternal) |
| Database | PostgreSQL 19+ (migrasi standar ramah upgrade PG 20+) |
| Real-Time & Queue | SSE + Redis 8 Pub/Sub + Queue Worker + Scheduler |
| Deploy Produksi | Multi-stage Linux Docker Compose + bind mount dinamis + isolasi port |

---

## Menjalankan Secara Lokal (Pengembangan)

### Prasyarat
- Rust `>= 1.99` (disarankan stable terbaru `1.101+`)
- Node.js **26 Active LTS** (minimum `>= 22.18` / `24.11+` / `26+`) & npm
- PostgreSQL 19 (atau 18+)

### Langkah Cepat
```bash
# 1. Salin environment lokal & sesuaikan DATABASE_URL
cp .env.example .env

# 2. Pasang dependensi frontend & build aset offline
npm ci
npm run build

# 3. Buat APP_KEY (bila belum ada), migrasi & seeder data awal
cargo run -- key:generate
cargo run -- migrate
cargo run -- db:seed

# 4. Jalankan server
cargo run -- serve --host 127.0.0.1 --port 8000
```

Di Windows (FlyEnv), tersedia launcher siap pakai:
- `.\start-local.ps1` atau `start-local.bat` (akses lokal `http://127.0.0.1:8000`)
- `.\start-local.ps1 -Lan` atau `start-lan.bat` (akses jaringan LAN)
- `.\start-local.ps1 -WithQueue` (server + worker antrean OpenWA)
- `.\start-local.ps1 -Dev` (mode live reload Vite + Rust + Queue)

> **Catatan:** Atur `FLYENV_RUST_DIR` di environment Windows bila toolchain Rust FlyEnv berada di lokasi khusus.

---

## Deploy Produksi Linux Docker (Hybrid Fleksibel: Zero-Clone GHCR / Source Build)

Skrip [`update.sh`](update.sh) otomatis menyesuaikan pilihan server Anda — **tanpa konfigurasi rumit**:
- **Opsi 1 — Zero-Clone GHCR (`image`, direkomendasikan untuk VPS 1–4 GB RAM):** cukup `docker-compose.yml` + `update.sh`; image `linux/amd64` siap pakai dari **`ghcr.io/idath7/pmb-app`**, CPU/RAM VPS aman dari compile Rust.
- **Opsi 2 — `git clone` Build Lokal (`source`, cocok untuk VPS besar tanpa menunggu GitHub Actions):** jalankan `./update.sh` di folder clone; otomatis mem-build dari [`docker/docker-compose.build.yml`](docker/docker-compose.build.yml) dengan **cache dependensi Rust**, dan otomatis melewati rebuild bila hanya docs/skrip berubah.
- **Hanya container `app`** yang membuka 1 port bebas ke host (**`APP_PORT`** wajib ditentukan sendiri — tanpa port default tetap).
- **`postgres` & `redis` terisolasi penuh** pada jaringan internal `data: internal: true` (tanpa port host, anti konflik `5432`/`6379`).
- Data persisten dipetakan dinamis ke folder host Linux melalui `SPMB_STORAGE_DIR`, `SPMB_PG_DATA_DIR` (mount resmi PG 18/19+ `/var/lib/postgresql`), `SPMB_REDIS_DATA_DIR`, dan `SPMB_BACKUPS_DIR`.

```bash
# Mode Zero-Clone GHCR (jalankan di folder deploy mana saja pilihan Anda)
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/docker-compose.yml -o docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/update.sh -o update.sh && chmod +x update.sh
./update.sh
```
Saat `.env` belum ada, `./update.sh` otomatis menjalankan **Setup Wizard (`--init`)**: meminta `APP_PORT` (dicek otomatis bentrok/tidaknya) dan `APP_URL` (tekan Enter untuk otomatis multi-domain tanpa mengulang port), membuat `APP_KEY`, password PostgreSQL & Redis secara acak, menyiapkan `./data/*`, lalu menjalankan `pull`/`build`, `up -d`, `migrate`, dan `db:seed rbac` (**bersih tanpa data contoh**). Saat alamat aplikasi pertama kali dibuka di browser, sistem otomatis menampilkan halaman pembuatan **akun Super Admin pertama (`/setup`)** yang langsung terkunci permanen setelah selesai (tersedia pula CLI `spmb admin:setup`).

### Terminal Updater Interaktif Hybrid
- **Server Produksi Linux Docker (`./update.sh`):** mendukung `--mode auto|image|source`, `--init`, `--smart`, `--pull-only`, `--apply-env`, `--pin-tag 1.30.0`, `--backup`, `--rollback`, `--status`, `--self-update`, dan `--prune` (semua input interaktif mendukung `0` / `batal`). Smart Update otomatis membuat backup PostgreSQL `.sql.gz` ke `$SPMB_BACKUPS_DIR` sebelum `migrate --force` dan membersihkan layer yatim (`docker image prune -f`) setelah container sehat.
- **Windows Lokal / FlyEnv:** jalankan `.\update-local.ps1` atau double-click `update-local.bat` (mendukung `-Smart`, `-PullOnly`, `-Rebuild`, `-MigrateOnly`, `-Status`).

*(Pada repositori `git clone`, Anda tetap bisa memaksa tarik GHCR lewat `./update.sh --mode image`, atau build manual via `docker compose -f docker-compose.yml -f docker/docker-compose.build.yml up -d --build`.)*

Panduan lengkap deploy langkah demi langkah tersedia di [`docs/DEPLOY_DOCKER.md`](docs/DEPLOY_DOCKER.md). Panduan mesin CI/CD mandiri gratis pengganti GitHub Actions (**Woodpecker CI v3**) tersedia di [`docs/WOODPECKER_CI.md`](docs/WOODPECKER_CI.md). Panduan reverse proxy **Nginx**, **Nginx Proxy Manager (NPM)**, **Caddy**, SSE real-time, serta integrasi API ekosistem mandiri tersedia di [`docker/REVERSE_PROXY_SSE.md`](docker/REVERSE_PROXY_SSE.md).

---

## Pengujian & Pemeriksaan Kualitas

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
npm run types:check
npm run check
npm run build
```

---

## Riwayat Perubahan

Lihat [`CHANGELOG.md`](CHANGELOG.md) untuk daftar lengkap pembaruan mengikuti standar Semantic Versioning.

## Lisensi

Lihat [`LICENSE.md`](LICENSE.md).
