use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("school_settings", |table| {
            table.boolean("admin_wa_otp_enabled").default(false);
        })
        .await
}
