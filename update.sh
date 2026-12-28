#!/usr/bin/env bash
# ==============================================================================
# Portal Web SPMB — Terminal Updater Interaktif Hybrid (Linux Docker)
# Otomatis menyesuaikan lingkungan tempat file berada:
#   - Zero-Clone (GHCR) : cukup docker-compose.yml + .env + update.sh (tanpa Git)
#   - Source (git clone): deteksi .git + src/ + docker/docker-compose.build.yml
# Cukup berada bersama `docker-compose.yml` dan `.env` di folder deploy pilihan Anda.
#
# Pemakaian:
#   ./update.sh                  # Otomatis jalankan Setup Wizard bila .env belum ada,
#                                # atau buka menu updater sesuai mode aktif
#   ./update.sh --init           # Setup awal otomatis (kunci, cek port, folder, pull/build, up, migrate & seed)
#   ./update.sh --smart          # Smart Update (GHCR pull / git clone smart build + auto-backup DB + migrate)
#   ./update.sh --pull-only      # Hanya unduh image terbaru (image) / git fetch & lihat commit (source)
#   ./update.sh --apply-env      # Terapkan perubahan .env (up -d tanpa pull/build)
#   ./update.sh --pin-tag TAG    # Pindah/pin ke versi image tertentu (mode image, mis. 1.28.0)
#   ./update.sh --backup         # Backup database pg_dump ke SPMB_BACKUPS_DIR
#   ./update.sh --rollback       # Rollback aman ke image sebelumnya
#   ./update.sh --status         # Cek mode deploy, versi aplikasi, digest/commit & status container
#   ./update.sh --prune          # Bersihkan image & cache Docker lama (docker image prune)
#   ./update.sh --self-update    # Perbarui file update.sh langsung ke versi terbaru
#   ./update.sh --mode MODE      # Paksa mode: auto (default) | image | source
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="docker-compose.yml"
BUILD_OVERRIDE_FILE="docker/docker-compose.build.yml"
DOCKER_ENV_FILE=".env"
LEGACY_DOCKER_ENV_FILE="docker/.env"
LAST_GOOD_IMAGE_FILE=".spmb-last-good-image"
PREUPDATE_RETENTION=10
DEPLOY_MODE_OVERRIDE=""

# ANSI colors (disabled automatically when stdout is not a TTY)
if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_CYAN=$'\033[0;36m'
  C_GREEN=$'\033[0;32m'
  C_YELLOW=$'\033[1;33m'
  C_RED=$'\033[0;31m'
  C_DIM=$'\033[2m'
else
  C_RESET=""
  C_BOLD=""
  C_CYAN=""
  C_GREEN=""
  C_YELLOW=""
  C_RED=""
  C_DIM=""
fi

AUTO_YES=0

