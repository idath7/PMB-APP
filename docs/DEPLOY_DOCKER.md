# Panduan Deploy Produksi Linux Docker (Fleksibel Hybrid) — Portal Web SPMB (`PMB-APP`)

Panduan menjalankan **Portal Web SPMB** di server **Linux Docker Production** secara fleksibel: bebas pilih **lokasi folder**, bebas pilih **port kosong**, dan bebas pilih **cara deploy** (tanpa `git clone` lewat GHCR **atau** dengan `git clone` build langsung di server) menggunakan satu skrip **`./update.sh`**.

Prinsip utama:
- **Hybrid Otomatis:** `./update.sh` otomatis mengenali isi folder — mode **`image`** (tanpa `git clone`, menarik image jadi dari GHCR) atau mode **`source`** (`git clone`, build langsung di server dengan cache dependensi Rust).
- **100% Aset Offline:** tampilan web, font lokal, bahasa Indonesia, dan aplikasi sudah dibundel di dalam image (`linux/amd64`, dibuat otomatis oleh GitHub Actions `.github/workflows/ci.yml` **atau** mesin CI mandiri gratis **Woodpecker CI v3** — lihat [`docs/WOODPECKER_CI.md`](WOODPECKER_CI.md)).
- **Versi Base Image Terkini & Active LTS:** `node:26-trixie-slim`, `rust:1-slim-trixie`, `debian:trixie-slim` + `libssl3t64`, `postgres:19-alpine`, `redis:8-alpine`.
- **Lokasi `.env` Standar:** `docker-compose.yml` dan `.env` selalu berdampingan di folder mana saja pilihan Anda.
- **Port Anti-Konflik:** `postgres` dan `redis` terkunci di jaringan internal Docker (tanpa port host); hanya container `app` yang membuka 1 port kosong pilihan Anda (`APP_PORT`).

---

## Daftar Isi

