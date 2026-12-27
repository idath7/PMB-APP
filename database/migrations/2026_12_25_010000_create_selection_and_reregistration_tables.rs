use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("registration_scores", |table| {
            table.id();
            table
                .foreign_id("registration_id")
                .references("registrations")
                .cascade_on_delete();
            table
                .foreign_id("scoring_component_id")
                .references("track_scoring_components")
                .cascade_on_delete();
            table.decimal("raw_value", 8, 2).default(0);
            table.decimal("weighted_value", 8, 4).default(0);
            table.text("notes").nullable();
            table
                .foreign_id("graded_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamps();

            table.unique(["registration_id", "scoring_component_id"]);
        })
        .await?;

    tx.schema()
        .create("selection_runs", |table| {
            table.id();
            table
                .foreign_id("wave_id")
                .references("admission_waves")
                .cascade_on_delete();
            table.string("run_type").length(24).default("simulation");
            table.string("status").length(24).default("completed");
            table
                .foreign_id("triggered_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.jsonb("summary_json").nullable();
            table.timestamp("published_at").nullable();
            table.timestamps();

            table.index(["wave_id", "created_at"]);
        })
        .await?;

    tx.schema()
        .create("selection_results", |table| {
            table.id();
            table
                .foreign_id("selection_run_id")
                .references("selection_runs")
                .cascade_on_delete();
            table
                .foreign_id("registration_id")
                .references("registrations")
                .cascade_on_delete();
            table
                .foreign_id("track_id")
                .references("admission_tracks")
                .restrict_on_delete();
            table
                .foreign_id("assigned_major_id")
                .nullable()
                .references("majors")
                .null_on_delete();
            table.small_integer("assigned_choice_priority").nullable();
            table.integer("rank_position").default(0);
            table.decimal("final_score", 8, 4).default(0);
            table.string("decision").length(24).default("not_accepted");
            table.text("notes").nullable();
            table.timestamps();

            table.unique(["selection_run_id", "registration_id"]);
            table.index(["selection_run_id", "decision"]);
        })
        .await?;

    tx.schema()
        .create("reregistrations", |table| {
            table.id();
            table
                .foreign_id("registration_id")
                .references("registrations")
                .cascade_on_delete();
            table
                .foreign_id("accepted_major_id")
                .references("majors")
                .restrict_on_delete();
            table.string("status").length(24).default("pending");
            table.text("applicant_note").nullable();
            table.timestamp("confirmed_at").nullable();
            table
                .foreign_id("verified_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("verified_at").nullable();
            table.text("admin_note").nullable();
            table.timestamps();

            table.unique(["registration_id"]);
            table.index(["status"]);
        })
        .await
}
