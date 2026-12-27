use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(
        r#"
        ALTER TABLE portal_contents
        ADD COLUMN IF NOT EXISTS map_config_json JSONB NULL
        "#,
    )
    .statement()
    .await?;

    Ok(())
}