1. [Pilih Cara Deploy & Prasyarat Server](#1-pilih-cara-deploy--prasyarat-server)
2. [Deploy Cepat Otomatis (`./update.sh`)](#2-deploy-cepat-otomatis-updatesh)
3. [Atur `.env` Manual (Opsional — Kendali Penuh)](#3-atur-env-manual-opsional--kendali-penuh)
4. [Folder Data & Hak Akses (Jika Setup Manual)](#4-folder-data--hak-akses-jika-setup-manual)
5. [Validasi & Jalankan Stack Secara Manual](#5-validasi--jalankan-stack-secara-manual)
6. [Migrasi Database, Data Sistem & Buat Akun Super Admin Pertama](#6-migrasi-database-data-sistem--buat-akun-super-admin-pertama)
7. [Reverse Proxy HTTPS & Notifikasi Real-Time (NPM / Nginx / Caddy)](#7-reverse-proxy-https--notifikasi-real-time-npm--nginx--caddy)
8. [Koneksi OpenWA (Host / LAN / Publik)](#8-koneksi-openwa-host--lan--publik)
9. [Operasional Harian: Update, Ubah `.env`, Backup & Rollback](#9-operasional-harian-update-ubah-env-backup--rollback)
10. [Masalah Umum & Solusi Cepat](#10-masalah-umum--solusi-cepat)
11. [Uninstall / Hapus Aplikasi dari Docker](#11-uninstall--hapus-aplikasi-dari-docker)

---

## 1. Pilih Cara Deploy & Prasyarat Server

| Aspek | **Jalur A — Tanpa `git clone` (`image`, GHCR)** | **Jalur B — Dengan `git clone` (`source`, Build Lokal)** |
| --- | --- | --- |
| **Cocok untuk** | VPS kecil/menengah (**1–4 GB RAM**), banyak server, atau ingin file di server minimal | VPS besar (**4+ vCPU, 8+ GB RAM**), ingin langsung build di server tanpa menunggu GitHub Actions |
| **Alat di server** | Docker Engine, Docker Compose v2, `curl`, `openssl` *(tanpa `git`, `rust`, `node`)* | Docker Engine, Docker Compose v2, `git`, `openssl` *(tanpa perlu `rust`/`node` di host)* |
| **Saat ubah kode aplikasi** | Menarik image jadi dari GHCR (CPU/RAM VPS aman) | Build lokal di VPS memakai cache dependensi Rust |
| **Saat ubah docs/skrip saja** | Tidak perlu build ulang | Otomatis dilewati (instan, tanpa rebuild/restart) |

- **OS:** Ubuntu 24.04 LTS, Debian 12/13, atau distro Linux 64-bit **`linux/amd64`** modern.

### 5 Container dalam Stack (`docker-compose.yml`)

| Service | Image | Port Host | Jaringan | Peran |
| --- | --- | --- | --- | --- |
| `app` | `ghcr.io/idath7/pmb-app:<tag>` | `${APP_BIND_HOST}:${APP_PORT}` | `default`, `data` | Server web HTTP + tampilan + notifikasi real-time (`/up`) |
| `queue` | `ghcr.io/idath7/pmb-app:<tag>` | Tidak ada | `default`, `data` | Antrean pengiriman WhatsApp & notifikasi |
| `scheduler` | `ghcr.io/idath7/pmb-app:<tag>` | Tidak ada | `default`, `data` | Tugas terjadwal (bersih notifikasi lama `02:30` & backup harian) |
| `postgres` | `postgres:19-alpine` | **Tidak ada** | `data` (`internal: true`) | Database PostgreSQL 19 (mount resmi `/var/lib/postgresql`) |
| `redis` | `redis:8-alpine` | **Tidak ada** | `data` (`internal: true`) | Distribusi notifikasi real-time lintas container |

---

## 2. Deploy Cepat Otomatis (`./update.sh`)

Jalankan di **folder mana saja pilihan Anda** — tidak perlu `nano .env`, tidak perlu `openssl` manual, tidak perlu `mkdir`/`chown` manual.

### Jalur A — Tanpa `git clone` (GHCR)
```bash
# Jalankan di folder deploy mana saja pilihan Anda
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/docker-compose.yml -o docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/update.sh -o update.sh && chmod +x update.sh
./update.sh
```
*(Jika package GHCR masih privat, login sekali dulu: `echo "<GITHUB_PAT>" | docker login ghcr.io -u idath7 --password-stdin`.)*

### Jalur B — Dengan `git clone` (Build Lokal di Server)
```bash
# Clone ke folder mana saja pilihan Anda
git clone https://github.com/idath7/PMB-APP.git <nama-folder>
cd <nama-folder>
./update.sh
```

### Yang Otomatis Dikerjakan Saat `.env` Belum Ada
- Meminta **3 hal saja**: `APP_PORT` (dicek otomatis bentrok/tidaknya), `APP_URL` (tekan **Enter** untuk mode otomatis multi-domain/multi-port tanpa perlu mengulang port, atau ketik domain tetap jika ingin mengunci 1 domain), dan mode akses reverse proxy (`0.0.0.0` / `127.0.0.1`).
- Membuat **`APP_KEY`**, **`POSTGRES_PASSWORD`**, **`REDIS_PASSWORD`**, dan **`.env`** (`chmod 600`) otomatis.
- Membuat folder data `./data/*` beserta hak aksesnya otomatis.
- Menarik image GHCR (Jalur A) **atau** membangun image lokal (Jalur B), menjalankan 5 container, `spmb migrate --force`, `spmb db:seed rbac --force` (bersih tanpa akun & data contoh), lalu mengecek kesehatan `/up`.
- Buka alamat aplikasi di browser untuk langsung membuat **akun Super Admin pertama** (`/setup`), atau jalankan `docker compose exec app spmb admin:setup` di terminal.

*(Bisa berpindah mode kapan saja lewat `--mode image` atau `--mode source`, atau `SPMB_DEPLOY_MODE=image|source` di `.env`.)*

---

## 3. Atur `.env` Manual (Opsional — Kendali Penuh)

Lewati Bagian 3–6 jika Anda sudah memakai setup otomatis pada Bagian 2.

### 3.1 Buat kunci & password acak kuat
```bash
echo "APP_KEY=base64:$(openssl rand -base64 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "REDIS_PASSWORD=$(openssl rand -hex 24)"
id -u && id -g
```

### 3.2 Cek port pilihan Anda kosong
```bash
# Ganti <PORT_KOSONG> dengan angka port pilihan Anda (1024–65535)
ss -tlnp | grep ':<PORT_KOSONG> ' || echo "Port bebas digunakan"
```

### 3.3 Salin template & sunting `.env`
```bash
cp docker/.env.example .env   # atau unduh dari GitHub bila tidak memakai git clone
nano .env
```

Isi minimal variabel berikut sesuai kondisi server Anda:

```dotenv
SPMB_IMAGE=ghcr.io/idath7/pmb-app
# Gunakan `latest` untuk rilis terbaru, atau kunci versi spesifik mis. 1.28.0
SPMB_IMAGE_TAG=latest
SPMB_PULL_POLICY=missing
CONTAINER_PREFIX=spmb
DOCKER_RESTART_POLICY=unless-stopped
TZ=Asia/Jakarta

APP_NAME="Portal SPMB Sekolah Anda"
APP_ENV=production
APP_KEY=base64:<TEMPEL_APP_KEY_DI_SINI>
APP_DEBUG=false
# Default fleksibel multi-domain (SEO, QR Code & cookie HTTPS otomatis ikut domain aktif).
# Isi domain tetap (mis. https://spmb.sekolah.sch.id) hanya jika ingin mengunci 1 domain.
APP_URL=http://localhost

# 127.0.0.1 jika Nginx/Caddy di host yang sama; 0.0.0.0 jika NPM di container terpisah
APP_BIND_HOST=0.0.0.0
APP_PORT=<PORT_KOSONG>
CONTAINER_PORT=8080
TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1

# Samakan dengan hasil `id -u` dan `id -g` server Anda
SPMB_UID=1000
SPMB_GID=1000

# Default relatif di ./data/* sebelah docker-compose.yml (bebas dipindah ke path mana saja)
SPMB_STORAGE_DIR=./data/storage
SPMB_PG_DATA_DIR=./data/postgres
SPMB_REDIS_DATA_DIR=./data/redis
SPMB_BACKUPS_DIR=./data/backups

# PostgreSQL 19 (hanya diterapkan saat folder data masih kosong / initdb pertama)
POSTGRES_DB=spmb
POSTGRES_USER=spmb
POSTGRES_PASSWORD=<TEMPEL_POSTGRES_PASSWORD>
POSTGRES_MAX_CONNECTIONS=100
POSTGRES_SHARED_BUFFERS=256MB
POSTGRES_EFFECTIVE_CACHE_SIZE=768MB
# Rumus aman pool: (DB_MAX_CONNECTIONS x 3 container) < POSTGRES_MAX_CONNECTIONS
DB_MAX_CONNECTIONS=20

# Redis 8 — biarkan REDIS_URL kosong; docker-compose.yml otomatis menyertakan REDIS_PASSWORD!
REDIS_PASSWORD=<TEMPEL_REDIS_PASSWORD>
REDIS_URL=
```

> **Catatan penting:**
> - **Jangan ganti `APP_KEY`** setelah sistem berjalan (dipakai untuk enkripsi token QR & kunci API OpenWA). Untuk rotasi kunci, isi kunci lama di `APP_PREVIOUS_KEYS`.
> - Bila `REDIS_PASSWORD` diisi dan `REDIS_URL` dikosongkan, `docker-compose.yml` otomatis memakai Redis berpassword. Container hanya berhenti jika `REDIS_URL=redis://redis:6379` ditulis manual tanpa password.

---

## 4. Folder Data & Hak Akses (Jika Setup Manual)

```bash
set -a && source .env && set +a
mkdir -p "${SPMB_STORAGE_DIR:-./data/storage}" "${SPMB_BACKUPS_DIR:-./data/backups}" "${SPMB_PG_DATA_DIR:-./data/postgres}" "${SPMB_REDIS_DATA_DIR:-./data/redis}"
chown -R "${SPMB_UID:-1000}:${SPMB_GID:-1000}" "${SPMB_STORAGE_DIR:-./data/storage}" "${SPMB_BACKUPS_DIR:-./data/backups}"
```

> **Catatan:** Jangan ubah pemilik folder `postgres` dan `redis` ke `SPMB_UID`; keduanya mengelola user internal sendiri.

---

## 5. Validasi & Jalankan Stack Secara Manual

```bash
# Validasi konfigurasi docker-compose.yml & .env
docker compose config > /dev/null && echo "Konfigurasi valid!"

# Jalur A — Tanpa git clone (tarik image jadi dari GHCR)
docker compose pull
docker compose up -d

# Jalur B — Dengan git clone (build langsung dari source lokal)
docker compose -f docker-compose.yml -f docker/docker-compose.build.yml up -d --build

# Cek status container & uji kesehatan aplikasi
docker compose ps
curl -i "http://127.0.0.1:<PORT_KOSONG>/up"
```

---

## 6. Migrasi Database, Data Sistem & Buat Akun Super Admin Pertama

```bash
docker compose exec app spmb migrate --force
docker compose exec app spmb db:seed rbac --force
```

Pada lingkungan produksi (`APP_ENV=production`), database disiapkan **100% bersih tanpa akun contoh dan tanpa data dummy** (tidak ada tahun ajaran, gelombang, jurusan, jalur, maupun konten contoh).

### Buat Akun Super Admin Pertama (Pilih Salah Satu Cara)
1. **Lewat Browser (Direkomendasikan):** buka langsung alamat aplikasi Anda (mis. `https://spmb.sekolah.sch.id` atau `http://<IP_SERVER>:<APP_PORT>`). Aplikasi otomatis mengarahkan ke halaman **Pengaturan Awal Super Admin (`/setup`)** untuk mengisi identitas sekolah/lembaga serta akun Super Admin utama.
2. **Lewat Terminal (Alternatif CLI):**
   ```bash
   docker compose exec app spmb admin:setup
   ```

Segera setelah akun Super Admin pertama dibuat, halaman `/setup` **otomatis terkunci secara permanen** dan Anda langsung masuk ke Panel Administrasi (`/admin`) dalam keadaan bersih untuk menyusun Tahun Ajaran, Gelombang, Jurusan, Jalur, dan Portal sesuai kebutuhan lembaga.

---

## 7. Reverse Proxy HTTPS & Notifikasi Real-Time (NPM / Nginx / Caddy)

### A. Nginx Proxy Manager (NPM)
1. **Tab Details:** Scheme `http`, Forward Hostname/IP ke IP host server (atau `host.docker.internal`), Forward Port ke `<PORT_KOSONG>` sesuai `.env`, aktifkan **Block Common Exploits**.
2. **Tab SSL:** Let's Encrypt, **Force SSL**, **HTTP/2 Support**, **HSTS Enabled**.
3. **Tab Advanced → Custom Nginx Configuration** *(agar notifikasi real-time tidak tertahan buffer)*:

```nginx
location ~ ^/(admin|portal)/notifications/stream$ {
    proxy_pass http://<IP_HOST_SERVER>:<PORT_KOSONG>;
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

### B. Nginx Native, Caddy & Akses API Ekosistem Mandiri
Lihat [`docker/REVERSE_PROXY_SSE.md`](../docker/REVERSE_PROXY_SSE.md). Pastikan reverse proxy **tidak menghapus** header `Content-Security-Policy` atau `X-Frame-Options`, dan subnet Docker proxy tercatat di `TRUSTED_PROXIES`.

---

## 8. Koneksi OpenWA (Host / LAN / Publik)

Container `app`, `queue`, dan `scheduler` sudah mendukung `host.docker.internal`:
- OpenWA di host Linux sama → `http://host.docker.internal:<PORT_OPENWA>`
- OpenWA di jaringan LAN → `http://<IP_LAN>:<PORT_OPENWA>`
- OpenWA publik HTTPS → `https://<DOMAIN_OPENWA>`

Atur langsung di **Panel Admin → Pengaturan** lalu klik **Uji Koneksi**. (`OPENWA_BASE_URL` dan `OPENWA_API_KEY` di `.env` hanya cadangan bila kolom di database kosong.)

---

## 9. Operasional Harian: Update, Ubah `.env`, Backup & Rollback

### 9.1 Perintah `./update.sh`
Jalankan dari folder tempat `docker-compose.yml` dan `update.sh` berada:

| Perintah | Fungsi |
| --- | --- |
| `./update.sh` | Buka menu interaktif (atau Setup Wizard otomatis bila `.env` belum ada) |
| `./update.sh --mode image\|source` | Paksa mode tertentu (default `auto`, mengikuti isi folder atau `SPMB_DEPLOY_MODE` di `.env`) |
| `./update.sh --init` | Setup awal otomatis (`.env`, kunci acak, folder data, pull/build, migrasi & data awal) |
| `./update.sh --smart` | **Jalur A:** tarik image baru + backup DB + `up -d` + migrasi + `docker image prune -f`. **Jalur B:** `git fetch`, lewati rebuild jika hanya docs/skrip berubah, backup DB jika ada migrasi baru, build, migrasi & `docker image prune -f` |
| `./update.sh --pull-only` | **Jalur A:** unduh image terbaru. **Jalur B:** cek commit baru tanpa menyentuh container |
| `./update.sh --apply-env` | Validasi & terapkan perubahan `.env` (`docker compose up -d`) |
| `./update.sh --pin-tag 1.28.0` | Kunci ke versi image GHCR tertentu (khusus mode `image`) |
| `./update.sh --backup` | Backup database `.sql.gz` ke `SPMB_BACKUPS_DIR` |
| `./update.sh --rollback` | Kembalikan ke image sebelumnya dengan aman |
| `./update.sh --status` | Lihat mode aktif, versi, image/commit, dan status seluruh container |
| `./update.sh --self-update` | Perbarui file `update.sh` sendiri langsung ke versi terbaru (menu `[10]`) |
| `./update.sh --prune` | Bersihkan layer yatim (`docker image prune -f`) atau semua image tak terpakai + cache build (menu `[11]`) |

### 9.2 Mengubah Isi `.env`
**Jangan** memakai `docker compose restart` (tidak membaca ulang `.env`). Gunakan `./update.sh --apply-env` atau `docker compose up -d`.

---

## 10. Masalah Umum & Solusi Cepat

| Gejala | Penyebab & Solusi |
| --- | --- |
| `docker compose pull` gagal **`denied` / `unauthorized`** | Package GHCR masih privat → ubah ke Public di GitHub, login via `docker login ghcr.io` (PAT `read:packages`), atau gunakan Jalur B (`git clone` / `--mode source`). |
| Container berhenti dengan error **`REDIS_PASSWORD`** | `REDIS_URL` ditulis manual tanpa sandi → kosongkan `REDIS_URL=` di `.env` atau sertakan sandi (`redis://:<password>@redis:6379`), lalu `./update.sh --apply-env`. |
| `Permission denied` saat unggah berkas / backup | Samakan pemilik folder: `sudo chown -R "${SPMB_UID:-1000}:${SPMB_GID:-1000}" "${SPMB_STORAGE_DIR:-./data/storage}" "${SPMB_BACKUPS_DIR:-./data/backups}"`. |
| Ubah `POSTGRES_PASSWORD` lalu gagal konek DB | Hanya berlaku saat `initdb` pertama → ubah lewat SQL `ALTER ROLE`, samakan di `.env`, lalu `./update.sh --apply-env`. |
| Melihat log real-time | `docker compose logs -f --tail=100 app queue scheduler` |

---

## 11. Uninstall / Hapus Aplikasi dari Docker

Masuk ke **folder instalasi aplikasi yang ingin dihapus** (bila ada lebih dari satu instansi, pastikan Anda berada di folder yang benar).

### 11.1 Hapus container & jaringan saja *(data & `.env` tetap aman)*
```bash
docker compose down
```

### 11.2 *(Opsional)* Buat backup sebelum hapus permanen
```bash
./update.sh --backup
```
*(Salin arsip `.sql.gz` dari `./data/backups/` ke luar folder instalasi bila masih diperlukan.)*

### 11.3 Hapus total beserta seluruh data & file aplikasi *(PERMANEN)*
> **Peringatan:** perintah berikut menghapus permanen database pendaftar, unggahan berkas, cache Redis, backup lokal, dan `.env` pada folder tersebut.

```bash
# 1. Hentikan & hapus 5 container beserta jaringan internalnya
docker compose down --remove-orphans

# 2. Hapus folder data (bila SPMB_*_DIR dipindahkan ke path lain di .env, hapus path itu juga)
sudo rm -rf ./data

# 3. Keluar satu tingkat, lalu hapus folder instalasinya
cd ..
rm -rf "<nama-folder-spmb>"
```

### 11.4 *(Opsional)* Hapus image & bersihkan ruang disk Docker (`docker image prune`)
Jalankan hanya bila **tidak ada instansi SPMB lain** di server yang memakai image tersebut:
```bash
docker image rm ghcr.io/idath7/pmb-app:latest
# Opsional bila tidak dipakai aplikasi lain di server:
docker image rm postgres:19-alpine redis:8-alpine

# Bersihkan sisa layer yatim (<none>) secara aman (tidak menyentuh image aktif aplikasi lain)
docker image prune -f

# Opsional: bersihkan cache build Docker bila sebelumnya memakai mode git clone (source build)
docker builder prune -f
```
*(Jika suatu image masih dipakai container lain, Docker otomatis menolaknya sehingga aplikasi lain tetap aman. Untuk membersihkan seluruh image yang tidak dipakai container mana pun sekaligus, gunakan `docker image prune -a`.)*

### 11.5 Pastikan sudah bersih
```bash
docker ps -a
```
Pastikan container dengan prefix instansi tersebut (misalnya `spmb-app`, `spmb-queue`, `spmb-scheduler`, `spmb-postgres-19`, `spmb-redis`) sudah tidak tampil.
