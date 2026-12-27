use app::models::{AuditLog, PortalContent, User, sanitize_gmaps_embed_url, sanitize_gmaps_link_url};
use app::seeders;
use laravel::testing::prelude::*;

#[laravel::test]
async fn gmaps_sanitizers_accept_official_https_and_reject_unsafe_inputs(_app: Application) -> laravel::Result<()> {
    // Extracts clean src URL from full <iframe> snippet
    let iframe_html = r#"<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d100" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>"#;
    assert_eq!(
        sanitize_gmaps_embed_url(Some(iframe_html)).as_deref(),
        Some("https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d100")
    );
    assert_eq!(
        sanitize_gmaps_embed_url(Some(
            "https://www.google.co.id/maps?q=-8.2941,113.5324&amp;output=embed"
        ))
        .as_deref(),
        Some("https://www.google.co.id/maps?q=-8.2941,113.5324&output=embed")
    );

    // Rejects non-HTTPS, XSS schemes, arbitrary domains, and non-embed map URLs
    assert_eq!(sanitize_gmaps_embed_url(Some("javascript:alert(1)")), None);
    assert_eq!(
        sanitize_gmaps_embed_url(Some("http://www.google.com/maps/embed?pb=abc")),
        None
    );
    assert_eq!(
        sanitize_gmaps_embed_url(Some("https://evil.example/maps/embed?pb=abc")),
        None
    );
    assert_eq!(
        sanitize_gmaps_embed_url(Some("https://www.google.com@evil.example/maps/embed?pb=abc")),
        None
    );
    assert_eq!(
        sanitize_gmaps_embed_url(Some("https://www.google.com/maps/place/Jakarta")),
        None
    );

    // Directions link sanitizer
    assert_eq!(
        sanitize_gmaps_link_url(Some("https://maps.app.goo.gl/abc123XYZ")).as_deref(),
        Some("https://maps.app.goo.gl/abc123XYZ")
    );
    assert_eq!(
        sanitize_gmaps_link_url(Some("https://goo.gl/maps/abc123")).as_deref(),
        Some("https://goo.gl/maps/abc123")
    );
    assert_eq!(sanitize_gmaps_link_url(Some("https://evil.example/maps/x")), None);
    assert_eq!(sanitize_gmaps_link_url(Some("http://maps.app.goo.gl/abc123")), None);

    Ok(())
}

#[laravel::test]
async fn admin_can_configure_click_to_load_portal_map_and_csp_allows_google_maps_frames(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    // 1. Default portal keeps map hidden and sets strict CSP with Google Maps frame-src
    let initial = app.get("/").await;
    initial.assert_ok();
    let csp = initial
        .header("content-security-policy")
        .expect("CSP header must be present");
    assert!(
        csp.contains("frame-src 'self' https://www.google.com https://maps.google.com https://www.google.co.id"),
        "CSP must explicitly restrict frame-src to Google Maps HTTPS origins, got: {csp}"
    );
    initial
        .assert_inertia()
        .component("Welcome")
        .equals("portalMap.visible", false);

    // 2. Admin saves map via pasted <iframe> + landmark + coordinates
    let admin = User::factory().super_admin().create().await?;
    let iframe_snippet =
        r#"<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!test" width="600" height="450"></iframe>"#;
    let res = app
        .put("/admin/portal-manager")
        .acting_as(&admin)
        .form([
            ("hero_badge", "SPMB"),
            ("hero_title", "Penerimaan Murid Baru"),
            ("hero_cta_primary_label", "Daftar"),
            ("hero_cta_secondary_label", "Cek Status"),
            ("map_enabled", "true"),
            ("map_title", "Lokasi Kampus Utama"),
            ("map_subtitle", "Akses mudah dari jalur utama."),
            ("map_landmark_note", "Seberang lapangan kecamatan"),
            ("map_embed_url", iframe_snippet),
            ("map_latitude", "-8.294123"),
            ("map_longitude", "113.532456"),
            ("map_directions_url", "https://maps.app.goo.gl/kampusSPMB"),
        ])
        .await;
    res.assert_redirect_to("/admin/portal-manager");

    // 3. Public portal exposes sanitized URL (no raw HTML) & audit log records change
    let updated = app.get("/").await;
    updated.assert_ok();
    updated
        .assert_inertia()
        .component("Welcome")
        .equals("portalMap.visible", true)
        .equals("portalMap.title", "Lokasi Kampus Utama")
        .equals(
            "portalMap.resolved_embed_url",
            "https://www.google.com/maps/embed?pb=!1m18!1m12!test",
        )
        .equals(
            "portalMap.resolved_directions_url",
            "https://maps.app.goo.gl/kampusSPMB",
        );

    let saved = PortalContent::current().await?;
    assert_eq!(
        saved.effective_map_config().embed_url.as_deref(),
        Some("https://www.google.com/maps/embed?pb=!1m18!1m12!test")
    );
    let audit_exists = AuditLog::query()
        .filter(AuditLog::action.eq("portal_content.update"))
        .first()
        .await?;
    assert!(audit_exists.is_some());

    // 4. Coordinate-only fallback (JSON payload matching Inertia useForm.put) clears embed/directions and builds URLs automatically
    let coord_res = app
        .put("/admin/portal-manager")
        .acting_as(&admin)
        .json(&serde_json::json!({
            "map_config_present": true,
            "map_enabled": true,
            "map_embed_url": "",
            "map_directions_url": "",
            "map_latitude": "-8.294123",
            "map_longitude": "113.532456",
        }))
        .await;
    coord_res.assert_redirect_to("/admin/portal-manager");
    let coord_page = app.get("/").await;
    coord_page.assert_ok();
    coord_page
        .assert_inertia()
        .component("Welcome")
        .equals(
            "portalMap.resolved_embed_url",
            "https://www.google.com/maps?q=-8.294123,113.532456&z=16&output=embed",
        )
        .equals(
            "portalMap.resolved_directions_url",
            "https://www.google.com/maps/dir/?api=1&destination=-8.294123,113.532456",
        );

    Ok(())
}

#[laravel::test]
async fn portal_map_rejects_malicious_urls_invalid_coords_and_unauthorized_users(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;

    // Bad embed host rejected
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .form([("map_embed_url", "https://evil.example/maps/embed?pb=123")])
        .await
        .assert_invalid(&["map_embed_url"]);

    // Bad directions host rejected
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .form([("map_directions_url", "https://evil.example/phish")])
        .await
        .assert_invalid(&["map_directions_url"]);

    // Out-of-range latitude rejected
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .form([("map_latitude", "120.5"), ("map_longitude", "113.5")])
        .await
        .assert_invalid(&["map_latitude"]);

    // Applicant cannot update portal map configuration
    let denied = app
        .put("/admin/portal-manager")
        .acting_as(&applicant)
        .form([("map_enabled", "true")])
        .await;
    assert!(denied.status().is_redirection() || denied.status().as_u16() == 403);

    Ok(())
}
