use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("school_settings", |table| {
            table.jsonb("new_applicant_wa_config_json").nullable();
        })
        .await?;

    tx.query(
        "INSERT INTO notification_templates (code, name, channel, body_template, is_active, created_at, updated_at) \
         VALUES (\
           'admin_new_applicant_alert', \
           'Notifikasi Panitia / Grup: Pendaftar Baru', \
           'whatsapp', \
           '*Notifikasi SPMB — {{event_label}}*\n\nNama: *{{name}}*\nAsal Sekolah: {{previous_school}}\nNo. WA: {{phone_wa}}\nNo. Daftar: {{registration_number}}\nJalur / Jurusan: {{track_name}} / {{major_name}}\nStatus: {{status_label}}\nWaktu: {{submitted_at}}\n\nSilakan periksa detail pendaftar di Panel Panitia {{school_name}}.', \
           true, \
           NOW(), \
           NOW()\
         ) \
         ON CONFLICT (code) DO NOTHING",
    )
    .statement()
    .await?;

    Ok(())
}
