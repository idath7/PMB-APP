# Panduan Deploy Produksi Linux Docker (Zero-Clone) — Portal Web SPMB (`PMB-APP`)

Panduan end-to-end untuk menjalankan **Portal Web SPMB** di server **Linux Docker Production** **tanpa `git clone` seluruh source code**.

Arsitektur produksi:
- **Zero-Clone (Pre-Built Image GHCR):** server hanya menyimpan **`docker-compose.yml`**, **`.env`**, dan opsional **`update.sh`** — tidak ada `src/`, `resources/`, `tests/`, `node_modules/`, maupun skrip Windows di server produksi.
- **100% Aset Offline di Dalam Image:** bundle frontend, font lokal, bahasa Indonesia, dan binary Rust sudah dibundel otomatis oleh GitHub Actions (`.github/workflows/ci.yml`, platform `linux/amd64`, hanya dipublikasikan setelah seluruh tes lulus).
- **Base Image Up-to-Date & Active LTS:** `node:26-trixie-slim`, `rust:1-slim-trixie`, `debian:trixie-slim` + `libssl3t64`, `postgres:19-alpine`, `redis:8-alpine`.
- **Standar Lokasi `.env` Root:** `docker-compose.yml` dan `.env` berada sebaris di folder aplikasi mana saja pilihan Anda (tidak terikat ke path tertentu).
- **Isolasi Port Anti-Konflik:** `postgres` & `redis` terkunci di jaringan internal `data: internal: true` tanpa port host; hanya container `app` yang membuka 1 port bebas `APP_PORT`.

---

## Daftar Isi

