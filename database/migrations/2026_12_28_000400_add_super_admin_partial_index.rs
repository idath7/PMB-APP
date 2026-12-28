use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(
        "CREATE INDEX IF NOT EXISTS users_super_admin_idx \
         ON users (id) WHERE is_super_admin = true",
    )
    .statement()
    .await?;

    Ok(())
}
