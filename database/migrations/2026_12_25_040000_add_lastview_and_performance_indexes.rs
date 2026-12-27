use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("user_preferences", |table| {
            table.string("last_visited_url").length(512).nullable();
            table.timestamp("last_visited_at").nullable();
        })
        .await?;

    tx.schema()
        .alter("registrations", |table| {
            table.index(["track_id", "status"]);
            table.index(["submitted_at"]);
        })
        .await?;

    tx.schema()
        .alter("registration_major_choices", |table| {
            table.index(["major_id", "registration_id"]);
        })
        .await?;

    tx.schema()
        .alter("invoices", |table| {
            table.index(["status", "id"]);
        })
        .await?;

    tx.schema()
        .alter("reregistrations", |table| {
            table.index(["accepted_major_id", "status"]);
        })
        .await
}
