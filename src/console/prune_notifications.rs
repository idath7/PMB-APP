use laravel::console::{Console, command};

use crate::actions::in_app_notifications;

/// Hapus notifikasi dalam-aplikasi yang sudah dibaca dan melewati batas retensi.
#[command("notifications:prune")]
pub async fn prune_notifications(
    /// Jumlah hari retensi untuk notifikasi yang sudah dibaca.
    #[arg(long)]
    days: Option<i64>,
    console: &mut Console,
) -> laravel::Result<()> {
    let retention_days = days.unwrap_or_else(in_app_notifications::default_retention_days);
    let deleted = in_app_notifications::prune_read_notifications(retention_days).await?;
    console.info(format!(
        "Berhasil membersihkan {deleted} notifikasi lama (retensi > {retention_days} hari)."
    ));
    Ok(())
}
