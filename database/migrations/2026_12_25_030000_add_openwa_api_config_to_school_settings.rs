use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("school_settings", |table| {
            table.text("openwa_api_key_encrypted").nullable();
            table.string("openwa_auth_mode").length(32).default("both");
            table.string("openwa_session_name").length(64).nullable();
            table.integer("openwa_timeout_seconds").default(15);
        })
        .await
}
