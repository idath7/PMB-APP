use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("wave_tracks", |table| {
            table.id();
            table
                .foreign_id("wave_id")
                .references("admission_waves")
                .cascade_on_delete();
            table
                .foreign_id("track_id")
                .references("admission_tracks")
                .cascade_on_delete();

            table.unique(["wave_id", "track_id"]);
            table.index(["track_id"]);
        })
        .await?;

    // Align existing clean-production installs (v1.30.0) where announcement_feature_enabled
    // defaulted to true even though selection mode was off and no wave announced dates.
    tx.query(
        "UPDATE portal_contents \
         SET announcement_feature_enabled = FALSE, \
             hero_cta_secondary_label = CASE \
                 WHEN hero_cta_secondary_label = 'Cek Status & Pengumuman' THEN 'Lihat Jadwal & Alur' \
                 ELSE hero_cta_secondary_label \
             END \
         WHERE announcement_feature_enabled = TRUE \
           AND show_spotlight_info_section = FALSE \
           AND show_featured_programs_section = FALSE \
           AND show_timeline_section = FALSE \
           AND show_faq_section = FALSE \
           AND EXISTS ( \
               SELECT 1 FROM school_settings \
               WHERE COALESCE((admission_config_json->>'selection_module_enabled')::boolean, FALSE) = FALSE \
           ) \
           AND NOT EXISTS ( \
               SELECT 1 FROM admission_waves \
               WHERE announcement_date IS NOT NULL OR status = 'announced' \
           )",
    )
    .statement()
    .await?;

    Ok(())
}
