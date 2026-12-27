<#
.SYNOPSIS
    Terminal Updater Interaktif Portal Web SPMB untuk Windows Lokal / FlyEnv.
.EXAMPLE
    .\update-local.ps1              # Menu interaktif
    .\update-local.ps1 -Smart       # Smart Update lokal otomatis
    .\update-local.ps1 -PullOnly    # Hanya git pull --ff-only
    .\update-local.ps1 -Rebuild     # Build penuh (Frontend + Rust) & migrasi
    .\update-local.ps1 -MigrateOnly # Jalankan migrasi tertunda saja
    .\update-local.ps1 -Status      # Cek status Git, versi & layanan lokal
#>
param(
    [switch]$Smart,
    [switch]$PullOnly,
    [switch]$Rebuild,
    [switch]$MigrateOnly,
    [switch]$Status,
    [switch]$Yes
)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

# Tambahkan toolchain Rust FlyEnv ke PATH sesi ini bila tersedia (via FLYENV_RUST_DIR atau deteksi otomatis)
$flyRustBase = $env:FLYENV_RUST_DIR
if (-not $flyRustBase) {
    $searchRoots = @()
    if ($env:LOCALAPPDATA) { $searchRoots += (Join-Path $env:LOCALAPPDATA "Programs\FlyEnv-Data\app\rust") }
    foreach ($drv in (Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Root -match '^[A-Z]:\\$' })) {
        $searchRoots += (Join-Path $drv.Root "AppData\Local\Programs\FlyEnv-Data\app\rust")
    }
    foreach ($root in ($searchRoots | Select-Object -Unique)) {
        if (Test-Path $root) {
            $found = Get-ChildItem -Path $root -Directory -ErrorAction SilentlyContinue |
                Sort-Object Name -Descending |
                Where-Object { Test-Path (Join-Path $_.FullName "cargo\bin\cargo.exe") } |
                Select-Object -First 1
            if ($found) { $flyRustBase = $found.FullName; break }
        }
    }
}
if ($flyRustBase) {
    $flyCargo = Join-Path $flyRustBase "cargo\bin"
    $flyRustc = Join-Path $flyRustBase "rustc\bin"
    if (Test-Path $flyCargo) {
        $env:PATH = "$flyCargo;$flyRustc;$env:PATH"
    }
}

function Write-Info([string]$Msg) { Write-Host "[INFO] $Msg" -ForegroundColor Cyan }
function Write-Ok([string]$Msg)   { Write-Host "[OK] $Msg" -ForegroundColor Green }
function Write-Warn([string]$Msg) { Write-Host "[PERINGATAN] $Msg" -ForegroundColor Yellow }
function Write-Err([string]$Msg)  { Write-Host "[GALAT] $Msg" -ForegroundColor Red }

function Get-AppVersion {
    if (Test-Path "Cargo.toml") {
        $match = Select-String -Path "Cargo.toml" -Pattern '^version\s*=\s*"([^"]+)"' | Select-Object -First 1
        if ($match) { return $match.Matches[0].Groups[1].Value }
    }
    return "unknown"
}

function Get-CurrentBranch {
    $b = git symbolic-ref --short HEAD 2>$null
    if ($LASTEXITCODE -eq 0 -and $b) { return $b.Trim() }
    return "DETACHED"
}

function Confirm-Action([string]$Question) {
    if ($Yes) { return $true }
    $ans = Read-Host "$Question [y/N]"
    return ($ans -match '^(y|ya)$')
}

function Resolve-DirtyWorktree {
    $dirty = git status --porcelain
    if (-not $dirty) { return $true }

    Write-Warn "Terdeteksi perubahan lokal yang belum di-commit:"
    $dirty | ForEach-Object { Write-Host "  $_" }
    Write-Host ""
    if ($Yes) {
        Write-Err "Working tree kotor. Bersihkan atau stash perubahan lokal terlebih dahulu."
        return $false
    }

    Write-Host "Pilih tindakan:"
    Write-Host "  [1] Simpan sementara ke git stash & lanjutkan update"
    Write-Host "  [2] Batalkan update"
    $pick = Read-Host "Pilihan [1/2]"
    if ($pick -eq "1") {
        $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
        git stash push -u -m "spmb-local-stash-$stamp"
        if ($LASTEXITCODE -ne 0) { return $false }
        Write-Ok "Perubahan lokal diamankan ke git stash."
        return $true
    }
    Write-Info "Update dibatalkan."
    return $false
}

