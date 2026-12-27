use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("registrations", |table| {
            table.id();
            table.string("registration_number").length(40).nullable().unique();
            table.string("qr_token").length(64).unique();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table
                .foreign_id("wave_id")
                .references("admission_waves")
                .restrict_on_delete();
            table
                .foreign_id("track_id")
                .references("admission_tracks")
                .restrict_on_delete();
            table.string("status").length(32).default("draft");

            // Biodata siswa & asal sekolah
            table.string("full_name").length(150);
            table.string("nisn").length(20).nullable();
            table.string("nik").length(20).nullable();
            table.string("gender").length(8).nullable();
            table.string("birth_place").length(100).nullable();
            table.date("birth_date").nullable();
            table.string("religion").length(32).nullable();
            table.string("phone_wa").length(32).nullable();
            table.text("address_full").nullable();
            table.string("previous_school_name").length(150).nullable();
            table.string("previous_school_npsn").length(32).nullable();
            table.small_integer("graduation_year").nullable();

            // Data orang tua / wali terstruktur (JSONB standar PostgreSQL)
            table.jsonb("parents_json").nullable();

            // Timestamp alur & verifikasi
            table.timestamp("submitted_at").nullable();
            table.timestamp("verified_at").nullable();
            table
                .foreign_id("verified_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.text("revision_note").nullable();
            table.decimal("final_score", 8, 4).nullable();
            table.timestamps();

            table.unique(["user_id", "wave_id"]);
            table.index(["wave_id", "status"]);
            table.index(["nisn"]);
        })
        .await?;

    tx.schema()
        .create("registration_major_choices", |table| {
            table.id();
            table
                .foreign_id("registration_id")
                .references("registrations")
                .cascade_on_delete();
            table
                .foreign_id("major_id")
                .references("majors")
                .restrict_on_delete();
            table.small_integer("priority");
            table.timestamps();

            table.unique(["registration_id", "priority"]);
            table.unique(["registration_id", "major_id"]);
        })
        .await?;

    tx.schema()
        .create("registration_documents", |table| {
            table.id();
            table
                .foreign_id("registration_id")
                .references("registrations")
                .cascade_on_delete();
            table
                .foreign_id("requirement_id")
                .references("track_document_requirements")
                .cascade_on_delete();
            table.string("file_path").length(255);
            table.string("original_filename").length(255);
            table.string("mime_type").length(100);
            table.big_integer("file_size_bytes").default(0);
            table.string("status").length(24).default("pending");
            table.text("reviewer_note").nullable();
            table
                .foreign_id("reviewed_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("reviewed_at").nullable();
            table.timestamps();

            table.unique(["registration_id", "requirement_id"]);
            table.index(["registration_id", "status"]);
        })
        .await?;

    tx.schema()
        .create("invoices", |table| {
            table.id();
            table.string("invoice_number").length(64).unique();
            table
                .foreign_id("registration_id")
                .references("registrations")
                .cascade_on_delete();
            table.string("purpose").length(32).default("registration_fee");
            table.decimal("amount", 12, 2).default(0);
            table.string("status").length(32).default("unpaid");
            table.string("payment_method").length(32).default("manual_transfer");
            table.timestamp("expires_at").nullable();
            table.timestamp("paid_at").nullable();
            table.timestamps();

            table.index(["registration_id", "purpose"]);
        })
        .await?;

    tx.schema()
        .create("payments", |table| {
            table.id();
            table
                .foreign_id("invoice_id")
                .references("invoices")
                .cascade_on_delete();
            table.string("provider").length(32).default("manual");
            table.string("external_reference").length(120).nullable();
            table.decimal("amount_paid", 12, 2).default(0);
            table.string("proof_file_path").length(255).nullable();
            table
                .foreign_id("verified_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("verified_at").nullable();
            table.text("rejection_reason").nullable();
            table.jsonb("raw_payload").nullable();
            table.timestamps();
        })
        .await
}
