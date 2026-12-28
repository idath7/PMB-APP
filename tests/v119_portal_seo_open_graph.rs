use app::models::{
    PortalContent, PortalSeoConfig, Registration, Role, SchoolSetting, User, sanitize_seo_origin,
    sanitize_twitter_handle, sanitize_verification_token,
};
use app::seeders;
use laravel::http::client::Attachment;
use laravel::model::{create, update};
use laravel::storage;
use laravel::testing::prelude::*;

#[laravel::test]
async fn public_portal_emits_server_side_seo_open_graph_and_json_ld(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let school = SchoolSetting::current().await?;
    let mut portal = PortalContent::current().await?;
    let expected_title = format!("{} — {}", school.app_name, school.school_name);

    // 1. Default SEO/OG/JSON-LD emitted in initial HTML <head>
    let res = app.get("/").await;
    res.assert_ok();
    res.assert_head()
        .title(&expected_title)
        .meta("og:type", "website")
        .meta("og:locale", "id_ID")
        .meta("og:title", &expected_title)
        .meta("twitter:card", "summary_large_image")
        .has("description")
        .has("canonical")
        .has("og:url")
        .schema("School")
        .schema("WebSite")
        .schema("FAQPage")
        .missing("robots");

    // 2. Custom SEO config updates head tags and honors enable_faq_schema = false
    update!(portal {
        seo_config_json: Some(PortalSeoConfig {
            meta_title: Some("SPMB Resmi Sekolah Unggulan".to_owned()),
            meta_description: Some("Pendaftaran murid baru online cepat dan transparan.".to_owned()),
            meta_keywords: Some("spmb, pendaftaran siswa baru".to_owned()),
            og_title: Some("Daftar Sekarang — SPMB Unggulan".to_owned()),
            og_description: Some("Buka gelombang 1 tanpa biaya formulir.".to_owned()),
            og_image_alt: Some("Banner SPMB Resmi".to_owned()),
            og_image_path: None,
            twitter_card: "summary".to_owned(),
            twitter_site: Some("@sekolahku".to_owned()),
            site_url_override: Some("https://spmb.contoh.sch.id".to_owned()),
            allow_indexing: true,
            enable_faq_schema: false,
            google_site_verification: Some("google-abc-123".to_owned()),
            bing_site_verification: Some("bing_xyz_789".to_owned()),
        }),
    })
    .await?;

    let custom_res = app.get("/").await;
    custom_res.assert_ok();
    custom_res
        .assert_head()
        .title("SPMB Resmi Sekolah Unggulan")
        .meta("description", "Pendaftaran murid baru online cepat dan transparan.")
        .meta("keywords", "spmb, pendaftaran siswa baru")
        .link("canonical", "https://spmb.contoh.sch.id/")
        .meta("og:url", "https://spmb.contoh.sch.id/")
        .meta("og:title", "Daftar Sekarang — SPMB Unggulan")
        .meta("og:description", "Buka gelombang 1 tanpa biaya formulir.")
        .meta("twitter:card", "summary")
        .meta("twitter:site", "@sekolahku")
        .meta("google-site-verification", "google-abc-123")
        .meta("msvalidate.01", "bing_xyz_789")
        .schema("School")
        .schema("WebSite");

    let body = custom_res.text();
    assert!(
        !body.contains("\"@type\":\"FAQPage\""),
        "FAQPage schema must be omitted when enable_faq_schema is false"
    );

    // 3. Sanitizers reject dangerous schemes / HTML injection tokens
    assert_eq!(sanitize_seo_origin(Some("javascript:alert(1)")), None);
    assert_eq!(sanitize_seo_origin(Some("https://spmb.sch.id/path?x=1")), None);
    assert_eq!(
        sanitize_seo_origin(Some("https://spmb.sch.id/")),
        Some("https://spmb.sch.id".to_owned())
    );
    assert_eq!(sanitize_verification_token(Some("<script>x</script>")), None);
    assert_eq!(sanitize_twitter_handle(Some("bad handle!")), None);
    assert_eq!(
        sanitize_twitter_handle(Some("sekolah_resmi")),
        Some("@sekolah_resmi".to_owned())
    );

    Ok(())
}

