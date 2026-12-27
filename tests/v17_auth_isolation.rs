use app::models::{
    AdmissionTrack, AdmissionWave, Major, Registration, RegistrationDocument, RegistrationMajorChoice, Role,
    TrackDocumentRequirement, User, UserRole,
};
use app::seeders;
use app::support::admin_auth;
use laravel::hash;
use laravel::model::{create, update};
use laravel::storage;
use laravel::testing::prelude::*;

#[laravel::test]
async fn logged_in_admin_can_open_public_portal_daftar_and_login_without_redirect_to_admin(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;

    // 1. Admin logs in via private /panitia/auth route
    let admin_login = app
        .post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await;

    admin_login
        .assert_redirect_to("/admin")
        .assert_cookie_present(admin_auth::ADMIN_COOKIE_NAME);

    // 2. Admin can access /admin carrying that cookie
    app.get("/admin")
        .with_cookies_from(&admin_login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("auth.user.email", admin.email.as_str())
        .equals("auth.user.user_type", "admin");

    // 3. Already-authenticated Admin visiting /panitia/auth is redirected straight to /admin
    app.get("/panitia/auth")
        .with_cookies_from(&admin_login)
        .await
        .assert_redirect_to("/admin");

    // 4. CORE BUG FIX: While holding the active Admin cookie, visiting /, /daftar, and /login
    // MUST return 200 OK (NEVER redirect to /admin) and MUST NOT leak Admin identity in props!
    app.get("/")
        .with_cookies_from(&admin_login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("auth.user", serde_json::Value::Null);

    app.get("/daftar")
        .with_cookies_from(&admin_login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register")
        .equals("auth.user", serde_json::Value::Null);

    app.get("/login")
        .with_cookies_from(&admin_login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .equals("auth.user", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn admin_and_applicant_sessions_coexist_simultaneously_and_logout_independently(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;

    // 1. Admin signs in at /panitia/auth
    let admin_login = app
        .post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await;
    admin_login
        .assert_redirect_to("/admin")
        .assert_cookie_present(admin_auth::ADMIN_COOKIE_NAME);

    // 2. Same browser (carrying Admin cookie) registers a new Applicant at POST /daftar
    let reg_res = app
        .post("/daftar")
        .with_cookies_from(&admin_login)
        .form([
            ("name", "Siswa Uji Simultan"),
            ("previous_school_name", "SMP Negeri 2 Simultan"),
            ("birth_date", "2011-08-21"),
            ("email", "simultan@siswa.test"),
            ("phone", "081234569901"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await;
    reg_res.assert_redirect_to("/portal");

    // 3. Carrying BOTH cookies (Admin cookie + Applicant session cookie):
    //    - GET /portal sees ONLY the Applicant
    //    - GET /admin sees ONLY the Admin
    app.get("/portal")
        .with_cookies_from(&admin_login)
        .with_cookies_from(&reg_res)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Applicant/Portal")
        .equals("auth.user.email", "simultan@siswa.test")
        .equals("auth.user.user_type", "applicant");

    app.get("/admin")
        .with_cookies_from(&admin_login)
        .with_cookies_from(&reg_res)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("auth.user.email", admin.email.as_str())
        .equals("auth.user.user_type", "admin");

    // 4. Applicant logs out via POST /logout -> Applicant is logged out, Admin STILL stays logged in!
    let applicant_logout = app
        .post("/logout")
        .with_cookies_from(&admin_login)
        .with_cookies_from(&reg_res)
        .await;
    applicant_logout.assert_redirect_to("/login");

    app.get("/portal")
        .with_cookies_from(&admin_login)
        .with_cookies_from(&applicant_logout)
        .await
        .assert_redirect_to("/login");

    app.get("/admin")
        .with_cookies_from(&admin_login)
        .with_cookies_from(&applicant_logout)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("auth.user.email", admin.email.as_str());

    // 5. Applicant logs back in via POST /login, then Admin logs out via POST /admin/logout
    //    -> Admin is logged out (redirected to /panitia/auth), Applicant STILL stays logged in!
    let applicant_login = app
        .post("/login")
        .form([("email", "simultan@siswa.test"), ("password", "Password123!")])
        .await;
    applicant_login.assert_redirect_to("/portal");

    let admin_logout = app
        .post("/admin/logout")
        .with_cookies_from(&admin_login)
        .with_cookies_from(&applicant_login)
        .await;
    admin_logout
        .assert_redirect_to("/panitia/auth")
        .assert_cookie_expired(admin_auth::ADMIN_COOKIE_NAME);

    app.get("/admin")
        .with_cookies_from(&applicant_login)
        .with_cookies_from(&admin_logout)
        .await
        .assert_redirect_to("/panitia/auth");

    app.get("/portal")
        .with_cookies_from(&applicant_login)
        .with_cookies_from(&admin_logout)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Applicant/Portal")
        .equals("auth.user.email", "simultan@siswa.test");

    Ok(())
}

#[laravel::test]
async fn cross_portal_credentials_and_direct_access_are_strictly_rejected(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;

    let admin = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;

    // Admin credentials rejected on public /login with neutral error (never authenticates)
    app.post("/login")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await
        .assert_invalid(&["email"])
        .assert_guest();

    // Applicant credentials rejected on private /panitia/auth (never sets admin cookie)
    app.post("/panitia/auth")
        .form([("email", applicant.email.as_str()), ("password", "password")])
        .await
        .assert_invalid(&["email"])
        .assert_cookie_missing(admin_auth::ADMIN_COOKIE_NAME);

    // Real logged-in Applicant visiting /admin is redirected to /panitia/auth (sees no admin session)
    let app_login = app
        .post("/login")
        .form([("email", applicant.email.as_str()), ("password", "password")])
        .await;
    app_login.assert_redirect_to("/portal");

    app.get("/admin")
        .with_cookies_from(&app_login)
        .await
        .assert_redirect_to("/panitia/auth");

    // Admin acting directly on /portal is forbidden (403)
    app.get("/portal").acting_as(&admin).await.assert_forbidden();

    // Public pages never leak /panitia/auth
    for public_path in ["/", "/login", "/daftar", "/cek-status"] {
        let res = app.get(public_path).await;
        res.assert_ok();
        assert!(
            !res.text().contains("/panitia/auth"),
            "Public page {public_path} must not leak /panitia/auth"
        );
    }

    Ok(())
}

#[laravel::test]
async fn admin_cookie_is_immediately_revoked_when_deactivated_or_password_changes(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let mut admin = User::factory().super_admin().create().await?;

    let login = app
        .post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await;
    login.assert_redirect_to("/admin");

    app.get("/admin").with_cookies_from(&login).await.assert_ok();

    // 1. Deactivating admin immediately invalidates cookie
    update!(admin { is_active: false }).await?;
    app.get("/admin")
        .with_cookies_from(&login)
        .await
        .assert_redirect_to("/panitia/auth");

    // 2. Reactivating works again, then changing password invalidates old cookie via HMAC fingerprint
    update!(admin { is_active: true }).await?;
    app.get("/admin").with_cookies_from(&login).await.assert_ok();

    let new_hash = hash::make("NewStrongPassword!99").await?;
    update!(admin { password: new_hash }).await?;
    app.get("/admin")
        .with_cookies_from(&login)
        .await
        .assert_redirect_to("/panitia/auth");

    Ok(())
}

#[laravel::test]
async fn admin_document_and_pdf_downloads_enforce_major_scoping_and_intended_redirect(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let disk = storage::fake("local")?;

    let admin = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;
    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query().order_by(Major::id.asc()).get().await?;
    assert!(majors.len() >= 2);
    let major_a = &majors[0];
    let major_b = &majors[1];

    let req = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id))
        .first_or_fail()
        .await?;

    let reg = create!(Registration {
        qr_token: "testqrtoken1234567890abcdef1234567890abcd".to_owned(),
        user_id: applicant.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("SPMB-2026-77777".to_owned()),
        status: "submitted".to_owned(),
        full_name: "Peserta Scope Test".to_owned(),
        nisn: Some("0088776655".to_owned()),
    })
    .await?;

    create!(RegistrationMajorChoice {
        registration_id: reg.id,
        major_id: major_a.id,
        priority: 1,
    })
    .await?;

    let stored_path = "registrations/scope-test/ijazah.pdf";
    disk.put(stored_path, b"%PDF-1.4 scope-test").await?;
    let doc = create!(RegistrationDocument {
        registration_id: reg.id,
        requirement_id: req.id,
        file_path: stored_path.to_owned(),
        original_filename: "ijazah.pdf".to_owned(),
        mime_type: "application/pdf".to_owned(),
        file_size_bytes: 19,
        status: "pending".to_owned(),
    })
    .await?;

    // Super admin can download via /admin/documents/{id} & /admin/registrations/{id}/card.pdf
    app.get(format!("/admin/documents/{}", doc.id))
        .acting_as(&admin)
        .await
        .assert_ok();

    let card = app
        .get(format!("/admin/registrations/{}/card.pdf", reg.id))
        .acting_as(&admin)
        .await;
    card.assert_ok();
    assert!(card.bytes().starts_with(b"%PDF-"));

    // Operator Jurusan scoped ONLY to major_b cannot download major_a applicant's document or card
    let op_role = Role::query()
        .filter(Role::slug.eq("operator_jurusan"))
        .first_or_fail()
        .await?;
    let op_b = User::factory().admin().create().await?;
    create!(UserRole {
        user_id: op_b.id,
        role_id: op_role.id,
        scoped_major_id: Some(major_b.id as i64),
    })
    .await?;

    app.get(format!("/admin/documents/{}", doc.id))
        .acting_as(&op_b)
        .await
        .assert_not_found();
    app.get(format!("/admin/registrations/{}/card.pdf", reg.id))
        .acting_as(&op_b)
        .await
        .assert_not_found();

    // Unauthenticated admin hitting /admin/registrations remembers intended URL across /panitia/auth login
    let guest_hit = app.get("/admin/registrations?status=submitted").await;
    guest_hit.assert_redirect_to("/panitia/auth");

    app.post("/panitia/auth")
        .with_cookies_from(&guest_hit)
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin/registrations?status=submitted");

    Ok(())
}
