use app::models::{PortalContent, User};
use app::seeders;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn portal_v15_customization_typography_navbar_timeline_and_helpdesk(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let admin = User::factory().super_admin().create().await?;

    // 1. Reject unsafe social link (javascript:)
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
            "social_links": [
                { "platform": "instagram", "label": "Bad", "url": "javascript:alert(1)" }
            ],
            "flow_steps": [],
            "highlights": [],
            "faq_items": []
        }))
        .await
        .assert_invalid(&["social_links"]);

    // 2. Save full v1.5 customization (Plus Jakarta Sans, solid stats, hide quota capacity, 2-layer navbar, timeline, helpdesk)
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
            "portal_font_family": "plus-jakarta-sans",
            "portal_font_scale": "comfortable",
            "stats_card_style": "solid",
            "show_quota_capacity": false,
            "topbar_enabled": true,
            "topbar_whatsapp": "081234567890",
            "topbar_email": "info@sekolah.sch.id",
            "navbar_autohide": true,
            "social_links": [
                { "platform": "instagram", "label": "@sekolahku", "url": "https://instagram.com/sekolahku" },
                { "platform": "youtube", "label": "Sekolah TV", "url": "https://youtube.com/@sekolahtv" }
            ],
            "show_timeline_section": true,
            "timeline_section_title": "Agenda Resmi SPMB",
            "timeline_items": [
                {
                    "date_label": "1–30 Juni 2027",
                    "title": "Pendaftaran Online",
                    "description": "Pengisian formulir dan unggah berkas.",
                    "status": "active",
                    "icon": "user-plus"
                }
            ],
            "helpdesk_enabled": true,
            "helpdesk_title": "Layanan Bantuan SPMB",
            "helpdesk_subtitle": "Siap membantu pendaftar setiap hari kerja.",
            "helpdesk_whatsapp": "081299990000",
            "helpdesk_prefill_message": "Halo Panitia SPMB, saya butuh bantuan.",
            "flow_steps": [],
            "highlights": [],
            "faq_items": []
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let saved = PortalContent::current().await?;
    assert_eq!(saved.portal_font_family, "plus-jakarta-sans");
    assert_eq!(saved.portal_font_scale, "comfortable");
    assert_eq!(saved.stats_card_style, "solid");
    assert!(!saved.show_quota_capacity);
    assert!(saved.navbar_autohide);
    assert_eq!(saved.timeline_section_title, "Agenda Resmi SPMB");
    assert_eq!(saved.helpdesk_whatsapp.as_deref(), Some("081299990000"));

    // 3. Verify Welcome page receives all v1.5 props cleanly and hides changelog
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("portalContent.portal_font_family", "plus-jakarta-sans")
        .equals("portalContent.portal_font_scale", "comfortable")
        .equals("portalContent.stats_card_style", "solid")
        .equals("portalContent.show_quota_capacity", false)
        .equals("portalChrome.topbar_email", "info@sekolah.sch.id")
        .equals("portalChrome.helpdesk_enabled", true)
        .equals("changelog", json!([]))
        .has("timelineItems");

    // 4. Verify CheckStatus & VerifyQr also receive portalChrome consistently
    app.get("/cek-status")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CheckStatus")
        .equals("portalChrome.portal_font_family", "plus-jakarta-sans")
        .equals("portalChrome.topbar_whatsapp", "081234567890")
        .equals("portalChrome.helpdesk_whatsapp", "081299990000");

    app.get("/verifikasi/sample-token")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/VerifyQr")
        .equals("portalChrome.portal_font_family", "plus-jakarta-sans");

    Ok(())
}
