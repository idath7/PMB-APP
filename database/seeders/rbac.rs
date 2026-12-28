use std::collections::HashMap;

use laravel::db::seeder;
use laravel::model::{create, update};

use crate::actions::rbac as rbac_actions;
use crate::models::{FormField, NotificationTemplate, Permission, PortalContent, Role, SchoolSetting};

const PERMISSION_DEFS: &[(&str, &str, &str, &str)] = &[
    (
        "dashboard.view",
        "Dashboard",
        "Lihat Dashboard Admin",
        "Mengakses ringkasan KPI, grafik pendaftaran, dan antrean verifikasi.",
    ),
    (
        "academic.manage",
        "Master SPMB",
        "Kelola Tahun Ajaran & Gelombang",
        "Mengatur tahun ajaran aktif, jadwal gelombang, serta opsi biaya gratis/berbayar.",
    ),
    (
        "majors.manage",
        "Master SPMB",
        "Kelola Jurusan / Peminatan",
        "Menambah, mengubah, dan mengatur daya tampung jurusan / program / peminatan.",
    ),
    (
        "tracks.manage",
        "Master SPMB",
        "Kelola Jalur, Kuota & Bobot Nilai",
        "Mengatur jalur dinamis, matriks kuota, syarat berkas, dan komponen penilaian.",
    ),
    (
        "form_fields.manage",
        "Master SPMB",
        "Kelola Formulir Pendaftaran",
        "Mengatur field bawaan dan menambahkan field kustom pada formulir pendaftaran SPMB.",
    ),
    (
        "portal.manage",
        "Pengaturan & Portal",
        "Kelola Halaman Portal Publik",
        "Mengatur konten hero, banner, pengumuman, alur pendaftaran, keunggulan, dan FAQ portal publik.",
    ),
    (
        "registrations.view",
        "Pendaftaran & Verifikasi",
        "Lihat Data Pendaftar",
        "Melihat daftar calon murid beserta status kelengkapan berkas.",
    ),
    (
        "registrations.create",
        "Pendaftaran & Verifikasi",
        "Input Pendaftar Manual (Panitia)",
        "Mendaftarkan calon murid secara langsung dari panel panitia (walk-in) dan mengunggah berkas pendukung.",
    ),
    (
        "registrations.verify",
        "Pendaftaran & Verifikasi",
        "Verifikasi Berkas & Revisi",
        "Menyetujui, meminta revisi berkas dengan catatan, atau menolak pendaftaran.",
    ),
    (
        "registrations.export",
        "Pendaftaran & Verifikasi",
        "Ekspor Laporan Excel & PDF",
        "Mengunduh laporan rekap pendaftar, kelulusan, dan kartu pendaftaran.",
    ),
    (
        "scores.manage",
        "Seleksi & Daftar Ulang",
        "Input Nilai Seleksi",
        "Mengisi dan memperbarui nilai tes, wawancara, rapor, atau prestasi pendaftar.",
    ),
    (
        "selection.simulate",
        "Seleksi & Daftar Ulang",
        "Simulasi Perangkingan",
        "Menjalankan simulasi perangkingan otomatis berdasarkan bobot dan kuota.",
    ),
    (
        "selection.finalize",
        "Seleksi & Daftar Ulang",
        "Finalisasi & Publikasi Kelulusan",
        "Menetapkan kelulusan resmi dan mempublikasikan pengumuman SPMB.",
    ),
    (
        "reregistrations.manage",
        "Seleksi & Daftar Ulang",
        "Kelola Daftar Ulang",
        "Memverifikasi konfirmasi daftar ulang calon murid yang diterima.",
    ),
    (
        "payments.view",
        "Keuangan (Opsional)",
        "Lihat Tagihan & Pembayaran",
        "Melihat status invoice dan riwayat pembayaran jika mode berbayar diaktifkan.",
    ),
    (
        "payments.verify",
        "Keuangan (Opsional)",
        "Verifikasi Pembayaran Manual",
        "Menyetujui atau menolak bukti transfer manual dari calon murid.",
    ),
    (
        "admins.manage",
        "Sistem & RBAC",
        "Kelola Akun Multi-Admin",
        "Menambah, mengubah role, mengaktifkan/menonaktifkan akun admin panitia.",
    ),
    (
        "rbac.manage",
        "Sistem & RBAC",
        "Kelola Role & Matriks Permission",
        "Membuat role khusus dan mengatur izin granular setiap role admin.",
    ),
    (
        "settings.manage",
        "Sistem & RBAC",
        "Pengaturan, Tema & OpenWA",
        "Mengubah profil sekolah, paksa tema global, modul pembayaran, dan gateway OpenWA.",
    ),
    (
        "audit.view",
        "Sistem & RBAC",
        "Lihat Log Audit Aktivitas",
        "Memantau rekam jejak aksi sensitif seluruh admin dan panitia.",
    ),
    (
        "audit.delete",
        "Sistem & RBAC",
        "Hapus & Bersihkan Log Audit Aktivitas",
        "Menghapus entri log audit satuan, terpilih, atau membersihkan riwayat lama.",
    ),
    (
        "backups.manage",
        "Sistem & RBAC",
        "Kelola Backup & Pemulihan Database",
        "Membuat, mengunduh, menghapus, dan mengatur jadwal backup database (pemulihan/restore khusus Super Admin).",
    ),
];

