use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    // 1. Store birth_date on users so /daftar captures tanggal lahir (instead of requiring NISN upfront)
    tx.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_date DATE NULL")
        .statement()
        .await?;

    // 2. Replace global unique constraint on users.phone so parents/guardians/teachers can share 1 WA number
    //    across multiple applicant accounts while keeping admin/committee WA numbers strictly unique.
    tx.query("ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_unique")
        .statement()
        .await?;
    tx.query("DROP INDEX IF EXISTS users_phone_unique")
        .statement()
        .await?;
    tx.query("CREATE INDEX IF NOT EXISTS users_phone_user_type_index ON users (phone, user_type)")
        .statement()
        .await?;
    tx.query(
        "CREATE UNIQUE INDEX IF NOT EXISTS users_admin_phone_unique \
         ON users (phone) \
         WHERE phone IS NOT NULL AND (user_type = 'admin' OR is_super_admin = true)",
    )
    .statement()
    .await?;

    // 3. Index NIK and phone_wa on registrations for fast duplicate checks & shared WA batch badges.
    tx.query("CREATE INDEX IF NOT EXISTS registrations_nik_index ON registrations (nik)")
        .statement()
        .await?;
    tx.query("CREATE INDEX IF NOT EXISTS registrations_phone_wa_index ON registrations (phone_wa)")
        .statement()
        .await?;

    Ok(())
}
