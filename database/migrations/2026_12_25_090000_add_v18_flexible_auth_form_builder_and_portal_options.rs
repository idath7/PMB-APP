use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    // 1. Flexible applicant registration & login identifiers (Asal Sekolah + NISN)
    tx.schema()
        .alter("users", |table| {
            table.string("previous_school_name").length(150).nullable();
            table.string("nisn").length(16).nullable().unique();
        })
        .await?;

    // 2. Secure hashed OTP codes for WhatsApp Login & Password Reset (OpenWA)
    tx.schema()
        .create("auth_otps", |table| {
            table.id();
            table
                .foreign_id("user_id")
                .references("users")
                .cascade_on_delete();
            table.string("purpose").length(24);
            table.string("phone").length(32);
            table.string("code_hash").length(128);
            table.small_integer("attempts").default(0);
            table.timestamp("expires_at");
            table.timestamp("consumed_at").nullable();
            table.string("ip_address").length(45).nullable();
            table.timestamps();

            table.index(["user_id", "purpose", "consumed_at", "expires_at"]);
            table.index(["phone", "purpose", "created_at"]);
        })
        .await?;

    // 3. Optional Announcement Feature toggle & Hero alternative info card on public portal
    tx.schema()
        .alter("portal_contents", |table| {
            table.boolean("announcement_feature_enabled").default(true);
            table
                .string("hero_alt_card_title")
                .length(160)
                .default("Info Pendaftaran & Bantuan Cepat");
            table.string("hero_alt_card_subtitle").length(300).nullable();
            table.jsonb("hero_alt_card_points_json").nullable();
        })
        .await?;

    // 4. Rich Form Customizer attributes on form_fields
    tx.schema()
        .alter("form_fields", |table| {
            table.string("column_width").length(16).default("half");
            table.string("input_mask").length(24).nullable();
            table.integer("min_length").nullable();
            table.integer("max_length").nullable();
            table.string("default_value").length(255).nullable();
            table.boolean("is_locked").default(false);
        })
        .await?;

    // 5. School-level Form & Registration/Auth customization JSONB
    tx.schema()
        .alter("school_settings", |table| {
            table.jsonb("form_config_json").nullable();
        })
        .await
}
