use app::models::{PortalContent, User};
use app::seeders;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn portal_spotlight_and_featured_programs_render_defaults_and_update(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let admin = User::factory().super_admin().create().await?;

    // 1. Default values render cleanly on Welcome
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("spotlightInfo.enabled", true)
        .equals("spotlightInfo.flow_title", "Alur Pendaftaran")
        .equals("spotlightInfo.notes_title", "Materi Observasi:")
        .equals("spotlightInfo.periods_title", "Periode Pendaftaran")
        .equals("featuredPrograms.enabled", true)
        .equals("featuredPrograms.title", "Program Unggulan");

    // 2. Admin updates spotlight steps, notes, periods, and featured programs
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .json(&json!({
            "announcement_banner_enabled": false,
            "show_stats_strip": true,
            "show_waves_section": true,
            "show_quotas_section": true,
            "show_tracks_section": true,
            "show_flow_section": true,
            "show_faq_section": true,
            "show_spotlight_info_section": true,
            "spotlight_flow_title": "Tahapan Daftar Siswa",
            "spotlight_flow_steps": [
                "Pendaftaran Online/Offline",
                "Observasi & Tes",
                "Daftar Ulang Resmi"
            ],
            "spotlight_notes_title": "Materi Observasi:",
            "spotlight_notes_items": [
                "Kemampuan Bacaan & Hafalan Qur'an",
                "Wawancara Orang Tua"
            ],
            "spotlight_periods_title": "Jadwal Gelombang",
            "spotlight_periods": [
                {
                    "title": "Gelombang 1",
                    "date_range": "15 Desember – 31 Maret 2026",
                    "badge_text": "Beasiswa Awal!",
                    "badge_tone": "pink",
                    "marker_color": "emerald"
                }
            ],
            "show_featured_programs_section": true,
            "featured_programs_title": "Program Unggulan Sekolah",
            "featured_programs_subtitle": "Pembinaan karakter dan prestasi siswa.",
            "featured_programs": [
                { "title": "Tahfidzul Qur'an", "description": "Target hafalan bertahap." },
                { "title": "Bahasa Internasional (Arab & Inggris)", "description": "" }
            ],
            "flow_steps": [],
            "highlights": [],
            "faq_items": []
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let saved = PortalContent::current().await?;
    assert_eq!(saved.spotlight_flow_title, "Tahapan Daftar Siswa");
    assert_eq!(saved.featured_programs_title, "Program Unggulan Sekolah");
    assert_eq!(saved.spotlight_view().flow_steps.len(), 3);
    assert_eq!(saved.spotlight_view().periods.len(), 1);
    assert_eq!(saved.featured_programs_view().items.len(), 2);

    // 3. Public portal reflects saved data immediately
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("spotlightInfo.flow_title", "Tahapan Daftar Siswa")
        .equals("spotlightInfo.periods_title", "Jadwal Gelombang")
        .equals("featuredPrograms.title", "Program Unggulan Sekolah");

    Ok(())
}
