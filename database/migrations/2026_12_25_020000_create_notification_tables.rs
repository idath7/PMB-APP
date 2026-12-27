use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("notification_templates", |table| {
            table.id();
            table.string("code").length(64).unique();
            table.string("name").length(120);
            table.string("channel").length(24).default("whatsapp");
            table.text("body_template");
            table.boolean("is_active").default(true);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("notification_logs", |table| {
            table.id();
            table.string("channel").length(24).default("whatsapp");
            table.string("template_code").length(64).nullable();
            table.string("recipient_phone").length(40);
            table.string("recipient_name").length(150).nullable();
            table
                .foreign_id("registration_id")
                .nullable()
                .references("registrations")
                .null_on_delete();
            table.text("message_body");
            table.string("provider").length(32).default("openwa");
            table.string("endpoint_url").length(255).nullable();
            table.string("status").length(24).default("queued");
            table.integer("http_status").nullable();
            table.text("response_body").nullable();
            table.text("error_message").nullable();
            table.timestamp("sent_at").nullable();
            table.timestamps();

            table.index(["status", "created_at"]);
        })
        .await
}
