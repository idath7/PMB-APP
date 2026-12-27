# Panduan Lengkap Deploy Produksi Linux Docker — Portal Web SPMB (`PMB-APP`)

Panduan end-to-end untuk menjalankan **Portal Web SPMB** di server **Linux Docker Production** dengan arsitektur:
- **100% Aset Offline** (tanpa CDN eksternal — font, ikon, grafik, dan bundle frontend dibundel ke dalam image).
- **Base Image Up-to-Date & Active LTS** (`node:26-trixie-slim`, `rust:1-slim-trixie`, `debian:trixie-slim` + `libssl3t64`, `postgres:19-alpine`, `redis:8-alpine`).
- **Kendali Penuh `docker/.env`** (terpisah dari `.env` lokal).
- **Isolasi Port Anti-Konflik** (`postgres` & `redis` terkunci di jaringan internal `data: internal: true` tanpa port host; hanya container `app` yang membuka 1 port bebas `APP_PORT`).

---

## Daftar Isi

1. [Prasyarat Server & Arsitektur Stack](#1-prasyarat-server--arsitektur-stack)
2. [Clone Repositori di Server Linux](#2-clone-repositori-di-server-linux)
3. [Konfigurasi `docker/.env` (Kendali Penuh Produksi)](#3-konfigurasi-dockerenv-kendali-penuh-produksi)
4. [Siapkan Folder Bind Mount Host & Hak Akses](#4-siapkan-folder-bind-mount-host--hak-akses)
5. [Validasi, Build & Jalankan Stack](#5-validasi-build--jalankan-stack)
6. [Migrasi Database, Data Awal & Pengamanan Akun](#6-migrasi-database-data-awal--pengamanan-akun)
7. [Reverse Proxy HTTPS & SSE Real-Time (NPM / Nginx / Caddy)](#7-reverse-proxy-https--sse-real-time-npm--nginx--caddy)
8. [Integrasi OpenWA Hybrid (Host / LAN / Publik)](#8-integrasi-openwa-hybrid-host--lan--publik)
9. [Operasional Harian: Update, Ubah `.env`, Backup & Restore](#9-operasional-harian-update-ubah-env-backup--restore)
10. [Troubleshooting Cepat](#10-troubleshooting-cepat)

---

## 1. Prasyarat Server & Arsitektur Stack

### Prasyarat Server Linux
- **OS:** Ubuntu 24.04 LTS, Debian 12/13, atau distro Linux 64-bit modern.
- **Perangkat lunak:** `git`, `openssl`, **Docker Engine**, dan **Docker Compose v2** (`docker compose version`).
- **Spesifikasi minimum disarankan:**
  - **2 vCPU**, **RAM 2–4 GB**, ruang disk kosong minimal **10 GB** (untuk layer build, berkas pendaftar, dan arsip backup).
  - Jika RAM VPS **≤ 2 GB**, sangat disarankan menambah **swap 4 GB** terlebih dulu agar tahap kompilasi `cargo build --release` pertama kali tidak kehabisan memori (`exit code 137`):
    ```bash
    sudo fallocate -l 4G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile
    sudo swapon /swapfile
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
    ```

### 5 Container dalam Stack (`docker/docker-compose.yml`)

| Service | Image / Build | Port Host | Jaringan | Peran |
| --- | --- | --- | --- | --- |
| `app` | `docker/Dockerfile` (`debian:trixie-slim`) | `${APP_BIND_HOST}:${APP_PORT}` | `default`, `data` | Server web HTTP + Inertia + SSE (`/up` healthcheck) |
| `queue` | `docker/Dockerfile` (`debian:trixie-slim`) | Tidak ada | `default`, `data` | Worker antrean pengiriman OpenWA & notifikasi asinkron |
| `scheduler` | `docker/Dockerfile` (`debian:trixie-slim`) | Tidak ada | `default`, `data` | Penjadwalan otomatis (prune notifikasi `02:30` & backup harian) |
| `postgres` | `postgres:19-alpine` | **Tidak ada** | `data` (`internal: true`) | Database PostgreSQL 19 (mount resmi `/var/lib/postgresql`) |
| `redis` | `redis:8-alpine` | **Tidak ada** | `data` (`internal: true`) | Pub/Sub lonceng notifikasi real-time lintas container |

---

## 2. Clone Repositori di Server Linux

```bash
sudo mkdir -p /opt/spmb
sudo chown "$USER:$USER" /opt/spmb
git clone https://github.com/idath7/PMB-APP.git /opt/spmb
cd /opt/spmb
chmod +x update.sh
```

---

## 3. Konfigurasi `docker/.env` (Kendali Penuh Produksi)

Seluruh konfigurasi produksi disimpan di **`docker/.env`** (terpisah dari `.env` root dan otomatis diabaikan oleh `.gitignore` serta `.dockerignore`).

### 3.1 Salin template & hasilkan kredensial acak kuat
```bash
cp docker/.env.example docker/.env

# 1. Buat APP_KEY berformat resmi Laravel Rust (base64 + 32 byte acak)
echo "APP_KEY=base64:$(openssl rand -base64 32)"

# 2. Buat password PostgreSQL alfanumerik aman (hindari karakter @ : / ? # %)
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"

# 3. (Opsional, disarankan) Buat password Redis
echo "REDIS_PASSWORD=$(openssl rand -hex 24)"

# 4. Cek UID & GID user Linux saat ini
id -u && id -g
```

### 3.2 Pastikan port aplikasi bebas bentrok
```bash
# Ganti 18080 dengan port bebas pilihan Anda
ss -tlnp | grep ':18080 ' || echo "Port bebas digunakan"
```

### 3.3 Sunting `docker/.env`
```bash
nano docker/.env
```

Minimal wajib mengisi variabel berikut (sesuaikan domain, port, dan path server Anda):

```dotenv
CONTAINER_PREFIX=spmb
DOCKER_RESTART_POLICY=unless-stopped
TZ=Asia/Jakarta

APP_NAME="Portal SPMB Sekolah Anda"
APP_ENV=production
APP_KEY=base64:<TEMPEL_APP_KEY_DI_SINI>
APP_DEBUG=false
APP_URL=https://spmb.sekolah.sch.id

# Gunakan 127.0.0.1 jika Reverse Proxy (Nginx/Caddy) ada di host yang sama.
# Gunakan 0.0.0.0 jika Nginx Proxy Manager (NPM) berjalan di container terpisah
# (batasi port via firewall/UFW agar tidak diakses langsung dari internet).
APP_BIND_HOST=0.0.0.0
APP_PORT=18080
CONTAINER_PORT=8080
TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1

# Samakan dengan hasil `id -u` dan `id -g` (umumnya 1000)
SPMB_UID=1000
SPMB_GID=1000

# Path absolut Linux untuk seluruh data persisten (WAJIB diisi)
SPMB_STORAGE_DIR=/srv/spmb/storage
SPMB_PG_DATA_DIR=/srv/spmb/postgres
SPMB_REDIS_DATA_DIR=/srv/spmb/redis
SPMB_BACKUPS_DIR=/srv/spmb/backups

# PostgreSQL 19 (hanya diterapkan saat initdb pertama ketika folder data kosong)
POSTGRES_DB=spmb
POSTGRES_USER=spmb
POSTGRES_PASSWORD=<TEMPEL_POSTGRES_PASSWORD>
POSTGRES_MAX_CONNECTIONS=100
POSTGRES_SHARED_BUFFERS=256MB
POSTGRES_EFFECTIVE_CACHE_SIZE=768MB
# Rumus aman pool koneksi: (DB_MAX_CONNECTIONS x 3 container) < POSTGRES_MAX_CONNECTIONS
DB_MAX_CONNECTIONS=20

# Redis 8 — bila REDIS_PASSWORD diisi, REDIS_URL WAJIB menyertakan password!
REDIS_PASSWORD=<TEMPEL_REDIS_PASSWORD>
REDIS_URL=redis://:<TEMPEL_REDIS_PASSWORD>@redis:6379
# (Jika REDIS_PASSWORD dibiarkan kosong, kosongkan juga REDIS_URL=)
```

> **Peringatan Penting:**
> - **Jangan mengganti `APP_KEY`** setelah sistem berjalan di produksi karena dipakai untuk enkripsi token QR dan API key OpenWA. Bila perlu rotasi kunci, isi kunci lama di `APP_PREVIOUS_KEYS`.
> - Jika `REDIS_PASSWORD` diisi tetapi `REDIS_URL` tidak menyertakan password, container `app`/`queue`/`scheduler` akan langsung berhenti (*fail-fast*) agar notifikasi real-time tidak diam-diam gagal terhubung.

---

## 4. Siapkan Folder Bind Mount Host & Hak Akses

```bash
set -a && source docker/.env && set +a

sudo mkdir -p "$SPMB_STORAGE_DIR" "$SPMB_PG_DATA_DIR" "$SPMB_REDIS_DATA_DIR" "$SPMB_BACKUPS_DIR"
sudo chown -R "${SPMB_UID:-1000}:${SPMB_GID:-1000}" "$SPMB_STORAGE_DIR" "$SPMB_BACKUPS_DIR"
```

> **Catatan kepemilikan folder:**
> - **Jangan** mengubah kepemilikan `$SPMB_PG_DATA_DIR` dan `$SPMB_REDIS_DATA_DIR` ke `SPMB_UID` — PostgreSQL 19 dan Redis 8 mengelola UID internalnya sendiri di `/var/lib/postgresql` (cluster otomatis dibuat di `<SPMB_PG_DATA_DIR>/19/docker`, ramah `pg_upgrade --link` ke PG 20+) dan `/data`.
> - `$SPMB_BACKUPS_DIR` di-mount ke `/backups` (di `postgres`) **dan** `/app/storage/app/private/backups` (di `app`, `queue`, `scheduler`), sehingga backup dari `./update.sh` dan Panel Admin `/admin/backups` otomatis menyatu.

---

## 5. Validasi, Build & Jalankan Stack

```bash
# 1. Validasi seluruh variabel wajib & sintaks docker-compose.yml
docker compose -f docker/docker-compose.yml config > /dev/null && echo "Konfigurasi Compose valid!"

# 2. Build image & jalankan seluruh 5 container di background
# (Build pertama kali memakan waktu ±5-10 menit untuk Rust release & aset Vite offline)
docker compose -f docker/docker-compose.yml up -d --build

# 3. Cek status seluruh container hingga Up / healthy
docker compose -f docker/docker-compose.yml ps

# 4. Uji endpoint healthcheck internal
curl -i "http://127.0.0.1:${APP_PORT}/up"
```

Pastikan respons `curl` mengembalikan **`HTTP/1.1 200 OK`**.

---

## 6. Migrasi Database, Data Awal & Pengamanan Akun

```bash
# 1. Jalankan seluruh migrasi PostgreSQL 19
docker compose -f docker/docker-compose.yml exec app spmb migrate --force

# 2. Isi role, permission RBAC, pengaturan awal, template WA & akun panitia awal (aman diulang)
docker compose -f docker/docker-compose.yml exec app spmb db:seed --force
```

### Akun Awal Seeder — WAJIB SEGERA DIAMANKAN
Seeder bawaan (`database/seeders/mod.rs`) membuat 3 akun awal dengan sandi **`password`**:
- `superadmin@spmb.local` — Super Admin
- `admin@spmb.local` — Admin SPMB
- `verifikator@spmb.local` — Verifikator Berkas

**Langkah wajib segera setelah online:**
1. Buka `https://spmb.sekolah.sch.id/panitia/auth` dan login sebagai `superadmin@spmb.local`.
2. **Ganti kata sandi** melalui menu **Profil** (pojok kanan atas).
3. Buka **Akun Panitia** untuk mengubah atau menonaktifkan akun contoh (`admin@spmb.local`, `verifikator@spmb.local`) dan membuat akun panitia resmi sekolah.
4. Lengkapi identitas sekolah, logo, tema, serta pengaturan **OpenWA** di menu **Pengaturan**.

---

## 7. Reverse Proxy HTTPS & SSE Real-Time (NPM / Nginx / Caddy)

### A. Nginx Proxy Manager (NPM)
1. **Tab Details:**
   - **Domain Names:** `spmb.sekolah.sch.id`
   - **Scheme:** `http`
   - **Forward Hostname / IP:** IP host server atau `host.docker.internal` (sesuai jaringan Docker NPM Anda)
   - **Forward Port:** `<APP_PORT>` (sesuai `docker/.env`, mis. `18080`)
   - Aktifkan **Block Common Exploits**.
2. **Tab SSL:** pilih Let's Encrypt, aktifkan **Force SSL**, **HTTP/2 Support**, dan **HSTS Enabled**.
3. **Tab Advanced → Custom Nginx Configuration** *(wajib agar lonceng notifikasi SSE real-time tidak dibuffer)*:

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

### B. Nginx Native & Caddy + Hybrid API Whitelist
Konfigurasi lengkap untuk **Nginx native**, **Caddy**, serta penguncian integrasi API ekosistem mandiri (`API_CORS_ALLOWED_ORIGINS` & `API_ALLOWED_CIDRS`) tersedia di [`docker/REVERSE_PROXY_SSE.md`](../docker/REVERSE_PROXY_SSE.md).

> **Aturan Keamanan Reverse Proxy:**
> - **Jangan** menambahkan `proxy_hide_header Content-Security-Policy;` atau `proxy_hide_header X-Frame-Options;` agar proteksi anti-embedding (`X-Frame-Options: DENY`, `frame-ancestors 'none'`, `object-src 'none'`) tetap bekerja.
> - Pastikan subnet Docker reverse proxy tercatat di `TRUSTED_PROXIES` pada `docker/.env` agar IP klien asli terbaca di `audit_logs` dan `API_ALLOWED_CIDRS`.

---

## 8. Integrasi OpenWA Hybrid (Host / LAN / Publik)

Container `app`, `queue`, dan `scheduler` sudah dibekali `extra_hosts: host.docker.internal:host-gateway`:
- **OpenWA di host Linux yang sama:** atur URL di **Panel Admin → Pengaturan** ke `http://host.docker.internal:<PORT_OPENWA>`.
- **OpenWA di mesin LAN lain:** atur ke `http://192.168.x.x:<PORT_OPENWA>`.
- **OpenWA di domain publik HTTPS:** atur ke `https://wa.domain-anda.sch.id`.
- Klik tombol **Uji Koneksi** di halaman **Pengaturan** untuk memverifikasi konektivitas dari container.

> *Catatan:* Variabel `OPENWA_BASE_URL` dan `OPENWA_API_KEY` di `docker/.env` hanya berfungsi sebagai **fallback** bila kolom di database (Panel Admin → Pengaturan) masih kosong.

---

## 9. Operasional Harian: Update, Ubah `.env`, Backup & Restore

### 9.1 Update Aplikasi via Terminal Updater Interaktif (`./update.sh`)
```bash
cd /opt/spmb
./update.sh
```
Atau jalankan langsung via flag CLI:
- `./update.sh --smart` — **Smart Update**: `git pull --ff-only`, otomatis buat backup PostgreSQL `.sql.gz` (rotasi 10 berkas terbaru) bila ada migrasi baru, klasifikasi perubahan cerdas (`DOCS_ONLY` tanpa restart / `COMPOSE_ONLY` `up -d` / `REBUILD_APP` `up -d --build`), jalankan `spmb migrate --force`, lalu tunggu `/up` sehat.
- `./update.sh --pull-only` — hanya menarik kode terbaru dari Git.
- `./update.sh --apply-env` — menerapkan perubahan `docker/.env` (`up -d`).
- `./update.sh --rebuild` — build ulang paksa + migrasi (tambahkan `--rebuild-no-cache` bila ingin build bersih tanpa cache).
- `./update.sh --backup` — buat backup manual `pg_dump` (`.sql.gz`) ke `$SPMB_BACKUPS_DIR`.
- `./update.sh --rollback` — rollback aman ke commit terakhir yang sehat (dengan konfirmasi ketik `ROLLBACK`).
- `./update.sh --status` — tampilkan branch/commit Git, versi aplikasi, dan status semua container.

### 9.2 Mengubah Konfigurasi `docker/.env`
- **Jangan** memakai `docker compose restart` karena tidak membaca ulang perubahan `.env`.
- Jalankan `./update.sh --apply-env` atau:
  ```bash
  docker compose -f docker/docker-compose.yml up -d
  ```
- Khusus bila mengubah `SPMB_UID` atau `SPMB_GID`, wajib sertakan `--build`:
  ```bash
  docker compose -f docker/docker-compose.yml up -d --build
  ```

### 9.3 Backup & Pemulihan Database
- **Panel Admin (Direkomendasikan):** buka **Sistem → Backup Database (`/admin/backups`)** untuk membuat backup manual, mengatur jadwal backup otomatis harian + retensi (dieksekusi container `scheduler`), mengunduh `.sql.gz`, atau melakukan **Restore Web khusus Super Admin** (otomatis membuat backup darurat `spmb-prerestore-*.sql.gz` + transaksi atomik).
- **CLI di Server:**
  ```bash
  # Backup via aplikasi (Native Rust SQL Dump .sql.gz)
  docker compose -f docker/docker-compose.yml exec app spmb db:backup

  # Backup via pg_dump container postgres
  ./update.sh --backup

  # Akses psql langsung tanpa membuka port host 5432
  docker compose -f docker/docker-compose.yml exec postgres psql -U spmb -d spmb
  ```

---

## 10. Troubleshooting Cepat

| Gejala | Penyebab & Solusi |
| --- | --- |
| Build Rust gagal dengan **`exit code 137`** | RAM server habis saat kompilasi release → tambahkan swap 4 GB (lihat [Bagian 1](#1-prasyarat-server--arsitektur-stack)) lalu jalankan ulang `up -d --build`. |
| Container `app`/`queue`/`scheduler` keluar dengan error **`REDIS_PASSWORD`** | `REDIS_PASSWORD` diisi di `docker/.env`, tetapi `REDIS_URL` belum menyertakan sandi → set `REDIS_URL=redis://:<password>@redis:6379` lalu jalankan `docker compose -f docker/docker-compose.yml up -d`. |
| Error `Permission denied` saat unggah berkas atau membuat backup | Pemilik folder `$SPMB_STORAGE_DIR` / `$SPMB_BACKUPS_DIR` berbeda dengan `SPMB_UID:SPMB_GID` → jalankan `sudo chown -R "${SPMB_UID}:${SPMB_GID}" "$SPMB_STORAGE_DIR" "$SPMB_BACKUPS_DIR"`, dan `up -d --build` bila UID/GID diubah. |
| Mengubah `POSTGRES_PASSWORD` di `docker/.env` lalu gagal konek DB | Image PostgreSQL hanya menerapkan `POSTGRES_PASSWORD` saat folder data kosong (`initdb` pertama) → perbarui password di DB terlebih dulu: `docker compose -f docker/docker-compose.yml exec postgres psql -U spmb -d spmb -c "ALTER ROLE spmb WITH PASSWORD 'password_baru';"` lalu samakan di `docker/.env` dan jalankan `up -d`. |
| Lonceng notifikasi tidak tampil *live* di balik proxy | Pastikan blok `location ~ ^/(admin\|portal)/notifications/stream$` dengan `proxy_buffering off;` aktif di NPM/Nginx, atau cek log: `docker compose -f docker/docker-compose.yml logs -f --tail=100 app queue`. |
| Melihat log real-time seluruh layanan | `docker compose -f docker/docker-compose.yml logs -f --tail=100 app queue scheduler` |
