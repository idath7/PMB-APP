# Panduan Reverse Proxy SSE Notifikasi Real-Time (Docker Production)

Portal SPMB menggunakan **Server-Sent Events (`EventStream`)** pada port aplikasi yang ditentukan pengelola server (**`APP_PORT`** di `docker/.env` — tidak ada port host default tetap), didukung **Redis Pub/Sub** lintas container (`spmb-queue` → `spmb-app` & multi-replika) serta *fallback* otomatis ke polling JSON bila jaringan/proxy membatasi koneksi panjang.

> **Penyesuaian Port per Server:** `docker-compose.yml` sengaja **mewajibkan `APP_PORT`** tanpa menetapkan port host tertentu agar tidak menimpa port aplikasi lain:
> - `APP_PORT=` *(wajib diisi di `docker/.env` atau CLI sesuai port kosong di server Anda)*
> - `APP_BIND_HOST=127.0.0.1` *(disarankan bila memakai Nginx/Caddy di host agar port tidak terbuka langsung ke publik)*
> - `CONTAINER_PORT=8080` *(opsional, khusus port internal di dalam ruang jaringan terisolasi container)*
>
> Contoh deploy: `docker compose -f docker/docker-compose.yml up -d --build` (setelah mengisi `docker/.env`), atau override cepat `APP_PORT=<PORT_BEBAS> docker compose -f docker/docker-compose.yml up -d --build`.

## Nginx

Ganti `<APP_PORT>` dengan nilai `APP_PORT` yang Anda tetapkan di server:

