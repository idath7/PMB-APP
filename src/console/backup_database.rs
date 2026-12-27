use laravel::console::{Console, command};

use crate::actions::db_backup::{self, BackupEngine, BackupSource};

/// Buat backup database SPMB (.sql.gz) secara langsung dari CLI.
#[command("db:backup")]
pub async fn backup_database_cli(
    /// Mesin backup: native (default) atau pg_dump.
    #[arg(long)]
    engine: Option<String>,
    /// Catatan singkat pada header berkas backup.
    #[arg(long)]
    note: Option<String>,
    console: &mut Console,
) -> laravel::Result<()> {
    let selected = BackupEngine::from_str_or_native(engine.as_deref());
    let created = db_backup::create_backup(BackupSource::Cli, selected, note.as_deref()).await?;
    console.info(format!(
        "Backup database berhasil: {} ({} byte, format {})",
        created.filename, created.size_bytes, created.format
    ));
    Ok(())
}

/// Jalankan backup database harian otomatis bila jadwal pada Pengaturan Backup sudah waktunya.
#[command("db:backup-scheduled")]
pub async fn backup_database_scheduled(
    /// Paksa jalankan backup otomatis meski belum mencapai jam jadwal atau sudah berjalan hari ini.
    #[arg(long)]
    force: bool,
    console: &mut Console,
) -> laravel::Result<()> {
    match db_backup::run_scheduled_auto_backup_if_due(force).await? {
        Some(created) => {
            console.info(format!(
                "Backup otomatis selesai: {} ({} byte)",
                created.filename, created.size_bytes
            ));
        }
        None => {
            console.info("Backup otomatis belum dijadwalkan atau sudah selesai untuk hari ini.");
        }
    }
    Ok(())
}
