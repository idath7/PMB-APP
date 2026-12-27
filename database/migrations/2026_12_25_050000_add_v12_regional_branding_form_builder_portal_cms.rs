use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("school_settings", |table| {
            table.string("app_name").length(120).default("Portal SPMB");
            table.string("school_logo_path").length(255).nullable();
            table.string("school_logo_pdf_path").length(255).nullable();
            table.string("app_logo_path").length(255).nullable();
            table.string("regional_locale").length(16).default("id-ID");
            table.string("timezone").length(64).default("Asia/Jakarta");
            table.string("date_format").length(32).default("dd/MM/yyyy");
            table.boolean("use_24_hour_clock").default(true);
        })
        .await?;

    tx.schema()
        .alter("registrations", |table| {
            table.string("input_source").length(24).default("online_portal");
            table
                .foreign_id("created_by_admin_id")
                .nullable()
                .references("users")
                .null_on_delete();
            table.jsonb("custom_fields_json").nullable();
            table.index(["input_source", "created_at"]);
        })
        .await?;

    tx.schema()
        .create("form_fields", |table| {
            table.id();
            table.string("section").length(32).default("tambahan");
            table.string("field_key").length(64).unique();
            table.string("label").length(150);
            table.string("field_type").length(24).default("text");
            table.string("placeholder").length(255).nullable();
            table.string("help_text").length(500).nullable();
            table.jsonb("options_json").nullable();
            table.boolean("is_system").default(false);
            table.boolean("is_required").default(false);
            table.boolean("is_visible").default(true);
            table.integer("sort_order").default(0);
            table.timestamps();

            table.index(["section", "is_visible", "sort_order"]);
        })
        .await?;

    tx.schema()
        .create("portal_contents", |table| {
            table.id();
            table
                .string("hero_badge")
                .length(120)
                .default("Penerimaan Murid Baru");
            table
                .string("hero_title")
                .length(200)
                .default("Penerimaan Murid Baru");
            table.text("hero_subtitle").nullable();
            table
                .string("hero_cta_primary_label")
                .length(80)
                .default("Daftar Sekarang");
            table
                .string("hero_cta_secondary_label")
                .length(80)
                .default("Cek Status & Pengumuman");
            table.string("hero_banner_path").length(255).nullable();
            table.boolean("announcement_banner_enabled").default(false);
            table.string("announcement_banner_text").length(500).nullable();
            table
                .string("announcement_banner_type")
                .length(20)
                .default("info");
            table.boolean("show_stats_strip").default(true);
            table.boolean("show_waves_section").default(true);
            table.boolean("show_quotas_section").default(true);
            table.boolean("show_tracks_section").default(true);
            table.boolean("show_flow_section").default(true);
            table.boolean("show_faq_section").default(true);
            table.jsonb("flow_steps_json").nullable();
            table.jsonb("highlights_json").nullable();
            table.jsonb("faq_items_json").nullable();
            table.string("contact_hours").length(200).nullable();
            table.string("contact_whatsapp").length(32).nullable();
            table.string("footer_note").length(500).nullable();
            table.timestamps();
        })
        .await
}
