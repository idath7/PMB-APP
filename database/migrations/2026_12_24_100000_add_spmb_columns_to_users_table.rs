use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.string("phone").length(32).nullable().unique();
            table.string("user_type").length(32).default("applicant");
            table.boolean("is_super_admin").default(false);
            table.boolean("is_active").default(true);
            table.timestamp("last_login_at").nullable();

            table.index(["user_type", "is_active"]);
        })
        .await
}