1. [Prasyarat Server & Arsitektur Stack](#1-prasyarat-server--arsitektur-stack)
2. [Deploy Cepat 1 Perintah (Setup Otomatis)](#2-deploy-cepat-1-perintah-setup-otomatis--tanpa-git-clone--tanpa-nano-env)
3. [Konfigurasi `.env` (Kendali Penuh Produksi)](#3-konfigurasi-env-kendali-penuh-produksi)
4. [Siapkan Folder Bind Mount Host & Hak Akses](#4-siapkan-folder-bind-mount-host--hak-akses)
5. [Validasi, Pull Image & Jalankan Stack](#5-validasi-pull-image--jalankan-stack)
6. [Migrasi Database, Data Awal & Pengamanan Akun](#6-migrasi-database-data-awal--pengamanan-akun)
7. [Reverse Proxy HTTPS & SSE Real-Time (NPM / Nginx / Caddy)](#7-reverse-proxy-https--sse-real-time-npm--nginx--caddy)
8. [Integrasi OpenWA Hybrid (Host / LAN / Publik)](#8-integrasi-openwa-hybrid-host--lan--publik)
9. [Operasional Harian: Update, Ubah `.env`, Backup & Rollback](#9-operasional-harian-update-ubah-env-backup--rollback)
10. [Troubleshooting Cepat & Opsi Build Manual](#10-troubleshooting-cepat--opsi-build-manual)

---

## 1. Prasyarat Server & Arsitektur Stack

### Prasyarat Server Linux
- **OS:** Ubuntu 24.04 LTS, Debian 12/13, atau distro Linux 64-bit **`linux/amd64`** modern.
- **Perangkat lunak:** `curl`, `openssl`, **Docker Engine**, dan **Docker Compose v2** (`docker compose version`). *(Tidak perlu `git`, `rust`, atau `node` di server!)*
- **Spesifikasi minimum disarankan:** **1–2 vCPU**, **RAM 1–2 GB** (jauh lebih ringan karena kompilasi dilakukan di GitHub Actions, bukan di VPS).

### 5 Container dalam Stack (`docker-compose.yml`)

| Service | Image | Port Host | Jaringan | Peran |
| --- | --- | --- | --- | --- |
| `app` | `ghcr.io/idath7/pmb-app:<tag>` | `${APP_BIND_HOST}:${APP_PORT}` | `default`, `data` | Server web HTTP + Inertia + SSE (`/up` healthcheck) |
| `queue` | `ghcr.io/idath7/pmb-app:<tag>` | Tidak ada | `default`, `data` | Worker antrean pengiriman OpenWA & notifikasi asinkron |
| `scheduler` | `ghcr.io/idath7/pmb-app:<tag>` | Tidak ada | `default`, `data` | Penjadwalan otomatis (prune notifikasi `02:30` & backup harian) |
| `postgres` | `postgres:19-alpine` | **Tidak ada** | `data` (`internal: true`) | Database PostgreSQL 19 (mount resmi `/var/lib/postgresql`) |
| `redis` | `redis:8-alpine` | **Tidak ada** | `data` (`internal: true`) | Pub/Sub lonceng notifikasi real-time lintas container |

---

## 2. Deploy Cepat 1 Perintah (Setup Otomatis — Tanpa `git clone` & Tanpa `nano .env`)

Cukup masuk ke **folder deploy mana saja pilihan Anda**, unduh `docker-compose.yml` + `update.sh`, lalu jalankan `./update.sh`:

```bash
# Jalankan di folder deploy mana saja pilihan Anda (bebas nama & lokasi folder)
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/docker-compose.yml -o docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/update.sh -o update.sh && chmod +x update.sh
./update.sh
```

Saat `.env` belum ada, `./update.sh` otomatis menjalankan **Setup Wizard (`--init`)** yang:
- Meminta **3 hal saja**: `APP_URL`, `APP_PORT` (dicek otomatis bentrok/tidaknya), dan mode reverse proxy (`0.0.0.0` / `127.0.0.1`).
- Membuat **`APP_KEY`**, **`POSTGRES_PASSWORD`**, **`REDIS_PASSWORD`**, dan **`.env`** (`chmod 600`) secara otomatis.
- Membuat folder `./data/*` beserta hak aksesnya otomatis.
- Menjalankan `docker compose pull`, `docker compose up -d`, `spmb migrate --force`, `spmb db:seed --force`, lalu cek healthcheck `/up`.

*(Kalau package GHCR masih privat, login sekali terlebih dulu: `echo "<GITHUB_PAT>" | docker login ghcr.io -u idath7 --password-stdin`. Jika ingin mengatur `.env` secara manual, ikuti Bagian 3–6 di bawah. Jika VPS Anda berspesifikasi besar dan lebih suka `git clone` + build lokal tanpa menunggu GitHub Actions, cukup clone repositori lalu jalankan `./update.sh` — mode **`source`** terdeteksi otomatis, memakai cache dependensi Rust, dan melewati rebuild saat hanya docs/skrip berubah. Ganti mode kapan saja via `--mode image|source` atau `SPMB_DEPLOY_MODE=image|source` di `.env`.)*

---

## 3. Konfigurasi `.env` Manual (Opsional — Kendali Penuh Produksi)

### 3.1 Hasilkan kredensial acak kuat
```bash
# 1. APP_KEY berformat resmi Laravel Rust (base64 + 32 byte acak)
echo "APP_KEY=base64:$(openssl rand -base64 32)"

# 2. Password PostgreSQL alfanumerik aman (hindari karakter @ : / ? # %)
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"

# 3. (Opsional, disarankan) Password Redis
echo "REDIS_PASSWORD=$(openssl rand -hex 24)"

# 4. Cek UID & GID user Linux saat ini
id -u && id -g
```

### 3.2 Pastikan port aplikasi bebas bentrok
```bash
# Ganti 18080 dengan port bebas pilihan Anda
ss -tlnp | grep ':18080 ' || echo "Port bebas digunakan"
```

### 3.3 Sunting `.env`
```bash
nano .env
```

Isi minimal variabel berikut sesuai server Anda:

```dotenv
SPMB_IMAGE=ghcr.io/idath7/pmb-app
# Gunakan `latest` untuk rilis terbaru, atau kunci versi spesifik mis. 1.27.0
SPMB_IMAGE_TAG=latest
SPMB_PULL_POLICY=missing
CONTAINER_PREFIX=spmb
DOCKER_RESTART_POLICY=unless-stopped
TZ=Asia/Jakarta

APP_NAME="Portal SPMB Sekolah Anda"
APP_ENV=production
APP_KEY=base64:<TEMPEL_APP_KEY_DI_SINI>
APP_DEBUG=false
APP_URL=https://spmb.sekolah.sch.id

# 127.0.0.1 jika Nginx/Caddy di host yang sama; 0.0.0.0 jika NPM di container terpisah
APP_BIND_HOST=0.0.0.0
APP_PORT=18080
CONTAINER_PORT=8080
TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1

SPMB_UID=1000
SPMB_GID=1000

# Folder data otomatis di ./data/* sebelah docker-compose.yml (opsional diubah)
SPMB_STORAGE_DIR=./data/storage
SPMB_PG_DATA_DIR=./data/postgres
SPMB_REDIS_DATA_DIR=./data/redis
SPMB_BACKUPS_DIR=./data/backups

# PostgreSQL 19 (hanya diterapkan saat initdb pertama ketika folder data kosong)
POSTGRES_DB=spmb
POSTGRES_USER=spmb
POSTGRES_PASSWORD=<TEMPEL_POSTGRES_PASSWORD>
POSTGRES_MAX_CONNECTIONS=100
POSTGRES_SHARED_BUFFERS=256MB
POSTGRES_EFFECTIVE_CACHE_SIZE=768MB
# Rumus aman pool koneksi: (DB_MAX_CONNECTIONS x 3 container) < POSTGRES_MAX_CONNECTIONS
DB_MAX_CONNECTIONS=20

# Redis 8 — biarkan REDIS_URL kosong; docker-compose.yml otomatis memakai REDIS_PASSWORD bila diisi!
REDIS_PASSWORD=<TEMPEL_REDIS_PASSWORD>
REDIS_URL=
```

> **Peringatan Penting:**
> - **Jangan mengganti `APP_KEY`** setelah sistem berjalan di produksi (dipakai untuk enkripsi token QR & API key OpenWA). Untuk rotasi kunci, isi kunci lama di `APP_PREVIOUS_KEYS`.
> - Bila `REDIS_PASSWORD` diisi dan `REDIS_URL` dikosongkan, `docker-compose.yml` otomatis merangkai URL Redis berautentikasi. Container berhenti (*fail-fast*) hanya bila `REDIS_URL=redis://redis:6379` ditulis manual tanpa sandi.

---

## 4. Siapkan Folder Bind Mount Host & Hak Akses

Cukup 1 perintah sederhana (bila memakai lokasi default `./data/*`):

```bash
mkdir -p data/storage data/backups data/postgres data/redis && chown -R 1000:1000 data/storage data/backups
```

*(Bila Anda memindahkan `SPMB_*_DIR` ke path kustom di `.env`, buat dan `chown` path kustom tersebut untuk `storage` dan `backups`.)*

> **Catatan kepemilikan folder:** Jangan ubah kepemilikan `$SPMB_PG_DATA_DIR` dan `$SPMB_REDIS_DATA_DIR` ke `SPMB_UID`; PostgreSQL 19 & Redis 8 mengelola UID internalnya sendiri.

---

## 5. Validasi, Pull Image & Jalankan Stack

```bash
# 1. Validasi seluruh variabel wajib & sintaks docker-compose.yml
docker compose config > /dev/null && echo "Konfigurasi Compose valid!"

# 2. Unduh image siap pakai (tanpa compile di server — selesai dalam hitungan detik!)
docker compose pull

# 3. Jalankan seluruh 5 container
docker compose up -d

# 4. Cek status container hingga Up / healthy
docker compose ps

# 5. Uji healthcheck internal
curl -i "http://127.0.0.1:${APP_PORT}/up"
```

---

## 6. Migrasi Database, Data Awal & Pengamanan Akun

```bash
# 1. Jalankan seluruh migrasi PostgreSQL 19
docker compose exec app spmb migrate --force

# 2. Isi role, permission RBAC, pengaturan awal, template WA & akun panitia awal (aman diulang)
docker compose exec app spmb db:seed --force
```

### Akun Awal Seeder — WAJIB SEGERA DIAMANKAN
Seeder bawaan (`database/seeders/mod.rs`) membuat 3 akun awal dengan sandi **`password`**:
- `superadmin@spmb.local` — Super Admin
- `admin@spmb.local` — Admin SPMB
- `verifikator@spmb.local` — Verifikator Berkas

Segera login di `https://spmb.sekolah.sch.id/panitia/auth`, **ganti sandi** melalui menu **Profil**, lalu sesuaikan atau nonaktifkan akun contoh melalui **Akun Panitia**.

---

## 7. Reverse Proxy HTTPS & SSE Real-Time (NPM / Nginx / Caddy)

### A. Nginx Proxy Manager (NPM)
1. **Tab Details:** Scheme `http`, Forward Hostname/IP ke host server (atau `host.docker.internal`), Forward Port ke `<APP_PORT>` sesuai `.env`, aktifkan **Block Common Exploits**.
2. **Tab SSL:** Let's Encrypt, **Force SSL**, **HTTP/2 Support**, **HSTS Enabled**.
3. **Tab Advanced → Custom Nginx Configuration** *(agar lonceng notifikasi SSE real-time tidak dibuffer)*:

```nginx
location ~ ^/(admin|portal)/notifications/stream$ {
    proxy_pass http://<IP_HOST_SERVER>:<APP_PORT>;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    chunked_transfer_encoding on;
}
```

### B. Nginx Native, Caddy & Hybrid API Whitelist
Panduan lengkap tersedia di [`docker/REVERSE_PROXY_SSE.md`](../docker/REVERSE_PROXY_SSE.md). Pastikan reverse proxy **tidak menghapus** header `Content-Security-Policy` atau `X-Frame-Options`, dan subnet Docker proxy tercatat di `TRUSTED_PROXIES` pada `.env`.

---

## 8. Integrasi OpenWA Hybrid (Host / LAN / Publik)

Container `app`, `queue`, dan `scheduler` sudah membawa `extra_hosts: host.docker.internal:host-gateway`:
- OpenWA di host Linux sama → `http://host.docker.internal:<PORT_OPENWA>`
- OpenWA di LAN → `http://192.168.x.x:<PORT_OPENWA>`
- OpenWA publik HTTPS → `https://wa.domain-anda.sch.id`

Atur langsung di **Panel Admin → Pengaturan** lalu klik **Uji Koneksi**. (`OPENWA_BASE_URL` dan `OPENWA_API_KEY` di `.env` hanya fallback bila kolom di database kosong.)

---

## 9. Operasional Harian: Update, Ubah `.env`, Backup & Rollback

### 9.1 Update Hybrid Otomatis (`./update.sh`)
```bash
# Jalankan dari folder tempat docker-compose.yml & update.sh berada
./update.sh
```
Mode **`auto`** otomatis memilih **`image`** (Zero-Clone GHCR tanpa Git) atau **`source`** (`git clone` build lokal via `docker/docker-compose.build.yml`). Atau via flag langsung:
- `./update.sh --mode image|source` — paksa mode tertentu (default `auto`, juga menghormati `SPMB_DEPLOY_MODE` di `.env`).
- `./update.sh --init` — setup awal otomatis (buat `.env` + kunci acak + folder data + pull/build + up + migrate + seed).
- `./update.sh --smart` — mode `image`: pull image + auto-backup DB + `up -d` + migrate; mode `source`: `git fetch`, klasifikasi file berubah, skip rebuild untuk docs/skrip, auto-backup DB bila ada migrasi baru, `up -d --build`, migrate.
- `./update.sh --pull-only` — mode `image`: `docker compose pull`; mode `source`: `git fetch` & daftar commit baru.
- `./update.sh --apply-env` — terapkan perubahan `.env` (`docker compose up -d`).
- `./update.sh --pin-tag 1.28.0` — pindah/kunci ke versi image spesifik (mode `image`).
- `./update.sh --backup` — backup manual `pg_dump` `.sql.gz` ke `$SPMB_BACKUPS_DIR`.
- `./update.sh --rollback` — rollback aman ke digest/tag image sebelumnya (dengan konfirmasi ketik `ROLLBACK`).
- `./update.sh --status` — tampilkan mode aktif, versi aplikasi, image/commit, dan status seluruh container.

### 9.2 Mengubah Konfigurasi `.env`
**Jangan** memakai `docker compose restart` (tidak memuat ulang `.env`). Gunakan `./update.sh --apply-env` atau `docker compose up -d`.

---

## 10. Troubleshooting Cepat & Opsi Build Manual

| Gejala | Penyebab & Solusi |
| --- | --- |
| `docker compose pull` gagal **`denied` / `unauthorized`** | Package GHCR masih privat → ubah visibilitas package di GitHub ke Public, atau jalankan `docker login ghcr.io` dengan PAT (`read:packages`). |
| Container `app`/`queue`/`scheduler` berhenti dengan error **`REDIS_PASSWORD`** | `REDIS_URL` ditulis manual tanpa sandi → kosongkan `REDIS_URL=` di `.env` atau sertakan sandi (`redis://:<password>@redis:6379`), lalu `docker compose up -d`. |
| `Permission denied` saat unggah berkas / backup | Samakan pemilik folder: `sudo chown -R "${SPMB_UID}:${SPMB_GID}" "$SPMB_STORAGE_DIR" "$SPMB_BACKUPS_DIR"`. |
| Ubah `POSTGRES_PASSWORD` lalu gagal konek DB | Hanya aktif saat `initdb` pertama → ubah lewat SQL: `docker compose exec postgres psql -U spmb -d spmb -c "ALTER ROLE spmb WITH PASSWORD 'password_baru';"` lalu samakan `.env` dan `docker compose up -d`. |
| Melihat log real-time | `docker compose logs -f --tail=100 app queue scheduler` |

### Opsi Build Manual dari Source (Hanya Jika Dibutuhkan)
Bila Anda sengaja ingin mengompilasi image sendiri tanpa GHCR (membutuhkan repositori source lengkap + RAM/swap cukup):
```bash
docker compose -f docker-compose.yml -f docker/docker-compose.build.yml up -d --build
```
