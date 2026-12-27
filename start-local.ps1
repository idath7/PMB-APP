<#
.SYNOPSIS
    Launcher lokal Portal Web SPMB (Windows / FlyEnv).
.EXAMPLE
    .\start-local.ps1              # Jalankan migrasi tertunda (otomatis) & server lokal (http://127.0.0.1:8000)
    .\start-local.ps1 -Lan         # Aktifkan akses jaringan LAN (bind 0.0.0.0:8000)
    .\start-local.ps1 -WithQueue   # Jalankan server + worker antrean (OpenWA)
    .\start-local.ps1 -Rebuild     # Build ulang Rust & frontend, jalankan migrasi, lalu start server
    .\start-local.ps1 -SkipMigrate # Lewati pengecekan migrasi otomatis saat start
    .\start-local.ps1 -Dev         # Mode pengembangan live-reload (Vite + Rust + Queue)
#>
param(
    [switch]$WithQueue,
    [switch]$Migrate,
    [switch]$SkipMigrate,
    [switch]$Rebuild,
    [switch]$Dev,
    [switch]$Lan,
    [string]$HostAddr = "127.0.0.1",
    [int]$Port = 8000
)

if ($Lan) {
    $HostAddr = "0.0.0.0"
}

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

Write-Host ""
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "   Portal Web SPMB - Local Server Launcher" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "Workspace : $PSScriptRoot"
Write-Host "URL Lokal : http://${HostAddr}:${Port}"
Write-Host ""

# 1. Pastikan PostgreSQL lokal aktif (port 5432)
$pgCheck = New-Object System.Net.Sockets.TcpClient
try {
    $iar = $pgCheck.BeginConnect("127.0.0.1", 5432, $null, $null)
    $connected = $iar.AsyncWaitHandle.WaitOne(1200, $false)
    if (-not $connected -or -not $pgCheck.Connected) {
        throw "Tidak terhubung"
    }
    $pgCheck.EndConnect($iar)
    Write-Host "[OK] PostgreSQL 127.0.0.1:5432 aktif." -ForegroundColor Green
} catch {
    Write-Host "[PERINGATAN] PostgreSQL di 127.0.0.1:5432 belum merespons." -ForegroundColor Yellow
    Write-Host "             Pastikan layanan PostgreSQL sudah dijalankan di FlyEnv terlebih dahulu." -ForegroundColor Yellow
    Write-Host ""
} finally {
    $pgCheck.Close()
}

# 2. Mode Dev (Vite + Rust + Queue live reload)
if ($Dev) {
    Write-Host "[INFO] Menjalankan mode pengembangan (npm run dev)..." -ForegroundColor Cyan
    npm run dev
    exit $LASTEXITCODE
}

$binaryPath = Join-Path $PSScriptRoot "target\debug\spmb.exe"
$manifestPath = Join-Path $PSScriptRoot "public\build\manifest.json"

# 3. Build frontend jika belum ada atau diminta -Rebuild
if ($Rebuild -or -not (Test-Path $manifestPath)) {
    Write-Host "[BUILD] Membangun aset frontend (npm run build)..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[GAGAL] Build frontend gagal." -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

# 4. Build binary Rust jika belum ada atau diminta -Rebuild
if ($Rebuild -or -not (Test-Path $binaryPath)) {
    Write-Host "[BUILD] Membangun binary server Rust (cargo build)..." -ForegroundColor Cyan
    cargo build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[GAGAL] Build Rust gagal." -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

# 5. Jalankan migrasi database tertunda secara otomatis (aman & idempoten, kecuali -SkipMigrate)
if (-not $SkipMigrate -or $Migrate) {
    Write-Host "[DB] Memeriksa & menjalankan migrasi database..." -ForegroundColor Cyan
    & $binaryPath migrate
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[GAGAL] Migrasi database gagal. Pastikan PostgreSQL lokal aktif." -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

# 6. Opsional: jalankan queue worker (OpenWA) di proses terpisah
$queueProc = $null
if ($WithQueue) {
    Write-Host "[QUEUE] Menjalankan queue worker latar belakang..." -ForegroundColor Cyan
    $queueProc = Start-Process -FilePath $binaryPath -ArgumentList "queue:work" -WorkingDirectory $PSScriptRoot -NoNewWindow -PassThru
}

Write-Host ""
if ($HostAddr -eq "0.0.0.0") {
    Write-Host "[START] Menjalankan server SPMB untuk akses LOKAL & LAN (0.0.0.0:${Port})" -ForegroundColor Green
    Write-Host "        Lokal : http://127.0.0.1:${Port}" -ForegroundColor Cyan
    $lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        Select-Object -ExpandProperty IPAddress -Unique
    foreach ($ip in $lanIps) {
        Write-Host "        LAN   : http://${ip}:${Port}" -ForegroundColor Green
    }
    Write-Host "        Tips  : Jika perangkat lain belum bisa terhubung, izinkan TCP ${Port} (Private) di Windows Firewall." -ForegroundColor DarkGray
} else {
    Write-Host "[START] Menjalankan server SPMB di http://${HostAddr}:${Port}" -ForegroundColor Green
}
Write-Host "        Tekan Ctrl+C untuk menghentikan server." -ForegroundColor DarkGray
Write-Host ""

try {
    $env:SERVER_HOST = $HostAddr
    $env:SERVER_PORT = "$Port"
    & $binaryPath serve --host $HostAddr --port $Port
} finally {
    if ($queueProc -and -not $queueProc.HasExited) {
        Write-Host "`n[STOP] Menghentikan queue worker..." -ForegroundColor Yellow
        Stop-Process -Id $queueProc.Id -Force -ErrorAction SilentlyContinue
    }
}