function Ensure-SpmbBinaryUnlocked {
    while ($true) {
        $procs = Get-Process -Name "spmb" -ErrorAction SilentlyContinue
        if (-not $procs) { return $true }

        Write-Warn "Proses server spmb.exe sedang berjalan (PID: $(($procs.Id) -join ', '))."
        Write-Host "Windows mengunci file target\debug\spmb.exe selama server masih aktif." -ForegroundColor Yellow
        if ($Yes) {
            Write-Err "Hentikan server spmb.exe terlebih dahulu sebelum menjalankan build ulang."
            return $false
        }
        Write-Host "  [1] Sudah saya tutup window servernya - periksa ulang"
        Write-Host "  [2] Hentikan proses spmb.exe sekarang & lanjutkan build"
        Write-Host "  [3] Batalkan proses build"
        $ans = Read-Host "Pilihan [1/2/3]"
        switch ($ans) {
            "1" { continue }
            "2" {
                $procs | Stop-Process -Force -ErrorAction SilentlyContinue
                Start-Sleep -Milliseconds 600
                continue
            }
            default {
                Write-Info "Build dibatalkan (server tetap berjalan)."
                return $false
            }
        }
    }
}

function Invoke-Migrate {
    $binaryPath = Join-Path $PSScriptRoot "target\debug\spmb.exe"
    if (Test-Path $binaryPath) {
        Write-Info "Menjalankan migrasi database (spmb.exe migrate)..."
        & $binaryPath migrate
    } else {
        Write-Info "Menjalankan migrasi database (cargo run -- migrate)..."
        cargo run -- migrate
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Err "Migrasi database gagal. Pastikan PostgreSQL lokal aktif."
        return $false
    }
    Write-Ok "Migrasi database selesai."
    return $true
}

function Invoke-Status {
    $ver = Get-AppVersion
    $branch = Get-CurrentBranch
    $commit = (git rev-parse --short HEAD 2>$null)
    $dirtyCount = @(git status --porcelain).Count

    Write-Host ""
    Write-Host "=== STATUS LOKAL PORTAL WEB SPMB ===" -ForegroundColor Cyan
    Write-Host "  Versi Aplikasi : v$ver"
    Write-Host "  Branch / Commit: $branch ($commit)"
    Write-Host "  Perubahan Lokal: $dirtyCount berkas"

    git fetch --quiet origin 2>$null
    if ($LASTEXITCODE -eq 0 -and $branch -ne "DETACHED") {
        $behind = git rev-list --count "HEAD..origin/$branch" 2>$null
        $ahead = git rev-list --count "origin/$branch..HEAD" 2>$null
        Write-Host "  Remote Origin  : $behind commit di belakang, $ahead commit di depan (origin/$branch)"
    } else {
        Write-Warn "Tidak dapat mengecek origin saat ini (offline / belum terhubung)."
    }

    $running = Get-Process -Name "spmb" -ErrorAction SilentlyContinue
    if ($running) {
        Write-Host "  Server Lokal   : BERJALAN (PID: $(($running.Id) -join ', '))" -ForegroundColor Green
    } else {
        Write-Host "  Server Lokal   : Tidak aktif" -ForegroundColor DarkGray
    }
    Write-Host ""
}

function Invoke-PullOnly {
    $branch = Get-CurrentBranch
    if ($branch -eq "DETACHED") {
        Write-Err "HEAD dalam kondisi detached. Pindah ke branch main dulu: git checkout main"
        return
    }
    if (-not (Resolve-DirtyWorktree)) { return }

    Write-Info "Mengambil pembaruan dari origin/$branch (hanya pull)..."
    git fetch origin $branch
    if ($LASTEXITCODE -ne 0) { Write-Err "git fetch gagal."; return }

    $behind = [int](git rev-list --count "HEAD..origin/$branch")
    if ($behind -eq 0) {
        Write-Ok "Kode lokal sudah paling baru (v$(Get-AppVersion))."
        return
    }

    git pull --ff-only origin $branch
    if ($LASTEXITCODE -ne 0) { Write-Err "git pull --ff-only gagal."; return }
    Write-Ok "Pull selesai! Versi sekarang: v$(Get-AppVersion) ($(git rev-parse --short HEAD))."
}

function Invoke-FullRebuild {
    if (-not (Ensure-SpmbBinaryUnlocked)) { return }
    Write-Info "Membangun aset frontend (npm run build)..."
    npm run build
    if ($LASTEXITCODE -ne 0) { Write-Err "Build frontend gagal."; return }

    Write-Info "Membangun binary server Rust (cargo build)..."
    cargo build
    if ($LASTEXITCODE -ne 0) { Write-Err "Build Rust gagal."; return }

    [void](Invoke-Migrate)
    Write-Ok "Full rebuild & migrasi selesai (v$(Get-AppVersion))."
}

