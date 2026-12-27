use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.string("nip").length(32).nullable().unique();
            table.boolean("must_change_password").default(false);
        })
        .await
}
