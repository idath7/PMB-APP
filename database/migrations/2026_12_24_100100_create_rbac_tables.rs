use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("roles", |table| {
            table.id();
            table.string("slug").length(64).unique();
            table.string("name").length(120);
            table.text("description").nullable();
            table.boolean("is_system").default(false);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("permissions", |table| {
            table.id();
            table.string("key").length(100).unique();
            table.string("group_name").length(80);
            table.string("label").length(150);
            table.text("description").nullable();
            table.timestamps();

            table.index(["group_name"]);
        })
        .await?;

    tx.schema()
        .create("role_permissions", |table| {
            table.id();
            table.foreign_id("role_id").constrained().cascade_on_delete();
            table.foreign_id("permission_id").constrained().cascade_on_delete();

            table.unique(["role_id", "permission_id"]);
        })
        .await?;

    tx.schema()
        .create("user_roles", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.foreign_id("role_id").constrained().cascade_on_delete();
            table.big_integer("scoped_major_id").nullable();
            table.timestamps();

            table.unique(["user_id", "role_id"]);
            table.index(["user_id"]);
        })
        .await
}