function Invoke-SmartUpdate {
    $branch = Get-CurrentBranch
    if ($branch -eq "DETACHED") {
        Write-Err "HEAD dalam kondisi detached. Pindah ke branch main dulu: git checkout main"
        return
    }
    if (-not (Resolve-DirtyWorktree)) { return }

    Write-Info "Memeriksa pembaruan dari origin/$branch..."
    git fetch origin $branch
    if ($LASTEXITCODE -ne 0) { Write-Err "git fetch gagal."; return }

    $oldHead = (git rev-parse HEAD).Trim()
    $newHead = (git rev-parse "origin/$branch").Trim()
    $behind = [int](git rev-list --count "$oldHead..$newHead")
    if ($behind -eq 0) {
        Write-Ok "Aplikasi sudah paling baru (v$(Get-AppVersion), $(git rev-parse --short HEAD))."
        return
    }

    Write-Host ""
    Write-Host "Ditemukan $behind commit baru:" -ForegroundColor Yellow
    git log --oneline "$oldHead..$newHead" | ForEach-Object { Write-Host "  * $_" }
    Write-Host ""

    $changed = @(git diff --name-only "$oldHead..$newHead")
    $needNpmCi = ($changed | Where-Object { $_ -eq "package-lock.json" }).Count -gt 0
    $needFeBuild = ($changed | Where-Object { $_ -match '^(resources/|package\.json$|package-lock\.json$|vite\.config\.ts$|tsconfig\.json$)' }).Count -gt 0
    $needCargoBuild = ($changed | Where-Object { $_ -match '^(src/|Cargo\.toml$|Cargo\.lock$|build\.rs$|CHANGELOG\.md$|lang/|database/)' }).Count -gt 0
    $needMigrate = ($changed | Where-Object { $_ -match '^database/migrations/' }).Count -gt 0

    Write-Info "Rencana Smart Update: npm_ci=$needNpmCi, fe_build=$needFeBuild, cargo_build=$needCargoBuild, migrate=$needMigrate"
    if (-not (Confirm-Action "Lanjutkan Smart Update lokal sekarang?")) {
        Write-Info "Smart Update dibatalkan."
        return
    }

    if ($needCargoBuild -and -not (Ensure-SpmbBinaryUnlocked)) { return }

    git pull --ff-only origin $branch
    if ($LASTEXITCODE -ne 0) { Write-Err "git pull --ff-only gagal."; return }

    if ($needNpmCi) {
        Write-Info "package-lock.json berubah -> menjalankan npm ci..."
        npm ci
        if ($LASTEXITCODE -ne 0) { Write-Err "npm ci gagal."; return }
    }
    if ($needFeBuild) {
        Write-Info "Aset frontend berubah -> menjalankan npm run build..."
        npm run build
        if ($LASTEXITCODE -ne 0) { Write-Err "npm run build gagal."; return }
    }
    if ($needCargoBuild) {
        Write-Info "Kode backend berubah -> menjalankan cargo build..."
        cargo build
        if ($LASTEXITCODE -ne 0) { Write-Err "cargo build gagal."; return }
    }
    if ($needMigrate) {
        [void](Invoke-Migrate)
    }
    if (-not $needNpmCi -and -not $needFeBuild -and -not $needCargoBuild -and -not $needMigrate) {
        Write-Ok "Hanya dokumentasi/skrip yang berubah - tidak perlu build ulang."
    }

    Write-Ok "Smart Update lokal selesai! Versi aktif: v$(Get-AppVersion) ($(git rev-parse --short HEAD))."
}

if ($Smart) { Invoke-SmartUpdate; exit 0 }
if ($PullOnly) { Invoke-PullOnly; exit 0 }
if ($Rebuild) { Invoke-FullRebuild; exit 0 }
if ($MigrateOnly) { [void](Invoke-Migrate); exit 0 }
if ($Status) { Invoke-Status; exit 0 }

while ($true) {
    $ver = Get-AppVersion
    $branch = Get-CurrentBranch
    $commit = (git rev-parse --short HEAD 2>$null)
    Write-Host ""
    Write-Host "================================================================" -ForegroundColor Cyan
    Write-Host "  Portal Web SPMB - Terminal Updater Lokal (v$ver)" -ForegroundColor White
    Write-Host "================================================================" -ForegroundColor Cyan
    Write-Host "  Branch : $branch   | Commit : $commit"
    Write-Host "----------------------------------------------------------------" -ForegroundColor DarkGray
    Write-Host "  [1] Smart Update Lokal (Otomatis & Cerdas - Direkomendasikan)"
    Write-Host "  [2] Hanya Pull Kode (git pull --ff-only)"
    Write-Host "  [3] Full Rebuild (Frontend + Rust) & Migrasi"
    Write-Host "  [4] Jalankan Migrasi Database Tertunda (spmb.exe migrate)"
    Write-Host "  [5] Cek Status Git, Versi & Server Lokal"
    Write-Host "  [0] Keluar"
    Write-Host "================================================================" -ForegroundColor Cyan

    $choice = Read-Host "Pilih menu [0-5]"
    switch ($choice) {
        "1" { Invoke-SmartUpdate }
        "2" { Invoke-PullOnly }
        "3" { Invoke-FullRebuild }
        "4" { [void](Invoke-Migrate) }
        "5" { Invoke-Status }
        "0" { Write-Info "Keluar dari Terminal Updater."; break }
        default { Write-Warn "Pilihan tidak valid. Masukkan angka 0 hingga 5." }
    }
    if ($choice -eq "0") { break }
}
