# Panduan Woodpecker CI v3 — Mesin CI/CD Mandiri Pengganti GitHub Actions

Panduan memasang **Woodpecker CI v3** sebagai pengganti GitHub Actions yang **100% gratis, ringan (~50–100 MB RAM saat idle), punya Web UI modern**, dapat dipakai untuk **banyak proyek lintas bahasa**, dan mem-build image Docker **jauh lebih cepat (1–3 menit)** karena memanfaatkan CPU penuh & cache SSD lokal di mesin Anda.

- **Aman berdampingan dengan panel server & reverse proxy Anda:** hanya memakai 1 port kosong pilihan Anda (`WOODPECKER_PORT`), tanpa menyentuh port `80`/`443`, NPM, atau manajemen container proyek lain.
- **Tidak memangkas tes atau `Dockerfile`:** menjalankan seluruh `cargo fmt`, `cargo clippy`, `cargo test` (PostgreSQL 19), `npm run types:check`, `npm run check`, `npm run build`, dan `docker/Dockerfile` yang sama persis, lalu otomatis push ke `ghcr.io/idath7/pmb-app:latest` + `<versi>` + `docker image prune -f`.
- **Anti terlewat saat push beruntun:** langkah `publish-ghcr` di [`.woodpecker.yml`](../.woodpecker.yml) selalu membandingkan `HEAD` terhadap revisi live `org.opencontainers.image.revision` yang benar-benar terbit di GHCR `:latest`.

---

## 1. Buat GitHub OAuth App (Sekali Saja — ~1 Menit)

1. Buka GitHub → **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**.
2. Isi:
   - **Application name:** `Woodpecker CI` (bebas)
   - **Homepage URL:** `https://ci.domain-anda.com` *(sesuaikan subdomain CI Anda)*
   - **Authorization callback URL:** `https://ci.domain-anda.com/authorize`
3. Klik **Register application**, lalu klik **Generate a new client secret**.
4. Catat **Client ID** dan **Client Secret**.

---

## 2. Jalankan Woodpecker CI di Folder Pilihan Anda

Masuk ke server build Anda (VPS dengan RAM ≥ 4 GB / 4+ vCPU, atau PC lokal dengan Docker), lalu buat folder khusus Woodpecker di mana saja pilihan Anda:

```bash
# Jalankan di folder Woodpecker pilihan Anda (mis. ~/woodpecker)
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/docker/woodpecker/docker-compose.yml -o docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/idath7/PMB-APP/main/docker/woodpecker/.env.example -o .env
chmod 600 .env

# Buat secret acak untuk WOODPECKER_AGENT_SECRET
openssl rand -hex 32
```

Sunting `.env` (`nano .env`) dan isi:
- `WOODPECKER_HOST=https://ci.domain-anda.com`
- `WOODPECKER_PORT=<PORT_KOSONG>` *(cek dengan `ss -tlnp | grep :<PORT>`)*
- `WOODPECKER_ADMIN=<username-github-anda>` *(mis. `idath7`)*
- `WOODPECKER_AGENT_SECRET=<hasil openssl rand -hex 32>`
- `WOODPECKER_GITHUB_CLIENT=<Client ID OAuth App>`
- `WOODPECKER_GITHUB_SECRET=<Client Secret OAuth App>`
- *(Opsional jika satu server dengan aplikasi produksi)*: atur `WOODPECKER_BACKEND_DOCKER_LIMIT_CPU_SHARES=512` dan `WOODPECKER_BACKEND_DOCKER_LIMIT_MEM=4294967296` (4 GB) agar proses build tidak mengganggu trafik produksi.

Jalankan Woodpecker:
```bash
docker compose up -d
docker compose ps
```

---

## 3. Arahkan Subdomain HTTPS di Reverse Proxy Anda

Di panel / Nginx Proxy Manager / Nginx / Caddy Anda:
- Arahkan **`https://ci.domain-anda.com`** ke **`http://<IP_HOST>:<WOODPECKER_PORT>`**.
- Aktifkan **SSL (HTTPS)** dan **WebSockets Support** *(agar log build di Web UI mengalir real-time)*.

*(Contoh snippet Nginx native bila diperlukan:)*
```nginx
location / {
    proxy_pass http://127.0.0.1:<WOODPECKER_PORT>;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_buffering off;
}
```

---

## 4. Aktifkan Proyek `PMB-APP` di Web UI Woodpecker

1. Buka `https://ci.domain-anda.com` dan klik **Login** (masuk dengan akun GitHub Anda).
2. Klik **Add repository** → aktifkan (**Enable**) **`idath7/PMB-APP`**.
3. Masuk ke menu **Settings** repository `PMB-APP` di Woodpecker:
   - **Trusted:** centang **Volumes** *(wajib agar step `publish-ghcr` bisa memakai Docker socket host untuk build cepat dengan cache SSD)*.
   - **Secrets:** tambahkan 2 secret berikut (centang event `Push`, `Tag`, `Manual` — **jangan** centang `Pull Request`):
     - `ghcr_username` → username GitHub Anda (mis. `idath7`)
     - `ghcr_token` → GitHub Personal Access Token (Classic) dengan scope **`write:packages`** & **`read:packages`** *(dibuat di GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic))*.
4. Klik tombol **Run pipeline** (manual) untuk uji coba pertama:
   - Build pertama mengunduh crate & base image sekali (~4–6 menit).
   - Build kedua dan seterusnya memakai cache SSD lokal (`woodpecker-build-cache` + Docker BuildKit cache) sehingga turun menjadi **~1–3 menit**!

---

## 5. Matikan GitHub Actions Agar Tidak Jalan Ganda (Opsional & Reversible)

Setelah pipeline di Woodpecker hijau dan image berhasil terbit di GHCR:
1. Buka repo GitHub Anda → tab **Actions** → pilih workflow **CI & Release**.
2. Klik menu **`...`** di kanan atas → klik **Disable workflow**.

Dengan begitu, setiap `git push` hanya dijalankan oleh Woodpecker CI (cepat & gratis), sementara file `.github/workflows/ci.yml` tetap utuh dan bisa diaktifkan kembali kapan saja dengan 1 klik.

---

## 6. Menambah Proyek Lain & Perawatan

- **Menambah proyek lain (PHP / Node / Python / Go / Rust):** cukup klik **Enable** di Web UI Woodpecker dan tambahkan file `.woodpecker.yml` di root repo proyek tersebut.
- **Melihat penggunaan cache:** `docker system df`
- **Reset cache build (bila disk penuh):**
  ```bash
  docker volume rm woodpecker-build-cache
  docker image prune -f
  docker builder prune -f
  ```
- **Hentikan / Uninstall Woodpecker:** jalankan `docker compose down` di folder Woodpecker (tambahkan `rm -rf ./data` & `docker volume rm woodpecker-build-cache` bila ingin hapus permanen).