const ROLE_DEFS: &[(&str, &str, &str, &[&str])] = &[
    (
        "super_admin",
        "Super Admin",
        "Akses penuh seluruh modul, manajemen multi-admin, RBAC, dan pengaturan sistem.",
        &[
            "dashboard.view",
            "academic.manage",
            "majors.manage",
            "tracks.manage",
            "form_fields.manage",
            "portal.manage",
            "registrations.view",
            "registrations.create",
            "registrations.verify",
            "registrations.export",
            "scores.manage",
            "selection.simulate",
            "selection.finalize",
            "reregistrations.manage",
            "payments.view",
            "payments.verify",
            "admins.manage",
            "rbac.manage",
            "settings.manage",
            "audit.view",
            "audit.delete",
            "backups.manage",
        ],
    ),
    (
        "admin_spmb",
        "Admin SPMB",
        "Pengelola utama operasional SPMB: konfigurasi gelombang, jalur, verifikasi, seleksi, dan laporan.",
        &[
            "dashboard.view",
            "academic.manage",
            "majors.manage",
            "tracks.manage",
            "form_fields.manage",
            "portal.manage",
            "registrations.view",
            "registrations.create",
            "registrations.verify",
            "registrations.export",
            "scores.manage",
            "selection.simulate",
            "selection.finalize",
            "reregistrations.manage",
            "audit.view",
        ],
    ),
    (
        "verifikator",
        "Verifikator Berkas",
        "Panitia pemeriksa kelengkapan berkas calon murid dan permintaan revisi.",
        &[
            "dashboard.view",
            "registrations.view",
            "registrations.create",
            "registrations.verify",
        ],
    ),
    (
        "tim_seleksi",
        "Tim Seleksi & Penilai",
        "Tim penginput nilai tes/wawancara dan simulasi perangkingan seleksi.",
        &[
            "dashboard.view",
            "registrations.view",
            "registrations.export",
            "scores.manage",
            "selection.simulate",
        ],
    ),
    (
        "keuangan",
        "Bendahara / Keuangan",
        "Verifikasi bukti pembayaran formulir/daftar ulang ketika mode berbayar diaktifkan.",
        &[
            "dashboard.view",
            "registrations.view",
            "registrations.export",
            "payments.view",
            "payments.verify",
        ],
    ),
    (
        "operator_jurusan",
        "Operator Jurusan",
        "Panitia teknis dengan cakupan khusus pada jurusan tertentu.",
        &[
            "dashboard.view",
            "registrations.view",
            "registrations.create",
            "registrations.verify",
            "scores.manage",
        ],
    ),
];

#[seeder]
pub async fn rbac() -> laravel::Result<()> {
    let mut permission_ids: HashMap<String, u64> = HashMap::new();

    for &(key, group_name, label, description) in PERMISSION_DEFS {
        let perm = if let Some(mut existing) = Permission::query().filter(Permission::key.eq(key)).first().await? {
            update!(existing {
                group_name: group_name.to_owned(),
                label: label.to_owned(),
                description: Some(description.to_owned()),
            })
            .await?;
            existing
        } else {
            create!(Permission {
                key: key.to_owned(),
                group_name: group_name.to_owned(),
                label: label.to_owned(),
                description: Some(description.to_owned()),
            })
            .await?
        };

        permission_ids.insert(key.to_owned(), perm.id);
    }

    for &(slug, name, description, perm_keys) in ROLE_DEFS {
        let role = if let Some(existing) = Role::query().filter(Role::slug.eq(slug)).first().await? {
            existing
        } else {
            create!(Role {
                slug: slug.to_owned(),
                name: name.to_owned(),
                description: Some(description.to_owned()),
                is_system: true,
            })
            .await?
        };

        let ids: Vec<u64> = perm_keys
            .iter()
            .filter_map(|k| permission_ids.get(*k).copied())
            .collect();

        rbac_actions::sync_role_permissions(role.id, &ids).await?;
    }

    let _ = SchoolSetting::current().await?;
    let _ = FormField::ensure_defaults().await?;
    let _ = PortalContent::current().await?;

    const WA_TEMPLATES: &[(&str, &str, &str)] = &[
        (
            "registration_submitted",
            "Formulir Pendaftaran Diterima",
            "Halo {{name}}, formulir SPMB Anda di {{school_name}} telah diterima dengan No. Pendaftaran {{registration_number}}. Pantau status verifikasi di portal SPMB.",
        ),
        (
            "revision_required",
            "Permintaan Revisi Berkas",
            "Halo {{name}} ({{registration_number}}), panitia {{school_name}} meminta revisi berkas/biodata dengan catatan: {{note}}. Silakan perbaiki di Portal Calon Murid.",
        ),
        (
            "registration_verified",
            "Berkas Terverifikasi Lengkap",
            "Halo {{name}}, berkas pendaftaran {{registration_number}} di {{school_name}} telah TERVERIFIKASI LENGKAP dan siap mengikuti tahap seleksi.",
        ),
        (
            "selection_accepted",
            "Pengumuman Lolos Seleksi SPMB",
            "Selamat {{name}}! Anda dinyatakan DITERIMA di {{school_name}} pada jurusan {{major_name}} ({{registration_number}}). Silakan lakukan konfirmasi Daftar Ulang di Portal SPMB.",
        ),
        (
            "reregistration_verified",
            "Daftar Ulang Disahkan",
            "Selamat {{name}}, proses Daftar Ulang Anda ({{registration_number}}) di {{school_name}} telah DISAHKAN oleh panitia.",
        ),
    ];

    for &(code, name, body) in WA_TEMPLATES {
        let exists = NotificationTemplate::query()
            .filter(NotificationTemplate::code.eq(code))
            .exists()
            .await?;
        if !exists {
            create!(NotificationTemplate {
                code: code.to_owned(),
                name: name.to_owned(),
                channel: "whatsapp".to_owned(),
                body_template: body.to_owned(),
                is_active: true,
            })
            .await?;
        }
    }

    Ok(())
}
