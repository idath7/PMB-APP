#!/usr/bin/env bash
# ==============================================================================
# Portal Web SPMB — Terminal Updater Interaktif (Linux Docker Production)
# Pemakaian:
#   ./update.sh                  # Menu interaktif lengkap
#   ./update.sh --smart          # Smart Update (otomatis & cerdas)
#   ./update.sh --pull-only      # Hanya git pull --ff-only
#   ./update.sh --apply-env      # Terapkan perubahan .env (up -d)
#   ./update.sh --rebuild        # Full rebuild & migrate
#   ./update.sh --backup         # Backup database ke SPMB_BACKUPS_DIR
#   ./update.sh --rollback       # Rollback aman ke commit sebelumnya
#   ./update.sh --status         # Cek status Git, versi & container Docker
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="docker-compose.yml"
DOCKER_ENV_FILE=".env"
LEGACY_DOCKER_ENV_FILE="docker/.env"
LAST_GOOD_REF_FILE=".git/spmb-last-good-commit"
PREUPDATE_RETENTION=10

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
AUTO_STASH=0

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
    # Skip leading whitespace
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
      # Strip trailing inline comment starting with whitespace + #
      val="${val%%[[:space:]]#*}"
      val="${val%"${val##*[![:space:]]}"}"
    fi
    found="$val"
  done < "$env_path"

  printf '%s' "$found"
}

