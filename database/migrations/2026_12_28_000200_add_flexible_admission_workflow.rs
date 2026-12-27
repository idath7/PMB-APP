use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("school_settings", |table| {
            table.jsonb("admission_config_json").nullable();
        })
        .await?;

    // Allow schools without majors / penjurusan to record accepted students cleanly
    tx.query("ALTER TABLE reregistrations ALTER COLUMN accepted_major_id DROP NOT NULL")
        .statement()
        .await?;

    // Unlock NISN system field so schools can toggle it optional/hidden via Kelola Formulir
    tx.query("UPDATE form_fields SET is_locked = FALSE WHERE field_key = 'nisn'")
        .statement()
        .await?;

    Ok(())
}
