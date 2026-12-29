use app::models::{AuditLog, PortalBanner, PortalContent, PortalSlide, Role, User, UserRole};
use app::seeders;
use laravel::http::client::Attachment;
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;
use serde_json::json;

fn valid_1x1_png() -> Vec<u8> {
    vec![
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00,
        0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
        0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00, 0x00, 0x03, 0x01, 0x01, 0x00, 0x18,
        0xDD, 0x8D, 0xB0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
    ]
}

#[laravel::test]
async fn public_portal_seeds_default_slides_and_banners_and_renders_props(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let res = app.get("/").await;
    res.assert_ok();
    res.assert_inertia()
        .component("Welcome")
        .has("slides")
        .has("banners")
        .equals("changelog", json!([]))
        .equals("portalContent.slider_autoplay", true)
        .equals("portalContent.show_banners_section", true);

    assert_eq!(PortalSlide::query().count().await?, 3);
    assert_eq!(PortalBanner::query().count().await?, 2);

    Ok(())
}

#[laravel::test]
async fn admin_portal_manager_manages_slides_banners_images_and_blocks_admin_cta_urls(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let _disk = storage::fake("local")?;
    let admin = User::factory().super_admin().create().await?;

    // 1. Reject forbidden /admin CTA URL on slide creation (privacy & security gate)
    app.post("/admin/portal-manager/slides")
        .acting_as(&admin)
        .json(json!({
            "badge": "Uji Privasi",
            "title": "Slide Terlarang",
            "cta_primary_label": "Ke Admin",
            "cta_primary_url": "/admin/settings",
            "theme_preset": "teal",
            "is_active": true
        }))
        .await
        .assert_invalid(&["cta_primary_url"]);

    // 2. Reject javascript: XSS CTA URL on banner creation
    app.post("/admin/portal-manager/banners")
        .acting_as(&admin)
        .json(json!({
            "badge": "XSS Test",
            "title": "Banner Tidak Aman",
            "cta_label": "Klik",
            "cta_url": "javascript:alert(1)",
            "accent_theme": "coral",
            "is_active": true
        }))
        .await
        .assert_invalid(&["cta_url"]);

    // 3. Create valid Hero Slide & upload local PNG image
    app.post("/admin/portal-manager/slides")
        .acting_as(&admin)
        .json(json!({
            "badge": "Gelombang 1",
            "title": "Pendaftaran SPMB Modern Dibuka",
            "subtitle": "Nikmati kemudahan pendaftaran online gratis dari rumah.",
            "cta_primary_label": "Daftar Sekarang",
            "cta_primary_url": "/daftar",
            "cta_secondary_label": "Lihat Jadwal",
            "cta_secondary_url": "#jadwal",
            "theme_preset": "navy",
            "is_active": true,
            "sort_order": 5
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let slide = PortalSlide::query()
        .filter(PortalSlide::title.eq("Pendaftaran SPMB Modern Dibuka"))
        .first_or_fail()
        .await?;

    // Reject SVG XSS upload on slide image
    app.post(format!("/admin/portal-manager/slides/{}/image", slide.id))
        .acting_as(&admin)
        .attach(
            "image",
            Attachment::from_data("<svg><script>alert(1)</script></svg>", "bad.svg"),
        )
        .await
        .assert_invalid(&["image"]);

    // Upload valid PNG & verify local serving endpoint
    app.post(format!("/admin/portal-manager/slides/{}/image", slide.id))
        .acting_as(&admin)
        .attach("image", Attachment::from_data(valid_1x1_png(), "slide.png"))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let served_slide = app.get(format!("/branding/slide/{}", slide.id)).await;
    served_slide.assert_ok();
    assert_eq!(served_slide.header("content-type"), Some("image/png"));
    assert_eq!(served_slide.header("x-content-type-options"), Some("nosniff"));

    // 3b. Extended Hero Slide template themes (royal/crimson/ocean/gold) persist cleanly & unknown falls back to teal
    for theme in ["royal", "crimson", "ocean", "gold"] {
        let title = format!("Slide Template {theme}");
        app.post("/admin/portal-manager/slides")
            .acting_as(&admin)
            .json(json!({
                "badge": "Template Siap Pakai",
                "title": title,
                "subtitle": "Dapat disesuaikan teks, tombol, dan fotonya.",
                "cta_primary_label": "Daftar Sekarang",
                "cta_primary_url": "/daftar",
                "theme_preset": theme,
                "is_active": true
            }))
            .await
            .assert_redirect_to("/admin/portal-manager");

        let saved = PortalSlide::query()
            .filter(PortalSlide::title.eq(format!("Slide Template {theme}")))
            .first_or_fail()
            .await?;
        assert_eq!(saved.theme_preset, theme);
    }

    app.post("/admin/portal-manager/slides")
        .acting_as(&admin)
        .json(json!({
            "title": "Slide Tema Fallback",
            "theme_preset": "unknown-theme",
            "is_active": true
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");
    let fallback_slide = PortalSlide::query()
        .filter(PortalSlide::title.eq("Slide Tema Fallback"))
        .first_or_fail()
        .await?;
    assert_eq!(fallback_slide.theme_preset, "teal");

    // 4. Create valid Promo Banner & upload local PNG image
    app.post("/admin/portal-manager/banners")
        .acting_as(&admin)
        .json(json!({
            "badge": "Beasiswa Prestasi",
            "title": "Beasiswa Penuh Jalur Akademik & Non-Akademik",
            "description": "Kesempatan potongan hingga 100% bagi lulusan berprestasi.",
            "cta_label": "Lihat Panduan Jalur",
            "cta_url": "#jalur",
            "accent_theme": "emerald",
            "is_active": true,
            "sort_order": 5
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let banner = PortalBanner::query()
        .filter(PortalBanner::title.eq("Beasiswa Penuh Jalur Akademik & Non-Akademik"))
        .first_or_fail()
        .await?;

    app.post(format!("/admin/portal-manager/banners/{}/image", banner.id))
        .acting_as(&admin)
        .attach("image", Attachment::from_data(valid_1x1_png(), "banner.png"))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let served_banner = app.get(format!("/branding/banner/{}", banner.id)).await;
    served_banner.assert_ok();
    assert_eq!(served_banner.header("content-type"), Some("image/png"));

    // 4b. Extended Banner template accent themes (royal/ocean/gold) persist cleanly & unknown falls back to teal
    for accent in ["royal", "ocean", "gold"] {
        let title = format!("Banner Template {accent}");
        app.post("/admin/portal-manager/banners")
            .acting_as(&admin)
            .json(json!({
                "badge": "Template Banner",
                "title": title,
                "description": "Informasi siap pakai yang bebas disesuaikan.",
                "cta_label": "Pelajari Alur",
                "cta_url": "#alur",
                "accent_theme": accent,
                "is_active": true
            }))
            .await
            .assert_redirect_to("/admin/portal-manager");

        let saved = PortalBanner::query()
            .filter(PortalBanner::title.eq(format!("Banner Template {accent}")))
            .first_or_fail()
            .await?;
        assert_eq!(saved.accent_theme, accent);
    }

    app.post("/admin/portal-manager/banners")
        .acting_as(&admin)
        .json(json!({
            "title": "Banner Aksen Fallback",
            "accent_theme": "unknown-accent",
            "is_active": true
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");
    let fallback_banner = PortalBanner::query()
        .filter(PortalBanner::title.eq("Banner Aksen Fallback"))
        .first_or_fail()
        .await?;
    assert_eq!(fallback_banner.accent_theme, "teal");

    // 5. Update slider global settings (autoplay + interval clamp + banners title)
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .json(json!({
            "announcement_banner_enabled": false,
            "show_stats_strip": true,
            "show_waves_section": true,
            "show_quotas_section": true,
            "show_tracks_section": true,
            "show_flow_section": true,
            "show_faq_section": true,
            "slider_autoplay": true,
            "slider_interval_ms": 8000,
            "show_banners_section": true,
            "banners_section_title": "Sorotan & Info Penting Sekolah",
            "show_highlights_section": true,
            "show_quick_check_widget": true,
            "flow_steps": [],
            "highlights": [
                { "title": "Unggul", "description": "Fasilitas lengkap.", "icon": "award" }
            ],
            "faq_items": []
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let content = PortalContent::current().await?;
    assert_eq!(content.slider_interval_ms, 8000);
    assert_eq!(content.banners_section_title, "Sorotan & Info Penting Sekolah");

    // 6. Verify audit logs were written
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("portal_slide.create"))
            .exists()
            .await?
    );
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("portal_banner.create"))
            .exists()
            .await?
    );

    // 7. Verify verifikator without portal.manage permission is blocked (403)
    let verif_role = Role::query()
        .filter(Role::slug.eq("verifikator"))
        .first_or_fail()
        .await?;
    let verif_user = User::factory().admin().create().await?;
    create!(UserRole {
        user_id: verif_user.id,
        role_id: verif_role.id,
        scoped_major_id: None,
    })
    .await?;

    app.post("/admin/portal-manager/slides")
        .acting_as(&verif_user)
        .json(json!({
            "title": "Tidak Berizin"
        }))
        .await
        .assert_forbidden();

    app.post("/admin/portal-manager/banners")
        .acting_as(&verif_user)
        .json(json!({
            "title": "Banner Tidak Berizin"
        }))
        .await
        .assert_forbidden();

    // 8. Delete slide & banner cleanly
    app.delete(format!("/admin/portal-manager/slides/{}", slide.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/portal-manager");

    app.delete(format!("/admin/portal-manager/banners/{}", banner.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/portal-manager");

    assert!(PortalSlide::find(slide.id).await?.is_none());
    assert!(PortalBanner::find(banner.id).await?.is_none());

    Ok(())
}