```nginx
location ~ ^/(admin|portal)/notifications/stream$ {
    proxy_pass http://127.0.0.1:<APP_PORT>;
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

## Nginx Proxy Manager (NPM)

1. **Tab Details:**
   - **Scheme:** `http`
   - **Forward Hostname / IP:** IP host server atau `host.docker.internal` (sesuai jaringan container NPM Anda)
   - **Forward Port:** `<APP_PORT>` (sesuai nilai `APP_PORT` di `docker/.env`)
   - Aktifkan **Block Common Exploits**.
2. **Tab SSL:** aktifkan **Force SSL**, **HTTP/2 Support**, dan **HSTS Enabled** (bila domain produksi sudah HTTPS permanen).
3. **Tab Advanced → Custom Nginx Configuration** *(dukungan SSE real-time tanpa buffering)*:

```nginx
location ~ ^/(admin|portal)/notifications/stream$ {
    proxy_pass http://<HOST_ATAU_IP>:<APP_PORT>;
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

- **Jangan** menambahkan `proxy_hide_header Content-Security-Policy;` atau `proxy_hide_header X-Frame-Options;` agar proteksi anti-embedding (`X-Frame-Options: DENY`, `frame-ancestors 'none'`, `object-src 'none'`) tetap utuh.
- **Jangan** menumpuk `add_header X-Frame-Options ...` duplikat jika upstream aplikasi sudah mengirimnya.
- Pastikan subnet Docker NPM termasuk di `TRUSTED_PROXIES` pada `docker/.env` agar `API_ALLOWED_CIDRS` dan `audit_logs` membaca IP klien asli (bukan IP container proxy).

## Integrasi API Ekosistem Mandiri (Hybrid Whitelist Tanpa `<iframe>`)

Portal SPMB tetap mengunci anti-iframe (`frame-ancestors 'none'`, `X-Frame-Options: DENY`). Untuk integrasi dengan ekosistem mandiri berbasis API, gunakan kombinasi variabel berikut di `docker/.env`:

- **`API_CORS_ALLOWED_ORIGINS=`** *(default kosong = tolak semua origin lintas domain).* Isi domain persis dipisahkan koma (tanpa wildcard `*` atau path), mis. `https://portal.sekolah.sch.id`.
- **`API_ALLOWED_CIDRS=`** *(default kosong = tidak membatasi IP; fails closed bila salah ketik).* Isi IP/CIDR pemanggil untuk mengunci akses jaringan (IPv4/IPv6 & IPv4-mapped IPv6), mis. `127.0.0.1/32,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16` atau IP publik server ekosistem `203.0.113.10/32`.
- *Catatan keamanan:* untuk request server-to-server, CORS tidak dievaluasi browser — gunakan **`API_ALLOWED_CIDRS`** + token autentikasi (Bearer API Key / mTLS / VPN) saat endpoint integrasi data ditambahkan. Bila berada di host Docker yang sama, arahkan komunikasi server-to-server langsung lewat jaringan internal Docker tanpa melewati internet.

## Caddy

Caddy otomatis mendukung SSE; cukup pastikan tidak ada kompresi/buffer tambahan pada path stream:

```caddyfile
spmb.sekolah.sch.id {
    @sse path /admin/notifications/stream /portal/notifications/stream
    reverse_proxy @sse 127.0.0.1:<APP_PORT> {
        flush_interval -1
    }

    reverse_proxy 127.0.0.1:<APP_PORT>
}
```

## Mapping Folder Data Host (Bind Mount) & Kendali Penuh `docker/.env`

Seluruh konfigurasi Docker (port, mapping folder host, UID/GID, tuning PostgreSQL 19, tuning Redis 7, dan env aplikasi) dikendalikan penuh dari file **`docker/.env`** (disalin dari **`docker/.env.example`**):

- `SPMB_STORAGE_DIR` → `/app/storage` (`app`, `queue`, `scheduler`)
- `SPMB_PG_DATA_DIR` → `/var/lib/postgresql` (`postgres` — standar resmi Docker PG 18/19+; cluster otomatis disimpan di `<SPMB_PG_DATA_DIR>/19/docker`, siap `pg_upgrade --link` ke PG 20+)
- `SPMB_REDIS_DATA_DIR` → `/data` (`redis`)
- `SPMB_BACKUPS_DIR` → `/backups` (`postgres`) **dan** `/app/storage/app/private/backups` (`app`, `queue`, `scheduler`) sehingga arsip dari `./update.sh` dan Panel Admin `/admin/backups` berbagi satu folder host terpusat

Langkah deploy pertama kali di Linux:

```bash
cp docker/.env.example docker/.env
# Isi APP_KEY, APP_PORT, POSTGRES_PASSWORD, dan SPMB_*_DIR (disarankan path absolut)
nano docker/.env

set -a && source docker/.env && set +a
mkdir -p "$SPMB_STORAGE_DIR" "$SPMB_PG_DATA_DIR" "$SPMB_REDIS_DATA_DIR" "$SPMB_BACKUPS_DIR"
chown -R "${SPMB_UID:-1000}:${SPMB_GID:-1000}" "$SPMB_STORAGE_DIR" "$SPMB_BACKUPS_DIR"

docker compose -f docker/docker-compose.yml up -d --build
docker compose -f docker/docker-compose.yml exec app spmb migrate --force
```

Optimasi manual PostgreSQL (`POSTGRES_*` + pool aplikasi `DB_MAX_CONNECTIONS`), server HTTP (`SERVER_*`), queue worker (`QUEUE_WORK_CONCURRENCY`, `QUEUE_WORK_SLEEP`), dan Redis (`REDIS_PASSWORD`, `REDIS_APPENDONLY`, `REDIS_SAVE`, `REDIS_MAXMEMORY`, `REDIS_MAXMEMORY_POLICY`) langsung aktif dari `docker/.env` tanpa flag `--env-file`.

> **Hindari jebakan umum saat mengubah `docker/.env`:**
> - **Jangan** pakai `docker compose restart` untuk memuat perubahan `.env` — gunakan `docker compose -f docker/docker-compose.yml up -d` (dan tambahkan `--build` jika mengubah `SPMB_UID`/`SPMB_GID`).
> - Mengaktifkan `REDIS_PASSWORD` tanpa mengisi `REDIS_URL=redis://:<password>@redis:6379` akan langsung dihentikan (*fail-fast*) saat container start agar tidak diam-diam turun ke polling.
> - Mengubah `POSTGRES_DB`/`POSTGRES_USER`/`POSTGRES_PASSWORD` setelah `initdb` pertama **diabaikan** oleh image PostgreSQL; ubah lewat SQL `ALTER ROLE`.
> - `OPENWA_BASE_URL` & `OPENWA_API_KEY` hanya fallback bila kolom di panel Admin → Pengaturan masih kosong.

## Catatan Operasional

- **Redis & PostgreSQL terisolasi penuh (tanpa port host):** keduanya hanya berada di jaringan internal `data` (`internal: true`) tanpa mapping `ports:` ke host — anti konflik port `5432`/`6379` dan tidak terjangkau dari luar Docker. Hanya container `app` yang membuka `APP_PORT`. Untuk backup/akses SQL langsung, gunakan `docker compose -f docker/docker-compose.yml exec postgres psql -U spmb -d spmb` atau `pg_dump` ke `/backups`.
- **Scheduler otomatis** (`spmb-scheduler`) menjalankan `spmb schedule:work` sehingga notifikasi yang sudah dibaca dan melewati `NOTIFICATION_RETENTION_DAYS` (default `90` hari) dibersihkan setiap pukul `02:30`.
- **Anti-Embedding / Anti-Clickjacking:** aplikasi secara bawaan mengirim `X-Frame-Options: DENY`, `Content-Security-Policy` dengan `frame-ancestors 'none'; object-src 'none'`, `Cross-Origin-Opener-Policy: same-origin`, dan `Cross-Origin-Resource-Policy: same-origin` (kecuali `/branding/og-image` agar pratinjau share tetap tampil). Pastikan reverse proxy (Nginx/Caddy/Cloudflare) **tidak menghapus atau menimpa** header tersebut agar portal tidak dapat ditanam di `<iframe>` situs eksternal (termasuk `script.google.com` maupun domain pihak ketiga).
- **Mode Alternatif**: Jika reverse proxy atau firewall membatasi koneksi SSE, atur `NOTIFICATION_REALTIME_DRIVER=poll` di `docker/.env` (client juga otomatis berpindah ke polling ringan bila `EventSource` terputus berulang).