#[laravel::test]
async fn robots_sitemap_and_private_noindex_protect_sensitive_routes(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let mut portal = PortalContent::current().await?;
    update!(portal {
        seo_config_json: Some(PortalSeoConfig {
            site_url_override: Some("https://spmb.contoh.sch.id".to_owned()),
            allow_indexing: true,
            ..PortalSeoConfig::default()
        }),
    })
    .await?;

    // 1. Static public/robots.txt must not exist so dynamic GET /robots.txt is never shadowed
    assert!(
        !std::path::Path::new("public/robots.txt").exists(),
        "public/robots.txt must be removed so dynamic GET /robots.txt serves live SEO rules"
    );
    let robots = app.get("/robots.txt").await;
    robots.assert_ok();
    let robots_body = robots.text();
    assert!(robots_body.contains("Disallow: /admin"));
    assert!(robots_body.contains("Disallow: /panitia"));
    assert!(robots_body.contains("Disallow: /portal"));
    assert!(robots_body.contains("Disallow: /verifikasi"));
    assert!(robots_body.contains("Sitemap: https://spmb.contoh.sch.id/sitemap.xml"));

    // 2. sitemap.xml lists only clean public URLs (zero private paths)
    let sitemap = app.get("/sitemap.xml").await;
    sitemap.assert_ok();
    let xml = sitemap.text();
    assert!(xml.contains("<loc>https://spmb.contoh.sch.id/</loc>"));
    assert!(xml.contains("<loc>https://spmb.contoh.sch.id/cek-status</loc>"));
    assert!(xml.contains("<loc>https://spmb.contoh.sch.id/daftar</loc>"));
    assert!(!xml.contains("/admin"));
    assert!(!xml.contains("/panitia"));
    assert!(!xml.contains("/portal"));
    assert!(!xml.contains("/verifikasi"));

    // 3. Disabling indexing switches robots.txt to Disallow: / and adds noindex on /
    let mut cfg = portal.effective_seo_config();
    cfg.allow_indexing = false;
    update!(portal {
        seo_config_json: Some(cfg),
    })
    .await?;
    assert_eq!(app.get("/robots.txt").await.text(), "User-agent: *\nDisallow: /\n");
    app.get("/").await.assert_head().meta("robots", "noindex, nofollow");

    // 4. Private auth, admin, applicant, and student lookup/QR pages stay noindex without leaking PII
    app.get("/panitia/auth")
        .await
        .assert_ok()
        .assert_head()
        .meta("robots", "noindex, nofollow");

    app.get("/lupa-sandi").await.assert_ok().assert_head().has("robots");

    app.get("/cek-status?q=1234567890")
        .await
        .assert_ok()
        .assert_head()
        .has("robots");

    // Seed a submitted registration & ensure /verifikasi/{token} never leaks student name into head tags
    let admin = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;
    let reg = Registration::query().first().await?;
    let qr_token = if let Some(existing) = reg {
        existing.qr_token
    } else {
        let wave = app::models::AdmissionWave::query().first().await?.unwrap();
        let track = app::models::AdmissionTrack::query().first().await?.unwrap();
        let created = create!(Registration {
            qr_token: "tokenrahasia1234567890abcdef".to_owned(),
            user_id: applicant.id,
            wave_id: wave.id,
            track_id: track.id,
            status: "submitted".to_owned(),
            input_source: "online".to_owned(),
            full_name: "Nama Rahasia Siswa Uji".to_owned(),
            nisn: Some("0099887766".to_owned()),
            registration_number: Some("SPMB-2026-99999".to_owned()),
        })
        .await?;
        created.qr_token
    };

    let qr_resp = app.get(format!("/verifikasi/{qr_token}")).await;
    qr_resp.assert_ok();
    qr_resp.assert_head().meta("robots", "noindex, nofollow");
    assert!(
        !qr_resp
            .text()
            .contains("<meta property=\"og:title\" content=\"Nama Rahasia Siswa Uji"),
        "QR verification OG tags must not leak student names"
    );

    app.get("/admin")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_head()
        .meta("robots", "noindex, nofollow");

    app.get("/portal")
        .acting_as(&applicant)
        .await
        .assert_ok()
        .assert_head()
        .meta("robots", "noindex, nofollow");

    Ok(())
}

