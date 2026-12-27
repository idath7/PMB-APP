use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("academic_years", |table| {
            table.id();
            table.string("name").length(32).unique();
            table.boolean("is_active").default(false);
            table.text("description").nullable();
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("admission_waves", |table| {
            table.id();
            table
                .foreign_id("academic_year_id")
                .constrained()
                .cascade_on_delete();
            table.string("code").length(32);
            table.string("name").length(120);
            table.date("registration_start_date");
            table.date("registration_end_date");
            table.date("announcement_date").nullable();
            table.date("reregistration_start_date").nullable();
            table.date("reregistration_end_date").nullable();
            // Default Gratis Rp 0 — pembayaran hanya aktif bila diaktifkan eksplisit oleh sekolah
            table.boolean("is_paid_registration").default(false);
            table.decimal("registration_fee", 12, 2).default(0);
            table.boolean("is_paid_reregistration").default(false);
            table.decimal("reregistration_fee", 12, 2).default(0);
            table.string("status").length(24).default("draft");
            table.timestamps();

            table.unique(["academic_year_id", "code"]);
            table.index(["academic_year_id", "status"]);
        })
        .await?;

    tx.schema()
        .create("majors", |table| {
            table.id();
            table.string("code").length(32).unique();
            table.string("name").length(150);
            table.text("description").nullable();
            table.integer("total_quota").default(0);
            table.boolean("is_active").default(true);
            table.integer("sort_order").default(0);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("admission_tracks", |table| {
            table.id();
            table
                .foreign_id("academic_year_id")
                .constrained()
                .cascade_on_delete();
            table.string("code").length(32);
            table.string("name").length(120);
            table.text("description").nullable();
            table.small_integer("max_major_choices").default(2);
            table.boolean("allow_second_choice_spillover").default(true);
            table.boolean("is_free_override").default(false);
            table.boolean("is_active").default(true);
            table.integer("sort_order").default(0);
            table.timestamps();

            table.unique(["academic_year_id", "code"]);
        })
        .await?;

    tx.schema()
        .create("track_major_quotas", |table| {
            table.id();
            table
                .foreign_id("wave_id")
                .references("admission_waves")
                .cascade_on_delete();
            table
                .foreign_id("track_id")
                .references("admission_tracks")
                .cascade_on_delete();
            table
                .foreign_id("major_id")
                .references("majors")
                .cascade_on_delete();
            table.integer("quota").default(0);
            table.timestamps();

            table.unique(["wave_id", "track_id", "major_id"]);
        })
        .await?;

    tx.schema()
        .create("track_document_requirements", |table| {
            table.id();
            table
                .foreign_id("track_id")
                .references("admission_tracks")
                .cascade_on_delete();
            table.string("code").length(48);
            table.string("label").length(150);
            table.text("description").nullable();
            table.boolean("is_required").default(true);
            table.string("allowed_mimes").length(120).default("pdf,jpg,jpeg,png");
            table.integer("max_size_kb").default(2048);
            table.integer("sort_order").default(0);
            table.timestamps();

            table.unique(["track_id", "code"]);
        })
        .await?;

    tx.schema()
        .create("track_scoring_components", |table| {
            table.id();
            table
                .foreign_id("track_id")
                .references("admission_tracks")
                .cascade_on_delete();
            table.string("code").length(48);
            table.string("label").length(150);
            table.string("input_source").length(32).default("committee_input");
            table.decimal("weight_percent", 5, 2).default(0);
            table.decimal("min_value", 8, 2).default(0);
            table.decimal("max_value", 8, 2).default(100);
            table.small_integer("tie_breaker_priority").default(1);
            table.boolean("is_active").default(true);
            table.timestamps();

            table.unique(["track_id", "code"]);
        })
        .await
}
