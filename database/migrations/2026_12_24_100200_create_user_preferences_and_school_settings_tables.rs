use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("user_preferences", |table| {
            table.id();
            table.foreign_id("user_id").unique().constrained().cascade_on_delete();
            table.string("theme_mode").length(16).default("light");
            table.boolean("force_theme").default(true);
            table.string("sidebar_theme").length(16).default("dark");
            table.string("header_theme").length(16).default("light");
            table.string("active_accent").length(16).default("#FE8A7D");
            table.boolean("sidebar_collapsed").default(false);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("school_settings", |table| {
            table.id();
            table.string("school_name").length(200).default("SMK Negeri Portal SPMB");
            table.string("npsn").length(32).nullable();
            table.string("school_level").length(16).default("SMK");
            table.text("address").nullable();
            table.string("phone").length(32).nullable();
            table.string("email").length(150).nullable();
            table.string("website").length(150).nullable();
            table.string("default_theme_mode").length(16).default("light");
            table.boolean("enforce_global_theme").default(false);
            table.boolean("payment_module_enabled").default(false);
            table.boolean("openwa_enabled").default(false);
            table.string("openwa_base_url").length(255).nullable();
            table.string("openwa_endpoint_send_text").length(120).default("/sendText");
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("audit_logs", |table| {
            table.id();
            table
                .foreign_id("actor_user_id")
                .nullable()
                .references("users")
                .null_on_delete();
            table.string("action").length(100);
            table.string("entity_type").length(80);
            table.string("entity_id").length(64).nullable();
            table.text("description").nullable();
            table.jsonb("before_json").nullable();
            table.jsonb("after_json").nullable();
            table.string("ip_address").length(64).nullable();
            table.timestamp("created_at");

            table.index(["actor_user_id", "created_at"]);
            table.index(["entity_type", "created_at"]);
        })
        .await
}
