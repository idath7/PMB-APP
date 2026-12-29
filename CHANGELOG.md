# Changelog

Seluruh perubahan penting pada **Portal Web SPMB** dicatat pada dokumen ini mengikuti standar [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`).

## [1.35.0] - 2026-12-29

### Ditambahkan
- **Galeri Template Banner Informasi Siap Pakai & Dapat Disesuaikan (8 Template + 8 Tema Aksen 100% Offline):**
  - Menambahkan 8 template Banner Informasi siap pakai (*Informasi Biaya / Pendaftaran Gratis*, *Beasiswa Prestasi & Keringanan*, *Pengingat Jadwal Gelombang Aktif*, *Panduan Persiapan Berkas*, *Pilihan Jurusan & Fasilitas*, *Ekstrakurikuler & Pembinaan Bakat*, *Bantuan Pendaftaran di Sekretariat*, dan *Cek Status Verifikasi / Pusat FAQ*) yang otomatis menyesuaikan nama sekolah, jadwal gelombang aktif, status biaya pendaftaran, fitur pengumuman, serta penjurusan.
  - Menambahkan modal **Template Siap Pakai** di **Kelola Halaman Portal → Banner Informasi** dengan filter kategori, pratinjau visual kartu banner, tombol **Sesuaikan & Simpan** (untuk ubah judul, deskripsi, tautan, warna, atau poster foto sebelum simpan), serta **Pasang Langsung** 1 klik (menghormati batas 10 banner).
  - Memperluas tema aksen & pola dekoratif SVG inline Banner Informasi dari 5 menjadi **8 tema** (*Teal*, *Emerald*, *Oranye*, *Coral*, *Navy*, *Indigo*, *Samudra*, *Emas*) lengkap dengan **Pratinjau Langsung Banner**, tombol **Isi dari Template**, dan 8 swatch warna cepat di modal editor — tampil identik dengan halaman beranda portal publik.

## [1.34.0] - 2026-12-29

### Ditambahkan
- **Galeri Template Hero Slider Siap Pakai & Dapat Disesuaikan (8 Template + 8 Tema Visual 100% Offline):**
  - Menambahkan 8 template Hero Slider siap pakai (*Pembukaan Resmi SPMB*, *Daftar Online Cepat dari HP*, *Pilihan Jurusan & Peminatan*, *Generasi Berkarakter & Berakhlak*, *Jalur Prestasi & Beasiswa*, *Kompetensi Praktik & Siap Masa Depan*, *Info Gelombang & Jadwal Aktif*, dan *Transparansi & Layanan Panitia*) yang otomatis menyesuaikan nama sekolah, jenjang, jadwal gelombang aktif, serta status fitur pengumuman/penjurusan.
  - Menambahkan modal **Template Siap Pakai** di **Kelola Halaman Portal → Hero Slider** lengkap dengan filter kategori, pratinjau visual 16:9, tombol **Sesuaikan & Simpan** (masuk form editor agar bebas diubah teks, tombol, warna, maupun foto), serta **Pasang Langsung** 1 klik.
  - Memperluas pilihan tema visual & pola dekorasi SVG inline dari 4 menjadi **8 tema** (*Teal Modern*, *Navy Akademik*, *Emerald Islami*, *Oranye Hangat*, *Indigo Prestasi*, *Marun Vokasi*, *Samudra Digital*, dan *Zamrud Emas*) yang tervalidasi penuh di backend dan tampil identik antara pratinjau langsung di modal editor, galeri template, maupun halaman beranda portal publik.

## [1.33.4] - 2026-12-29

### Diperbaiki
- **Penghilangan Pergeseran Tata Letak (*Layout Shift*) & Kedipan Saat Modal/Popup Dibuka dan Ditutup:**
  - Memisahkan siklus penguncian gulir (`useLayoutEffect` berdasarkan `mounted`) dari listener tombol `Escape` pada `AppModal` sehingga penutupan modal tidak lagi melepas-dan-mengunci ulang scrollbar dua kali selama animasi fade-out `200ms`.
  - Menambahkan kompensasi lebar scrollbar presisi (`window.innerWidth - document.documentElement.clientWidth`) secara sinkron pada `body` serta elemen `fixed` (navbar atas, tombol pengaturan tampilan, tombol kembali ke atas, dan widget helpdesk) sehingga tampilan halaman tidak lagi bergeser ke kanan/kiri saat modal dibuka maupun ditutup.
  - Mempertahankan isi teks `ConfirmDialog` selama animasi penutupan berlangsung agar tinggi dialog konfirmasi tidak langsung menyusut sebelum selesai memudar.

## [1.33.3] - 2026-12-29

### Diperbaiki
- **Penghapusan Strip "Lanjutkan Terakhir Dilihat" di Halaman Dashboard Admin:**
  - Menghapus blok banner *Lanjutkan Terakhir Dilihat* dari halaman Dashboard agar tata letak Dashboard kembali bersih seperti semula, sementara seluruh fungsi `session lastview` (redirect login, memori tab/filter, & riwayat di navbar) tetap berjalan normal.

## [1.33.2] - 2026-12-29

### Diperbaiki
- **Tampilan Foto Profil Lebih Besar, Tajam & Interaktif:**
  - Memperbesar avatar pada halaman **Profil Saya** (Panel Panitia & Portal Calon Murid) dari `96×96 px` menjadi `160×160 px` (mobile) / `192×192 px` (desktop) dengan header gradien yang lebih proporsional serta fitur klik foto untuk membuka pratinjau penuh (`360×360 px`) di dalam modal kustom.
  - Memperbesar avatar pada top navbar panel admin (`30×30 px` → `36×36 px`), drawer mobile (`32×32 px` → `40×40 px` dan menampilkan foto profil), serta tombol profil pada header Portal Calon Murid (`20×20 px` → `24×24 px`).

## [1.33.1] - 2026-12-29

### Diperbaiki
- **Resize Manual `<textarea>` Menyeluruh di Seluruh Halaman Aplikasi:**
  - Menghapus pengunci tinggi `flex-1` (`flex-basis: 0%`) pada kartu **Template Pesan WhatsApp Otomatis** di **Pengaturan → WhatsApp (OpenWA)** serta menambahkan `items-start` pada grid kartu dan tinggi awal nyaman (`rows={4}`, `min-h-[96px]`) agar setiap kotak template bisa ditarik/diperbesar secara bebas tanpa tertahan atau menarik kartu sebelahnya.
  - Mengaktifkan pengubahan ukuran manual dua arah (`resize: both` dengan batas aman `max-width: 100%` dan `overflow: auto`) secara menyeluruh untuk seluruh kolom teks panjang (`<textarea>`) di panel administrasi maupun portal pendaftar agar tetap aman tanpa luapan horizontal di layar HP (`360px–430px`).

## [1.33.0] - 2026-12-29

### Ditambahkan
- **Optimalisasi `session lastview` Menyeluruh di Seluruh Halaman Aplikasi (23 Halaman Admin + 2 Halaman Pendaftar):**
  - Menambahkan migrasi PostgreSQL 19+ (`last_working_url` & `recent_views_json` pada `user_preferences`) untuk menyimpan jejak halaman kerja non-beranda terakhir serta riwayat hingga **15 menu unik per base-path** tanpa menambah tabel baru dan dengan 0 penulisan DB tambahan saat URL tidak berubah.
  - Menambahkan endpoint sinkronisasi ringan terproteksi CSRF & rate-limit (`PUT/DELETE /admin/preferences/last-view` dan `PUT/DELETE /preferences/last-view`) agar perpindahan tab, langkah wizard, pilihan item, filter, dan paginasi client-side langsung tersimpan ke sesi dan database.
  - Menerapkan **Guard 4-Lapis (`resolve_safe_last_view_url`)** pada seluruh alur autentikasi Admin & Pendaftar (login kata sandi, OTP WhatsApp, pemilih akun, serta redirect pengguna yang sudah masuk): sanitasi anti *open redirect* & batas role, verifikasi permission RBAC aktif, verifikasi modul aktif (Pembayaran, Seleksi, Daftar Ulang, Jurusan), serta verifikasi eksistensi & `scoped_major_id` untuk rute detail `/admin/registrations/{id}` agar login ulang tidak pernah mendarat di `403` maupun `404`.
  - Menghadirkan **Memori Per-Menu pada Sidebar & Tombol Kembali** (pindah antar menu otomatis memulihkan filter/tab terakhir menu tujuan; klik ulang menu yang sedang aktif mereset ke tampilan awal; breadcrumb & tombol Kembali di Detail Pendaftar serta Profil Peserta mengarah ke URL terakhir menu induknya).
  - Menambahkan **Dropdown Riwayat Terakhir Dilihat** (5 halaman terakhir + waktu relatif + tombol *Bersihkan*) pada top navbar desktop & drawer mobile, **Strip "Lanjutkan Terakhir Dilihat"** di Dashboard Admin, serta **pemulihan posisi scroll global** berbasis `sessionStorage` yang dibersihkan otomatis saat logout.
  - Menyelaraskan sinkronisasi URL & `lastview` pada seluruh halaman client-state: Kelola Portal (`?tab=`), Pengaturan (`?tab=`), Kelola Formulir (`?tab=&section=&q=`), Jalur & Syarat (`?track=&tab=`), Hak Akses & Role (`?role=`), Akun Panitia (`?q=`), Daftar Ulang (`?status=&q=&page=`), Seleksi (`?decision=&q=&page=`), Backup & Restore (`?source=&q=&page=&per_page=`), Profil Admin/Peserta (`?tab=biodata|password`), dan Portal Pendaftar (`?step=1..5`).

### Diubah
- **Redesain Menu Navigasi Halaman Kelola Halaman Portal (`Admin/PortalManager`):**
  - Mengganti bilah 9 tab horizontal yang meluap di luar layar dengan **Panel Menu Kiri Vertikal Sticky (`248px`) terkelompok dalam 4 kategori** (*Visual & Sorotan*, *Konten Halaman*, *Tampilan & Gaya*, *Lokasi & Pencarian*) sehingga seluruh 9 bagian langsung terlihat sekaligus di desktop tanpa scroll horizontal.
  - Merapikan penamaan menu yang tumpang tindih (*Alur, Periode & Program* → *Periode & Program*, *Tampilan, Font & Navbar* → *Tipografi & Navbar*, *Helpdesk WA, FAQ & Kontak* → *Helpdesk & FAQ*), menambahkan badge jumlah item & titik status aktif, header bagian aktif + tombol **Simpan Perubahan** cepat di bagian atas, serta indikator perubahan belum disimpan (`isDirty`).
  - Pada layar HP/tablet (`360px–430px`), mengganti gulir horizontal dengan komponen `CustomSelect` (searchable) + bar navigasi cepat `Bagian X / 9` (`<` / `>`) tanpa *overflow* horizontal dan tanpa `<select>` bawaan browser.

## [1.32.1] - 2026-12-29

### Diperbaiki
- **Label Sidebar `Tapel & Gelombang` Tidak Terpotong:**
  - Mengembalikan label menu sidebar menjadi **`Tapel & Gelombang`** agar muat utuh pada lebar sidebar `240px` tanpa terpotong elipsis (`Tahun Ajaran & Gelomba...`).

## [1.32.0] - 2026-12-29

### Ditambahkan
- **Fitur Upload & Restore Backup Database (`.sql.gz` / `.sql`) Khusus Super Admin:**
  - Menambahkan endpoint `POST /admin/backups/upload` (simpan berkas unggahan tervalidasi ke daftar arsip server) dan `POST /admin/backups/upload-restore` (unggah, buat cadangan darurat pra-restore otomatis, lalu pulihkan database secara atomik dalam satu transaksi) lengkap dengan `LimitUploads` (`55 MB`), `Timeout` (`180` detik), rate limiting, serta pencatatan `audit_logs`.
  - Validasi keamanan mendalam pada berkas unggahan: cek ekstensi & *magic bytes* gzip/UTF-8, perlindungan anti *gzip bomb* (batas unggah `50 MB`, batas dekompresi SQL `100 MB`), verifikasi struktur SQL sebelum penulisan atomik (`.tmp` → `rename`), dan nama berkas sepenuhnya ditentukan server (`spmb-upload-*`).
  - Menambahkan tombol dan modal **Unggah & Pulihkan Arsip Backup** (dropzone seret-lepas, pilihan mode *Simpan ke Daftar Arsip* atau *Unggah & Pulihkan Langsung*, konfirmasi wajib `RESTORE DATABASE`, progress bar unggahan, dan filter sumber `Unggahan Lokal`) serta memperjelas label sidebar menjadi **`Backup & Restore`**.

## [1.31.1] - 2026-12-29

### Diperbaiki
- **Pemulihan Footer Stack Teknologi (`AdminEngineFooter`):**
  - Mengembalikan lencana stack teknologi (`Laravel Rust · React · TypeScript · PostgreSQL`) pada footer panel administrasi dan halaman autentikasi seperti semula.

## [1.31.0] - 2026-12-29

### Ditambahkan
- **Relasi Fleksibel Gelombang ↔ Jalur Pendaftaran (`wave_tracks`):**
  - Menambahkan tabel pivot `wave_tracks` (PostgreSQL 19+) beserta validasi penuh di pendaftaran calon murid, input siswa manual panitia, pembuatan draf otomatis saat registrasi akun, dan Matriks Kuota.
  - Pada modal **Tambah/Edit Jalur**, panitia dapat membiarkan jalur berlaku untuk **Semua Gelombang** (default fleksibel) atau membatasinya pada gelombang tertentu saja.
  - Tabel Gelombang di panel administrasi, daftar Jalur, serta kartu Jadwal Gelombang di Portal Publik kini langsung menampilkan keterkaitan Gelombang ↔ Jalur; dropdown Jalur di formulir pendaftaran otomatis tersaring sesuai Gelombang yang dipilih.
- **Kontrol Terpadu Layanan Cek Status & Pengumuman Publik di Pengaturan Alur:**
  - Saklar **Layanan Cek Status & Pengumuman Publik** kini tersedia langsung di **Pengaturan → Alur Penerimaan** (tersinkron 2 arah dengan Kelola Halaman Portal) dan terhubung otomatis dengan preset alur (**Terima Langsung** / **Otomatis Diterima** menonaktifkan seleksi & pengumuman publik secara bawaan; **Seleksi & Perangkingan** mengaktifkannya).

### Diperbaiki
- **Penyelarasan Otomatis Fitur Pengumuman Publik pada Instalasi Bersih:**
  - Instalasi produksi baru dan migrasi instalasi produksi `v1.30.0` yang tidak mengaktifkan Modul Seleksi maupun tanggal pengumuman gelombang kini otomatis menonaktifkan widget **Cek Status & Hasil Seleksi** di beranda portal publik sehingga tidak muncul tanpa diaktifkan.
  - Ketika fitur cek status publik diaktifkan tanpa Modul Seleksi, seluruh judul, tombol, dan status pada Hero, Navbar, Helpdesk, dan halaman `/cek-status` menggunakan bahasa **Cek Status Pendaftaran** (tanpa istilah *Hasil Seleksi* / *Lolos Seleksi*).
- **Standardisasi Bahasa Antarmuka Profesional & Penghapusan Label Teknis:**
  - Menghapus seluruh nama stack teknologi internal dari footer panel administrasi dan halaman autentikasi (hanya menampilkan hak cipta sekolah dan tombol versi aplikasi).
  - Merapikan menu sidebar menjadi **`Tahun Ajaran & Gelombang`** serta **`Pembayaran`** (tidak lagi terpotong `Pembayaran (Opsi...` dan bebas label internal `(Opsional)`).
  - Menyeragamkan istilah **`Biaya Pendaftaran`** (menggantikan inkonsistensi *Biaya Formulir*), label **`Gratis`**, serta **`Jalur Pendaftaran`** di seluruh panel administrasi, portal pendaftar, autentikasi, dan portal publik.

## [1.30.2] - 2026-12-29

### Diubah
- **Halaman & Modal Jalur Pendaftaran Adaptif Terhadap Modul Aktif (`Admin/Tracks` & Portal Publik):**
  - Opsi **"Bebas biaya pendaftaran (Gratis Rp 0) meski gelombang berbayar"** dan lencana **Bebas Biaya** pada halaman Jalur otomatis disembunyikan ketika **Modul Pembayaran** nonaktif (mode Gratis Rp 0).
  - Tab **Komponen Nilai & Bobot**, judul/deskripsi bobot seleksi, serta opsi **limpahan Pilihan Jurusan 2** otomatis disembunyikan ketika **Modul Seleksi & Perangkingan** nonaktif; opsi **Maks Pilihan Jurusan** otomatis mengikuti saklar **Pilihan Jurusan / Peminatan**.
  - Menambahkan tampilan kosong yang jelas pada daftar Jalur dan tabel Syarat Berkas saat belum ada data, serta menyelaraskan bagian Panduan Jalur pada Portal Publik agar tidak menampilkan kartu bobot seleksi kosong saat modul seleksi nonaktif.

## [1.30.1] - 2026-12-29

### Diubah
- **Form & Tabel Gelombang Pendaftaran Lebih Fleksibel (`Tahun Ajaran & Gelombang SPMB`):**
  - Input **Tanggal Pengumuman** serta **Mulai/Selesai Daftar Ulang** tidak lagi ditampilkan paksa pada modal Tambah/Edit Gelombang — kini tersembunyi di balik saklar opsional (**nonaktif secara default**) dan mengikuti status saklar modul terkait di Pengaturan Alur & Portal.
  - Bagian **Biaya Pendaftaran & Daftar Ulang** di modal Gelombang otomatis disembunyikan saat **Modul Pembayaran** nonaktif (mode Gratis Rp 0), serta dilindungi validasi sisi server agar status berbayar tidak tersimpan ketika modul pembayaran mati.
  - Kolom **Pengumuman** dan **Biaya** pada tabel Gelombang otomatis menyesuaikan data & modul aktif, dilengkapi tampilan kosong yang jelas saat Tahun Ajaran atau Gelombang belum dibuat.
  - Pada halaman Portal Publik dan sinkronisasi Linimasa, kartu **Pengumuman Hasil** dan **Daftar Ulang** otomatis disembunyikan bila modul nonaktif atau tanggal belum ditetapkan, sehingga tidak lagi memunculkan label kaku *"Menyusul"*.

### Diperbaiki
- **Validasi Rentang Tanggal Daftar Ulang & Keterbacaan Input Tanggal:**
  - Menambahkan validasi server agar **Selesai Daftar Ulang** tidak boleh mendahului **Mulai Daftar Ulang** ketika keduanya diisi.
  - Tata letak **Tgl Buka Daftar** & **Tgl Tutup Daftar** kini memakai 2 kolom lapang dengan tanggal bawaan dinamis sehingga placeholder kalender tidak lagi terpotong di desktop maupun layar ponsel.

## [1.30.0] - 2026-12-28

### Ditambahkan
- **Pengaturan Awal Super Admin & Instalasi Produksi 100% Bersih Tanpa Data Contoh:**
  - Pada instalasi produksi baru (`APP_ENV=production`) yang belum memiliki akun Super Admin, akses pertama ke aplikasi otomatis diarahkan ke halaman **Pengaturan Awal Sistem (`/setup`)** untuk mengisi identitas sekolah/lembaga serta membuat akun Super Admin utama dengan validasi kata sandi kuat dan penguncian otomatis permanen setelah selesai.
  - Menyediakan perintah terminal **`spmb admin:setup`** sebagai alternatif pembuatan akun Super Admin pertama melalui CLI.
  - Menambahkan kartu panduan langkah awal di Dashboard Panel Administrasi yang tampil otomatis hanya saat Tahun Ajaran, Jurusan, dan Jalur masih kosong.

### Diubah
- **Penghapusan Total Akun & Data Contoh pada Mode Produksi:**
  - Pada mode produksi, tidak ada lagi akun bawaan dengan kata sandi lemah (`superadmin@spmb.local`, `admin@spmb.local`, `verifikator@spmb.local`), tidak ada Tahun Ajaran/Gelombang/Jurusan/Jalur/Kuota contoh, serta tidak ada slide, banner, jadwal 2026, maupun program unggulan contoh pada portal publik.
  - Setup otomatis `./update.sh --init` dan panduan deploy produksi kini hanya menyiapkan peran/hak akses inti dan formulir standar, lalu mengarahkan pengelola membuat akun Super Admin pertama.

## [1.29.3] - 2026-12-28

### Diperbaiki
- **Perbaikan Login, Logout & Navigasi Tidak Merespons saat Diakses via HTTP IP Server:**
  - Enkripsi riwayat navigasi browser dan header `Cross-Origin-Opener-Policy` kini aktif otomatis hanya pada koneksi aman (`HTTPS` atau `localhost`/`127.0.0.1`), sehingga akses lewat alamat IP server HTTP biasa (`http://<IP>:<PORT>`) tidak lagi membeku saat login/logout dan tidak memunculkan peringatan browser maupun keharusan muat ulang manual.

## [1.29.2] - 2026-12-28

### Diperbaiki
- **Tampilan & Data Bawaan Netral untuk Semua Jenjang:**
  - Menghapus label bawaan `SMK Negeri Portal SPMB` dan jenjang bawaan `SMK` menjadi netral (`Sekolah / Lembaga` dan `Umum`) agar langsung cocok untuk SD, MI, SMP, MTs, SMA, MA, SMK, Pesantren, PKBM, maupun lembaga pendidikan lain (pilihan jenjang `SMK` tetap tersedia di Pengaturan; nama/jenjang yang sudah diubah sendiri tidak ditimpa).
  - Menetralkan contoh program awal (`REG`, `UNG`, `BHS`, `SAI`), deskripsi izin jurusan, dan judul/placeholder halaman **Master Jurusan / Program / Peminatan**.

## [1.29.1] - 2026-12-28

### Diperbaiki
- **Perbaikan `400 Bad Request` saat Akses via IP Server / Multi-Domain di Produksi:**
  - Sebelumnya, proteksi bawaan `TrustHosts` di mode produksi menolak semua host selain `APP_URL` sehingga akses lewat IP server (`http://<IP>:<PORT>`), `127.0.0.1:<PORT>`, atau domain tambahan menghasilkan `400 Bad Request` pada `/` dan `/favicon.ico`.
  - Sekarang ketika `APP_URL` diset `http://localhost` (atau kosong), seluruh domain/IP yang sah otomatis diizinkan untuk mendukung akses fleksibel & multi-domain; ketika `APP_URL` dikunci ke satu domain, domain tersebut, subdomainnya, dan `localhost`/`127.0.0.1` (healthcheck `/up`) tetap lolos.
  - Menambahkan pengaturan opsional `TRUSTED_HOSTS` di `.env` bagi pengelola server yang ingin membatasi daftar domain secara ketat.

## [1.29.0] - 2026-12-28

### Ditambahkan
- **Dukungan Multi-Domain Otomatis (`APP_URL=http://localhost`):**
  - Saat `APP_URL` dibiarkan `http://localhost` (atau kosong), aplikasi otomatis menyesuaikan alamat **QR Code** (kartu peserta, surat diterima, formulir cetak, halaman verifikasi), **SEO / Open Graph / Canonical URL**, dan flag keamanan **cookie HTTPS** mengikuti domain yang sedang dibuka pengunjung (aman di balik reverse proxy).
  - Setup Wizard `./update.sh --init` kini meminta `APP_PORT` terlebih dahulu dan menawarkan `Enter` langsung untuk mode fleksibel multi-domain otomatis (`http://localhost`, tanpa mengulang `APP_PORT`), sambil tetap menerima domain tetap bila diinginkan.
  - Fallback alamat lokal otomatis membaca `APP_PORT` (lalu `SERVER_PORT`), tanpa port tetap `8000`.

## [1.28.0] - 2026-12-28

### Ditambahkan
- **Mode Deploy Docker Hybrid Fleksibel (`update.sh` — `--mode auto|image|source`):**
  - Otomatis mendeteksi lingkungan server tanpa konfigurasi tambahan: folder minimal (`docker-compose.yml` + `update.sh`) memakai **Zero-Clone GHCR (`image`)**, sedangkan folder repositori lengkap (`.git` + `src/` + `docker/docker-compose.build.yml`) memakai **Smart Source Build (`source`)**.
  - Pada mode `source`, pembaruan otomatis mengklasifikasikan file berubah: pembaruan dokumentasi/skrip selesai instan tanpa rebuild/restart, perubahan `docker-compose.yml` cukup `up -d`, perubahan migrasi otomatis backup database sebelum `migrate --force`, dan mendukung *stash* interaktif bila ada perubahan lokal.
  - Setup Wizard `--init`, `--pull-only`, `--apply-env`, `--status`, dan menu `[9]` mendukung kedua mode secara terpadu.

### Ditingkatkan
- **Percepatan Build Image Docker (`docker/Dockerfile`):**
  - Lapisan dependensi Rust sekarang dikompilasi terpisah dan disimpan di cache (efektif baik di GitHub Actions `type=gha` maupun build lokal VPS mode `source`), sehingga perubahan kode aplikasi tidak lagi mengompilasi ulang seluruh dependensi dari nol.

## [1.27.2] - 2026-12-28

### Ditambahkan
- **Setup Wizard Otomatis di `./update.sh` (`--init`):**
  - Saat `.env` belum ada di server, menjalankan `./update.sh` otomatis memandu setup singkat (cukup isi `APP_URL`, `APP_PORT` dengan cek bentrok port otomatis, dan mode akses reverse proxy).
  - Otomatis membuat `APP_KEY`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, file `.env` (`chmod 600`), folder `./data/*` beserta hak aksesnya, lalu menjalankan `docker compose pull`, `up -d`, `spmb migrate --force`, `spmb db:seed --force`, dan verifikasi healthcheck `/up` tanpa perlu mengedit `.env` atau menjalankan `openssl` manual.

## [1.27.1] - 2026-12-28

### Diperbaiki
- **Default Otomatis Folder Data Docker (`./data/*`):**
  - Mengisi default siap pakai pada `docker-compose.yml`, `docker/.env.example`, dan `update.sh` (`SPMB_STORAGE_DIR=./data/storage`, `SPMB_PG_DATA_DIR=./data/postgres`, `SPMB_REDIS_DATA_DIR=./data/redis`, `SPMB_BACKUPS_DIR=./data/backups`) sehingga operator tidak lagi direpotkan mengisi 4 path manual atau terkena error `mkdir: cannot create directory ''` (tetap bisa diubah ke path lain kapan saja).

## [1.27.0] - 2026-12-28

### Ditambahkan
- **Deploy Produksi Docker Zero-Clone (Pre-Built Image GHCR):**
  - Menambahkan workflow GitHub Actions (`.github/workflows/docker-publish.yml`) yang otomatis mem-build dan mempublikasikan image `linux/amd64` siap pakai ke **`ghcr.io/idath7/pmb-app`** setiap kali ada pembaruan di `main` atau tag versi `v*` (lengkap dengan tag `:latest`, versi aplikasi `Cargo.toml`, dan `:sha-*`).
  - Mengubah `docker-compose.yml` menjadi **mode image siap pakai** sehingga server produksi **tidak perlu `git clone` seluruh source code web** — cukup 2 file (`docker-compose.yml` + `.env`, dan opsional `update.sh`).
  - Menyediakan override opsional `docker/docker-compose.build.yml` bagi pengelola yang sengaja ingin mem-build image sendiri dari source code.

### Diubah
- **Terminal Updater Zero-Clone (`update.sh`) & Dokumentasi:**
  - Memperbarui `update.sh` agar bekerja **tanpa ketergantungan `git`** di server produksi (`docker compose pull`, backup PostgreSQL otomatis sebelum ganti container, pin versi image `--pin-tag`, rollback via digest/tag sebelumnya, dan diagnostik versi container).
  - Menambahkan `SPMB_IMAGE`, `SPMB_IMAGE_TAG`, dan `SPMB_PULL_POLICY` pada `docker/.env.example`, serta memperbarui panduan `docs/DEPLOY_DOCKER.md`, `docker/REVERSE_PROXY_SSE.md`, dan `README.md`.

## [1.26.2] - 2026-12-28

### Diperbaiki
- **Audit Penuh & Pembersihan Variabel `.env` Docker Produksi (Nol Variabel Pajangan):**
  - `docker-compose.yml` kini otomatis merangkai `REDIS_URL` berautentikasi saat `REDIS_PASSWORD` diisi dan `REDIS_URL` dikosongkan (tanpa harus mengetik sandi dua kali), sambil tetap menolak (*fail-fast*) bila `REDIS_URL` ditulis manual tanpa sandi.
  - Menonaktifkan variabel tidak terpakai/non-aktif dari baris aktif template `docker/.env.example` (`INERTIA_SSR`, `MAIL_MAILER`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `RESEND_API_KEY`, `FILESYSTEM_DISK`) serta memperjelas prioritas `APP_NAME`, `LOG_DAILY_DAYS`, `TRUSTED_PROXIES`, dan `OPENWA_*` sesuai kode aktual aplikasi.
  - Menambahkan penjaga tes otomatis agar variabel non-aktif tidak masuk kembali ke `docker/.env.example`.

## [1.26.1] - 2026-12-28

### Diubah
- **Standarisasi Lokasi `.env` & `docker-compose.yml` di Folder Root Proyek:**
  - Memindahkan `docker/docker-compose.yml` ke `docker-compose.yml` di folder root proyek sehingga file environment produksi kembali ke lokasi standar **`.env` di folder root** (cukup jalankan `cp docker/.env.example .env` lalu `docker compose up -d --build` tanpa flag `-f` maupun `--env-file`).
  - Memperbarui `update.sh` (termasuk peringatan otomatis bila terdeteksi file lama `docker/.env`), perintah pemulihan backup di `/admin/backups`, panduan deploy (`docs/DEPLOY_DOCKER.md`, `docker/REVERSE_PROXY_SSE.md`, `README.md`), dan pemeriksaan keamanan environment.

## [1.26.0] - 2026-12-28

### Ditambahkan
- **Sistem Alur Penerimaan Fleksibel & Modular di Menu Pengaturan (Tab "Alur Penerimaan"):**
  - Sekolah kini dapat memilih 3 gaya alur penerimaan sesuai kebijakan masing-masing: **Terima Langsung Panitia** (bawaan — ringkas tanpa seleksi & perangkingan), **Otomatis Diterima** (calon murid langsung masuk daftar Murid Diterima begitu formulir terkirim), atau **Seleksi & Perangkingan** (untuk sekolah bersyarat tes/nilai/ranking).
  - Menyediakan 5 saklar modular independen: **Modul Seleksi & Perangkingan** (nonaktif secara default), **Modul Daftar Ulang**, **Pilihan Jurusan / Peminatan**, **Pembatasan Kuota Ketat** (nonaktif secara default agar kuota menjadi informasi tanpa menghambat penerimaan), serta **Izinkan Terima dari Status Draft**.
  - Menambahkan dukungan jenjang sekolah lengkap (**SD, MI, SMP, MTs, SMA, MA, SMK, Pesantren, PKBM, dan Umum**).
- **Aksi Terima Cepat, Ceklis Terima Massal & Input Manual Langsung Diterima:**
  - Menambahkan tombol **Terima** 1-klik langsung di setiap baris tabel **Data Pendaftar**, kotak ceklis untuk **Terima Terpilih (Massal)** sekaligus dalam satu tindakan, opsi status awal **Langsung Diterima** pada **Input Siswa Manual**, serta kebebasan mengubah maupun membatalkan status diterima dari panel detail oleh panitia pemegang hak akses verifikasi.
- **Fleksibilitas NISN & Sekolah Tanpa Jurusan:**
  - Membuka kunci kolom **NISN** di **Kelola Formulir** agar sekolah dapat mengaturnya sebagai opsional atau disembunyikan, serta memungkinkan pendaftaran, penetapan diterima, dan cetak Surat Keterangan Diterima tanpa wajib memilih jurusan bagi sekolah non-penjurusan (seperti SD/MI/SMP/MTs).

### Diperbaiki
- **Navigasi & Antarmuka Adaptif Tanpa Istilah Berlebihan:**
  - Menu **Seleksi & Perangkingan**, **Matriks Kuota**, **Daftar Ulang**, **Jurusan / Peminatan**, kotak input nilai, dan kolom skor kini otomatis tersembunyi saat modulnya dinonaktifkan agar panel panitia maupun portal calon murid lebih bersih.
  - Merapikan seluruh label, status, dokumen ekspor Excel/PDF, dan notifikasi agar lugas tanpa pengulangan kata "Resmi" (**Murid Diterima**, **Diterima**, **Tetapkan Diterima**).

## [1.25.0] - 2026-12-28

### Ditambahkan
- **Menu & Halaman Khusus "Murid Resmi Diterima" (`/admin/accepted`):**
  - Menyediakan direktori khusus bagi calon murid yang telah valid resmi diterima (baik berstatus Diterima maupun Daftar Ulang Sah) lengkap dengan 4 kartu KPI, filter otomatis Gelombang / Jurusan Diterima / Jalur / Status Daftar Ulang / Pencarian, pagination server-side dengan baris kustom, tautan cepat cetak SKL & Formulir PDF, serta ekspor **Excel (`.xlsx`)** dan **PDF multi-halaman** khusus daftar murid baru resmi diterima (mematuhi pembatasan jurusan & pencatatan riwayat aktivitas).
- **Penetapan Resmi Diterima Langsung di Detail Pendaftar (`/admin/registrations/{id}`):**
  - Panitia yang memiliki hak akses finalisasi seleksi kini dapat menetapkan calon murid **Resmi Diterima** secara langsung melalui dialog pilih jurusan diterima (lengkap dengan informasi keterisian kuota, pengecekan pembayaran wajib bila aktif, catatan panitia, opsi persetujuan melampaui kuota, pencatatan riwayat aktivitas, serta pengiriman notifikasi portal & WhatsApp) — tetap kompatibel penuh bersama alur **Seleksi & Perangkingan**.
- **Filter Gabungan "Resmi Diterima (Semua)" di Verifikasi Pendaftar (`/admin/registrations`):**
  - Menambahkan pilihan filter gabungan **Resmi Diterima (Semua)** dan menempatkan status diterima di urutan teratas dropdown agar langsung terlihat jelas tanpa perlu menggulir ke bawah.

## [1.24.0] - 2026-12-28

### Keamanan
- **Sanitasi Penuh Data Profil Sekolah di Halaman Publik & Pendaftar:**
  - Memisahkan data profil publik sekolah dari konfigurasi internal sehingga alamat server WhatsApp internal, nama sesi gateway, daftar nomor/grup WA panitia penerima notifikasi, daftar pengecualian nomor WA kolektif, serta status fitur OTP panitia tidak pernah dikirim ke halaman publik (`/`, `/cek-status`, `/verifikasi`), portal pendaftar (`/portal`), maupun dashboard panitia umum.
- **Proteksi Anti-Eskalasi Hak Akses & Batas Akun Panitia:**
  - Mencegah admin non-Super Admin menetapkan role Super Admin atau memberikan izin di atas kewenangan akunnya sendiri saat mengelola akun panitia maupun role, memblokir penyuntingan role Super Admin, serta memastikan endpoint manajemen panitia tidak dapat menargetkan akun peserta.
- **Pembatasan Jurusan Menyeluruh pada Laporan & Pembayaran:**
  - Menegakkan batas cakupan jurusan langsung pada query database untuk halaman ringkasan laporan, ekspor Excel/PDF, daftar tagihan pembayaran, unduhan bukti transfer, dan verifikasi pembayaran.
- **Penguatan Pembatasan Laju Permintaan (Rate Limiting):**
  - Menambahkan pembatasan laju permintaan pada halaman verifikasi QR publik serta lapisan perlindungan tambahan per alamat IP pada jalur masuk peserta dan panitia.

### Diubah & Dioptimalkan
- **Agregasi SQL Langsung & Filter Cakupan Fleksibel di Dashboard Panitia (`/admin`):**
  - Mengubah perhitungan KPI, grafik per jurusan/jalur, dan 8 pendaftar terbaru di Dashboard menjadi agregasi langsung di database dengan pemakaian memori konstan untuk skala ribuan pendaftar.
  - Menambahkan pemilih cakupan data fleksibel di Dashboard: **Tahun Ajaran Aktif (Semua Gelombang)** sebagai default, **Semua Tahun Ajaran**, atau **filter per Gelombang** yang otomatis memuat ulang tanpa tombol manual.
- **Optimasi Performa Laporan, Daftar Ulang, & Pemuatan Halaman:**
  - Pratinjau halaman Laporan kini menghitung ringkasan langsung di database tanpa membaca aset cetak PDF atau merakit baris ekspor Excel di awal; filter gelombang & jurusan pada Laporan dan Daftar Ulang dipindahkan ke database; query autentikasi peran/hak akses & beranda publik kini dijalankan paralel bersama 4 index komposit baru pada database.

## [1.23.2] - 2026-12-28

### Diubah
- **Pembaruan Base Image Docker Produksi & CI ke Versi Terbaru / Active LTS:**
  - Memperbarui `docker/Dockerfile` dari Debian 12 (`bookworm-slim`) & Node.js 22 ke **Node.js 26 Active LTS (`node:26-trixie-slim`)**, **Rust 1.x Stable terbaru (`rust:1-slim-trixie`)**, dan **Debian 13 Stable (`debian:trixie-slim`)** dengan paket **`libssl3t64`** (transisi `time64` Debian 13).
  - Memperbarui layanan Redis di `docker/docker-compose.yml` dari `redis:7-alpine` ke **`redis:8-alpine`** (selaras bersama `postgres:19-alpine` terbaru berbasis Alpine 3.25).
  - Menyelaraskan `.github/workflows/ci.yml` ke **Node.js 26 Active LTS** (`node-version: 26`), memperbarui dokumentasi Docker (`README.md`, `docker/.env.example`, `docker/REVERSE_PROXY_SSE.md`), serta menambah assertion anti-regresi versi base image di `tests/session_lastview_and_security.rs`.

## [1.23.1] - 2026-12-27

### Diperbaiki
- **Kepatuhan Penuh `cargo clippy --all-targets -- -D warnings` (GitHub Actions CI Hijau):**
  - Membersihkan seluruh 67 peringatan `clippy` (Rust `1.100.1`) di seluruh kode aplikasi dan 27 berkas tes, termasuk merapikan komentar modul `src/support/digits.rs`, menyederhanakan signature `src/actions/seo.rs` (`BaseHeadSpec` & `SubpageHeadSpec`), dan mengganti tuple kompleks pada `src/http/handlers/admin/form_fields.rs` dengan struct `FieldSyncUpdate`.

## [1.23.0] - 2026-12-27

### Ditambahkan
- **Terminal Updater Interaktif Lintas OS (`update.sh`, `update-local.ps1`, `update-local.bat`):**
  - Menambahkan skrip `./update.sh` (Linux Docker Production, LF, executable) dengan menu interaktif dan flag CLI (`--smart`, `--pull-only`, `--apply-env`, `--rebuild`, `--rebuild-no-cache`, `--backup`, `--rollback`, `--status`):
    - **Smart Update:** deteksi perubahan file Git (`DOCS_ONLY` tanpa restart, `COMPOSE_ONLY` `up -d`, `REBUILD_APP` `up -d --build`), parser `docker/.env` aman tanpa `source`/`eval`, guard working tree kotor (stash sementara / batal), backup PostgreSQL otomatis `pg_dump` (`.sql.gz`, rotasi 10 berkas terbaru) sebelum migrasi baru, validasi `docker compose config`, dan verifikasi healthcheck `/up`.
    - **Hanya Pull**, **Terapkan `docker/.env`**, **Full Rebuild & Migrasi**, **Backup Manual**, **Rollback Aman** (dengan konfirmasi `ROLLBACK` & petunjuk restore DB), serta **Diagnostik Stack**.
  - Menambahkan `update-local.ps1` & `update-local.bat` (Windows Lokal / FlyEnv) dengan Smart Update lokal (`npm ci` / `npm run build` / `cargo build` / `spmb.exe migrate`) dan guard proses `spmb.exe` aktif.
  - Memperbarui `.gitattributes` (`*.sh text eol=lf`, `*.bat text eol=crlf`) dan `.dockerignore` (mengecualikan skrip host dari build context Docker).
- **Fitur Backup & Pemulihan Database di Panel Admin (`/admin/backups`):**
  - Migrasi `2026_12_27_000300_add_database_backups_support.rs` menambahkan kolom `school_settings.backup_config_json` (`JSONB`) serta permission granular `backups.manage` (default aktif hanya untuk `super_admin`).
  - Mesin backup/restore hibrida tanpa dependensi baru (`src/actions/db_backup.rs`, memanfaatkan `flate2` `zlib-rs` yang sudah ada di `Cargo.lock`): mesin **Native Rust SQL Dump** (`.sql.gz` konsisten transaksi `REPEATABLE READ`, urutan topologi FK, reset sequence otomatis — 100% bisa di-restore via Web & `psql` pada PG 18/19/20+) plus deteksi opsional `pg_dump`/`psql` versi cocok.
  - Halaman Admin Adminty **Backup Database** (`Admin/Backups/Index.tsx`) dengan 4 kartu KPI, buat backup manual + catatan, pengaturan jadwal backup harian otomatis + retensi (`spmb db:backup-scheduled` setiap jam via `schedule:work` & `spmb db:backup` CLI), unduh arsip, hapus arsip, serta **Restore Web khusus Super Admin** dengan konfirmasi ketik `"RESTORE DATABASE"`, backup darurat otomatis `spmb-prerestore-*.sql.gz`, dan eksekusi transaksi atomik.
  - Menyatukan bind mount `${SPMB_BACKUPS_DIR}:/app/storage/app/private/backups` pada container `app`, `queue`, dan `scheduler` di `docker/docker-compose.yml` agar arsip dari `./update.sh` dan Panel Admin tampil terpadu.
  - Menambahkan tes `tests/v123_database_backups.rs` dan memperluas `tests/session_lastview_and_security.rs`.

## [1.22.0] - 2026-12-27

### Ditambahkan
- **Pondasi Hybrid API Whitelist (Domain CORS + Jaringan IP/CIDR) & Panduan Nginx Proxy Manager (NPM):**
  - Menambahkan middleware `restrict_api_access` (`src/http/middleware/api_access.rs`) yang dipasang pada seluruh rute `api/*` bersama `Throttle::per_minute(120)` di `src/routes/api.rs`.
  - Mendukung `API_CORS_ALLOWED_ORIGINS` (strict origin match tanpa wildcard `*`, dipakai bersama `src/config/cors.rs` dan guard `Origin` server-side `403`) serta `API_ALLOWED_CIDRS` (IPv4/IPv6 + IPv4-mapped IPv6, *fail-closed* bila sintaks CIDR tidak valid).
  - Menambahkan `API_CORS_ALLOWED_ORIGINS=` dan `API_ALLOWED_CIDRS=` ke `docker/.env.example` dan `.env.example` root (default kosong = CORS lintas origin ditutup total).
  - Menambahkan panduan konfigurasi **Nginx Proxy Manager (NPM)** dan integrasi API ekosistem mandiri ke `docker/REVERSE_PROXY_SSE.md`.
  - Menambahkan tes `tests/v122_hybrid_api_whitelist.rs` dan memperbarui `tests/session_lastview_and_security.rs` (kini memverifikasi origin eksternal ditolak `403` tanpa `Access-Control-Allow-Origin`).

## [1.21.1] - 2026-12-27

### Keamanan
- **Proteksi Total Anti-Embedding & Anti-Clickjacking (Blokir Penanaman di Ekosistem Eksternal):**
  - Memperketat `src/http/middleware/security_headers.rs` dari `frame-ancestors 'self'` / `X-Frame-Options: SAMEORIGIN` menjadi `frame-ancestors 'none'`, `object-src 'none'`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, dan `Cross-Origin-Resource-Policy: same-origin` (khusus `/branding/og-image` tetap `cross-origin` untuk pratinjau tautan publik).
  - Menutup wildcard CORS `Allowed::Any` pada `src/config/cors.rs` menjadi `Allowed::Only(Vec::new())` agar endpoint `api/*` tidak dapat diakses lintas origin oleh domain eksternal.
  - Memperbarui `docker/REVERSE_PROXY_SSE.md` (peringatan agar reverse proxy tidak menimpa header anti-embedding) dan menambah assertion verifikasi pada `tests/session_lastview_and_security.rs` (menguji penolakan origin `https://external-portal.example`).

## [1.21.0] - 2026-12-27

### Ditambahkan
- **Fitur Google Maps "Lokasi Sekolah" (Mode Click-to-Load) di Portal Publik & Admin CMS:**
  - Migrasi database PostgreSQL 19 `2026_12_27_000200_add_map_config_to_portal_contents.rs` menambahkan kolom `map_config_json` (`JSONB`).
  - Menambahkan `PortalMapConfig`, `PortalMapView`, serta sanitizer ketat `sanitize_gmaps_embed_url` (mendukung tempel kode `<iframe>` maupun URL embed HTTPS resmi Google Maps) dan `sanitize_gmaps_link_url` di `src/models/portal.rs`.
  - Memperbarui CSP pada `src/http/middleware/security_headers.rs` menambahkan `frame-src 'self' https://www.google.com https://maps.google.com https://www.google.co.id` (dengan persetujuan pengguna, tanpa membuka script/font/image/connect eksternal).
  - Menambahkan tab CMS baru **Lokasi & Peta** (`PortalMapCmsTab.tsx`) di `/admin/portal-manager` lengkap dengan saklar ON/OFF, judul/subjudul, alamat khusus, patokan rute, input fleksibel `<iframe>` / URL embed, input koordinat cepat 1 baris, tautan petunjuk arah, dan pratinjau kartu lokasi offline.
  - Menambahkan section **Lokasi Sekolah** 2 kolom (`PortalLocationSection.tsx`) tepat sebelum footer di `/` dengan tombol **Salin Alamat**, **Buka di Google Maps**, dan **Tampilkan Peta Interaktif** (iframe baru dimuat saat diklik agar cepat, hemat kuota, dan tetap nyaman offline) plus tautan `#lokasi` di footer ketika aktif.
  - Menambahkan tes fitur & keamanan `tests/v121_portal_google_maps.rs`.

## [1.20.3] - 2026-12-27

### Diubah
- **Isolasi Penuh Container PostgreSQL 19 & Redis 7 Tanpa Port Host (Anti Konflik Port):**
  - Menghapus mapping `ports:` dari service `postgres` pada `docker/docker-compose.yml` serta menghapus `POSTGRES_BIND_HOST` dan `POSTGRES_PORT` dari `docker/.env.example` sehingga **hanya** service `app` yang membuka port ke host (`APP_PORT`).
  - Memindahkan `postgres` dan `redis` ke jaringan Docker internal terpisah (`data: internal: true`) tanpa akses port host maupun internet keluar; `app`, `queue`, dan `scheduler` terhubung ke `default` (OpenWA/SMTP/reverse proxy) dan `data`.
  - Memperbarui `docker/REVERSE_PROXY_SSE.md` (menambahkan perintah backup/akses SQL lewat `docker compose exec postgres`) serta assertion isolasi di `tests/session_lastview_and_security.rs`.

## [1.20.2] - 2026-12-27

### Diperbaiki
- **Audit Total & Perbaikan Jebakan Konfigurasi Docker (`docker/.env` & `docker-compose.yml`):**
  - Memperbaiki mount volume PostgreSQL 19 dari `/var/lib/postgresql/data` (gagal start pada image resmi PG 18/19+) menjadi `/var/lib/postgresql` agar cluster tersimpan sesuai standar resmi (`<SPMB_PG_DATA_DIR>/19/docker`) dan ramah `pg_upgrade --link` ke PG 20+.
  - Menambahkan tuning runtime nyata yang sebelumnya hilang atau hardcoded: `DB_MAX_CONNECTIONS` (default bawaan Rust hanya 10 koneksi per container), `SERVER_MAX_CONNECTIONS`, `SERVER_IDLE_TIMEOUT`, `SERVER_BODY_TIMEOUT`, `SERVER_SHUTDOWN_TIMEOUT`, `SERVER_MAX_FILE_UPLOADS`, `SERVER_MAX_INPUT_VARS`, `QUEUE_WORK_CONCURRENCY`, `QUEUE_WORK_SLEEP`, `APP_PREVIOUS_KEYS`, `RUST_LOG`, `LOG_FORMAT`, dan `LOG_DAILY_DAYS`.
  - Menambahkan guard *fail-fast* pada container `app`, `queue`, dan `scheduler` bila `REDIS_PASSWORD` diisi sementara `REDIS_URL` masih default tanpa password (`redis://redis:6379`) agar tidak diam-diam gagal auth dan turun ke polling.
  - Meningkatkan parser `REDIS_SAVE` di `docker/docker-compose.yml` agar mendukung multi-pasangan (`"900 1 300 10"` -> `--save 900 1 --save 300 10`), menolak nilai ganjil, dan benar-benar mematikan RDB saat dikosongkan.
  - Mendokumentasikan batas nyata secara eksplisit di `docker/.env.example` dan `docker/REVERSE_PROXY_SSE.md`: wajib `up -d` (bukan `restart`), wajib `--build` saat mengubah `SPMB_UID`/`SPMB_GID`, `POSTGRES_DB/USER/PASSWORD` hanya aktif saat `initdb` pertama, `RUST_LOG` menimpa `LOG_LEVEL`, `REDIS_DB`/`REDIS_CACHE_DB` diabaikan bila `REDIS_URL` berisi `/N`, dan `OPENWA_*` hanya fallback bila nilai DB kosong.

## [1.20.1] - 2026-12-27

### Diperbaiki
- **File Environment Khusus Docker (`docker/.env.example` → `docker/.env`) dengan Kendali Penuh:**
  - Membuat `docker/.env.example` mandiri tepat di sebelah `docker/docker-compose.yml` sehingga Docker Compose otomatis membaca **seluruh** variabel (interpolasi YAML `ports`, `volumes`, `user`, `command`, `shm_size`, `restart`, `container_name` **dan** `env_file` di dalam container) tanpa perlu flag `--env-file` dan tanpa bentrok dengan `.env` lokal Windows (`127.0.0.1`).
  - Memberikan kendali penuh pada `docker/.env`: `CONTAINER_PREFIX`, `DOCKER_RESTART_POLICY`, `APP_KEY` (wajib), `APP_PORT` (wajib), `APP_BIND_HOST`, `CONTAINER_HOST`/`CONTAINER_PORT`, `SPMB_UID`/`SPMB_GID`, `SPMB_*_DIR` (wajib), seluruh tuning PostgreSQL 19 (termasuk `POSTGRES_BIND_HOST`, `POSTGRES_WAL_LEVEL`, `POSTGRES_CHECKPOINT_COMPLETION_TARGET`), seluruh tuning Redis 7 (`REDIS_PASSWORD`, `REDIS_SAVE`, `REDIS_APPENDONLY`, `REDIS_MAXMEMORY`, `REDIS_MAXMEMORY_POLICY`), `MAIL_FROM_NAME` literal (`"Portal SPMB"`), serta opsi override `DATABASE_URL` & `REDIS_URL` (kosong = otomatis ke container internal `postgres`/`redis`).
  - Memperbaiki cara *parsing* argumen `--save` pada `redis-server` di `docker/docker-compose.yml` menggunakan `set -f; set --` melalui `redis.environment` (tanpa interpolasi langsung di string `sh -c`) agar nilai `REDIS_SAVE="60 1"` terkirim sebagai dua token valid dan `REDIS_SAVE=` kosong benar-benar mematikan snapshot RDB.
  - Memperkuat `.dockerignore` (`**/.env`, `**/.env.*`, `!**/.env.example`) agar `docker/.env` tidak pernah masuk ke build context/image, merapikan `.env.example` root khusus lokal, dan memperbarui `docker/REVERSE_PROXY_SSE.md` serta `tests/session_lastview_and_security.rs`.

## [1.20.0] - 2026-12-27

### Diubah
- **Mapping Data Docker Bind Mount Dinamis & Tuning Manual DB/Redis via `.env`:**
  - Mengganti *named volumes* pada `docker/docker-compose.yml` menjadi *bind mount* dinamis wajib via `.env` (`SPMB_STORAGE_DIR`, `SPMB_PG_DATA_DIR`, `SPMB_REDIS_DATA_DIR`, `SPMB_BACKUPS_DIR`) sementara binary, `public/build`, `resources/views`, dan `lang` tetap terbundel di dalam image.
  - Menambahkan dukungan `SPMB_UID` / `SPMB_GID` di `docker/Dockerfile` & `docker/docker-compose.yml` agar hak akses folder host Linux aman untuk user non-root `spmb`.
  - Menambahkan variabel optimasi manual PostgreSQL 19 (`POSTGRES_SHM_SIZE`, `POSTGRES_MAX_CONNECTIONS`, `POSTGRES_SHARED_BUFFERS`, `POSTGRES_EFFECTIVE_CACHE_SIZE`, `POSTGRES_WORK_MEM`, `POSTGRES_MAINTENANCE_WORK_MEM`, `POSTGRES_TZ`) dan Redis 7 (`REDIS_PASSWORD`, `REDIS_APPENDONLY`, `REDIS_MAXMEMORY`, `REDIS_MAXMEMORY_POLICY`) serta `REDISCLI_AUTH` untuk healthcheck aman.
  - Memperbarui `.env.example`, `docker/REVERSE_PROXY_SSE.md`, dan tes kompatibilitas `tests/session_lastview_and_security.rs`.

## [1.19.3] - 2026-12-27

### Dihapus
- **File Statis `public/robots.txt`:** Menghapus file statis bawaan template yang hanya berisi `Disallow:` kosong agar route dinamis `GET /robots.txt` (`v1.19.0`) selalu aktif dan tidak tertutup di server produksi maupun lokal.

## [1.19.2] - 2026-12-27

### Diubah
- **Hapus Default Host Port Tetap pada Docker (`APP_PORT` Wajib Eksplisit):**
  - Menghapus nilai default `18080` pada `docker/docker-compose.yml` (`${APP_PORT:?...}`), `.env.example` (`APP_PORT=`), dan `docker/REVERSE_PROXY_SSE.md` (`<APP_PORT>`) sehingga pengelola server sepenuhnya menentukan sendiri port aplikasi yang kosong tanpa asumsi port tertentu.

## [1.19.1] - 2026-12-27

### Diubah
- **Port Docker Dinamis & Bebas Bentrok (`APP_PORT`, `APP_BIND_HOST`, `CONTAINER_PORT`):**
  - Menghapus default port `8000` pada `docker/docker-compose.yml`, `docker/Dockerfile`, `.env.example`, dan `docker/REVERSE_PROXY_SSE.md` agar tidak bentrok dengan aplikasi lain di server.
  - Menggunakan default baru **`APP_PORT=18080`** (host) dan **`CONTAINER_PORT=8080`** (internal container), serta menambahkan **`APP_BIND_HOST`** (default `0.0.0.0`, dapat diset `127.0.0.1` bila seluruh trafik lewat Nginx/Caddy di host).
  - Menjadikan `EXPOSE`, `HEALTHCHECK`, dan `CMD` (`exec spmb serve`) di `docker/Dockerfile` dinamis mengikuti `SERVER_PORT` sehingga server tetap *healthy* dan *graceful shutdown* berjalan normal saat port diganti.

## [1.19.0] - 2026-12-27

### Ditambahkan
- **SEO & Open Graph Server-Side Portal Publik (100% Offline):**
  - Menambahkan kolom JSONB `portal_contents.seo_config_json` standar PostgreSQL 19+ (`2026_12_27_000100_add_seo_config_to_portal_contents`) serta model `PortalSeoConfig` / `PortalSeoView` (path fisik `og_image_path` disembunyikan dari props Inertia).
  - Mengintegrasikan mesin server-side `laravel::head` (`src/app.rs` & `src/actions/seo.rs`) untuk merender langsung di HTML awal: `<title>`, `<meta name="description">`, `<meta name="keywords">`, `<link rel="canonical">`, `og:type`, `og:site_name`, `og:locale` (`id_ID`), `og:url`, `og:title`, `og:description`, `og:image` (fallback berantai OG Kustom -> Hero Banner -> Slide Aktif Pertama -> Logo Sekolah), `twitter:card`, `twitter:site`, favicon / `apple-touch-icon`, `theme-color`, verifikasi Google/Bing opsional, serta data terstruktur **JSON-LD** (`School`, `WebSite`, dan `FAQPage` otomatis).
  - Menambahkan endpoint publik `GET /robots.txt` dan `GET /sitemap.xml` (di-cache 5 menit, dinamis mengikuti saklar pengindeksan), serta endpoint `GET /branding/og-image`, `POST /admin/portal-manager/og-image`, dan `DELETE /admin/portal-manager/og-image` (validasi *magic bytes* PNG/JPG/WEBP, menolak SVG, `nosniff`, tercatat di `audit_logs`).
  - Memasang perlindungan privasi `noindex, nofollow` pada seluruh rute `/panitia*`, `/admin*`, `/portal*`, `/verifikasi/{token}`, `/lupa-sandi`, halaman error, serta `/cek-status?q=...` agar data pribadi siswa dan area panitia tidak terindeks maupun bocor ke pratinjau Open Graph.
  - Menambahkan Tab ke-8 **SEO & Open Graph** pada **Kelola Halaman Portal** lengkap dengan penghitung karakter ideal, **Unggah Gambar OG** (otomatis crop/export `1200×630` JPEG), tombol 1-klik **Buat Kartu OG Otomatis** 100% offline berbasis `<canvas>`, serta **Pratinjau Tautan Langsung** untuk **WhatsApp**, **Facebook**, **X**, dan **Google**.
  - Menyelaraskan `<Head>` pada halaman publik & autentikasi (`Welcome`, `CheckStatus`, `VerifyQr`, `Register`, `Login`, `ForgotPassword`) agar tidak menimpa judul server-side setelah hidrasi.

## [1.18.2] - 2026-12-26

### Diperbarui
- **Perapihan Tata Letak UI/UX Halaman Pengaturan (`/admin/settings`):**
  - Menghapus pembatas lebar sempit (`max-w-2xl` / `max-w-3xl`) yang meninggalkan ruang kosong lebar di sisi kanan pada tab **Regional & Waktu**, **Tampilan & Tema**, **Biaya Pendaftaran**, dan **WhatsApp (OpenWA)**, serta merapikannya menjadi grid 2-kolom seimbang `lg:grid-cols-12`.
  - Memadatkan tab **Identitas & Logo**: pratinjau logo menjadi sejajar ringkas (`h-16 w-16`, tombol `h-[30px]`) dan seluruh kolom identitas disusun rapi dalam grid 12-kolom (`Nama Aplikasi`, `Nama Sekolah`, `Jenjang` satu baris; `NPSN`, `Telepon/WA`, `Email`, `Website` satu baris; `Alamat` `rows={2}`).
  - Memadatkan tab **WhatsApp (OpenWA)**: saklar utama OpenWA & 2 saklar OTP panitia dalam 1 baris 3-kolom, **Koneksi Server & API Key** berdampingan dengan **Notifikasi WA Pendaftar Baru**, bar **Uji Kirim Pesan OpenWA** dalam 1 baris penuh lebar (bebas *nested form*), **Template Pesan** menjadi grid 3-kolom (`xl:grid-cols-3`), serta padding tabel log lebih ringkas.

## [1.18.1] - 2026-12-26

### Diubah
- **Penamaan Menu & Halaman Pengaturan:** Mengubah label **Pengaturan Sekolah** menjadi **Pengaturan** pada sidebar, dropdown akun, judul halaman & breadcrumb `/admin/settings`, `CustomizerDrawer`, rujukan di `FormFields` & `Payments`, filter `Riwayat Aktivitas`, serta seeder label permission RBAC.

## [1.18.0] - 2026-12-26

### Ditambahkan
- **Lonceng Notifikasi Real-Time Siap Docker Production (Panel Panitia & Portal Calon Murid):**
  - Menambahkan tabel `app_notifications` standar PostgreSQL 19+ (`2026_12_26_000900_create_app_notifications_table`) lengkap dengan composite index `(user_id, audience, read_at, id DESC)`, `(user_id, audience, id DESC)`, dan `(created_at)`.
  - Menambahkan mesin notifikasi real-time hibrida berbasis Server-Sent Events (`EventStream` bawaan pada port `8000` dengan header `X-Accel-Buffering: no`, `Cache-Control: no-cache, no-transform`, dan keepalive 15 detik), kanal broadcast memori in-process, **Redis Pub/Sub** lintas container (`spmb-queue` -> `spmb-app` & multi-replika), serta *fallback* watermark PostgreSQL & polling JSON otomatis.
  - Menghubungkan kejadian nyata SPMB secara non-blocking dengan fan-out RBAC & pembatasan jurusan (`scoped_major_id`) bebas N+1: pendaftar baru (`/daftar`), kirim/revisi formulir (`/portal/.../submit`), unggah bukti pembayaran, konfirmasi daftar ulang, input manual panitia lain, keputusan verifikasi/revisi/penolakan, verifikasi/penolakan bayar, finalisasi seleksi (batch insert), pengesahan/pengunduran diri daftar ulang, serta peringatan kegagalan gateway OpenWA dengan cooldown 5 menit anti-banjir.
  - Menambahkan halaman penuh **Pusat Notifikasi** (`/admin/notifications`) lengkap dengan auto-filter, `CustomSelect`, `CustomCheckbox` seleksi massal, `ConfirmDialog`, `DataPagination`, dan `RowsPerPageSelect`, serta komponen **`NotificationBellDropdown`** (1 koneksi stream terbagi untuk desktop & mobile `< lg` + header `/portal`) dengan badge `#fe5d70`, tab *Semua / Belum Dibaca*, toast otomatis, serta toggle cepat **Bunyi Lembut Offline** (Web Audio API) dan **Notifikasi Desktop Browser** (opt-in).
  - Menambahkan command terjadwal harian `notifications:prune --days=90` (`02:30`), layanan default **`redis`** (internal, tanpa port publik) & **`scheduler`** (`spmb schedule:work`) pada `docker/docker-compose.yml`, variabel `NOTIFICATION_*` pada `.env.example`, serta panduan konfigurasi reverse proxy Nginx/Caddy (`docker/REVERSE_PROXY_SSE.md`).
  - Memperbarui middleware `last_view` untuk mengecualikan `/notifications/feed` dan `/notifications/stream`, serta membagikan prop ringkas `notificationsSummary.unread_count` (1 query `COUNT` terindeks).

## [1.17.0] - 2026-12-26

### Ditambahkan
- **Fitur Profil Pengguna Lengkap (`/admin/profile` & `/portal/profile`):**
  - Menambahkan kolom `avatar_path`, `gender`, `birth_place`, dan `address` pada tabel `users` melalui migrasi standar PostgreSQL 19+ (`2026_12_26_000800_add_profile_fields_to_users_table`).
  - Menambahkan komponen **`AvatarCropperModal`** 100% offline berbasis HTML5 `<canvas>` dengan fitur **geser (mouse & sentuh HP)**, **zoom in/out** (slider, tombol `-`/`+`, roda mouse), **putar 90°**, **reset posisi**, serta panduan **bingkai bulat / kotak**, menghasilkan foto `400×400` JPEG ringan tervalidasi *magic bytes* (PNG/JPG/WEBP, menolak SVG/skrip) yang disajikan melalui rute terautentikasi pribadi (`Cache-Control: private`, `X-Content-Type-Options: nosniff`).
  - Menambahkan **edit biodata** sesuai peran (panitia: nama, email, WA unik antar panitia, NIP, tempat/tanggal lahir, jenis kelamin, alamat; calon murid: nama, email opsional, WA boleh berbagi, asal sekolah, NISN terkunci otomatis setelah kirim final, tempat/tanggal lahir, jenis kelamin, alamat + sinkronisasi otomatis ke draft pendaftaran).
  - Menambahkan **ubah kata sandi** dengan verifikasi kata sandi saat ini, *rate limiting* (`5/menit`), pencegahan pemakaian ulang sandi lama/default (`12345678` bagi panitia), serta pembaruan cookie sesi aman (`spmb_admin_session` otomatis mencabut sesi perangkat lain).
  - Menampilkan foto profil & tautan **Profil Saya** pada bilah atas & dropdown akun Panel Admin (`AdmintyLayout`) serta header Portal Calon Murid (`/portal`), lengkap dengan pencatatan `audit_logs` dan pengecualian `/avatar` dari *session last view*.

## [1.16.1] - 2026-12-26

### Diperbarui
- **Seleksi Baris / Grup Tabel Riwayat Aktivitas Menggunakan Ceklis Kustom:** Mengganti toggle saklar pada kolom pilih baris & pilih semua di tabel **Riwayat Aktivitas Sistem** (`/admin/audit-logs`) dengan komponen **`CustomCheckbox`** (`role="checkbox"`, mendukung status sebagian/`indeterminate`, kotak `16×16px` `rounded-[2px]` dengan area sentuh `28×28px`, selaras Mode Terang & Gelap).

## [1.16.0] - 2026-12-26

### Ditambahkan
- **Notifikasi WhatsApp Otomatis Saat Ada Pendaftar Baru (Nomor Tujuan & Grup WA):**
  - Menambahkan kolom `JSONB` `new_applicant_wa_config_json` pada `school_settings` serta template editable `admin_new_applicant_alert` melalui migrasi standar PostgreSQL 19+ (`2026_12_26_000700_add_new_applicant_wa_notify_config_to_school_settings`).
  - Menambahkan panel pengaturan **Notifikasi WA Saat Ada Pendaftar Baru Masuk** pada **Pengaturan Sekolah → WhatsApp (OpenWA)** lengkap dengan saklar utama, pemicu kejadian terpisah (*Daftar Awal `/daftar`*, *Kirim Formulir Final*, *Input Manual Panitia*), daftar nomor WA tujuan (hingga 20 nomor, deduplikasi otomatis), serta saklar **Kirim Juga ke Grup WhatsApp Panitia** beserta daftar ID Grup OpenWA (`@g.us`, hingga 10 grup).
  - Menambahkan dispatcher asinkron `notify_committee_new_applicant` via Queue pada alur `/daftar`, kirim formulir `/portal`, dan input manual panitia — tercatat di `notification_logs` (dilengkapi lencana `GRUP` pada tabel log) dan perubahan konfigurasi tercatat di `audit_logs`.
  - Memperbarui fitur **Uji Kirim Pesan OpenWA** agar mendukung pengujian ke nomor pribadi maupun ID grup (`@g.us`).

## [1.15.4] - 2026-12-26

### Diperbarui
- **Warna Bar Grafik Dashboard Lebih Cerah & Selaras Palet Adminty:** Mengganti warna bar **Daya Tampung** pada grafik *Statistik Pendaftar & Daya Tampung per Jurusan* (`/admin`) dari abu-abu gelap (`#404E67`) menjadi *Info Cyan* (`#2dcee3`) sesuai palet Adminty v3.6.0, lengkap dengan warna *hover* (`hoverBackgroundColor`) untuk keempat seri data.

## [1.15.3] - 2026-12-26

### Diperbarui
- **Penyelarasan Tombol, Kartu Panduan, dan Kontainer Autentikasi ke Tema Adminty Panel Admin:**
  - Merampingkan seluruh tombol, kartu utama, tab metode masuk, kotak panduan WA bersama, dan pemilih akun pada `/daftar`, `/login`, `/lupa-sandi`, serta kotak bantuan duplikat NISN/NIK di `/portal` agar selaras 100% dengan UI Panel Admin Adminty v3.6.0 (`rounded-[2px]` pada tombol/input, `rounded-[4px]`/`rounded-[5px]` pada callout/kartu, solid `#01a9ac` / `#0ac282`, tanpa gradien tebal `rounded-xl`/`min-h-[48px]`).
  - Memangkas ukuran tombol pada kartu panduan menjadi ringkas (`min-h-[32px]`, `text-[12px]`, `px-3 py-1`) dan tombol submit utama menjadi `min-h-[38px]` (`text-[13px]`), jauh lebih hemat ruang di layar desktop maupun HP (`360px–430px`).

## [1.15.2] - 2026-12-26

### Diperbaiki
- **Kartu Panduan & Tombol *"Ya, Daftar Anak / Peserta Lain"* Tidak Muncul (`page.flash` Inertia v3):**
  - Memperbaiki pembacaan data *flash* Inertia pada 6 halaman (`Register`, `Login`, `ForgotPassword`, `AdminLogin`, `AdminForgotPassword`, dan `Applicant/Portal`) dari `page.props.flash` menjadi `page.flash` sesuai kontrak Inertia v3 / `laravel-rust`, sehingga kartu bantuan `register_recovery`, pemilih akun WA bersama (`account_picker` & `reset_account_picker`), status pengiriman OTP WA (`wa_otp_sent`, `reset_otp_sent`, `admin_wa_otp_sent`, `admin_reset_otp_sent`), serta panduan duplikat NISN/NIK (`portal_duplicate_help`) kini selalu tampil.
  - Memposisikan kartu panduan nomor WA bersama tepat di bawah kolom **Nomor WhatsApp** (dengan urutan responsif `order-*` pada layar HP `360px–430px` maupun desktop) serta mereset `transform` `confirm_shared_phone` setelah pengiriman selesai agar tombol *"Ya, Daftar Anak / Peserta Lain"* selalu langsung terlihat dan aman digunakan.
  - Menyelaraskan teks pesan validasi pada `src/http/handlers/auth.rs` dari *"pada kotak panduan di atas"* menjadi *"tepat di bawah ini"* agar sesuai posisi visual sebenarnya.
  - Menambahkan gulir otomatis halus ke kartu panduan duplikat `NISN` / `NIK` pada Portal Pendaftar (`Applicant/Portal`).
  - Menambahkan pengujian otomatis yang memverifikasi seluruh payload *flash* Inertia tersebut benar-benar tiba di halaman tujuan setelah redirect (termasuk ketika handler mengembalikan error validasi `invalid!`).

## [1.15.1] - 2026-12-26

### Diperbarui
- **Penyelarasan Gaya Input Formulir Autentikasi (`/daftar`, `/login`, `/lupa-sandi`):** Menyelaraskan seluruh kolom input (`Nama`, `Asal Sekolah`, `Nomor WhatsApp`, `Email`, `Kata Sandi`, `OTP`, dan kolom pencarian pemilih akun) agar seragam dengan tampilan field panel admin dan `DateInput` Tanggal Lahir (`min-h-[40px]`, `rounded-[2px]`, `text-[13px]`, efek hover/fokus `#01a9ac`), serta menambahkan prop `invalid` pada `DateInput` untuk sorotan border merah saat validasi tanggal gagal.

## [1.15.0] - 2026-12-26

### Ditambahkan
- **Dukungan Nomor WhatsApp Bersama (Orang Tua / Guru / Wali Kolektif) & Pengaturan Khusus:**
  - Melepas constraint unik global pada `users.phone` dan menggantinya dengan index komposit `(phone, user_type)` serta *partial unique index* khusus akun panitia (`users_admin_phone_unique`), sehingga kakak–adik, anak kembar, anak guru/panitia, maupun santri binaan dapat berbagi 1 nomor WA yang sama.
  - Menambahkan pengaturan khusus di **Kelola Formulir → Pengaturan Formulir & Autentikasi**: saklar **Izinkan WA Dipakai Bersama**, **Batas Maksimal Akun per Nomor WA** (default `10`, preset `5 / 10 / 25 / 50 / Tanpa Batas`, maks. `500`), serta **Daftar Nomor WA Kolektif Guru / Wali Asrama (Tanpa Batas)**.
  - Menambahkan **Kartu Panduan Ramah** pada halaman `/daftar` saat nomor WA, NISN, atau Email sudah tercatat (tombol 1 klik ke *Masuk Pakai Kode WA*, *Masuk Akun Lama*, *Lupa Kata Sandi*, *Hubungi Panitia*, dan *Ya, Daftar Anak / Peserta Lain* tanpa ketik ulang).
  - Menambahkan **Pemilih Akun Siswa** (menampilkan Nama, Asal Sekolah, Tanggal Lahir, status pendaftaran, dan pencarian cepat bila >5 akun) setelah verifikasi sandi atau kode OTP WA pada `/login` dan `/lupa-sandi`, terlindung token sesi server 5 menit sekali pakai.
- **Simpan Langsung ke Database Saat Daftar & Kelola Draft Panitia:**
  - Pendaftaran awal di `/daftar` kini langsung membuat catatan `registrations` (`status = draft`) sehingga pendaftar yang berhenti di langkah awal tetap langsung terlihat di Panel Panitia (`/admin/registrations`).
  - Menambahkan filter status **`Draft (Belum Lengkap)`**, lencana **`WA Bersama (N)`** di tabel & daftar pendaftaran berbagi WA di halaman Detail, serta aksi **`Hapus Draft`** (dengan dialog konfirmasi kustom & tercatat di `audit_logs`).
- **Proteksi Duplikat Berbasis Identitas Asli (`NISN` & `NIK`) dengan Arahan Ramah:**
  - Menambahkan pengecekan duplikat `NISN` dan `NIK` (tanpa memblokir kesamaan nama) pada Biodata `/portal` dan Input Manual Panitia, lengkap dengan kartu bantuan 1 klik untuk kembali masuk ke akun lama atau menghubungi panitia.

### Diperbarui
- **Tanggal Lahir Menggantikan NISN pada Halaman `/daftar`:** Agar siswa SMP/MTs tidak kesulitan jika belum hafal NISN, halaman `/daftar` kini meminta **Tanggal Lahir** (`DateInput` kalender otomatis) yang tersimpan ke `users.birth_date` & `registrations.birth_date`, sedangkan **NISN** diisi pada formulir lanjutan (Langkah 2 Biodata di `/portal`) dan disinkronkan otomatis ke akun.

## [1.14.6] - 2026-12-26

### Diperbaiki
- **Validasi Bersamaan Username & Kata Sandi pada Halaman Masuk Panitia dan Peserta:**
  - Sebelumnya, validasi `#[validate(required)]` pada `password` menghentikan request lebih awal sebelum pengecekan `identifier`, sehingga saat kedua kolom dikosongkan hanya kolom Kata Sandi yang ditandai merah.
  - Kini `admin_login` (`/panitia/auth`) dan `login` (`/login`) memeriksa kedua kolom secara bersamaan menggunakan `InvalidInput` sehingga kolom **Email / NIP Panitia** (atau **WhatsApp / NISN / Email**) dan **Kata Sandi** sama-sama ditandai merah lengkap dengan pesan error inline bahasa Indonesia.

## [1.14.5] - 2026-12-26

### Diperbarui
- **Label Sidebar Lebih Ringkas:** Mengubah label menu sidebar *"Tahun Ajaran & Gelombang"* menjadi **"Tapel & Gelombang"** agar tampil utuh tanpa terpotong (`truncate`) pada lebar sidebar `240px`.

## [1.14.4] - 2026-12-26

### Diperbaiki
- **Redirect Otomatis `/panitia` ke `/panitia/auth`:** Menambahkan rute `/panitia` di dalam zona autentikasi panitia yang otomatis mengarahkan tamu ke `/panitia/auth` (dan panitia yang sudah masuk langsung ke `/admin` atau halaman terakhirnya) agar tidak lagi menampilkan halaman `404`.

## [1.14.3] - 2026-12-26

### Diperbaiki
- **Lokalisasi Penuh Pesan Error Validasi Field ke Bahasa Indonesia:**
  - Menambahkan atribut `noValidate` pada seluruh formulir web (`43/43` `<form>`) di Portal Publik, Portal Pendaftar, Autentikasi Panitia, dan Panel Admin agar browser berbahasa Inggris tidak lagi menampilkan popup validasi bawaan berbahasa Inggris (*"Please fill out this field."*).
  - Melengkapi `lang/id.json` dengan 2 template validasi bawaan yang belum diterjemahkan (`The password may not be longer than 72 bytes.` dan bentuk tunggal `Too many login attempts...`) serta **160+ nama kolom** (`NIP`, `password confirmation`, `openwa base url`, `registration fee`, `max size kb`, `reviewer note`, `revision note`, `before date`, `date from`, `date to`, `weight percent`, dan seluruh field `#[laravel::input]` lainnya) agar tidak ada nama field bahasa Inggris/snake_case yang muncul pada pesan error.
  - Menambahkan tampilan pesan error inline pada input modal Tahun Ajaran/Gelombang (`Academic/Index`), Jurusan (`Majors/Index`), Role (`Roles/Index`), dan Jalur/Berkas/Nilai (`Tracks/Index`).

## [1.14.2] - 2026-12-26

### Diperbaiki
- **Tombol Ganti Tema Ikon Saja di Seluruh Halaman:** Menghapus teks label *"Mode Terang" / "Mode Gelap"* pada 8 tombol ganti tema cepat (`AdmintyLayout`, `AdminLogin`, `AdminForgotPassword`, `ForcePasswordChange`, `Portal`, `Login`, `Register`, dan `ForgotPassword`) sehingga seluruhnya tampil seragam hanya berupa ikon matahari/bulan dengan tooltip (`title`) dan `aria-label`.
- **Launcher Akses Jaringan LAN:** Menambahkan flag `-Lan` pada `start-local.ps1` serta shortcut `start-lan.bat` (bind `0.0.0.0:8000` dengan daftar URL IP LAN otomatis).

## [1.14.1] - 2026-12-26

### Ditambahkan
- **Footer Hak Cipta & Mesin Teknologi pada Login Panitia & Panel Admin:**
  - Menambahkan komponen bersama `AdminEngineFooter` yang menampilkan hak cipta sekolah secara dinamis (`© 2026 <Nama Sekolah>`) serta informasi mesin teknologi (`Laravel Rust · React · TypeScript · PostgreSQL`) dan lencana versi pada seluruh halaman panitia (`AdminLogin`, `AdminForgotPassword`, `ForcePasswordChange`, dan footer utama `AdmintyLayout`). Portal publik tidak diubah.

## [1.14.0] - 2026-12-26

### Ditambahkan
- **Kolom NIP Panitia, Login Username (Email/NIP), Password Default `12345678` & Wajib Ganti Sandi Login Pertama:**
  - Menambahkan kolom `users.nip` (angka unik opsional, `5–30` digit mendukung NIP 18 digit & NIY/ID pegawai) dan `users.must_change_password` (default `false` untuk akun lama).
  - Menambahkan pengunci wajib ganti sandi saat login pertama dan halaman mandiri `/admin/ganti-sandi-wajib` yang menolak penggunaan ulang sandi default `12345678` maupun sandi lama, lalu menerbitkan ulang sesi segar otomatis.
  - Pada halaman **Akun Panitia**: tambah input/kolom **NIP**, otomatis memakai kata sandi default **`12345678`** saat kolom sandi dikosongkan pada tambah akun baru, lencana **Wajib Ganti Sandi**, saklar kontrol wajib ganti sandi, serta tombol **Reset Sandi (`12345678`)** yang mencabut seluruh sesi lama akun tersebut.

### Diperbarui
- **Login Panitia Mendukung Email & NIP:** Mengganti label tab **`Email & Sandi`** menjadi **`Username & Sandi`** dengan kolom `Email atau NIP Panitia`.

## [1.13.0] - 2026-12-26

### Ditambahkan
- **Fitur Lupa Kata Sandi Panel Panitia via OTP WhatsApp (`admin_wa_password_reset_enabled`):**
  - Menambahkan opsi saklar default nonaktif di **Pengaturan Sekolah → Tab OpenWA** untuk mengaktifkan pemulihan kata sandi panitia melalui OTP WhatsApp.
  - Menambahkan rute privat terisolasi `/panitia/lupa-sandi` (2 langkah OTP + sandi baru saat aktif, atau panduan menghubungi Super Admin saat nonaktif) dengan *purpose* OTP terpisah, pembatasan laju permintaan, dan pencabutan otomatis seluruh sesi lama setelah sandi diganti.
  - Menambahkan tautan **`Lupa kata sandi?`** pada halaman masuk panitia.

## [1.12.0] - 2026-12-26

### Ditambahkan
- **Opsi Login Panitia / Admin dengan OTP WhatsApp (`admin_wa_otp_enabled`):**
  - Menambahkan opsi saklar default nonaktif di **Pengaturan Sekolah → Tab OpenWA** untuk mengizinkan masuk panitia memakai kode OTP WhatsApp 6 digit.
  - Menambahkan tab **`Username & Sandi` | `OTP WhatsApp`** pada halaman masuk panitia (otomatis tampil hanya bila opsi OTP panitia dan OpenWA keduanya aktif) dengan isolasi sesi & proteksi *anti-replay*.

## [1.11.1] - 2026-12-26

### Diperbarui
- **Redesain UI Login Panel Administrasi:**
  - Mengubah halaman masuk panitia menjadi tata letak **split-card eksekutif** selaras Adminty v3.6.0 dengan dukungan penuh Mode Terang & Gelap, tombol lihat/sembunyikan kata sandi, indikator Caps Lock aktif, dan tampilan mobile yang ringkas.

## [1.11.0] - 2026-12-26

### Ditambahkan
- **Manajemen Penghapusan Riwayat Aktivitas Sistem (`audit.delete`):**
  - Menambahkan izin granular baru **`audit.delete`** (default hanya aktif untuk **Super Admin**, dapat didelegasikan lewat **Role & Hak Akses**).
  - Mendukung hapus satuan, hapus terpilih dengan saklar toggle (maks. 500 baris), dan modal **Bersihkan Log** (lebih lama dari X hari, sebelum tanggal tertentu, sesuai filter aktif, atau kosongkan semua dengan konfirmasi ketik `HAPUS`) dengan catatan ringkasan meta-audit tetap tersimpan.
- **Komponen Pagination & Jumlah Baris Kustom Reusable:**
  - Preset `10`, `25`, `50`, `100`, serta opsi **`Kustom...`** (`1–500`) otomatis tanpa tombol manual.

### Diperbarui & Dioptimalkan
- **Pagination Server-Side & Auto-Filter Responsif Tanpa Tombol Manual:**
  - Diterapkan pada **Riwayat Aktivitas**, **Verifikasi Pendaftar** (tombol `Terapkan` manual dihapus & cakupan jurusan dipindah ke SQL), **Pembayaran**, **Akun Panitia**, **Daftar Ulang**, dan **Seleksi**.

## [1.10.2] - 2026-12-26

### Diperbaiki
- **Kunci Modal & Popup dari Penutupan Tak Sengaja Saat Klik Area Luar:**
  - Mengubah perilaku default [AppModal.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/AppModal.tsx) (`closeOnBackdrop = false`) sehingga seluruh modal formulir admin, dialog konfirmasi ([ConfirmDialog.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/ConfirmDialog.tsx)), maupun modal Riwayat Perubahan ([ChangelogModal.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/ChangelogModal.tsx)) **tidak lagi tertutup** saat pengguna mengklik atau menyeret kursor ke luar area modal, disertai umpan balik getar halus (`spmb-modal-static-pulse`) agar pengguna tahu penutupan dilakukan lewat tombol `×`, `Batal`, atau `Tutup`.
  - Menerapkan proteksi yang sama pada popup [SweetAlertProvider.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/SweetAlertProvider.tsx).
  - Menambahkan manajemen tumpukan modal (`openModalStack`) dan atribut `data-spmb-popover="open"` pada [CustomSelect.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/CustomSelect.tsx) serta [DateInput.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/DateInput.tsx) agar tombol `Escape` hanya menutup popover atau modal paling atas tanpa menutup modal induk di belakangnya.

## [1.10.1] - 2026-12-26

### Diperbaiki
- **Ukuran Toggle Saklar Lebih Ramping & Proporsional:** Memperkecil ukuran [ToggleSwitch.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/ToggleSwitch.tsx) menjadi `32×18 px` (knop `12 px`) untuk ukuran standar dan `28×16 px` (knop `10 px`) untuk ukuran kecil (`sm`) agar tampil rapi dan selaras dengan tipografi Adminty, sementara area ketuk baris penuh pada `ToggleRow` tetap nyaman di layar HP.

## [1.10.0] - 2026-12-26

### Diperbarui & Dioptimalkan
- **Penggantian Seluruh Ceklis dengan Toggle Saklar On/Off (`ToggleSwitch`):**
  - Membuat komponen kustom [ToggleSwitch.tsx](file:///d:/1Laravel/spmb/resources/js/components/ui/ToggleSwitch.tsx) (`ToggleSwitch` & `ToggleRow`) berbasis murni Tailwind CSS v4 dengan `role="switch"`, dukungan keyboard (`Space`/`Enter`), animasi geser halus (`prefers-reduced-motion` aman), varian warna Adminty (`#01a9ac`, `#0ac282`, `#fe5d70`), Mode Terang & Mode Gelap, serta area sentuh baris penuh yang nyaman di layar HP (`360px–430px`).
  - Mengganti seluruh **49 kontrol `<input type="checkbox">`** di **14 file UI** (Pengaturan Sekolah, Kelola Portal, Blok Alur & Periode, Kelola Formulir, Master Akademik/Jurusan/Jalur, Multi-Role & RBAC, Input Manual & Detail Pendaftar, Login Peserta & Panitia, serta field dinamis `Ya / Tidak` yang menampilkan teks singkat `Ya` / `Tidak` di samping saklar).
  - Menyesuaikan redaksi *"Bila dicentang"* → *"Bila diaktifkan"* di Pengaturan Tema dan label tipe field menjadi `Saklar Ya / Tidak (Toggle)` (nilai internal database `checkbox` tetap kompatibel tanpa migrasi). Kotak centang cetak pulpen (`[ ]`) pada lembar formulir kertas tetap dipertahankan.

## [1.9.1] - 2026-12-26

### Diperbaiki
- **Hapus Label "FORMULIR KOSONG" pada Halaman Cetak & PDF:** Menghilangkan teks `FORMULIR KOSONG` dari subjudul lembar cetak ([PrintableRegistrationForm.tsx](file:///d:/1Laravel/spmb/resources/js/components/spmb/PrintableRegistrationForm.tsx)) dan PDF native Rust ([documents.rs](file:///d:/1Laravel/spmb/src/actions/documents.rs)) sehingga langsung menampilkan `TAHUN AJARAN <aktif>`, serta menyelaraskan judul tab dan bilah alat halaman cetak ([RegistrationFormPrint.tsx](file:///d:/1Laravel/spmb/resources/js/pages/Print/RegistrationFormPrint.tsx)) menjadi `Formulir Pendaftaran SPMB`.

## [1.9.0] - 2026-12-26

### Ditambahkan
- **Pengaturan Font & Tipografi Portal Publik Lengkap (100% Offline):**
  - Menambahkan 4 paket font lokal baru via `@fontsource` (`Montserrat`, `Nunito`, `Roboto`, `Merriweather`, bobot `400–800`) melengkapi `Open Sans`, `Plus Jakarta Sans`, `Poppins`, `Inter`, dan `Editorial Serif`.
  - Pemisahan penuh **Font Judul (Heading)** dan **Font Isi (Body)**, ukuran teks isi granular (`13–18px`), skala judul (`88%–122%`), ketebalan judul (`600/700/800`), jarak baris, spasi huruf judul, **4 preset pasangan font 1-klik**, serta tombol reset.
  - Fitur **unggah font kustom lokal** (`.woff2`, `.ttf`, `.otf`, validasi *magic bytes* ketat, maks 2 MB) untuk slot Judul & Isi melalui endpoint `/admin/portal-manager/fonts` dan penyajian `/branding/portal-font/{slot}`.
  - Penerapan tipografi konsisten ke `/`, `/cek-status`, `/verifikasi/{token}`, serta opsional ke `/daftar`, `/login`, dan `/lupa-sandi`.
- **Fitur Simpan PDF & Cetak Langsung Formulir Terisi (Peserta & Panitia):**
  - Generator PDF native Rust multi-halaman (`pdf-writer`) hemat kertas A4/F4 dengan pembungkus teks presisi, Pas Foto 3×4 sejajar, seluruh field aktif (sistem & kustom) sesuai `form_fields`, ceklis berkas 2 kolom, pernyataan, kode QR verifikasi, dan blok tanda tangan yang tidak terpotong antarhalaman.
  - Tersedia di Portal Calon Murid (`/portal/registrations/{id}/form-print` & `form.pdf`) maupun Detail Verifikasi Panitia (`/admin/registrations/{id}/form-print` & `form.pdf`) dengan penegakan isolasi kepemilikan & *major scoping*.
- **Fitur Cetak & Simpan Formulir Kosongan (Offline / Loket Sekolah):**
  - Tersedia di **Kelola Formulir** & **Daftar Pendaftar** (serta sakelar opsional `/formulir-kosong` & `/formulir-kosong.pdf` untuk portal publik, default nonaktif). Menampilkan kotak centang `[ ]` rapi untuk gelombang, jalur, jurusan, serta field `select`/`radio`/`checkbox`.
- **Kustomisasi Kop Surat & Logo Cetak Formulir (Tab 4 Kelola Formulir):**
  - Mendukung 3 mode Kop Surat (**Kop Resmi Terstruktur** dengan 0/1/2 logo kiri/kanan + 4 baris teks + garis pembatas ganda/tunggal/aksen, **Gambar Kop Surat Utuh**, dan **Header Ringkas Hemat Tinta**), pilihan kertas **A4 / F4**, kepadatan **Hemat Kertas / Standar**, judul/subjudul, visibilitas elemen, jumlah kolom tanda tangan (`2`/`3`), kota & label tanda tangan, catatan kaki, serta pratinjau langsung.
  - Menambahkan migrasi PostgreSQL 19+ `2026_12_26_000100_add_v19_portal_typography_and_print_form_config.rs` (`portal_typography_json` & `print_form_config_json`).
- **Auto-Migrasi Aman pada Launcher Lokal (`start-local.ps1`):** Menjalankan `spmb.exe migrate` secara otomatis (idempoten) setiap kali server lokal dijalankan atau di-rebuild (dapat dilewati dengan `-SkipMigrate`) agar pembaruan skema database tidak lagi terlewat.

## [1.8.7] - 2026-12-26

### Ditambahkan
- **10 Contoh FAQ SPMB Lengkap (Default & Tombol Sekali Klik di Kelola Portal):**
  - Memperkaya daftar FAQ bawaan pada `PortalContent::current()` menjadi 10 pertanyaan relevan yang mencakup seluruh fitur Portal SPMB (biaya pendaftaran gratis, daftar tanpa email, metode masuk WA/NISN/Email/OTP, lupa kata sandi, berkas persyaratan, format & ukuran unggahan, ubah/revisi data, bantuan kendala online & loket sekolah, Kartu Pendaftaran PDF ber-QR, serta cek status & pengumuman yang otomatis tersembunyi bila fitur pengumuman nonaktif).
  - Menambahkan tombol **Tambah Contoh FAQ SPMB** pada tab **Helpdesk & FAQ** di **Kelola Halaman Portal** yang menyisipkan contoh FAQ yang belum ada (maksimal 15 item, tanpa menimpa FAQ yang sudah dibuat sekolah, serta otomatis melewati item pengumuman saat fitur pengumuman nonaktif), lengkap dengan penanda status penyembunyian FAQ pengumuman.

## [1.8.6] - 2026-12-26

### Diperbaiki & Dioptimalkan
- **Penyembunyian Menyeluruh "Pengumuman Hasil Seleksi" Saat Fitur Pengumuman Dinonaktifkan:**
  - Menambahkan filter non-destruktif pada backend (`src/models/portal.rs` & `src/http/handlers/welcome.rs`) dan pengaman ganda di frontend ([PortalTimeline.tsx](file:///d:/1Laravel/spmb/resources/js/components/portal/PortalTimeline.tsx), [PortalHeroSlider.tsx](file:///d:/1Laravel/spmb/resources/js/components/portal/PortalHeroSlider.tsx)) sehingga saat `announcement_feature_enabled` dimatikan:
    - **Linimasa Pelaksanaan SPMB** menyembunyikan tonggak *Pengumuman Hasil Seleksi* dan menomori ulang label generik `Tahap N` secara berurutan tanpa lompatan.
    - **Hero Slider** menyembunyikan slide yang berfokus pada *Pengumuman / Cek Status* (selama masih ada slide lain) serta mengamankan tombol CTA primer maupun sekunder agar tidak mengarah ke `/cek-status`.
    - **Alur Pendaftaran** menyesuaikan langkah gabungan *Pengumuman & Daftar Ulang* menjadi *Daftar Ulang Murid Baru* dan menyembunyikan langkah khusus pengumuman.
    - **FAQ** menyembunyikan pertanyaan yang mengarahkan pengunjung ke *Cek Status & Pengumuman* atau *Pengumuman Hasil Seleksi*.
  - Seluruh data asli sekolah tetap tersimpan utuh di database dan tampil kembali otomatis jika fitur diaktifkan lagi; Panel Kelola Portal juga menampilkan penanda bila suatu item sedang disembunyikan di portal publik serta menyesuaikan tombol *Isi Otomatis dari Gelombang Aktif*.

## [1.8.5] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Ikon Berwarna & Penyederhanaan Linimasa Pelaksanaan SPMB:** Menghapus legenda status *Selesai / Berlangsung / Mendatang* serta lencana *Aktif* yang tidak diperlukan pada seksi **Linimasa Pelaksanaan SPMB**, mengganti ikon centang/lingkaran abu-abu menjadi ikon vektor berwarna pada seluruh tahapan (gradasi Teal, Emerald, Oranye, Biru Cyan, dan Coral) dilengkapi garis penghubung bergradasi, garis aksen atas pada setiap kartu, serta penyelarasan kolom editor tab **Linimasa** di Panel Kelola Portal (tanpa mengubah skema database).

## [1.8.4] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Kompatibilitas Penuh Linux Docker Production & Reverse Proxy HTTPS:**
  - Memperbarui `docker/Dockerfile` agar menyalin `CHANGELOG.md` (wajib saat kompilasi `version.rs`) serta `lang/` (wajib saat runtime untuk lokalisasi validasi Bahasa Indonesia), menambahkan direktori `/app/storage/framework`, variabel `APP_LOCALE=id` & `SERVER_HOST`/`SERVER_PORT`, serta meningkatkan `HEALTHCHECK` untuk memverifikasi endpoint `GET /up` (`200 OK`).
  - Memperbarui `docker/docker-compose.yml` untuk mengunci binding port PostgreSQL ke `127.0.0.1` (tidak terekspos ke internet publik), menetapkan `APP_DEBUG=false`, `APP_LOCALE=id`, dan `TRUSTED_PROXIES` bawaan jaringan Docker/LAN.
  - Mengaktifkan `middleware.trust_proxies(...)` di `src/app.rs` agar deteksi IP klien (`request.ip()` untuk *rate limiting* dan `audit_logs`) akurat di balik Nginx/Caddy/Traefik/Cloudflare Tunnel, serta menjadikan flag `Secure` pada cookie `spmb_admin_session` adaptif otomatis terhadap HTTPS (`APP_URL=https://...` / `SESSION_SECURE_COOKIE`).
- **Perbaikan Skrip Lokal Windows & Build Trigger:** Memperbaiki [start-local.ps1](file:///d:/1Laravel/spmb/start-local.ps1) agar memakai variabel `SERVER_HOST`/`SERVER_PORT` dan flag resmi `--host`/`--port`, memperbarui `build.rs` untuk memantau `CHANGELOG.md` & `lang/`, serta melengkapi `.env.example` dan pengujian otomatis kompatibilitas environment.

## [1.8.3] - 2026-12-25

### Ditambahkan & Diperbaiki
- **Panel Kustomisasi Langsung `/daftar` & `/login` di Kelola Formulir:** Menambahkan editor langsung di tab **2. Kustomisasi Formulir & Opsi Daftar/Login** untuk judul/subjudul `/daftar`, **label, placeholder, dan teks bantuan** kolom **Nama Lengkap**, **Asal Sekolah**, **Nomor WhatsApp**, **NISN**, dan **Email** (tersinkronisasi otomatis ke tabel `form_fields`), serta judul/subjudul/placeholder identitas halaman `/login`.
- **Tampilan Placeholder & Badge `/daftar` di Tabel Kelola Formulir:** Tab **1. Daftar & Susun Field** kini menampilkan teks `Placeholder` langsung di setiap baris field dan memberi lencana `Tampil di /daftar` pada kolom yang terpakai di halaman pembuatan akun.
- **Pratinjau Live Halaman `/daftar`:** Tab **3. Pratinjau Interaktif Formulir Utuh** kini ikut mempratinjau tampilan `/daftar` secara langsung beserta label, placeholder, dan teks bantuannya.
- **Sinkronisasi Teks Bantuan di Portal & Input Manual:** Memastikan `fieldHelp` & `fieldPlaceholder` untuk `previous_school_name` aktif konsisten di `/portal` dan `/admin/registrations/create`.

## [1.8.2] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Sinkronisasi Dinamis Label & Placeholder Halaman `/daftar`:** Menghapus placeholder nama sekolah spesifik yang sempat tertulis statis pada kolom **Asal Sekolah** di halaman `/daftar` dan menyambungkan label, placeholder, serta teks bantuan kolom **Nama Lengkap**, **Asal Sekolah**, **Nomor WhatsApp**, dan **NISN** pada `/daftar` langsung ke pengaturan **Kelola Formulir** (`form_fields`).

## [1.8.1] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Kartu Pengganti Statistik Portal (Tetap 4 Kartu Simetris):** Saat opsi *Tampilkan Angka Daya Tampung / Kuota* dinonaktifkan, kartu ke-1 (teal) pada blok *Statistik Singkat SPMB* di halaman portal publik otomatis menampilkan jumlah **Program Unggulan** sekolah sehingga tampilan tetap seimbang 4 kartu di desktop (`4×1`) dan mobile (`2×2`).

## [1.8.0] - 2026-12-25

### Ditambahkan
- **Login Fleksibel Calon Murid (WhatsApp / NISN / Email) & Registrasi Ramah Sekolah Pedesaan:** Calon murid kini dapat mendaftar cukup dengan Nama Lengkap, Asal Sekolah (SMP/MTs), Nomor WhatsApp aktif, dan Kata Sandi — tanpa wajib memiliki email (email bersifat opsional dan dapat diatur dari panel Kelola Formulir). Halaman masuk mendukung Nomor WhatsApp (`08...` / `628...`), NISN 10 digit, maupun Email.
- **Login OTP WhatsApp & Lupa Kata Sandi (`/lupa-sandi`) via OpenWA:** Penambahan tab masuk tanpa sandi menggunakan kode OTP 6 digit via OpenWA (hash HMAC-SHA256, masa berlaku 5 menit, jeda kirim ulang 60 detik, batas 5 percobaan) serta alur reset kata sandi mandiri berbasis OTP WhatsApp lengkap dengan cadangan tombol Helpdesk WA sekolah.
- **Reset Sandi Akun Peserta oleh Panitia:** Penambahan kartu **Reset Sandi Akun Peserta** pada halaman detail verifikasi pendaftar (`/admin/registrations/{id}`) untuk membantu peserta yang lupa kata sandi, lengkap dengan opsi kirim sandi otomatis ke WhatsApp, tampilan sandi sementara siap salin, pembatasan jurusan (`scoped_major_id`), dan pencatatan `audit_logs`.
- **Opsi Nonaktifkan Fitur Pengumuman Hasil di Portal Publik:** Sakelar `announcement_feature_enabled` beserta editor **Kartu Informasi Pengganti Hero** pada menu **Kelola Halaman Portal**; saat dinonaktifkan, seluruh tautan dan kotak *Cek Pengumuman* pada Navbar, Hero Slider, Promo Banner, Footer, Helpdesk WA, dan `/cek-status` digantikan secara bersih oleh kartu informasi layanan pendaftaran, jadwal gelombang, dan pilihan jurusan.
- **Kustomisasi Formulir Menyeluruh (`/admin/form-fields`):** Pembaruan halaman Kelola Formulir menjadi 3 tab (Daftar & Kustomisasi Field dengan lebar kolom `1/3`, `1/2`, `Penuh`, tipe angka ketat `digits`/`phone`/`email`, panjang min/maks, urutan naik/turun, dan *Visual Option Builder*; Pengaturan Teks Formulir, Registrasi & Login; serta Pratinjau Formulir Interaktif Langsung).
- **Lokalisasi Validasi 100% Bahasa Indonesia (`lang/id.json`):** Penerbitan dan penerjemahan seluruh pesan validasi bawaan ke Bahasa Indonesia melalui middleware `localize_app` disertai penonaktifan tooltip bawaan browser (`noValidate`) di seluruh formulir aplikasi.

### Diperbaiki & Dioptimalkan
- **Kalender Langsung Terbuka di `DateInput`:** Mengklik atau memfokuskan area mana pun pada kolom tanggal langsung membuka pemilih kalender interaktif (tidak perlu mengklik ikon secara terpisah), kolom dibuat `readOnly` untuk mencegah salah ketik, serta dilengkapi pemilih cepat Bulan dan Tahun langsung di header kalender.
- **Validasi Angka Ketat Anti Salah Ketik (`NumericInput` + `digits.rs`):** Memblokir huruf, spasi, dan simbol baik saat mengetik maupun tempel (*paste*) di frontend sekaligus menegakkan validasi ketat di backend untuk NIK (16 digit), NISN (10 digit), NPSN (8 digit), Nomor Telepon/WhatsApp (9–15 digit), dan Tahun Lulus (4 digit).
- **Redesain Modern Halaman `/daftar` & `/login` + Field Asal Sekolah:** Perombakan total UI/UX halaman Daftar dan Masuk dengan tata letak *split-card* modern yang selaras dengan identitas Portal Web SPMB, penambahan kolom wajib **Asal Sekolah (SMP/MTs)** pada halaman `/daftar` yang terisi otomatis ke formulir `/portal`, serta pengoptimalan responsif layar HP (`360px–430px`).

## [1.7.1] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Perilaku Independen Navbar Lapisan 1 Portal:** Memisahkan bilah atas kontak & media sosial (Lapisan 1) dari kontainer *sticky* Lapisan 2 sehingga Lapisan 1 langsung tergulir tersembunyi saat halaman mulai digulir dan tidak ikut muncul kembali di tengah halaman bersama Lapisan 2.
- **Ukuran Ikon, Tipografi & Warna Latar Navbar Lapisan 1:** Memperbesar ikon kontak (WhatsApp & Email) dan tombol ikon media sosial agar proporsional dan nyaman disentuh, serta mengganti latar hitam pekat menjadi gradasi biru-teal harmonis sesuai palet Portal SPMB pada Mode Terang maupun Mode Gelap.

## [1.7.0] - 2026-12-25

### Ditambahkan
- **Isolasi Penuh Login & Sesi Admin/Panitia vs Peserta:** Memisahkan jalur masuk privat panitia pada `/panitia/auth` (halaman khusus bergaya Adminty + cookie terenkripsi terpisah `spmb_admin_session` dengan *fingerprint* HMAC-SHA256) dari jalur publik calon murid pada `/login` & `/daftar`, memungkinkan login simultan Admin dan Peserta di satu browser tanpa saling menimpa atau mengalihkan paksa.
- **Rute Logout, Preferensi Tema & Unduhan Berkas Khusus Admin:** Menambahkan `POST /admin/logout`, `PUT /admin/preferences/theme`, serta rute unduhan berkas & PDF khusus admin (`/admin/registrations/{id}/card.pdf`, `/admin/registrations/{id}/skl.pdf`, `/admin/documents/{id}`) yang menegakkan pembatasan jurusan (`scoped_major_id`).

### Diperbaiki & Dioptimalkan
- **Perbaikan Pengalihan Saat Admin Menguji Pendaftaran di Portal:** Admin yang sedang aktif di Panel Admin kini dapat membuka portal publik (`/`), mendaftar di `/daftar`, masuk di `/login`, dan menguji `/portal` tanpa diarahkan kembali ke `/admin`.
- **Isolasi Ketat Kredensial, Rate Limit & Session Last View:** Menolak kredensial lintas jalur secara netral tanpa membocorkan status admin maupun URL `/panitia/auth`, memisahkan bucket *rate limit* login panitia vs peserta, memisahkan pelacakan `session lastview`, serta mencabut cookie admin secara otomatis saat akun dinonaktifkan atau kata sandi diubah.

## [1.6.1] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Penyelarasan Visual Blok Alur, Periode & Program Unggulan:** Menyelaraskan warna, gradien, radius sudut, garis aksen atas, *header* bagian, dan dukungan Mode Terang/Gelap pada blok **Alur & Periode Pendaftaran** (dua kartu sama tinggi dengan tema navy–teal–emerald senada Hero) serta kartu **Program Unggulan** agar 100% menyatu dengan bahasa desain Portal Web SPMB.

## [1.6.0] - 2026-12-25

### Ditambahkan
- **Blok Alur & Periode Pendaftaran (Spotlight):** Seksi berlatar hijau zamrud geometris dengan kartu **Alur Pendaftaran** kuning emas (langkah bernomor `01`, `02`, `03`, ... serta kotak catatan **Materi Observasi**) berdampingan dengan kartu **Periode Pendaftaran** (penanda titik & garis vertikal berwarna, rentang tanggal, serta lencana promo/informasi opsional per gelombang).
- **Kartu Program Unggulan:** Daftar program unggulan bernomor bulat lembut (`1`, `2`, `3`, `4`, ...) dengan ikon bintang vektor dan dukungan subjudul/deskripsi opsional.
- **Tab Pengelolaan Baru di Kelola Halaman Portal (`Alur, Periode & Program`):** Seluruh judul, langkah alur, poin materi observasi, daftar periode beserta warna penanda & lencana promo (dilengkapi tombol ambil otomatis dari gelombang aktif), serta daftar Program Unggulan dapat diatur sepenuhnya dari Panel Admin.

## [1.5.1] - 2026-12-25

### Diperbaiki
- **Kontras Teks Sekunder Portal Mode Terang:** Mempertajam warna teks abu-abu sekunder pada seluruh halaman Portal Publik (Beranda, Banner, Linimasa, Jurusan, Jalur, FAQ, Footer, Helpdesk, Cek Pengumuman, dan Verifikasi QR) dari `#919aa3` menjadi `#4b5a70` sehingga jauh lebih jelas dan nyaman dibaca pada Mode Terang.

## [1.5.0] - 2026-12-25

### Ditambahkan
- **Kustomisasi Jenis & Ukuran Font Portal:** Pemilihan font lokal 100% offline (*Open Sans*, *Plus Jakarta Sans*, *Poppins*, *Inter*, *Editorial Serif*) dan skala ukuran (*Ringkas*, *Standar*, *Nyaman*, *Besar*) langsung dari menu Kelola Halaman Portal lengkap dengan pratinjau langsung.
- **Pilihan Gaya Kartu Statistik Portal:** Opsi **Warna-Warni Gradien** (selaras kartu statistik Panel Admin) atau **Polos / Solid Minimalis** untuk kartu *Statistik Singkat SPMB*.
- **Opsi Tampilkan / Sembunyikan Daya Tampung:** Sakelar khusus untuk menyembunyikan angka kuota/kursi dan matriks kuota sambil menonjolkan daftar **Program Jurusan / Peminatan** sebagai fokus utama.
- **Linimasa (*Timeline*) Modern & Minimalis:** Bagian linimasa pelaksanaan SPMB berdesain horizontal bersih di layar desktop dan vertikal rapi di ponsel, lengkap dengan tombol pengisian otomatis dari jadwal gelombang aktif.
- **Widget Helpdesk WhatsApp Portal:** Tombol mengambang berlogo vektor resmi WhatsApp dengan panel pilihan topik cepat, jam layanan panitia, dan tautan pesan otomatis — tertata rapi di bawah tombol *Kembali ke Atas*.
- **Navbar Portal 2 Lapisan & Smart Auto-Hide:** Lapisan 1 menampilkan nomor WhatsApp, email sekolah, dan ikon media sosial yang dapat diatur dari panel Kelola Halaman Portal; seluruh navbar otomatis tersembunyi halus saat digulir ke bawah dan muncul kembali saat digulir ke atas.

### Diperbaiki & Dioptimalkan
- **100% Ikon Web Vektor (Tanpa Emoji):** Seluruh ikon WhatsApp, media sosial, dan panah navigasi menggunakan ikon vektor murni tanpa karakter emoji maupun panah teks.
- **Optimasi Responsif Desktop HD, Full HD & Mobile:** Kalibrasi tinggi Hero *above-the-fold* untuk layar laptop HD (`1280×720` / `1366×768`), kontainer adaptif lega untuk monitor Full HD (`1920×1080+`), serta penataan sentuh bebas *overflow* di layar ponsel (`360px–430px`).

## [1.4.0] - 2026-12-25

### Ditambahkan
- **Tombol Kembali ke Atas (*Back to Top*):** Tombol mengambang di pojok kanan bawah dilengkapi cincin indikator progres gulir halaman, animasi muncul/sembunyi halus setelah halaman digulir, gulir mulus ke bagian atas, dukungan mode terang/gelap, serta otomatis tersembunyi saat mencetak dokumen.

## [1.3.3] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Privasi Riwayat Perubahan (Changelog):** Menghapus tampilan tombol versi & modal catatan perubahan dari halaman Portal Publik dan Portal Calon Murid, serta membatasi pengiriman data riwayat perubahan hanya pada rute Panel Admin yang terautentikasi.

## [1.3.2] - 2026-12-25

### Diperbaiki & Dioptimalkan
- **Stabilitas Tinggi Hero Slider (Zero Layout Shift):** Mengunci tinggi area konten Hero Slider mengikuti *slide* tertinggi menggunakan tata letak tumpuk presisi disertai tinggi minimum konsisten dan transisi *crossfade* halus, sehingga ukuran slider tetap stabil dan tampilan halaman tidak naik-turun saat berganti *slide* di desktop maupun layar HP.

## [1.3.1] - 2026-12-25

### Diperbaiki
- **Lapisan Kartu Statistik di Bawah Hero Slider:** Mengisolasi *stacking context* Hero Slider (`isolate z-0`) dan menaikkan lapisan konten utama (`relative z-20`) sehingga 4 kartu statistik melayang di bawah slider tampil utuh dan tidak tertutup oleh latar slider di desktop maupun layar HP.

## [1.3.0] - 2026-12-25

### Ditambahkan
- **Hero Slider Multi-Slide Dinamis:** Karosel modern berlebar penuh di bagian atas Portal Web dengan dukungan hingga 12 slide, latar foto sekolah unggahan lokal maupun 4 tema warna bawaan, pemutaran otomatis berindikator progres, jeda saat diarahkan kursor, dukungan usap sentuh layar HP, serta panel status gelombang aktif dan pencarian pengumuman cepat.
- **Banner Informasi & Promosi Dinamis:** Bagian banner visual baru di halaman depan dengan tata letak adaptif (1 banner lebar atau grid multi-banner modern), unggah gambar lokal per banner, lencana kategori, deskripsi, dan tombol aksi cepat.
- **Pembaruan Fitur Kelola Halaman Portal:** Antarmuka pengelolaan 5 tab (Hero Slider, Banner Informasi, Pengumuman & Bagian, Alur & Keunggulan, serta FAQ & Kontak) dengan tambah/ubah/hapus slide dan banner, unggah foto per item, pengaturan interval otomatis, serta pilihan ikon kartu keunggulan.

### Diperbaiki & Dioptimalkan
- **Redesain Total Portal Web Modern:** Perombakan menyeluruh halaman utama portal, Cek Status Pengumuman, dan Verifikasi QR dengan bilah navigasi modern & menu laci mobile, kartu statistik melayang, alur pendaftaran bertahap, jadwal gelombang berindikator aktif, tampilan ganda Kartu Jurusan & Matriks Kuota, visualisasi bobot penilaian per jalur, bagian FAQ & layanan panitia, serta footer multi-kolom.
- **Privasi Penuh Panel Admin:** Menghapus seluruh tombol pintasan menuju panel admin dari halaman portal publik, menetralkan tampilan halaman masuk, serta memblokir tautan tombol portal ke area administrasi.

## [1.2.1] - 2026-12-25

### Ditambahkan
- **Preloader Adminty v3.6.0 (`.theme-loader` / `.ball-scale`):** Animasi dua cincin berputar teal `#01a9ac` & hijau `#0ac282` yang langsung tampil sejak `0ms` pada template root (menyesuaikan Mode Terang/Gelap) lalu memudar mulus (`480ms`) saat halaman siap, menghilangkan efek *blink* saat reload browser di Panel Admin maupun Portal.
- **Overlay Vertical Scrollbar Halus Auto-Hide (`OverlayScrollArea`):** Menggantikan *scrollbar* bawaan Windows pada menu sidebar dan panel pengaturan tampilan dengan *overlay scrollbar* ramping (`4px`) yang mengambang di tepi kanan tanpa menggeser lebar menu, muncul mulus saat di-hover/digulir, dan otomatis bersembunyi saat tidak ada aktivitas.
- **Skrip Starter Lokal Windows:** Penambahan `start-local.bat` dan `start-local.ps1` untuk menjalankan server lokal secara mandiri.

### Diperbaiki & Dioptimalkan
- **Animasi & Motion Referensi Adminty v3.6.0:** Menyelaraskan kurva transisi pada *morph search* bilah atas (`300ms` ekspansi mulus), indikator aktif & efek hover tautan sidebar (`300ms ease-in-out`), animasi buka/tutup kartu `AdmintyCard` & akordion FAQ (`340ms` smooth collapse), rotasi halus ikon pengaturan (`1.3s`) dan *slide drawer* (`500ms`), serta animasi naik batang *sparkline* pada 4 kartu KPI.

## [1.2.0] - 2026-12-25

### Ditambahkan
- **Sweet Alert Login:** Dialog selamat datang beranimasi centang SVG kustom saat pengguna (Panitia/Admin maupun Calon Murid) berhasil masuk, terintegrasi mulus dengan `Session Last View`.
- **Notifikasi Floating Toast Pojok Atas:** Tumpukan toast mengambang di pojok kanan atas (responsif penuh di layar HP) dengan animasi masuk/keluar, *progress bar* hitung mundur, dan dukungan varian `success`, `error`, `warning`, serta `info`.
- **Format Tanggal & Waktu Regional Indonesia:** Pengaturan regional terpusat (`id-ID` = `dd/mm/yyyy`, jam 24 jam `HH:mm`, zona waktu `WIB`/`WITA`/`WIT`, dan penamaan bulan/hari Bahasa Indonesia) diterapkan merata di antarmuka web, kalender kustom `DateInput`, ekspor Excel `.xlsx`, dan dokumen PDF.
- **Input Manual Siswa Baru (Panitia):** Fitur pendaftaran *walk-in* langsung dari panel panitia (`GET /admin/registrations/create`, `POST /admin/registrations`) beserta opsi unggah berkas oleh panitia, dukungan pembatasan jurusan (`scoped_major_id`), dan pencatatan `audit_logs`.
- **Kelola Form pada Formulir:** Panel manajemen formulir dinamis (`/admin/form-fields`) untuk mengatur tampil/wajib field bawaan serta menambah, mengubah, mengurutkan, dan menghapus field kustom (`text`, `textarea`, `number`, `date`, `select`, `radio`, `checkbox`) yang otomatis aktif di Portal Calon Murid dan Input Manual Panitia.
- **Logo Sekolah & Logo Aplikasi SPMB:** Unggahan terpisah Logo Sekolah (Kop Surat PDF, Portal Publik, halaman Masuk/Daftar) dan Logo Aplikasi SPMB (Sidebar, Navbar, Favicon) yang tersimpan dan disajikan 100% lokal (`/branding/{kind}`).
- **Kelola Halaman Portal (CMS):** Panel admin (`/admin/portal-manager`) untuk mengelola Hero & Banner lokal, Info Pengumuman atas, tampilan blok halaman, Alur Pendaftaran, Keunggulan Sekolah, FAQ interaktif, jam layanan, dan kontak portal publik `/`.
- **Permission RBAC Granular Baru:** `registrations.create`, `form_fields.manage`, dan `portal.manage`.

### Diperbaiki & Dioptimalkan
- **Navigasi & Reload Anti-Blink:** Mengonversi seluruh Panel Admin ke Inertia Persistent Layout dengan *prefetch* tautan sidebar, transisi konten halus (`180ms`), dan *inline critical theme CSS* pada template root agar bebas kilatan saat pindah menu maupun `F5`.
- **Animasi In/Out Modal & Popup:** Menambahkan siklus animasi masuk dan keluar (`200ms`) pada `AppModal`, `ConfirmDialog`, `ChangelogModal`, `SweetAlert`, `Toast`, `CustomSelect`, `DateInput`, serta dropdown navbar.
- **Optimasi Database & Keamanan:** Index komposit baru pada `form_fields(section, is_visible, sort_order)` dan `registrations(input_source, created_at)`, validasi ketat *magic bytes* gambar raster (`PNG`/`JPG`/`WEBP`, anti-SVG XSS), serta proteksi `request.prefetch()` pada `track_last_view`.

## [1.1.0] - 2026-12-25

### Ditambahkan
- **Session Last View:** Penyimpanan halaman terakhir pengguna pada Session dan database (`user_preferences.last_visited_url`) dengan pemulihan otomatis saat login kembali, dilengkapi validasi keamanan anti *open redirect* dan pembatasan sesuai peran.
- **Komponen Antarmuka Kustom (Tanpa Kontrol Bawaan Browser):**
  - `CustomSelect` dengan portal mengambang, pencarian cepat, navigasi keyboard, dan dukungan Mode Terang/Gelap.
  - `AppModal` terpadu dengan penguncian gulir, tombol `Escape`, dan tata letak responsif layar HP.
  - `ConfirmDialog` (`useConfirm`) berbasis Promise untuk menggantikan seluruh dialog konfirmasi bawaan browser.
- **Sistem Versi & Modal Riwayat Perubahan:** Penampilan nomor versi aplikasi (`v1.1.0`) di Panel Admin dan Portal Calon Murid lengkap dengan modal Catatan Pembaruan.
- **Optimasi Database & Keamanan:** Penambahan 5 composite index PostgreSQL 19 untuk antrean verifikasi, seleksi, pembayaran, dan daftar ulang; eliminasi N+1 query pada detail pendaftar dan cek status publik; header keamanan (`CSP`, `Referrer-Policy`, `Permissions-Policy`); serta *rate limiting* pada pendaftaran akun dan pencarian status publik.

### Diperbaiki
- **Optimasi Tampilan Mobile / Layar HP (`360px–430px`):** Menampilkan tombol ganti tema dan menu profil/keluar di bilah atas mobile pada Panel Admin, memperbaiki posisi pegangan panel pengaturan tampilan di layar sempit, dan membuat stepper formulir calon murid mendukung gulir sentuh yang rapi.
- **Penggantian Total Kontrol Bawaan Browser:** Mengganti seluruh 21 elemen `<select>`, 9 `window.confirm()`, dan 7 modal inline di seluruh halaman Admin & Portal Pendaftar.

## [1.0.0] - 2026-12-25

### Ditambahkan
- **Portal Publik & Pendaftaran Calon Murid:** Landing page jadwal gelombang & kuota real-time, wizard pendaftaran bertahap (default Gratis `Rp 0`, modul pembayaran opsional otomatis muncul saat diaktifkan), unggah berkas privat, cek status publik, dan verifikasi keaslian kartu QR.
- **Panel Admin SPMB (Multi-Role & Multi-Admin):** Dashboard penerimaan murid baru, manajemen Tahun Ajaran, Gelombang, Jurusan, Jalur Dinamis, Matriks Kuota, Syarat Berkas, dan Komponen Penilaian.
- **Verifikasi Panitia, Penilaian, Mesin Perangkingan & Daftar Ulang:** Antrean verifikasi berkas (mendukung pembatasan jurusan untuk Operator Jurusan), input nilai berbobot, simulasi & finalisasi perangkingan deterministik (termasuk limpahan Pilihan #2), verifikasi pembayaran opsional, serta konfirmasi & pengesahan daftar ulang.
- **Dokumen Resmi & Notifikasi WhatsApp:** Pembuatan Kartu Bukti Pendaftaran PDF, Surat Keterangan Lulus PDF, Buku Kerja Excel `.xlsx` 3-sheet, Laporan Rekap Panitia PDF, serta integrasi OpenWA (LAN/domain publik) lengkap dengan API Key terenkripsi, editor template, dan log pengiriman.
- **Kontrol Tema Terang/Gelap Mandiri & 100% Aset Lokal:** Sistem tema independen dari pengaturan perangkat dengan script anti-FOUC serta bundel aset 100% offline.