#[laravel::test]
async fn og_image_upload_validates_raster_magic_bytes_rbac_and_hides_storage_path(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let _disk = storage::fake("local");
    let super_admin = User::factory().super_admin().create().await?;
    let mut verifier = User::factory().create().await?;
    update!(verifier {
        user_type: "admin".to_owned(),
        is_active: true,
        is_super_admin: false,
    })
    .await?;
    let ver_role = Role::query()
        .filter(Role::slug.eq("verifikator"))
        .first()
        .await?
        .unwrap();
    app::actions::rbac::sync_user_roles(verifier.id, &[ver_role.id], None).await?;

    // 1. RBAC blocks admin without portal.manage
    app.post("/admin/portal-manager/og-image")
        .acting_as(&verifier)
        .attach("image", Attachment::fake_image("og.png", 1200, 630))
        .await
        .assert_forbidden();

    // 2. Reject SVG masquerading as OG image
    app.post("/admin/portal-manager/og-image")
        .acting_as(&super_admin)
        .attach("image", Attachment::from_data("<svg onload=alert(1)/>", "evil.svg"))
        .await
        .assert_invalid(&["image"]);

    // 3. Valid PNG upload serves publicly with nosniff and exposes only URL (never storage path)
    app.post("/admin/portal-manager/og-image")
        .acting_as(&super_admin)
        .attach("image", Attachment::fake_image("og-card.png", 1200, 630))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let og_resp = app.get("/branding/og-image").await;
    og_resp.assert_ok();
    assert_eq!(og_resp.header("x-content-type-options"), Some("nosniff"));

    app.get("/")
        .await
        .assert_ok()
        .assert_head()
        .has("og:image")
        .meta("og:image:width", "1200")
        .meta("og:image:height", "630");

    // 4. Storage path is never leaked in PortalManager props
    let mgr_resp = app.get("/admin/portal-manager").acting_as(&super_admin).await;
    mgr_resp.assert_ok();
    mgr_resp
        .assert_inertia()
        .equals("portalSeo.has_custom_og_image", true)
        .missing("portalSeo.og_image_path")
        .missing("portalContent.seo_config_json");

    // 5. Delete custom OG image returns 404 on /branding/og-image
    app.delete("/admin/portal-manager/og-image")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/portal-manager");
    app.get("/branding/og-image").await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn localhost_app_url_adapts_seo_qr_and_secure_cookie_across_multiple_domains(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let mut portal = PortalContent::current().await?;
    update!(portal {
        seo_config_json: Some(PortalSeoConfig {
            site_url_override: None,
            allow_indexing: true,
            ..PortalSeoConfig::default()
        }),
    })
    .await?;

    // Multiple domains served by one app instance when APP_URL is localhost
    app.get("/")
        .header("Host", "spmb-a.example")
        .header("X-Forwarded-Proto", "https")
        .await
        .assert_ok()
        .assert_head()
        .link("canonical", "https://spmb-a.example/")
        .meta("og:url", "https://spmb-a.example/");

    app.get("/")
        .header("Host", "spmb-b.example")
        .header("X-Forwarded-Proto", "https")
        .await
        .assert_ok()
        .assert_head()
        .link("canonical", "https://spmb-b.example/")
        .meta("og:url", "https://spmb-b.example/");

    // QR verification URLs adapt cleanly to each active domain while preserving valid HMAC signatures
    let token = "multidomaintoken123456";
    let url_a = app::actions::documents::qr_verification_url_with_base(token, Some("https://spmb-a.example"));
    let url_b = app::actions::documents::qr_verification_url_with_base(token, Some("https://spmb-b.example"));
    assert!(url_a.starts_with("https://spmb-a.example/verifikasi/multidomaintoken123456?sig="));
    assert!(url_b.starts_with("https://spmb-b.example/verifikasi/multidomaintoken123456?sig="));

    // Admin login cookie adapts Secure flag per incoming request scheme
    let admin = User::factory().super_admin().create().await?;
    let https_login = app
        .post("/panitia/auth")
        .header("Host", "spmb-a.example")
        .header("X-Forwarded-Proto", "https")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await;
    https_login.assert_redirect_to("/admin");
    let https_cookie = https_login
        .header("set-cookie")
        .expect("HTTPS login must issue Set-Cookie header");
    assert!(
        https_cookie.to_ascii_lowercase().contains("; secure"),
        "HTTPS request must emit Secure cookie even when APP_URL is localhost: {https_cookie}"
    );

    let http_login = app
        .post("/panitia/auth")
        .header("Host", "localhost:8080")
        .header("X-Forwarded-Proto", "http")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await;
    http_login.assert_redirect_to("/admin");
    let http_cookie = http_login
        .header("set-cookie")
        .expect("HTTP login must issue Set-Cookie header");
    assert!(
        !http_cookie.to_ascii_lowercase().contains("; secure"),
        "HTTP localhost request must not emit Secure cookie: {http_cookie}"
    );

    // Fallback origin honors APP_PORT (then SERVER_PORT), never hardcoded 8000
    assert_eq!(
        app::actions::seo::local_origin_for_ports(Some("12345"), Some("8080")),
        "http://localhost:12345"
    );
    assert_eq!(
        app::actions::seo::local_origin_for_ports(Some(""), Some("8080")),
        "http://localhost:8080"
    );
    assert_eq!(
        app::actions::seo::local_origin_for_ports(Some("invalid"), None),
        "http://localhost"
    );

    Ok(())
}
