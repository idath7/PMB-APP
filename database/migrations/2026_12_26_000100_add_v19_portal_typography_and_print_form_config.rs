use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("portal_contents", |table| {
            table.jsonb("portal_typography_json").nullable();
        })
        .await?;

    tx.schema()
        .alter("school_settings", |table| {
            table.jsonb("print_form_config_json").nullable();
        })
        .await
}
