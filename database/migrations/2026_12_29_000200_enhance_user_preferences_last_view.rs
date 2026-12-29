use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("user_preferences", |table| {
            table.string("last_working_url").length(512).nullable();
            table.jsonb("recent_views_json").nullable();
        })
        .await?;

    Ok(())
}