# Pure classifier for Smart Update decision matrix (easily unit-testable)
# Input: newline-separated file list on stdin
# Output globals: CHANGE_MODE (NONE|DOCS_ONLY|COMPOSE_ONLY|REBUILD_APP), HAS_MIGRATIONS (0|1), SELF_UPDATED (0|1)
classify_changes_from_list() {
  CHANGE_MODE="NONE"
  HAS_MIGRATIONS=0
  SELF_UPDATED=0

  local path
  while IFS= read -r path || [[ -n "$path" ]]; do
    path="${path%$'\r'}"
    [[ -z "$path" ]] && continue

    if [[ "$path" == "update.sh" ]]; then
      SELF_UPDATED=1
    fi
    if [[ "$path" == database/migrations/* ]]; then
      HAS_MIGRATIONS=1
    fi

    case "$path" in
      src/*|resources/*|database/*|lang/*|public/*|Cargo.toml|Cargo.lock|build.rs|CHANGELOG.md|package.json|package-lock.json|vite.config.ts|tsconfig.json|docker/Dockerfile)
        CHANGE_MODE="REBUILD_APP"
        ;;
      docker-compose.yml)
        if [[ "$CHANGE_MODE" != "REBUILD_APP" ]]; then
          CHANGE_MODE="COMPOSE_ONLY"
        fi
        ;;
      *)
        if [[ "$CHANGE_MODE" == "NONE" ]]; then
          CHANGE_MODE="DOCS_ONLY"
        fi
        ;;
    esac
  done
}

read_app_version() {
  if [[ -f "Cargo.toml" ]]; then
    local v
    v="$(sed -n 's/^version[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' Cargo.toml | head -n 1)"
    printf '%s' "${v:-unknown}"
  else
    printf 'unknown'
  fi
}

require_git_repo() {
  if ! command -v git >/dev/null 2>&1; then
    err "Perintah 'git' tidak ditemukan. Pasang git terlebih dahulu."
    exit 1
  fi
  if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    err "Direktori ini bukan repositori Git: $SCRIPT_DIR"
    exit 1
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
  if [[ ! -f "$DOCKER_ENV_FILE" ]]; then
    if [[ -f "$LEGACY_DOCKER_ENV_FILE" ]]; then
      err "File .env belum ditemukan di root proyek (terdeteksi file lama $LEGACY_DOCKER_ENV_FILE). Pindahkan dengan: mv $LEGACY_DOCKER_ENV_FILE $DOCKER_ENV_FILE"
    else
      err "File $DOCKER_ENV_FILE belum ditemukan di root proyek. Salin dulu dari docker/.env.example (cp docker/.env.example .env)."
    fi
    return 1
  fi
  return 0
}

current_branch() {
  git symbolic-ref --short HEAD 2>/dev/null || printf 'DETACHED'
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

handle_dirty_worktree() {
  local dirty
  dirty="$(git status --porcelain)"
  [[ -z "$dirty" ]] && return 0

  warn "Terdeteksi perubahan lokal yang belum di-commit:"
  printf '%s\n' "$dirty"
  printf '\n'

  if [[ "$AUTO_STASH" == "1" ]]; then
    local msg="spmb-auto-stash-$(date +%Y%m%d-%H%M%S)"
    git stash push -u -m "$msg"
    ok "Perubahan lokal disimpan sementara ke git stash ($msg)."
    return 0
  fi

  if [[ "$AUTO_YES" == "1" ]]; then
    err "Working tree kotor. Gunakan --auto-stash atau bersihkan perubahan lokal secara manual."
    return 1
  fi

  printf 'Pilih tindakan untuk perubahan lokal:\n'
  printf '  [1] Simpan sementara ke git stash & lanjutkan update\n'
  printf '  [2] Batalkan update\n'
  local choice
  read -r -p "Pilihan [1/2]: " choice
  case "$choice" in
    1)
      local msg="spmb-updater-stash-$(date +%Y%m%d-%H%M%S)"
      git stash push -u -m "$msg"
      ok "Perubahan lokal diamankan ke stash ($msg). Pulihkan kapan saja dengan 'git stash list'."
      return 0
      ;;
    *)
      info "Update dibatalkan oleh pengguna."
      return 1
      ;;
  esac
}

ensure_compose_valid() {
  info "Memvalidasi konfigurasi $COMPOSE_FILE & $DOCKER_ENV_FILE..."
  if ! docker compose -f "$COMPOSE_FILE" config --quiet; then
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
  if [[ -z "$backups_dir" ]]; then
    err "SPMB_BACKUPS_DIR belum diisi pada $DOCKER_ENV_FILE."
    return 1
  fi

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
  require_git_repo
  local branch commit ver ahead_behind
  branch="$(current_branch)"
  commit="$(git rev-parse --short HEAD 2>/dev/null || printf '-')"
  ver="$(read_app_version)"

  printf '\n%s=== STATUS PORTAL WEB SPMB ===%s\n' "$C_BOLD" "$C_RESET"
  printf '  Versi Aplikasi : v%s\n' "$ver"
  printf '  Branch / Commit: %s (%s)\n' "$branch" "$commit"

  if git fetch --quiet origin 2>/dev/null; then
    local upstream="origin/${branch}"
    if git rev-parse --verify "$upstream" >/dev/null 2>&1; then
      local behind ahead
      behind="$(git rev-list --count "HEAD..${upstream}" 2>/dev/null || printf '0')"
      ahead="$(git rev-list --count "${upstream}..HEAD" 2>/dev/null || printf '0')"
      printf '  Remote Origin  : %s commit di belakang, %s commit di depan (%s)\n' "$behind" "$ahead" "$upstream"
    fi
  else
    warn "Tidak dapat menghubungi origin saat ini (mode offline atau auth belum siap)."
  fi

  local dirty_cnt
  dirty_cnt="$(git status --porcelain | wc -l | tr -d ' ')"
  printf '  Perubahan Lokal: %s berkas\n' "$dirty_cnt"

  if [[ -f "$LAST_GOOD_REF_FILE" ]]; then
    printf '  Jejak Rollback : %s\n' "$(cat "$LAST_GOOD_REF_FILE")"
  fi

  printf '\n'
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1 && [[ -f "$DOCKER_ENV_FILE" ]]; then
    if docker compose -f "$COMPOSE_FILE" config --quiet 2>/dev/null; then
      ok "docker compose config: VALID"
    else
      warn "docker compose config: GAGAL (cek $DOCKER_ENV_FILE)"
    fi
    docker compose -f "$COMPOSE_FILE" ps
  else
    warn "Docker belum aktif atau $DOCKER_ENV_FILE belum disiapkan."
  fi
  printf '\n'
}

action_pull_only() {
  require_git_repo
  local branch
  branch="$(current_branch)"
  if [[ "$branch" == "DETACHED" ]]; then
    err "HEAD dalam kondisi detached. Pindah ke branch main dulu: git checkout main"
    return 1
  fi

  handle_dirty_worktree || return 1
  info "Mengambil pembaruan dari origin/${branch} (hanya pull, tanpa sentuh container)..."
  git fetch origin "$branch"

  local old_head
  old_head="$(git rev-parse HEAD)"
  local behind
  behind="$(git rev-list --count "HEAD..origin/${branch}")"
  if [[ "$behind" == "0" ]]; then
    ok "Kode lokal sudah paling baru (v$(read_app_version), $(git rev-parse --short HEAD))."
    return 0
  fi

  printf '%s\n' "$old_head" > "$LAST_GOOD_REF_FILE"
  git pull --ff-only origin "$branch"
  ok "Pull selesai: $(git rev-parse --short "$old_head") -> $(git rev-parse --short HEAD) (v$(read_app_version))."
  warn "Container Docker tidak disentuh. Jalankan opsi [3] atau [4] bila ingin menerapkan ke produksi."
}

action_apply_env() {
  require_docker_compose || return 1
  ensure_compose_valid || return 1
  info "Menerapkan perubahan $DOCKER_ENV_FILE (up -d tanpa rebuild image)..."
  docker compose -f "$COMPOSE_FILE" up -d
  wait_for_app_healthy
}

action_full_rebuild() {
  local no_cache="${1:-0}"
  require_docker_compose || return 1
  ensure_compose_valid || return 1

  if [[ "$no_cache" == "1" ]]; then
    info "Membangun ulang image penuh tanpa cache (docker compose build --no-cache)..."
    docker compose -f "$COMPOSE_FILE" build --no-cache
    docker compose -f "$COMPOSE_FILE" up -d
  else
    info "Membangun ulang image & memulai ulang stack (up -d --build)..."
    docker compose -f "$COMPOSE_FILE" up -d --build
  fi

  info "Menjalankan migrasi database (spmb migrate --force)..."
  docker compose -f "$COMPOSE_FILE" exec -T app spmb migrate --force
  wait_for_app_healthy
  ok "Full rebuild & migrasi selesai (v$(read_app_version))."
}

action_smart_update() {
  require_git_repo
  require_docker_compose || return 1
  ensure_compose_valid || return 1

  local branch
  branch="$(current_branch)"
  if [[ "$branch" == "DETACHED" ]]; then
    err "HEAD dalam kondisi detached. Pindah ke branch main dulu: git checkout main"
    return 1
  fi

  handle_dirty_worktree || return 1

  info "Memeriksa pembaruan di origin/${branch}..."
  git fetch origin "$branch"

  local old_head new_head behind
  old_head="$(git rev-parse HEAD)"
  new_head="$(git rev-parse "origin/${branch}")"
  behind="$(git rev-list --count "${old_head}..${new_head}")"

  if [[ "$behind" == "0" ]]; then
    ok "Aplikasi sudah berada di versi terbaru (v$(read_app_version), $(git rev-parse --short HEAD))."
    docker compose -f "$COMPOSE_FILE" ps
    return 0
  fi

  printf '\n%sDitemukan %s commit baru pada origin/%s:%s\n' "$C_BOLD" "$behind" "$branch" "$C_RESET"
  git log --oneline "${old_head}..${new_head}" | sed 's/^/  • /'
  printf '\n'

  local diff_list
  diff_list="$(git diff --name-only "${old_head}..${new_head}")"
  classify_changes_from_list <<< "$diff_list"

  info "Analisis Smart Update: mode=${CHANGE_MODE}, migrasi_baru=${HAS_MIGRATIONS}, self_update=${SELF_UPDATED}"
  if ! confirm_prompt "Lanjutkan Smart Update sekarang?"; then
    info "Smart Update dibatalkan."
    return 0
  fi

  # Backup DB automatically BEFORE pulling/migrating when new migrations are present
  if [[ "$HAS_MIGRATIONS" == "1" ]]; then
    info "Terdeteksi file migrasi baru di database/migrations/ -> menjalankan backup DB otomatis..."
    backup_database "spmb-preupdate" || {
      err "Backup otomatis sebelum migrasi gagal. Update dihentikan demi keamanan data."
      return 1
    }
  fi

  printf '%s\n' "$old_head" > "$LAST_GOOD_REF_FILE"
  info "Menarik kode terbaru (git pull --ff-only origin ${branch})..."
  git pull --ff-only origin "$branch"

  case "$CHANGE_MODE" in
    NONE|DOCS_ONLY)
      ok "Hanya dokumentasi/tes yang berubah — tidak perlu rebuild atau restart container."
      ;;
    COMPOSE_ONLY)
      info "Hanya docker-compose.yml berubah -> menjalankan docker compose up -d..."
      ensure_compose_valid || return 1
      docker compose -f "$COMPOSE_FILE" up -d
      wait_for_app_healthy
      ;;
    REBUILD_APP)
      info "Kode aplikasi/aset/Dockerfile berubah -> menjalankan docker compose up -d --build..."
      ensure_compose_valid || return 1
      docker compose -f "$COMPOSE_FILE" up -d --build
      if [[ "$HAS_MIGRATIONS" == "1" ]]; then
        info "Menjalankan migrasi database baru (spmb migrate --force)..."
        docker compose -f "$COMPOSE_FILE" exec -T app spmb migrate --force
      fi
      wait_for_app_healthy
      ;;
  esac

  ok "Smart Update selesai! Versi aktif sekarang: v$(read_app_version) ($(git rev-parse --short HEAD))"
  if [[ "$SELF_UPDATED" == "1" ]]; then
    info "Catatan: skrip update.sh ikut diperbarui; pembaruan skrip berlaku pada pemanggilan berikutnya."
  fi
}

action_rollback() {
  require_git_repo
  require_docker_compose || return 1
  handle_dirty_worktree || return 1

  local suggested=""
  if [[ -f "$LAST_GOOD_REF_FILE" ]]; then
    suggested="$(cat "$LAST_GOOD_REF_FILE")"
  fi

  printf '\n%s=== ROLLBACK AMAN KE COMMIT SEBELUMNYA ===%s\n' "$C_BOLD" "$C_RESET"
  printf '5 commit terakhir pada branch ini:\n'
  git log -n 5 --oneline | sed 's/^/  • /'
  printf '\n'
  if [[ -n "$suggested" ]]; then
    info "Commit sebelum update terakhir: ${suggested} ($(git log -1 --oneline "$suggested" 2>/dev/null || printf 'tidak ditemukan'))"
  fi

  local target
  read -r -p "Masukkan hash commit tujuan rollback [${suggested:-batal}]: " target
  target="${target:-$suggested}"
  if [[ -z "$target" ]]; then
    info "Rollback dibatalkan."
    return 0
  fi
  if ! git cat-file -e "${target}^{commit}" 2>/dev/null; then
    err "Commit '${target}' tidak valid."
    return 1
  fi

  warn "PENTING: Rollback kode TIDAK membatalkan perubahan skema database secara otomatis."
  local backups_dir
  backups_dir="$(read_docker_env_var "SPMB_BACKUPS_DIR" "$DOCKER_ENV_FILE" || true)"
  if [[ -n "$backups_dir" ]]; then
    local latest_bak
    latest_bak="$(ls -1t "${backups_dir}"/*.sql.gz 2>/dev/null | head -n 1 || true)"
    if [[ -n "$latest_bak" ]]; then
      info "Backup terbaru di server: ${latest_bak}"
      info "Jika perlu restore DB: gunzip -c \"${latest_bak}\" | docker compose -f ${COMPOSE_FILE} exec -T postgres sh -c 'psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -v ON_ERROR_STOP=1'"
    fi
  fi

  local confirm_word
  read -r -p "Ketik tepat 'ROLLBACK' untuk memindahkan kode ke ${target}: " confirm_word
  if [[ "$confirm_word" != "ROLLBACK" ]]; then
    info "Rollback dibatalkan."
    return 0
  fi

  git reset --hard "$target"
  info "Membangun ulang container sesuai commit ${target}..."
  docker compose -f "$COMPOSE_FILE" up -d --build
  wait_for_app_healthy
  ok "Rollback selesai ke $(git rev-parse --short HEAD) (v$(read_app_version))."
}

print_help() {
  cat <<'EOF'
Portal Web SPMB — Terminal Updater (Linux Docker Production)

Pemakaian:
  ./update.sh                   Buka menu interaktif
  ./update.sh --smart           Smart Update otomatis (deteksi diff + auto-backup bila ada migrasi)
  ./update.sh --pull-only       Hanya git pull --ff-only tanpa sentuh container
  ./update.sh --apply-env       Validasi & terapkan .env (docker compose up -d)
  ./update.sh --rebuild         Build ulang image + up -d + migrate --force
  ./update.sh --rebuild-no-cache Build ulang tanpa cache + up -d + migrate --force
  ./update.sh --backup          Backup database pg_dump (.sql.gz) ke SPMB_BACKUPS_DIR
  ./update.sh --rollback        Rollback aman ke commit sebelumnya
  ./update.sh --status          Tampilkan status Git, versi aplikasi & container Docker

Opsi tambahan:
  -y, --yes         Lewati konfirmasi interaktif
  --auto-stash      Simpan perubahan lokal ke git stash secara otomatis jika kotor
  -h, --help        Tampilkan bantuan ini
EOF
}

interactive_menu() {
  while true; do
    local ver branch commit
    ver="$(read_app_version)"
    branch="$(current_branch)"
    commit="$(git rev-parse --short HEAD 2>/dev/null || printf '-')"

    printf '\n%s================================================================%s\n' "$C_CYAN" "$C_RESET"
    printf '  %sPortal Web SPMB — Terminal Updater (v%s)%s\n' "$C_BOLD" "$ver" "$C_RESET"
    printf '%s================================================================%s\n' "$C_CYAN" "$C_RESET"
    printf '  Branch : %s   | Commit : %s\n' "$branch" "$commit"
    printf '%s----------------------------------------------------------------%s\n' "$C_DIM" "$C_RESET"
    printf '  [1] Smart Update (Otomatis & Cerdas — Direkomendasikan)\n'
    printf '  [2] Hanya Pull Kode (git pull --ff-only, tanpa sentuh container)\n'
    printf '  [3] Terapkan Perubahan .env (config + up -d tanpa rebuild)\n'
    printf '  [4] Full Rebuild & Migrasi (up -d --build + migrate --force)\n'
    printf '  [5] Backup Database Sekarang (pg_dump -> SPMB_BACKUPS_DIR)\n'
    printf '  [6] Rollback ke Commit Sebelumnya (aman, tanpa hapus data DB)\n'
    printf '  [7] Cek Status, Versi & Container (Diagnostik Stack)\n'
    printf '  [0] Keluar\n'
    printf '%s================================================================%s\n' "$C_CYAN" "$C_RESET"

    local choice
    read -r -p "Pilih menu [0-7]: " choice
    case "$choice" in
      1) action_smart_update || true ;;
      2) action_pull_only || true ;;
      3) action_apply_env || true ;;
      4) action_full_rebuild 0 || true ;;
      5) backup_database "spmb-cli" || true ;;
      6) action_rollback || true ;;
      7) action_status || true ;;
      0|q|Q)
        info "Keluar dari Terminal Updater."
        exit 0
        ;;
      *)
        warn "Pilihan tidak dikenal. Masukkan angka 0 hingga 7."
        ;;
    esac
  done
}

main() {
  cd "$SCRIPT_DIR"
  local action=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --smart) action="smart" ;;
      --pull-only) action="pull" ;;
      --apply-env) action="apply_env" ;;
      --rebuild) action="rebuild" ;;
      --rebuild-no-cache) action="rebuild_nocache" ;;
      --backup) action="backup" ;;
      --rollback) action="rollback" ;;
      --status) action="status" ;;
      -y|--yes) AUTO_YES=1 ;;
      --auto-stash) AUTO_STASH=1 ;;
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

  case "$action" in
    "") interactive_menu ;;
    smart) action_smart_update ;;
    pull) action_pull_only ;;
    apply_env) action_apply_env ;;
    rebuild) action_full_rebuild 0 ;;
    rebuild_nocache) action_full_rebuild 1 ;;
    backup) backup_database "spmb-cli" ;;
    rollback) action_rollback ;;
    status) action_status ;;
  esac
}

if [[ "${SPMB_UPDATER_SOURCE_ONLY:-0}" != "1" ]]; then
  main "$@"
fi
