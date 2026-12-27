use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path VARCHAR(255) NULL")
        .statement()
        .await?;
    tx.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(1) NULL")
        .statement()
        .await?;
    tx.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_place VARCHAR(100) NULL")
        .statement()
        .await?;
    tx.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT NULL")
        .statement()
        .await?;
    Ok(())
}
