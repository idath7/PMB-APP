use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("portal_slides", |table| {
            table.id();
            table.string("badge").length(120).default("");
            table.string("title").length(200);
            table.text("subtitle").nullable();
            table.string("cta_primary_label").length(80).nullable();
            table.string("cta_primary_url").length(255).nullable();
            table.string("cta_secondary_label").length(80).nullable();
            table.string("cta_secondary_url").length(255).nullable();
            table.string("image_path").length(255).nullable();
            table.string("theme_preset").length(24).default("teal");
            table.boolean("is_active").default(true);
            table.integer("sort_order").default(0);
            table.timestamps();

            table.index(["is_active", "sort_order", "id"]);
        })
        .await?;

    tx.schema()
        .create("portal_banners", |table| {
            table.id();
            table.string("badge").length(80).nullable();
            table.string("title").length(180);
            table.text("description").nullable();
            table.string("cta_label").length(80).nullable();
            table.string("cta_url").length(255).nullable();
            table.string("image_path").length(255).nullable();
            table.string("accent_theme").length(24).default("teal");
            table.boolean("is_active").default(true);
            table.integer("sort_order").default(0);
            table.timestamps();

            table.index(["is_active", "sort_order", "id"]);
        })
        .await?;

    tx.schema()
        .alter("portal_contents", |table| {
            table.boolean("slider_autoplay").default(true);
            table.integer("slider_interval_ms").default(6000);
            table.boolean("show_banners_section").default(true);
            table
                .string("banners_section_title")
                .length(160)
                .default("Informasi & Sorotan SPMB");
            table.boolean("show_highlights_section").default(true);
            table.boolean("show_quick_check_widget").default(true);
        })
        .await
}
