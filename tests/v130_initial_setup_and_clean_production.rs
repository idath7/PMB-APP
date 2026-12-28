use app::actions::initial_setup;
use app::http::middleware::initial_setup as setup_middleware;
use app::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, AuditLog, Major, Permission, PortalContent, Registration, Role,
    SchoolSetting, TrackMajorQuota, User,
};
use app::support::admin_auth;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn initial_setup_page_renders_and_validates_weak_passwords_and_mismatches(
    app: Application,
) -> laravel::Result<()> {
    app.get("/setup")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Setup/InitialAdmin")
        .equals("defaultAppName", "Portal SPMB")
        .equals("defaultSchoolLevel", "Umum");

    // Reject weak common password
    app.post("/setup")
        .json(json!({
            "school_name": "SMA Harapan Nusantara",
            "app_name": "Portal SPMB",
            "school_level": "SMA",
            "name": "Budi Santoso",
            "email": "superadmin@harapan.sch.id",
            "phone": "081234567890",
            "password": "password",
            "password_confirmation": "password"
        }))
        .await
        .assert_invalid(&["password"]);

    // Reject weak numeric password
    app.post("/setup")
        .json(json!({
            "school_name": "SMA Harapan Nusantara",
            "app_name": "Portal SPMB",
            "school_level": "SMA",
            "name": "Budi Santoso",
            "email": "superadmin@harapan.sch.id",
            "password": "12345678",
            "password_confirmation": "12345678"
        }))
        .await
        .assert_invalid(&["password"]);

    // Reject mismatched confirmation
    app.post("/setup")
        .json(json!({
            "school_name": "SMA Harapan Nusantara",
            "app_name": "Portal SPMB",
            "school_level": "SMA",
            "name": "Budi Santoso",
            "email": "superadmin@harapan.sch.id",
            "password": "KuatSekali#2027",
            "password_confirmation": "Berbeda#2027"
        }))
        .await
        .assert_invalid(&["password_confirmation"]);

    assert_eq!(User::query().count().await?, 0);
    assert!(initial_setup::needs_setup().await?);

    Ok(())
}