info()  { printf '%s[INFO]%s %s\n' "$C_CYAN" "$C_RESET" "$*"; }
ok()    { printf '%s[OK]%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
warn()  { printf '%s[PERINGATAN]%s %s\n' "$C_YELLOW" "$C_RESET" "$*"; }
err()   { printf '%s[GALAT]%s %s\n' "$C_RED" "$C_RESET" "$*" >&2; }

# Safe line-by-line reader for .env (NO `source` / NO `eval` execution)
read_docker_env_var() {
  local target_key="$1"
  local env_path="${2:-$DOCKER_ENV_FILE}"
  local found=""
  [[ -f "$env_path" ]] || return 1

  while IFS= read -r raw_line || [[ -n "$raw_line" ]]; do
    local line="${raw_line%$'\r'}"
    line="${line#"${line%%[![:space:]]*}"}"
    [[ -z "$line" || "$line" == \#* ]] && continue
    [[ "$line" == export[[:space:]]* ]] && line="${line#export}" && line="${line#"${line%%[![:space:]]*}"}"
    [[ "$line" != *=* ]] && continue

    local key="${line%%=*}"
    key="${key%"${key##*[![:space:]]}"}"
    [[ "$key" != "$target_key" ]] && continue

    local val="${line#*=}"
    val="${val#"${val%%[![:space:]]*}"}"

    if [[ "$val" == \"*\" ]]; then
      val="${val#\"}"
      val="${val%\"}"
    elif [[ "$val" == \'*\' ]]; then
      val="${val#\'}"
      val="${val%\'}"
    else
      val="${val%%[[:space:]]#*}"
      val="${val%"${val##*[![:space:]]}"}"
    fi
    found="$val"
  done < "$env_path"

  printf '%s' "$found"
}

has_source_repo() {
  [[ -d ".git" && -d "src" && -f "$BUILD_OVERRIDE_FILE" ]] && command -v git >/dev/null 2>&1
}

resolve_deploy_mode() {
  local mode="${DEPLOY_MODE_OVERRIDE:-}"
  if [[ -z "$mode" && -f "$DOCKER_ENV_FILE" ]]; then
    mode="$(read_docker_env_var "SPMB_DEPLOY_MODE" "$DOCKER_ENV_FILE" || true)"
  fi
  mode="${mode:-auto}"
  case "$mode" in
    image|source) printf '%s' "$mode" ;;
    auto|"")
      if has_source_repo; then
        printf 'source'
      else
        printf 'image'
      fi
      ;;
    *)
      err "Mode deploy tidak valid: '${mode}' (gunakan: auto | image | source)."
      return 1
      ;;
  esac
}

compose_exec_mode() {
  local mode="$1"
  shift
  if [[ "$mode" == "source" ]]; then
    docker compose -f "$COMPOSE_FILE" -f "$BUILD_OVERRIDE_FILE" "$@"
  else
    docker compose -f "$COMPOSE_FILE" "$@"
  fi
}

configured_image_ref() {
  local img tag
  img="$(read_docker_env_var "SPMB_IMAGE" "$DOCKER_ENV_FILE" || true)"
  tag="$(read_docker_env_var "SPMB_IMAGE_TAG" "$DOCKER_ENV_FILE" || true)"
  printf '%s:%s' "${img:-ghcr.io/idath7/pmb-app}" "${tag:-latest}"
}

running_app_image_id() {
  local cid
  cid="$(docker compose -f "$COMPOSE_FILE" ps -q app 2>/dev/null || true)"
  if [[ -n "$cid" ]]; then
    docker inspect --format '{{.Image}}' "$cid" 2>/dev/null || true
  fi
}

running_app_image_ref() {
  local cid
  cid="$(docker compose -f "$COMPOSE_FILE" ps -q app 2>/dev/null || true)"
  if [[ -n "$cid" ]]; then
    docker inspect --format '{{.Config.Image}}' "$cid" 2>/dev/null || true
  fi
}

running_app_version() {
  local v
  v="$(docker compose -f "$COMPOSE_FILE" exec -T app spmb --version 2>/dev/null | head -n 1 || true)"
  if [[ -n "$v" ]]; then
    printf '%s' "$v"
  else
    printf 'belum terdeteksi'
  fi
}

require_docker_compose() {
  if ! command -v docker >/dev/null 2>&1; then
    err "Docker CLI tidak ditemukan di server ini."
    return 1
  fi
  if ! docker compose version >/dev/null 2>&1; then
    err "Plugin 'docker compose' v2 tidak tersedia."
    return 1
  fi
  if ! docker info >/dev/null 2>&1; then
    err "Docker daemon belum berjalan atau user Anda tidak memiliki akses ke Docker."
    return 1
  fi
  if [[ ! -f "$COMPOSE_FILE" ]]; then
    err "File $COMPOSE_FILE tidak ditemukan di $SCRIPT_DIR."
    return 1
  fi
  if [[ ! -f "$DOCKER_ENV_FILE" ]]; then
    if [[ -f "$LEGACY_DOCKER_ENV_FILE" ]]; then
      err "File .env belum ditemukan di root proyek (terdeteksi file lama $LEGACY_DOCKER_ENV_FILE). Pindahkan dengan: mv $LEGACY_DOCKER_ENV_FILE $DOCKER_ENV_FILE"
    else
      err "File $DOCKER_ENV_FILE belum ditemukan di $SCRIPT_DIR. Salin dari docker/.env.example menjadi .env."
    fi
    return 1
  fi
  return 0
}

confirm_prompt() {
  local question="$1"
  if [[ "$AUTO_YES" == "1" ]]; then
    return 0
  fi
  local ans
  read -r -p "${question} [y/N]: " ans
  [[ "${ans,,}" == "y" || "${ans,,}" == "ya" ]]
}

is_cancel_input() {
  local val="${1,,}"
  [[ "$val" == "0" || "$val" == "q" || "$val" == "batal" || "$val" == "cancel" || "$val" == "exit" ]]
}

ensure_compose_valid() {
  local mode
  mode="$(resolve_deploy_mode)" || return 1
  info "Memvalidasi konfigurasi $COMPOSE_FILE & $DOCKER_ENV_FILE (mode: ${mode})..."
  if ! compose_exec_mode "$mode" config --quiet; then
    err "Validasi docker compose gagal. Periksa $DOCKER_ENV_FILE sebelum melanjutkan."
    return 1
  fi
  ok "Konfigurasi Docker Compose valid."
}

backup_database() {
  local prefix="${1:-spmb-cli}"
  require_docker_compose || return 1

  local backups_dir
  backups_dir="$(read_docker_env_var "SPMB_BACKUPS_DIR" "$DOCKER_ENV_FILE" || true)"
  backups_dir="${backups_dir:-./data/backups}"

  mkdir -p "$backups_dir"
  local ts
  ts="$(date -u +%Y%m%d-%H%M%S)"
  local out_file="${backups_dir}/${prefix}-${ts}.sql.gz"
  local tmp_file="${out_file}.tmp"

  info "Membuat backup PostgreSQL terkompresi ke ${out_file}..."
  if ! docker compose -f "$COMPOSE_FILE" exec -T postgres sh -c 'pg_dump --no-owner --no-acl --clean --if-exists --format=plain -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip -9 > "$tmp_file"; then
    rm -f "$tmp_file"
    err "Gagal menjalankan pg_dump dari container postgres."
    return 1
  fi

  local pg_rc="${PIPESTATUS[0]:-0}"
  local gz_rc="${PIPESTATUS[1]:-0}"
  if [[ "$pg_rc" -ne 0 || "$gz_rc" -ne 0 || ! -s "$tmp_file" ]]; then
    rm -f "$tmp_file"
    err "Backup gagal atau berkas kosong (pg_dump=$pg_rc, gzip=$gz_rc)."
    return 1
  fi

  mv "$tmp_file" "$out_file"
  local uid gid
  uid="$(read_docker_env_var "SPMB_UID" "$DOCKER_ENV_FILE" || true)"
  gid="$(read_docker_env_var "SPMB_GID" "$DOCKER_ENV_FILE" || true)"
  if [[ -n "$uid" && -n "$gid" && "$(id -u)" -eq 0 ]]; then
    chown "${uid}:${gid}" "$out_file" 2>/dev/null || true
  fi
  chmod 640 "$out_file" 2>/dev/null || true

  local size_hr
  size_hr="$(du -h "$out_file" | awk '{print $1}')"
  ok "Backup berhasil tersimpan: ${out_file} (${size_hr})"

  if [[ "$prefix" == "spmb-preupdate" ]]; then
    rotate_preupdate_backups "$backups_dir" "$PREUPDATE_RETENTION"
  fi
}

rotate_preupdate_backups() {
  local dir="$1"
  local keep="$2"
  local count=0
  local f
  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    count=$((count + 1))
    if (( count > keep )); then
      rm -f "$f"
    fi
  done < <(ls -1t "${dir}"/spmb-preupdate-*.sql.gz 2>/dev/null || true)
}

rollback_tag_ref() {
  local prefix
  prefix="$(read_docker_env_var "CONTAINER_PREFIX" "$DOCKER_ENV_FILE" || true)"
  printf '%s-rollback:last' "${prefix:-spmb}"
}

save_last_good_image() {
  local cur_ref cur_id cur_digest rb_tag
  cur_ref="$(running_app_image_ref)"
  cur_id="$(running_app_image_id)"
  cur_digest=""
  if [[ -n "$cur_id" ]]; then
    rb_tag="$(rollback_tag_ref)"
    docker tag "$cur_id" "$rb_tag" 2>/dev/null || true
    cur_digest="$(docker image inspect --format '{{index .RepoDigests 0}}' "$cur_id" 2>/dev/null || true)"
  fi
  if [[ -n "$cur_digest" ]]; then
    printf '%s\n' "$cur_digest" > "$LAST_GOOD_IMAGE_FILE"
  elif [[ -n "$cur_id" ]]; then
    printf '%s\n' "$(rollback_tag_ref)" > "$LAST_GOOD_IMAGE_FILE"
  elif [[ -n "$cur_ref" ]]; then
    printf '%s\n' "$cur_ref" > "$LAST_GOOD_IMAGE_FILE"
  fi
}

cleanup_dangling_images() {
  info "Membersihkan layer image yatim lama (docker image prune -f)..."
  docker image prune -f || warn "Pembersihan layer yatim dilewati (non-fatal)."
}

action_prune_docker() {
  if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
    err "Docker daemon tidak aktif atau tidak dapat diakses."
    return 1
  fi

  printf '\n%s=== BERSIHKAN IMAGE & CACHE DOCKER LAMA ===%s\n' "$C_BOLD" "$C_RESET"
  docker system df || true
  printf '\n'

  if [[ "$AUTO_YES" == "1" ]]; then
    cleanup_dangling_images
    ok "Pembersihan image yatim selesai."
    docker system df || true
    return 0
  fi

  printf 'Pilih tingkat pembersihan:\n'
  printf '  [1] Ringan & Aman  — docker image prune -f (hanya layer yatim <none>, image bertag & rollback aman)\n'
  printf '  [2] Menyeluruh     — docker image prune -a -f + docker builder prune -f (hapus semua image tak terpakai & cache build)\n'
  printf '  [0] Batal          — keluar tanpa menghapus apa pun\n\n'

  local pchoice
  read -r -p "Pilih [1/2/0, default 1]: " pchoice
  if [[ -n "$pchoice" ]] && is_cancel_input "$pchoice"; then
    info "Pembersihan Docker dibatalkan."
    return 0
  fi

  case "${pchoice:-1}" in
    1)
      cleanup_dangling_images
      ok "Layer image yatim berhasil dibersihkan."
      ;;
    2)
      warn "Mode menyeluruh akan menghapus SEMUA image yang tidak sedang dipakai container mana pun di server ini (termasuk cadangan rollback & cache build)."
      if ! confirm_prompt "Yakin lanjutkan pembersihan menyeluruh (docker image prune -a -f + builder prune)?"; then
        info "Pembersihan Docker dibatalkan."
        return 0
      fi
      info "Menjalankan docker image prune -a -f..."
      docker image prune -a -f
      info "Menjalankan docker builder prune -f..."
      docker builder prune -f
      ok "Seluruh image tak terpakai & cache build berhasil dibersihkan."
      ;;
    *)
      warn "Pilihan tidak dikenal. Pembersihan dibatalkan."
      return 0
      ;;
  esac

  printf '\nRingkasan ruang disk Docker sesudah pembersihan:\n'
  docker system df || true
}

update_env_image_tag() {
  local new_tag="$1"
  local tmp_env="${DOCKER_ENV_FILE}.tmp.$$"
  local updated=0
  while IFS= read -r line || [[ -n "$line" ]]; do
    local clean="${line%$'\r'}"
    if [[ "$clean" =~ ^[[:space:]]*SPMB_IMAGE_TAG= ]]; then
      printf 'SPMB_IMAGE_TAG=%s\n' "$new_tag" >> "$tmp_env"
      updated=1
    else
      printf '%s\n' "$clean" >> "$tmp_env"
    fi
  done < "$DOCKER_ENV_FILE"
  if [[ "$updated" == "0" ]]; then
    printf '\nSPMB_IMAGE_TAG=%s\n' "$new_tag" >> "$tmp_env"
  fi
  mv "$tmp_env" "$DOCKER_ENV_FILE"
  chmod 600 "$DOCKER_ENV_FILE" 2>/dev/null || true
}

wait_for_app_healthy() {
  local max_wait=60
  local elapsed=0
  local cid
  cid="$(docker compose -f "$COMPOSE_FILE" ps -q app 2>/dev/null || true)"
  if [[ -z "$cid" ]]; then
    warn "Container app tidak ditemukan untuk pemeriksaan healthcheck."
    return 1
  fi

  info "Menunggu container app sehat (/up) maksimal ${max_wait} detik..."
  while (( elapsed < max_wait )); do
    local state
    state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || printf 'unknown')"
    if [[ "$state" == "healthy" ]]; then
      ok "Container app berstatus HEALTHY."
      return 0
    fi
    if [[ "$state" == "unhealthy" || "$state" == "exited" || "$state" == "dead" ]]; then
      err "Container app berstatus: ${state}."
      warn "40 baris log terakhir container app:"
      docker compose -f "$COMPOSE_FILE" logs --tail=40 app || true
      return 1
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done

  warn "Healthcheck belum 'healthy' setelah ${max_wait} detik. Menampilkan status & 30 log terakhir:"
  docker compose -f "$COMPOSE_FILE" ps
  docker compose -f "$COMPOSE_FILE" logs --tail=30 app || true
  return 1
}

action_status() {
  local mode img_ref
  mode="$(resolve_deploy_mode || printf 'unknown')"
  printf '\n%s=== STATUS PORTAL WEB SPMB (HYBRID DOCKER: %s) ===%s\n' "$C_BOLD" "${mode^^}" "$C_RESET"

  if [[ "$mode" == "source" ]]; then
    printf '  Mode Deploy    : source (git clone — build lokal via %s)\n' "$BUILD_OVERRIDE_FILE"
    if has_source_repo; then
      printf '  Git HEAD       : %s (%s)\n' "$(git rev-parse --short HEAD 2>/dev/null || printf '-')" "$(git branch --show-current 2>/dev/null || printf 'detached')"
    fi
  else
    printf '  Mode Deploy    : image (zero-clone GHCR — tanpa Git)\n'
  fi

  if [[ -f "$DOCKER_ENV_FILE" ]]; then
    img_ref="$(configured_image_ref)"
    printf '  Image di .env  : %s\n' "$img_ref"
  else
    warn "File $DOCKER_ENV_FILE belum ada di $SCRIPT_DIR."
  fi

  if [[ -f "$LAST_GOOD_IMAGE_FILE" ]]; then
    printf '  Jejak Rollback : %s\n' "$(cat "$LAST_GOOD_IMAGE_FILE")"
  fi

  printf '\n'
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1 && [[ -f "$COMPOSE_FILE" && -f "$DOCKER_ENV_FILE" && "$mode" != "unknown" ]]; then
    if compose_exec_mode "$mode" config --quiet 2>/dev/null; then
      ok "docker compose config: VALID"
    else
      warn "docker compose config: GAGAL (cek $DOCKER_ENV_FILE)"
    fi
    printf '  Versi Container: %s\n' "$(running_app_version)"
    printf '  Image Aktif ID : %s\n\n' "$(running_app_image_id | cut -c1-19 || printf '-')"
    compose_exec_mode "$mode" ps
  else
    warn "Docker belum aktif atau $COMPOSE_FILE / $DOCKER_ENV_FILE belum lengkap."
  fi
  printf '\n'
}

classify_source_changes() {
  NEED_BUILD=0
  NEED_COMPOSE_UP=0
  NEED_MIGRATE=0
  SELF_UPDATED=0
  local f
  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    case "$f" in
      update.sh) SELF_UPDATED=1 ;;
      docker-compose.yml|docker/docker-compose.build.yml) NEED_COMPOSE_UP=1 ;;
      database/migrations/*) NEED_MIGRATE=1; NEED_BUILD=1 ;;
      src/*|resources/*|public/*|database/*|lang/*|Cargo.toml|Cargo.lock|build.rs|CHANGELOG.md|package.json|package-lock.json|.npmrc|vite.config.ts|tsconfig.json|docker/Dockerfile|.dockerignore)
        NEED_BUILD=1
        ;;
    esac
  done
}

resolve_git_upstream() {
  git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null || printf 'origin/main'
}

action_pull_only() {
  local mode
  mode="$(resolve_deploy_mode)" || return 1
  if [[ "$mode" == "source" ]]; then
    if ! has_source_repo; then
      err "Mode 'source' membutuhkan repositori Git lengkap (.git, src/, $BUILD_OVERRIDE_FILE)."
      return 1
    fi
    info "Menarik metadata terbaru dari Git remote (tanpa ubah file atau container)..."
    git fetch --tags origin
    local upstream
    upstream="$(resolve_git_upstream)"
    local incoming
    incoming="$(git log --oneline "HEAD..${upstream}" 2>/dev/null || true)"
    if [[ -z "$incoming" ]]; then
      ok "Repositori sudah mutakhir dibanding ${upstream}."
    else
      info "Commit baru tersedia di ${upstream}:"
      printf '%s\n' "$incoming"
    fi
    return 0
  fi

  require_docker_compose || return 1
  ensure_compose_valid || return 1
  local target_ref
  target_ref="$(configured_image_ref)"
  info "Mengunduh image terbaru: ${target_ref} (tanpa menyentuh container)..."
  docker compose -f "$COMPOSE_FILE" pull app queue scheduler postgres redis
  ok "Image berhasil diunduh. Jalankan opsi [1] atau [3] untuk menerapkannya."
}

action_apply_env() {
  local mode
  mode="$(resolve_deploy_mode)" || return 1
  require_docker_compose || return 1
  ensure_compose_valid || return 1
  info "Menerapkan perubahan $DOCKER_ENV_FILE (mode: ${mode}, tanpa pull/build)..."
  compose_exec_mode "$mode" up -d
  wait_for_app_healthy
}

action_smart_update_source() {
  if ! has_source_repo; then
    err "Mode 'source' membutuhkan repositori Git lengkap (.git, src/, $BUILD_OVERRIDE_FILE). Gunakan --mode image untuk zero-clone GHCR."
    return 1
  fi
  require_docker_compose || return 1
  ensure_compose_valid || return 1

  local stashed=0
  local dirty
  dirty="$(git status --porcelain)"
  if [[ -n "$dirty" ]]; then
    warn "Terdeteksi perubahan lokal yang belum di-commit:"
    printf '%s\n' "$dirty"
    local wt_choice
    if [[ "$AUTO_YES" == "1" ]]; then
      wt_choice="1"
    else
      printf '\nPilihan:\n  [1] Stash sementara & lanjutkan update\n  [2] Batalkan\n'
      read -r -p "Pilih [1/2]: " wt_choice
    fi
    if [[ "$wt_choice" == "1" ]]; then
      git stash push -u -m "spmb-update-$(date -u +%Y%m%d-%H%M%S)"
      stashed=1
      ok "Perubahan lokal disimpan sementara ke git stash."
    else
      info "Smart Update dibatalkan."
      return 0
    fi
  fi

  info "Memeriksa pembaruan dari Git remote..."
  git fetch --tags origin
  local upstream before_sha after_sha
  upstream="$(resolve_git_upstream)"
  before_sha="$(git rev-parse HEAD)"
  after_sha="$(git rev-parse "$upstream" 2>/dev/null || true)"
  if [[ -z "$after_sha" ]]; then
    err "Branch upstream '${upstream}' tidak ditemukan."
    [[ "$stashed" == "1" ]] && git stash pop || true
    return 1
  fi

  if [[ "$before_sha" == "$after_sha" ]]; then
    ok "Source code sudah mutakhir (${before_sha:0:7})."
    [[ "$stashed" == "1" ]] && git stash pop || true
    return 0
  fi

  local changed_files
  changed_files="$(git diff --name-only "$before_sha" "$after_sha")"
  classify_source_changes <<< "$changed_files"

  info "Perubahan terdeteksi (${before_sha:0:7} -> ${after_sha:0:7}):"
  printf '%s\n' "$changed_files" | head -n 25
  printf '\nRencana otomatis:\n'
  printf '  - Fast-forward source : Ya\n'
  printf '  - Build ulang image   : %s\n' "$([[ "$NEED_BUILD" == "1" ]] && printf 'Ya (pakai cache dependensi Rust)' || printf 'Tidak (instan)')"
  printf '  - Restart compose     : %s\n' "$([[ "$NEED_COMPOSE_UP" == "1" || "$NEED_BUILD" == "1" ]] && printf 'Ya' || printf 'Tidak')"
  printf '  - Backup DB & migrasi : %s\n\n' "$([[ "$NEED_MIGRATE" == "1" ]] && printf 'Ya' || printf 'Lewati (tidak ada migrasi baru)')"

  if ! confirm_prompt "Lanjutkan Smart Update (mode source)?"; then
    info "Smart Update dibatalkan."
    [[ "$stashed" == "1" ]] && git stash pop || true
    return 0
  fi

  if ! git merge --ff-only "$upstream"; then
    err "Fast-forward gagal (history bercabang). Selesaikan secara manual."
    [[ "$stashed" == "1" ]] && warn "Perubahan lokal Anda aman di git stash (jalankan 'git stash list')."
    return 1
  fi

  if [[ "$NEED_MIGRATE" == "1" && -n "$(compose_exec_mode source ps -q postgres 2>/dev/null || true)" ]]; then
    backup_database "spmb-preupdate" || {
      err "Backup otomatis sebelum migrasi gagal. Proses rebuild dihentikan demi keamanan data."
      [[ "$stashed" == "1" ]] && warn "Perubahan lokal Anda tetap aman di git stash."
      return 1
    }
  fi

  if [[ "$NEED_BUILD" == "1" ]]; then
    save_last_good_image
    info "Membangun & memperbarui container dari source lokal..."
    compose_exec_mode source up -d --build
    if [[ "$NEED_MIGRATE" == "1" ]]; then
      info "Menjalankan migrasi database (spmb migrate --force)..."
      compose_exec_mode source exec -T app spmb migrate --force
    fi
    if wait_for_app_healthy; then
      cleanup_dangling_images
    fi
  elif [[ "$NEED_COMPOSE_UP" == "1" ]]; then
    info "Menerapkan perubahan konfigurasi Compose (tanpa rebuild)..."
    compose_exec_mode source up -d
    wait_for_app_healthy
  else
    ok "Pembaruan non-runtime selesai instan (tanpa rebuild/restart container)."
  fi

  if [[ "$stashed" == "1" ]]; then
    info "Mengembalikan perubahan lokal dari git stash..."
    git stash pop || warn "Terjadi konflik saat git stash pop; periksa manual dengan 'git status'."
  fi

  if [[ "$SELF_UPDATED" == "1" ]]; then
    warn "Skrip update.sh ikut diperbarui. Jalankan ulang ./update.sh bila ingin memakai fitur updater terbaru."
  fi
  ok "Smart Update (source) selesai! HEAD: $(git rev-parse --short HEAD), versi aktif: $(running_app_version)"
}

action_smart_update() {
  local mode
  mode="$(resolve_deploy_mode)" || return 1
  if [[ "$mode" == "source" ]]; then
    action_smart_update_source
    return $?
  fi

  require_docker_compose || return 1
  ensure_compose_valid || return 1

  local target_ref before_id after_id
  target_ref="$(configured_image_ref)"
  before_id="$(running_app_image_id)"

  info "Memeriksa & mengunduh image terbaru (${target_ref})..."
  docker compose -f "$COMPOSE_FILE" pull app queue scheduler

  after_id="$(docker image inspect --format '{{.Id}}' "$target_ref" 2>/dev/null || true)"
  if [[ -n "$before_id" && -n "$after_id" && "$before_id" == "$after_id" ]]; then
    ok "Container sudah menjalankan image terbaru (${target_ref})."
    docker compose -f "$COMPOSE_FILE" ps
    return 0
  fi

  info "Image baru siap diterapkan: ${target_ref}"
  if ! confirm_prompt "Lanjutkan backup DB otomatis, terapkan image baru & migrasi?"; then
    info "Smart Update dibatalkan."
    return 0
  fi

  if [[ -n "$(docker compose -f "$COMPOSE_FILE" ps -q postgres 2>/dev/null || true)" ]]; then
    save_last_good_image
    backup_database "spmb-preupdate" || {
      err "Backup otomatis sebelum update gagal. Update dihentikan demi keamanan data."
      return 1
    }
  else
    warn "Container postgres belum berjalan — melewati backup otomatis sebelum deploy awal."
  fi

  info "Memperbarui container (docker compose up -d)..."
  docker compose -f "$COMPOSE_FILE" up -d

  info "Menjalankan migrasi database (idempotent: spmb migrate --force)..."
  docker compose -f "$COMPOSE_FILE" exec -T app spmb migrate --force

  if wait_for_app_healthy; then
    cleanup_dangling_images
  fi
  ok "Smart Update selesai! Versi aktif sekarang: $(running_app_version)"
}

action_pin_tag() {
  local new_tag="${1:-}"
  require_docker_compose || return 1

  local mode
  mode="$(resolve_deploy_mode)" || return 1
  if [[ "$mode" == "source" ]]; then
    warn "Pin tag image GHCR hanya berlaku untuk mode 'image'. Ganti mode lewat '--mode image' atau menu [9]."
    return 1
  fi

  if [[ -z "$new_tag" ]]; then
    read -r -p "Masukkan tag image tujuan (contoh: 1.29.0 / latest, ketik '0' untuk batal): " new_tag
  fi
  if [[ -z "$new_tag" ]] || is_cancel_input "$new_tag"; then
    info "Pin tag dibatalkan."
    return 0
  fi
  if [[ ! "$new_tag" =~ ^[A-Za-z0-9._-]+$ ]]; then
    err "Tag image '${new_tag}' tidak valid."
    return 1
  fi

  save_last_good_image
  update_env_image_tag "$new_tag"
  ok "SPMB_IMAGE_TAG di $DOCKER_ENV_FILE diperbarui ke '${new_tag}'."
  action_smart_update
}

action_rollback() {
  require_docker_compose || return 1

  local suggested=""
  if [[ -f "$LAST_GOOD_IMAGE_FILE" ]]; then
    suggested="$(cat "$LAST_GOOD_IMAGE_FILE")"
  fi

  printf '\n%s=== ROLLBACK AMAN KE IMAGE SEBELUMNYA ===%s\n' "$C_BOLD" "$C_RESET"
  printf '  Image aktif saat ini : %s\n' "$(running_app_image_ref || printf '-')"
  if [[ -n "$suggested" ]]; then
    info "Image sebelum update terakhir: ${suggested}"
  fi

  local target
  read -r -p "Masukkan tag (mis. 1.29.0) atau digest tujuan [Enter=${suggested:-batal}, ketik '0' untuk batal]: " target
  if [[ -n "$target" ]] && is_cancel_input "$target"; then
    info "Rollback dibatalkan."
    return 0
  fi
  target="${target:-$suggested}"
  if [[ -z "$target" ]]; then
    info "Rollback dibatalkan."
    return 0
  fi

  warn "PENTING: Rollback image TIDAK membatalkan perubahan skema database secara otomatis."
  local backups_dir
  backups_dir="$(read_docker_env_var "SPMB_BACKUPS_DIR" "$DOCKER_ENV_FILE" || true)"
  backups_dir="${backups_dir:-./data/backups}"
  if [[ -d "$backups_dir" ]]; then
    local latest_bak
    latest_bak="$(ls -1t "${backups_dir}"/*.sql.gz 2>/dev/null | head -n 1 || true)"
    if [[ -n "$latest_bak" ]]; then
      info "Backup terbaru di server: ${latest_bak}"
      info "Jika perlu restore DB: gunzip -c \"${latest_bak}\" | docker compose exec -T postgres sh -c 'psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -v ON_ERROR_STOP=1'"
    fi
  fi

  local confirm_word
  read -r -p "Ketik tepat 'ROLLBACK' untuk memindahkan aplikasi ke ${target}: " confirm_word
  if [[ "$confirm_word" != "ROLLBACK" ]]; then
    info "Rollback dibatalkan."
    return 0
  fi

  if [[ "$target" == *"@sha256:"* ]]; then
    local repo_part="${target%@*}"
    local digest_part="${target#*@}"
    info "Menarik image digest ${target}..."
    docker pull "$target"
    SPMB_IMAGE="${repo_part}" SPMB_IMAGE_TAG="${digest_part}" docker compose -f "$COMPOSE_FILE" up -d
    warn "Untuk menjaga digest ini setelah restart berikutnya, perbarui SPMB_IMAGE_TAG di $DOCKER_ENV_FILE secara manual."
  elif [[ "$target" == *":"* ]]; then
    local repo_part="${target%:*}"
    local tag_part="${target##*:}"
    if ! docker image inspect "$target" >/dev/null 2>&1; then
      err "Image lokal '${target}' tidak ditemukan di Docker."
      return 1
    fi
    info "Mengembalikan container ke snapshot lokal ${target}..."
    SPMB_IMAGE="${repo_part}" SPMB_IMAGE_TAG="${tag_part}" docker compose -f "$COMPOSE_FILE" up -d
  else
    if [[ ! "$target" =~ ^[A-Za-z0-9._-]+$ ]]; then
      err "Tag rollback '${target}' tidak valid."
      return 1
    fi
    update_env_image_tag "$target"
    docker compose -f "$COMPOSE_FILE" pull app queue scheduler
    docker compose -f "$COMPOSE_FILE" up -d
  fi

  wait_for_app_healthy
  ok "Rollback selesai! Versi aktif sekarang: $(running_app_version)"
}

generate_app_key() {
  if command -v openssl >/dev/null 2>&1; then
    printf 'base64:%s' "$(openssl rand -base64 32 | tr -d '\r\n')"
  else
    printf 'base64:%s' "$(head -c 32 /dev/urandom | base64 | tr -d '\r\n')"
  fi
}

generate_hex_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 24 | tr -d '\r\n'
  else
    od -An -N24 -tx1 /dev/urandom | tr -d ' \r\n'
  fi
}

is_port_in_use() {
  local p="$1"
  if command -v ss >/dev/null 2>&1; then
    local listeners
    listeners="$(ss -tlnH 2>/dev/null || true)"
    printf '%s\n' "$listeners" | awk -v suf=":${p}" '{ addr=$4; if (length(addr) >= length(suf) && substr(addr, length(addr) - length(suf) + 1) == suf) found=1 } END { exit (found ? 0 : 1) }' && return 0
    return 1
  fi
  if command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1 && return 0
    return 1
  fi
  return 2
}

is_container_prefix_in_use() {
  local prefix="$1"
  local existing
  existing="$(docker ps -a --format '{{.Names}}' 2>/dev/null || true)"
  local suffix
  for suffix in app queue scheduler postgres-19 redis; do
    if printf '%s\n' "$existing" | grep -Fx "${prefix}-${suffix}" >/dev/null 2>&1; then
      return 0
    fi
  done
  return 1
}

suggest_free_container_prefix() {
  local folder_slug
  folder_slug="$(basename -- "$SCRIPT_DIR" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9-' '-')"
  folder_slug="${folder_slug#-}"
  folder_slug="${folder_slug%-}"
  folder_slug="${folder_slug:0:28}"

  if [[ -n "$folder_slug" && "$folder_slug" != "spmb" ]] && ! is_container_prefix_in_use "$folder_slug"; then
    printf '%s' "$folder_slug"
    return 0
  fi

  local n=2
  while (( n <= 99 )); do
    local candidate="spmb-${n}"
    if ! is_container_prefix_in_use "$candidate"; then
      printf '%s' "$candidate"
      return 0
    fi
    n=$((n + 1))
  done
  printf 'spmb-%s' "$(date +%s)"
}

write_generated_env_file() {
  local app_url="$1"
  local app_port="$2"
  local bind_host="$3"
  local spmb_uid="$4"
  local spmb_gid="$5"
  local app_key="$6"
  local pg_pass="$7"
  local redis_pass="$8"
  local container_prefix="${9:-spmb}"

  local template_url="https://raw.githubusercontent.com/idath7/PMB-APP/main/docker/.env.example"
  local src_tmp=""
  if [[ -f "docker/.env.example" ]]; then
    src_tmp="docker/.env.example"
  elif command -v curl >/dev/null 2>&1; then
    src_tmp=".env.template.tmp.$$"
    if ! curl -fsSL "$template_url" -o "$src_tmp" 2>/dev/null; then
      rm -f "$src_tmp"
      src_tmp=""
    fi
  fi

  local out_tmp="${DOCKER_ENV_FILE}.tmp.$$"
  if [[ -n "$src_tmp" && -f "$src_tmp" ]]; then
    while IFS= read -r raw_line || [[ -n "$raw_line" ]]; do
      local line="${raw_line%$'\r'}"
      case "$line" in
        CONTAINER_PREFIX=*) printf 'CONTAINER_PREFIX=%s\n' "$container_prefix" ;;
        APP_KEY=*) printf 'APP_KEY=%s\n' "$app_key" ;;
        APP_URL=*) printf 'APP_URL=%s\n' "$app_url" ;;
        APP_BIND_HOST=*) printf 'APP_BIND_HOST=%s\n' "$bind_host" ;;
        APP_PORT=*) printf 'APP_PORT=%s\n' "$app_port" ;;
        SPMB_UID=*) printf 'SPMB_UID=%s\n' "$spmb_uid" ;;
        SPMB_GID=*) printf 'SPMB_GID=%s\n' "$spmb_gid" ;;
        POSTGRES_PASSWORD=*) printf 'POSTGRES_PASSWORD=%s\n' "$pg_pass" ;;
        REDIS_PASSWORD=*) printf 'REDIS_PASSWORD=%s\n' "$redis_pass" ;;
        *) printf '%s\n' "$line" ;;
      esac
    done < "$src_tmp" > "$out_tmp"
    [[ "$src_tmp" == .env.template.tmp.* ]] && rm -f "$src_tmp"
  else
    cat > "$out_tmp" <<EOF
# ==============================================================================
# Portal Web SPMB — Konfigurasi Environment Produksi Docker
# ==============================================================================
# • Perubahan .env aktif lewat: ./update.sh --apply-env  (atau: docker compose up -d)
# • JANGAN pakai 'docker compose restart' (tidak membaca ulang .env).
# • JANGAN commit file .env ke Git.
# ==============================================================================


# ------------------------------------------------------------------------------
# 1. Image Docker & Identitas Container
# ------------------------------------------------------------------------------
SPMB_IMAGE=ghcr.io/idath7/pmb-app
SPMB_IMAGE_TAG=latest
SPMB_PULL_POLICY=missing

CONTAINER_PREFIX=${container_prefix}
DOCKER_RESTART_POLICY=unless-stopped
TZ=Asia/Jakarta


# ------------------------------------------------------------------------------
# 2. Aplikasi Utama, Alamat & Port
# ------------------------------------------------------------------------------
APP_NAME="Portal SPMB"
APP_ENV=production
APP_DEBUG=false
APP_LOCALE=id
APP_FALLBACK_LOCALE=id
BCRYPT_ROUNDS=12

APP_KEY=${app_key}
APP_PREVIOUS_KEYS=

# Biarkan 'http://localhost' (tanpa port) untuk mode fleksibel multi-domain & IP.
APP_URL=${app_url}
APP_BIND_HOST=${bind_host}
APP_PORT=${app_port}

CONTAINER_HOST=0.0.0.0
CONTAINER_PORT=8080


# ------------------------------------------------------------------------------
# 3. Keamanan Proxy, Multi-Domain & Cookie
# ------------------------------------------------------------------------------
TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1
TRUSTED_HOSTS=
SESSION_SECURE_COOKIE=


# ------------------------------------------------------------------------------
# 4. Logging
# ------------------------------------------------------------------------------
LOG_CHANNEL=stderr
LOG_LEVEL=info
LOG_FORMAT=text


# ------------------------------------------------------------------------------
# 5. Hak Akses & Lokasi Folder Data
# ------------------------------------------------------------------------------
SPMB_UID=${spmb_uid}
SPMB_GID=${spmb_gid}

SPMB_STORAGE_DIR=./data/storage
SPMB_PG_DATA_DIR=./data/postgres
SPMB_REDIS_DATA_DIR=./data/redis
SPMB_BACKUPS_DIR=./data/backups


# ------------------------------------------------------------------------------
# 6. Database PostgreSQL 19 (Terisolasi — Tanpa Port Host)
# ------------------------------------------------------------------------------
POSTGRES_DB=spmb
POSTGRES_USER=spmb
POSTGRES_PASSWORD=${pg_pass}
POSTGRES_TZ=Asia/Jakarta
DB_MAX_CONNECTIONS=20


# ------------------------------------------------------------------------------
# 7. Redis 8 (Terisolasi — Tanpa Port Host)
# ------------------------------------------------------------------------------
REDIS_PASSWORD=${redis_pass}
REDIS_URL=


# ------------------------------------------------------------------------------
# 8. Session, Cache, Queue & Notifikasi Real-Time
# ------------------------------------------------------------------------------
SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database
NOTIFICATION_REALTIME_DRIVER=auto
EOF
  fi

  mv "$out_tmp" "$DOCKER_ENV_FILE"
  chmod 600 "$DOCKER_ENV_FILE" 2>/dev/null || true
}

action_init_setup() {
  if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
    err "Pastikan Docker Engine & Docker Compose v2 sudah terpasang dan aktif."
    return 1
  fi
  if [[ ! -f "$COMPOSE_FILE" ]]; then
    err "File $COMPOSE_FILE belum ditemukan di $SCRIPT_DIR."
    return 1
  fi

  if [[ -f "$DOCKER_ENV_FILE" ]]; then
    warn "File $DOCKER_ENV_FILE sudah ada — tidak ditimpa."
    if ! confirm_prompt "Tetap lanjut buat folder data, pull image, jalankan stack & migrasi memakai .env saat ini?"; then
      info "Setup dibatalkan."
      return 0
    fi
  else
    printf '\n%s=== SETUP OTOMATIS PORTAL WEB SPMB ===%s\n' "$C_BOLD" "$C_RESET"
    printf 'APP_KEY, password PostgreSQL, password Redis, dan folder data dibuat otomatis.\n'
    printf 'Ketik %s0%s atau %sbatal%s kapan saja untuk keluar (atau jalankan %s./update.sh --self-update%s).\n\n' "$C_YELLOW" "$C_RESET" "$C_YELLOW" "$C_RESET" "$C_CYAN" "$C_RESET"

    local cur_uid cur_gid spmb_uid spmb_gid
    cur_uid="$(id -u)"
    cur_gid="$(id -g)"
    if [[ "$cur_uid" -eq 0 ]]; then
      spmb_uid=1000
      spmb_gid=1000
    else
      spmb_uid="$cur_uid"
      spmb_gid="$cur_gid"
    fi

    local app_port=""
    while true; do
      read -r -p "Port aplikasi kosong di server (1024-65535, atau 0 untuk batal): " app_port
      if is_cancel_input "$app_port"; then
        info "Setup dibatalkan. Tidak ada file yang dibuat."
        return 0
      fi
      if [[ ! "$app_port" =~ ^[0-9]+$ ]] || (( app_port < 1024 || app_port > 65535 )); then
        warn "Masukkan angka port antara 1024 sampai 65535 (atau 0 untuk batal)."
        continue
      fi
      local port_rc=0
      is_port_in_use "$app_port" || port_rc=$?
      if [[ "$port_rc" -eq 0 ]]; then
        warn "Port ${app_port} sedang dipakai aplikasi lain di server ini. Pilih port lain (atau 0 untuk batal)."
        continue
      fi
      break
    done

    local default_url="http://localhost"
    local app_url=""
    while true; do
      read -r -p "URL aplikasi [Enter = otomatis multi-domain, 0 = batal]: " app_url
      if [[ -n "$app_url" ]] && is_cancel_input "$app_url"; then
        info "Setup dibatalkan. Tidak ada file yang dibuat."
        return 0
      fi
      app_url="${app_url:-$default_url}"
      app_url="${app_url%/}"
      if [[ "$app_url" =~ ^https?://[^[:space:]]+$ ]]; then
        break
      fi
      warn "Masukkan URL valid diawali http:// atau https://, Enter untuk otomatis, atau 0 untuk batal."
    done

    local bind_choice bind_host
    printf '\nMode akses reverse proxy:\n'
    printf '  [1] 0.0.0.0   — untuk Nginx Proxy Manager (container) atau akses IP/LAN langsung\n'
    printf '  [2] 127.0.0.1 — lebih tertutup, khusus Nginx/Caddy yang terpasang di host yang sama\n'
    printf '  [0] Batal     — keluar tanpa menyimpan perubahan\n'
    while true; do
      read -r -p "Pilihan [1/2/0, default 1]: " bind_choice
      if [[ -z "$bind_choice" || "$bind_choice" == "1" ]]; then
        bind_host="0.0.0.0"
        break
      elif [[ "$bind_choice" == "2" ]]; then
        bind_host="127.0.0.1"
        break
      elif is_cancel_input "$bind_choice"; then
        info "Setup dibatalkan. Tidak ada file yang dibuat."
        return 0
      else
        warn "Pilih 1, 2, atau 0 untuk batal."
      fi
    done

    local container_prefix="spmb"
    if is_container_prefix_in_use "$container_prefix"; then
      local suggested_prefix
      suggested_prefix="$(suggest_free_container_prefix)"
      warn "Terdeteksi container '${container_prefix}-*' sudah ada di Docker (instansi SPMB lain)."
      while true; do
        read -r -p "Prefix nama container baru [Enter = ${suggested_prefix}, 0 = batal]: " container_prefix
        if [[ -n "$container_prefix" ]] && is_cancel_input "$container_prefix"; then
          info "Setup dibatalkan. Tidak ada file yang dibuat."
          return 0
        fi
        container_prefix="${container_prefix:-$suggested_prefix}"
        if [[ ! "$container_prefix" =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
          warn "Gunakan huruf kecil, angka, '-', atau '_' (diawali huruf/angka)."
          continue
        fi
        if is_container_prefix_in_use "$container_prefix"; then
          warn "Nama '${container_prefix}-*' juga sudah dipakai container lain di Docker. Pilih prefix lain."
          continue
        fi
        break
      done
    fi

    printf '\nRingkasan setup:\n'
    printf '  Prefix Nama : %s (%s-app, %s-postgres-19, ...)\n' "$container_prefix" "$container_prefix" "$container_prefix"
    printf '  Port Host   : %s (%s)\n' "$app_port" "$bind_host"
    printf '  URL Aplikasi: %s\n' "$app_url"
    if ! confirm_prompt "Buat .env, siapkan folder data, dan jalankan stack sekarang?"; then
      info "Setup dibatalkan. Tidak ada file yang dibuat."
      return 0
    fi

    local app_key pg_pass redis_pass
    app_key="$(generate_app_key)"
    pg_pass="$(generate_hex_secret)"
    redis_pass="$(generate_hex_secret)"

    info "Membuat $DOCKER_ENV_FILE lengkap dengan kunci & password acak kuat..."
    write_generated_env_file "$app_url" "$app_port" "$bind_host" "$spmb_uid" "$spmb_gid" "$app_key" "$pg_pass" "$redis_pass" "$container_prefix"
    ok "$DOCKER_ENV_FILE berhasil dibuat (izin 600)."
  fi

  local storage_dir pg_dir redis_dir backups_dir uid gid
  storage_dir="$(read_docker_env_var "SPMB_STORAGE_DIR" "$DOCKER_ENV_FILE" || true)"
  pg_dir="$(read_docker_env_var "SPMB_PG_DATA_DIR" "$DOCKER_ENV_FILE" || true)"
  redis_dir="$(read_docker_env_var "SPMB_REDIS_DATA_DIR" "$DOCKER_ENV_FILE" || true)"
  backups_dir="$(read_docker_env_var "SPMB_BACKUPS_DIR" "$DOCKER_ENV_FILE" || true)"
  uid="$(read_docker_env_var "SPMB_UID" "$DOCKER_ENV_FILE" || true)"
  gid="$(read_docker_env_var "SPMB_GID" "$DOCKER_ENV_FILE" || true)"

  storage_dir="${storage_dir:-./data/storage}"
  pg_dir="${pg_dir:-./data/postgres}"
  redis_dir="${redis_dir:-./data/redis}"
  backups_dir="${backups_dir:-./data/backups}"
  uid="${uid:-1000}"
  gid="${gid:-1000}"

  info "Menyiapkan folder data & hak akses (${uid}:${gid})..."
  mkdir -p "$storage_dir" "$pg_dir" "$redis_dir" "$backups_dir"
  if [[ "$(id -u)" -eq 0 ]]; then
    chown -R "${uid}:${gid}" "$storage_dir" "$backups_dir"
  fi
  ok "Folder data siap: $storage_dir, $pg_dir, $redis_dir, $backups_dir"

  local mode
  mode="$(resolve_deploy_mode)" || return 1
  ensure_compose_valid || return 1

  if [[ "$mode" == "source" ]]; then
    info "Mode 'source' terdeteksi — membangun image & menjalankan seluruh 5 container dari source lokal..."
    compose_exec_mode source up -d --build
  else
    info "Mengunduh image Docker siap pakai..."
    if ! docker compose -f "$COMPOSE_FILE" pull; then
      err "Gagal mengunduh image. Bila package GHCR masih privat, jalankan 'docker login ghcr.io' memakai PAT (read:packages) lalu jalankan ulang ./update.sh --init (atau gunakan --mode source bila repo di-clone)."
      return 1
    fi

    info "Menjalankan seluruh 5 container..."
    docker compose -f "$COMPOSE_FILE" up -d
  fi

  info "Menjalankan migrasi database & data sistem inti (RBAC, tanpa data contoh)..."
  compose_exec_mode "$mode" exec -T app spmb migrate --force
  compose_exec_mode "$mode" exec -T app spmb db:seed rbac --force

  info "Memeriksa kesehatan aplikasi (/up)..."
  wait_for_app_healthy || warn "Periksa log bila aplikasi belum berstatus healthy: docker compose logs --tail=40 app"

  local final_url final_port
  final_url="$(read_docker_env_var "APP_URL" "$DOCKER_ENV_FILE" || true)"
  final_port="$(read_docker_env_var "APP_PORT" "$DOCKER_ENV_FILE" || true)"

  printf '\n%s=== PORTAL WEB SPMB SIAP DIGUNAKAN (BERSIH TANPA DATA CONTOH) ===%s\n' "$C_GREEN" "$C_RESET"
  printf '  Akses Internal : http://127.0.0.1:%s\n' "${final_port:-?}"
  printf '  URL Publik     : %s\n' "${final_url:-?}"
  printf '  Langkah Awal   : Buka alamat aplikasi di browser untuk membuat akun Super Admin pertama (/setup)\n'
  printf '  Alternatif CLI : docker compose exec app spmb admin:setup\n'
  printf '  %sHalaman /setup otomatis terkunci permanen setelah akun Super Admin pertama dibuat.%s\n\n' "$C_YELLOW" "$C_RESET"
}

action_self_update() {
  local raw_url="https://raw.githubusercontent.com/idath7/PMB-APP/main/update.sh"
  local tmp_file="${SCRIPT_DIR}/.update.sh.tmp.$$"
  local target_file="${SCRIPT_DIR}/update.sh"
  local fetched=0

  if has_source_repo; then
    info "Memeriksa pembaruan update.sh dari Git remote..."
    if git fetch origin >/dev/null 2>&1; then
      local upstream
      upstream="$(resolve_git_upstream)"
      if git show "${upstream}:update.sh" > "$tmp_file" 2>/dev/null; then
        fetched=1
      fi
    fi
  fi

  if [[ "$fetched" -eq 0 ]]; then
    if ! command -v curl >/dev/null 2>&1; then
      rm -f "$tmp_file"
      err "Perintah 'curl' tidak ditemukan untuk mengunduh update.sh terbaru."
      return 1
    fi
    info "Mengunduh update.sh terbaru dari GitHub..."
    if curl -fsSL "$raw_url" -o "$tmp_file" 2>/dev/null; then
      fetched=1
    elif [[ "$AUTO_YES" != "1" ]]; then
      warn "Gagal mengunduh langsung (repositori mungkin privat)."
      if confirm_prompt "Coba pakai GitHub Token (PAT) sementara?"; then
        local gh_token=""
        read -rs -p "Tempel PAT (input disembunyikan, Enter untuk batal): " gh_token
        printf '\n'
        if [[ -n "$gh_token" ]]; then
          if curl -fsSL -H "Authorization: Bearer ${gh_token}" "$raw_url" -o "$tmp_file" 2>/dev/null; then
            fetched=1
          fi
        else
          rm -f "$tmp_file"
          info "Pembaruan update.sh dibatalkan."
          return 0
        fi
      else
        rm -f "$tmp_file"
        info "Pembaruan update.sh dibatalkan."
        return 0
      fi
    fi
  fi

  if [[ "$fetched" -eq 0 || ! -s "$tmp_file" ]]; then
    rm -f "$tmp_file"
    err "Gagal mengambil update.sh terbaru. Periksa koneksi atau salin manual lewat SFTP/SCP."
    return 1
  fi

  local first_line=""
  IFS= read -r first_line < "$tmp_file" || true
  first_line="${first_line%$'\r'}"
  if [[ "$first_line" != "#!/usr/bin/env bash" ]]; then
    rm -f "$tmp_file"
    err "Isi file yang diunduh tidak valid (bukan skrip update.sh). Dibatalkan demi keamanan."
    return 1
  fi

  if command -v bash >/dev/null 2>&1 && ! bash -n "$tmp_file"; then
    rm -f "$tmp_file"
    err "Pemeriksaan sintaks update.sh baru gagal. File lama tidak diubah."
    return 1
  fi

  if [[ -f "$target_file" ]] && cmp -s "$tmp_file" "$target_file"; then
    rm -f "$tmp_file"
    ok "File update.sh sudah versi terbaru."
    return 0
  fi

  if ! confirm_prompt "Versi baru update.sh siap. Ganti file sekarang dan muat ulang?"; then
    rm -f "$tmp_file"
    info "Pembaruan update.sh dibatalkan."
    return 0
  fi

  chmod 755 "$tmp_file"
  mv "$tmp_file" "$target_file"
  ok "File update.sh berhasil diperbarui! Memuat ulang..."
  exec "$target_file"
}

print_help() {
  cat <<'EOF'
Portal Web SPMB — Terminal Updater Hybrid (Linux Docker: Zero-Clone / Source Build)

Pemakaian:
  ./update.sh                 Otomatis jalankan Setup Wizard bila .env belum ada, atau menu updater
  ./update.sh --init          Setup awal otomatis (APP_KEY, password DB/Redis, cek port, folder, pull/build, up, migrate & seed)
  ./update.sh --smart         Smart Update (otomatis GHCR pull atau git clone smart build + backup DB + migrate)
  ./update.sh --pull-only     Unduh image terbaru (image) / git fetch & lihat commit baru (source)
  ./update.sh --apply-env     Validasi & terapkan .env (docker compose up -d tanpa pull/build)
  ./update.sh --pin-tag TAG   Pindah / kunci versi image di .env (mode image, mis. 1.29.0)
  ./update.sh --backup        Backup database pg_dump (.sql.gz) ke SPMB_BACKUPS_DIR
  ./update.sh --rollback      Rollback aman ke image sebelumnya
  ./update.sh --status        Tampilkan mode aktif, versi aplikasi, image/commit & status container
  ./update.sh --prune         Bersihkan layer/image & cache Docker lama (docker image prune)
  ./update.sh --self-update   Perbarui file update.sh langsung ke versi terbaru

Opsi tambahan:
  --mode MODE       Pilih mode: auto (default, deteksi otomatis) | image (GHCR) | source (git clone)
  -y, --yes         Lewati konfirmasi interaktif
  -h, --help        Tampilkan bantuan ini
EOF
}

interactive_menu() {
  while true; do
    local mode img_ref mode_label
    mode="$(resolve_deploy_mode || printf 'image')"
    img_ref="$([[ -f "$DOCKER_ENV_FILE" ]] && configured_image_ref || printf 'belum diatur')"
    if [[ "$mode" == "source" ]]; then
      mode_label="source (git clone — build lokal)"
    else
      mode_label="image (zero-clone GHCR)"
    fi

    printf '\n%s================================================================%s\n' "$C_CYAN" "$C_RESET"
    printf '  %sPortal Web SPMB — Hybrid Smart Docker Updater%s\n' "$C_BOLD" "$C_RESET"
    printf '%s================================================================%s\n' "$C_CYAN" "$C_RESET"
    printf '  Mode Aktif   : %s\n' "$mode_label"
    printf '  Image Target : %s\n' "$img_ref"
    printf '%s----------------------------------------------------------------%s\n' "$C_DIM" "$C_RESET"
    if [[ "$mode" == "source" ]]; then
      printf '  [1] Smart Update (Git Fetch + Klasifikasi + Auto-Backup DB + Build Bila Perlu)\n'
      printf '  [2] Cek Commit Baru (git fetch tanpa sentuh file/container)\n'
    else
      printf '  [1] Smart Update (Pull + Auto-Backup DB + Up -d + Migrasi)\n'
      printf '  [2] Hanya Pull Image Terbaru (tanpa sentuh container)\n'
    fi
    printf '  [3] Terapkan Perubahan .env (config + up -d)\n'
    printf '  [4] Pindah / Pin Versi Image GHCR (mis. 1.29.0 atau latest)\n'
    printf '  [5] Backup Database Sekarang (pg_dump -> SPMB_BACKUPS_DIR)\n'
    printf '  [6] Rollback ke Image Sebelumnya (aman, tanpa hapus data DB)\n'
    printf '  [7] Cek Status, Mode, Versi & Container (Diagnostik Stack)\n'
    printf '  [8] Setup Awal Ulang / Cek Folder & Migrasi (--init)\n'
    printf '  [9] Ganti Mode Sesi (auto / image / source)\n'
    printf '  [10] Perbarui File update.sh (--self-update)\n'
    printf '  [11] Bersihkan Image & Cache Docker Lama (--prune)\n'
    printf '  [0] Keluar\n'
    printf '%s================================================================%s\n' "$C_CYAN" "$C_RESET"

    local choice
    read -r -p "Pilih menu [0-11]: " choice
    case "$choice" in
      1) action_smart_update || true ;;
      2) action_pull_only || true ;;
      3) action_apply_env || true ;;
      4) action_pin_tag "" || true ;;
      5) backup_database "spmb-cli" || true ;;
      6) action_rollback || true ;;
      7) action_status || true ;;
      8) action_init_setup || true ;;
      9)
        local m
        read -r -p "Masukkan mode sesi [auto / image / source, atau 0 untuk batal]: " m
        if is_cancel_input "$m"; then
          info "Mode tidak diubah."
        else
          case "$m" in
            auto|image|source)
              DEPLOY_MODE_OVERRIDE="$m"
              ok "Mode sesi diatur ke '${m}'."
              ;;
            *) warn "Mode tidak dikenal. Gunakan auto, image, source, atau 0 untuk batal." ;;
          esac
        fi
        ;;
      10) action_self_update || true ;;
      11) action_prune_docker || true ;;
      0|q|Q|batal|Batal)
        info "Keluar dari Terminal Updater."
        exit 0
        ;;
      *)
        warn "Pilihan tidak dikenal. Masukkan angka 0 hingga 11."
        ;;
    esac
  done
}

main() {
  cd "$SCRIPT_DIR"
  local action=""
  local pin_tag_arg=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --init) action="init" ;;
      --smart) action="smart" ;;
      --pull-only) action="pull" ;;
      --apply-env) action="apply_env" ;;
      --pin-tag)
        action="pin_tag"
        shift
        pin_tag_arg="${1:-}"
        ;;
      --mode)
        shift
        DEPLOY_MODE_OVERRIDE="${1:-}"
        case "$DEPLOY_MODE_OVERRIDE" in
          auto|image|source) ;;
          *)
            err "Nilai --mode harus: auto, image, atau source."
            exit 1
            ;;
        esac
        ;;
      --backup) action="backup" ;;
      --rollback) action="rollback" ;;
      --status) action="status" ;;
      --prune) action="prune" ;;
      --self-update) action="self_update" ;;
      -y|--yes) AUTO_YES=1 ;;
      -h|--help)
        print_help
        exit 0
        ;;
      *)
        err "Argumen tidak dikenal: $1"
        print_help
        exit 1
        ;;
    esac
    shift
  done

  if [[ -z "$action" && ! -f "$DOCKER_ENV_FILE" ]]; then
    if [[ -f "$LEGACY_DOCKER_ENV_FILE" ]]; then
      warn "Terdeteksi file lama $LEGACY_DOCKER_ENV_FILE tanpa $DOCKER_ENV_FILE di root."
      warn "Pindahkan dengan: mv $LEGACY_DOCKER_ENV_FILE $DOCKER_ENV_FILE"
    else
      action="init"
    fi
  fi

  case "$action" in
    "") interactive_menu ;;
    init) action_init_setup ;;
    smart) action_smart_update ;;
    pull) action_pull_only ;;
    apply_env) action_apply_env ;;
    pin_tag) action_pin_tag "$pin_tag_arg" ;;
    backup) backup_database "spmb-cli" ;;
    rollback) action_rollback ;;
    status) action_status ;;
    prune) action_prune_docker ;;
    self_update) action_self_update ;;
  esac
}

if [[ "${SPMB_UPDATER_SOURCE_ONLY:-0}" != "1" ]]; then
  main "$@"
fi
