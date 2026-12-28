use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query("ALTER TABLE school_settings ALTER COLUMN school_name SET DEFAULT 'Sekolah / Lembaga'")
        .statement()
        .await?;
    tx.query("ALTER TABLE school_settings ALTER COLUMN school_level SET DEFAULT 'Umum'")
        .statement()
        .await?;

    // Neutralize only untouched legacy defaults; preserve any institution already customized.
    tx.query(
        "UPDATE school_settings SET school_name = 'Sekolah / Lembaga' WHERE school_name = 'SMK Negeri Portal SPMB'",
    )
    .statement()
    .await?;
    tx.query(
        "UPDATE school_settings SET school_level = 'Umum' WHERE school_level = 'SMK' AND school_name = 'Sekolah / Lembaga'",
    )
    .statement()
    .await?;

    Ok(())
}
