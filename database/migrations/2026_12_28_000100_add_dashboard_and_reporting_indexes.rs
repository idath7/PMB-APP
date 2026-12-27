use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    // 1. Accelerate Dashboard & Reports recent-registrations sorting (LIMIT 8) across all years or per wave.
    tx.query(
        "CREATE INDEX IF NOT EXISTS registrations_wave_submitted_id_idx \
         ON registrations (wave_id, submitted_at DESC, id DESC)",
    )
    .statement()
    .await?;

    tx.query(
        "CREATE INDEX IF NOT EXISTS registrations_submitted_id_non_draft_idx \
         ON registrations (submitted_at DESC, id DESC) \
         WHERE status <> 'draft'",
    )
    .statement()
    .await?;

    // 2. Accelerate primary-choice major GROUP BY and EXISTS major-scoping lookups.
    tx.query(
        "CREATE INDEX IF NOT EXISTS reg_major_choices_priority_major_reg_idx \
         ON registration_major_choices (priority, major_id, registration_id)",
    )
    .statement()
    .await?;

    // 3. Covering index for Dashboard & Reports accepted/reregistered breakdowns.
    tx.query(
        "CREATE INDEX IF NOT EXISTS reregistrations_reg_major_idx \
         ON reregistrations (registration_id, accepted_major_id)",
    )
    .statement()
    .await?;

    Ok(())
}
