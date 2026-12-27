use app::models::{Role, User};
use app::seeders;
use laravel::testing::prelude::*;

#[laravel::test]
async fn new_admin_uses_default_password_nip_login_and_must_change_password(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let super_admin = User::factory().super_admin().create().await?;
    let verifikator_role = Role::query()
        .filter(Role::slug.eq("verifikator"))
        .first_or_fail()
        .await?;

    // 1. Existing super_admin is NOT forced to change password
    assert!(!super_admin.must_change_password);
    app.get("/admin").acting_as(&super_admin).await.assert_ok();

    // 2. Create new committee admin WITHOUT password -> defaults to 12345678 & must_change_password = true
    app.post("/admin/admins")
        .acting_as(&super_admin)
        .json(json!({
            "name": "Panitia Baru NIP",
            "email": "panitia.nip@spmb.local",
            "nip": "198501012010011005",
            "phone": "081211112222",
            "is_super_admin": false,
            "is_active": true,
            "role_ids": [verifikator_role.id]
        }))
        .await
        .assert_redirect_to("/admin/admins");

    let created = User::query()
        .filter(User::nip.eq("198501012010011005"))
        .first_or_fail()
        .await?;
    assert!(created.must_change_password);

    // Duplicate NIP is rejected
    app.post("/admin/admins")
        .acting_as(&super_admin)
        .json(json!({
            "name": "Duplikat NIP",
            "email": "dup.nip@spmb.local",
            "nip": "198501012010011005",
            "is_super_admin": false,
            "is_active": true,
            "role_ids": []
        }))
        .await
        .assert_invalid(&["nip"]);

    // 3. Log in using NIP + default password 12345678 -> forced redirect to /admin/ganti-sandi-wajib
    let login_res = app
        .post("/panitia/auth")
        .form([("identifier", "198501012010011005"), ("password", "12345678")])
        .await;
    login_res.assert_redirect_to("/admin/ganti-sandi-wajib");
    let first_cookie = login_res
        .cookie("spmb_admin_session")
        .expect("cookie issued")
        .to_owned();

    // Accessing /admin while must_change_password = true redirects back to /admin/ganti-sandi-wajib
    app.get("/admin")
        .cookie("spmb_admin_session", first_cookie.clone())
        .await
        .assert_redirect_to("/admin/ganti-sandi-wajib");

    // Forced page rejects reusing default password 12345678
    app.post("/admin/ganti-sandi-wajib")
        .cookie("spmb_admin_session", first_cookie.clone())
        .form([("password", "12345678"), ("password_confirmation", "12345678")])
        .await
        .assert_invalid(&["password"]);

    // Setting a strong new password clears flag and issues a fresh cookie
    let change_res = app
        .post("/admin/ganti-sandi-wajib")
        .cookie("spmb_admin_session", first_cookie.clone())
        .form([
            ("password", "SandiBaruKuat#2026"),
            ("password_confirmation", "SandiBaruKuat#2026"),
        ])
        .await;
    change_res.assert_redirect_to("/admin");
    let fresh_cookie = change_res
        .cookie("spmb_admin_session")
        .expect("fresh cookie issued")
        .to_owned();

    // Old cookie is revoked; fresh cookie works on /admin
    app.get("/admin")
        .cookie("spmb_admin_session", first_cookie)
        .await
        .assert_redirect_to("/panitia/auth");

    app.get("/admin")
        .cookie("spmb_admin_session", fresh_cookie.clone())
        .await
        .assert_ok();

    let updated = User::find_or_fail(created.id).await?;
    assert!(!updated.must_change_password);

    // 4. Super Admin resets password back to default 12345678 -> revokes fresh_cookie & forces change again
    app.post(format!("/admin/admins/{}/reset-password-default", created.id))
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/admins");

    app.get("/admin")
        .cookie("spmb_admin_session", fresh_cookie)
        .await
        .assert_redirect_to("/panitia/auth");

    let reset_login = app
        .post("/panitia/auth")
        .form([("identifier", "198501012010011005"), ("password", "12345678")])
        .await;
    reset_login.assert_redirect_to("/admin/ganti-sandi-wajib");

    // Self-reset is blocked
    app.post(format!("/admin/admins/{}/reset-password-default", super_admin.id))
        .acting_as(&super_admin)
        .await
        .assert_invalid(&["email"]);

    // 5. /panitia redirects cleanly to /panitia/auth for guests & applicants, and to /admin for signed-in admins
    app.get("/panitia").await.assert_redirect_to("/panitia/auth");

    let applicant = User::factory().create().await?;
    app.get("/panitia")
        .acting_as(&applicant)
        .await
        .assert_redirect_to("/panitia/auth");

    app.get("/panitia")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin");

    // 6. Submitting empty admin or applicant login flags BOTH identifier and password simultaneously
    let empty_admin = app
        .post("/panitia/auth")
        .json(json!({ "identifier": "", "password": "" }))
        .await;
    empty_admin.assert_invalid(&["identifier", "password"]);
    let empty_admin_body = empty_admin.text();
    assert!(
        empty_admin_body.contains("Email atau NIP panitia wajib diisi."),
        "got: {empty_admin_body}"
    );
    assert!(
        empty_admin_body.contains("Kolom kata sandi wajib diisi."),
        "got: {empty_admin_body}"
    );

    let empty_applicant = app
        .post("/login")
        .json(json!({ "identifier": "", "password": "" }))
        .await;
    empty_applicant.assert_invalid(&["identifier", "password"]);

    Ok(())
}