#[laravel::test]
async fn initial_setup_creates_sole_super_admin_with_clean_zero_dummy_database_and_locks_permanently(
    app: Application,
) -> laravel::Result<()> {
    let res = app
        .post("/setup")
        .header("Host", "localhost")
        .json(json!({
            "school_name": "SMA Harapan Nusantara",
            "app_name": "Portal SPMB Harapan",
            "school_level": "SMA",
            "name": "Budi Santoso",
            "email": "SuperAdmin@Harapan.sch.id",
            "phone": "081234567890",
            "password": "KuatSekali#2027",
            "password_confirmation": "KuatSekali#2027"
        }))
        .await;

    res.assert_redirect_to("/admin");
    assert!(
        res.cookie(admin_auth::ADMIN_COOKIE_NAME).is_some(),
        "setup must issue isolated admin session cookie"
    );

    // Exactly 1 user created (the real Super Admin, zero dummy accounts)
    assert_eq!(User::query().count().await?, 1);
    let super_admin = User::query()
        .filter(User::email.eq("superadmin@harapan.sch.id"))
        .first_or_fail()
        .await?;
    assert!(super_admin.is_super_admin);
    assert!(super_admin.is_active);
    assert!(!super_admin.must_change_password);
    assert_eq!(super_admin.user_type, "admin");
    assert_eq!(super_admin.phone.as_deref(), Some("081234567890"));

    // Core RBAC & settings initialized with real institution details
    assert_eq!(Role::query().count().await?, 6);
    assert_eq!(Permission::query().count().await?, 22);
    let settings = SchoolSetting::current().await?;
    assert_eq!(settings.school_name, "SMA Harapan Nusantara");
    assert_eq!(settings.app_name, "Portal SPMB Harapan");
    assert_eq!(settings.school_level, "SMA");

    // ZERO dummy master or registration records
    assert_eq!(AcademicYear::query().count().await?, 0);
    assert_eq!(AdmissionWave::query().count().await?, 0);
    assert_eq!(Major::query().count().await?, 0);
    assert_eq!(AdmissionTrack::query().count().await?, 0);
    assert_eq!(TrackMajorQuota::query().count().await?, 0);
    assert_eq!(Registration::query().count().await?, 0);

    // Audit trail recorded
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("system.initial_setup"))
            .exists()
            .await?
    );

    // Dashboard renders cleanly with empty master data (zero NaN/errors)
    let admin_cookie = res.cookie(admin_auth::ADMIN_COOKIE_NAME).expect("admin cookie");
    app.get("/admin")
        .header("Host", "localhost")
        .cookie(admin_auth::ADMIN_COOKIE_NAME, admin_cookie)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("stats.total_applicants", 0)
        .equals("stats.total_majors", 0)
        .equals("stats.total_tracks", 0)
        .equals("activeYear", json!(null))
        .equals("schoolDetail.school_name", "SMA Harapan Nusantara");

    // Setup route is permanently locked once Super Admin exists
    app.get("/setup").await.assert_redirect_to(admin_auth::ADMIN_LOGIN_PATH);

    app.post("/setup")
        .json(json!({
            "school_name": "Pihak Lain",
            "app_name": "Hijack",
            "school_level": "Umum",
            "name": "Penyerang",
            "email": "attacker@example.com",
            "password": "KuatSekali#2027",
            "password_confirmation": "KuatSekali#2027"
        }))
        .await
        .assert_not_found();

    assert_eq!(User::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn clean_production_portal_content_contains_zero_dummy_periods_programs_or_items(
    _app: Application,
) -> laravel::Result<()> {
    let portal = PortalContent::current_for_env(true).await?;

    assert!(!portal.show_spotlight_info_section);
    assert!(!portal.show_featured_programs_section);
    assert!(!portal.show_timeline_section);
    assert!(!portal.show_banners_section);
    assert!(!portal.show_highlights_section);
    assert!(!portal.show_flow_section);
    assert!(!portal.show_faq_section);
    assert!(!portal.helpdesk_enabled);
    assert!(!portal.announcement_feature_enabled);
    assert_eq!(portal.hero_cta_secondary_label, "Lihat Jadwal & Alur");

    let spotlight = portal.spotlight_view();
    assert!(spotlight.flow_steps.is_empty());
    assert!(spotlight.notes_items.is_empty());
    assert!(spotlight.periods.is_empty());

    let featured = portal.featured_programs_view();
    assert!(featured.items.is_empty());

    assert!(portal.effective_timeline_items().is_empty());
    assert!(portal.flow_steps_json.as_ref().is_some_and(|l| l.0.is_empty()));
    assert!(portal.highlights_json.as_ref().is_some_and(|l| l.0.is_empty()));
    assert!(portal.faq_items_json.as_ref().is_some_and(|l| l.0.is_empty()));

    Ok(())
}

#[test]
fn setup_gate_redirect_matrix_protects_production_while_keeping_healthcheck_exempt() {
    // Production with 0 super admins -> redirect web routes to /setup
    for path in [
        "/",
        "/panitia",
        "/panitia/auth",
        "/admin",
        "/admin/settings",
        "/login",
        "/daftar",
        "/cek-status",
    ] {
        assert!(
            setup_middleware::should_redirect_to_setup(true, false, path),
            "expected production redirect to /setup for {path}"
        );
    }

    // Healthcheck, setup itself, static branding, robots, and API remain exempt
    for exempt in [
        "/setup",
        "/up",
        "/robots.txt",
        "/favicon.ico",
        "/branding/school-logo",
        "/api/v1/health",
    ] {
        assert!(
            !setup_middleware::should_redirect_to_setup(true, false, exempt),
            "expected {exempt} to remain exempt during initial setup"
        );
    }

    // Once Super Admin exists -> never redirect
    assert!(!setup_middleware::should_redirect_to_setup(true, true, "/"));
    assert!(!setup_middleware::should_redirect_to_setup(true, true, "/panitia/auth"));

    // Non-production -> never force-redirect public/dev routes
    assert!(!setup_middleware::should_redirect_to_setup(false, false, "/"));
    assert!(!setup_middleware::should_redirect_to_setup(
        false,
        false,
        "/panitia/auth"
    ));
}

#[test]
fn production_deploy_script_uses_clean_rbac_seeder_and_no_dummy_credentials() {
    let update_sh = std::fs::read_to_string("update.sh").expect("read update.sh");
    assert!(!update_sh.contains('\r'), "update.sh must use LF line endings");
    assert!(
        update_sh.contains("spmb db:seed rbac --force"),
        "update.sh --init must seed only rbac without dummy data"
    );
    assert!(
        !update_sh.contains("superadmin@spmb.local"),
        "update.sh must not advertise dummy superadmin credentials"
    );
    assert!(
        update_sh.contains("spmb admin:setup"),
        "update.sh must mention CLI admin:setup alternative"
    );
    assert!(
        update_sh.contains("docker image prune -f") && update_sh.contains("--prune"),
        "update.sh must provide safe docker image prune both post-update and via --prune"
    );

    let deploy_doc = std::fs::read_to_string("docs/DEPLOY_DOCKER.md").expect("read docs/DEPLOY_DOCKER.md");
    assert!(deploy_doc.contains("spmb db:seed rbac --force"));
    assert!(!deploy_doc.contains("superadmin@spmb.local"));
    assert!(deploy_doc.contains("/setup"));
    assert!(deploy_doc.contains("spmb admin:setup"));
    assert!(deploy_doc.contains("docker image prune -f"));
}
