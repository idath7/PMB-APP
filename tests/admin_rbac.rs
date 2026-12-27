use app::actions::rbac;
use app::models::{AuditLog, Permission, Role, SchoolSetting, User, UserPreference};
use app::seeders;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guest_cannot_access_admin_panel_and_is_redirected_to_login(app: Application) -> laravel::Result<()> {
    app.get("/admin").await.assert_redirect_to("/panitia/auth");

    Ok(())
}

#[laravel::test]
async fn applicant_user_is_forbidden_from_admin_panel(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let applicant = User::factory().create().await?;

    app.get("/admin").acting_as(&applicant).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn inactive_admin_cannot_sign_in(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let inactive = User::factory().admin().inactive().create().await?;

    let response = app
        .post("/panitia/auth")
        .form([("email", inactive.email.as_str()), ("password", "password")])
        .await;

    response.assert_invalid(&["email"]);

    Ok(())
}

#[laravel::test]
async fn limited_role_admin_can_view_dashboard_but_is_blocked_from_rbac_and_settings(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    app.get("/admin")
        .acting_as(&verifikator)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard");

    app.get("/admin/admins")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();
    app.get("/admin/roles").acting_as(&verifikator).await.assert_forbidden();
    app.get("/admin/settings")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();
    app.get("/admin/audit-logs")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn super_admin_can_manage_roles_admins_settings_and_audit_logs(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let super_admin = User::factory().super_admin().create().await?;

    let dashboard_perm = Permission::query()
        .filter(Permission::key.eq("dashboard.view"))
        .first_or_fail()
        .await?;

    // 1. Create custom role with specific permission
    app.post("/admin/roles")
        .acting_as(&super_admin)
        .json(json!({
            "slug": "helpdesk_spmb",
            "name": "Helpdesk SPMB",
            "description": "Menjawab pertanyaan pendaftar",
            "permission_ids": [dashboard_perm.id]
        }))
        .await
        .assert_redirect_to("/admin/roles");

    let custom_role = Role::query()
        .filter(Role::slug.eq("helpdesk_spmb"))
        .first_or_fail()
        .await?;
    assert!(!custom_role.is_system);

    // 2. Create multi-admin assigned to the new custom role
    app.post("/admin/admins")
        .acting_as(&super_admin)
        .json(json!({
            "name": "Petugas Helpdesk",
            "email": "helpdesk@spmb.local",
            "phone": "081234567890",
            "password": "PasswordKuat123!",
            "is_super_admin": false,
            "is_active": true,
            "role_ids": [custom_role.id]
        }))
        .await
        .assert_redirect_to("/admin/admins");

    let created_admin = User::query()
        .filter(User::email.eq("helpdesk@spmb.local"))
        .first_or_fail()
        .await?;
    assert!(rbac::user_has_permission(&created_admin, "dashboard.view").await?);
    assert!(!rbac::user_has_permission(&created_admin, "rbac.manage").await?);

    // 3. System role cannot be deleted
    let system_role = Role::query()
        .filter(Role::slug.eq("verifikator"))
        .first_or_fail()
        .await?;
    app.delete(format!("/admin/roles/{}", system_role.id))
        .acting_as(&super_admin)
        .await
        .assert_invalid(&["slug"]);

    // 4. Update school settings (default payment free toggle + OpenWA + global theme)
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "school_name": "SMKN 1 Nusantara",
            "npsn": "20101234",
            "school_level": "SMK",
            "address": "Jl. Pendidikan No. 1",
            "phone": "0215551234",
            "email": "spmb@smkn1.sch.id",
            "website": "https://smkn1.sch.id",
            "default_theme_mode": "dark",
            "enforce_global_theme": true,
            "payment_module_enabled": false,
            "openwa_enabled": true,
            "openwa_base_url": "http://192.168.1.50:8002",
            "openwa_endpoint_send_text": "/sendText"
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let settings = SchoolSetting::current().await?;
    assert_eq!(settings.school_name, "SMKN 1 Nusantara");
    assert!(!settings.payment_module_enabled);
    assert!(settings.enforce_global_theme);
    assert!(settings.openwa_enabled);

    // 5. Audit logs recorded all sensitive changes
    let audit_count = AuditLog::query().count().await?;
    assert!(audit_count >= 3);

    Ok(())
}

#[laravel::test]
async fn authenticated_user_can_persist_force_dark_mode_preference(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let admin = User::factory().super_admin().create().await?;

    app.put("/admin/preferences/theme")
        .acting_as(&admin)
        .json(json!({
            "mode": "dark",
            "force_mode": true,
            "sidebar_theme": "dark",
            "header_theme": "dark",
            "active_accent": "#01a9ac",
            "sidebar_collapsed": true
        }))
        .await
        .assert_redirect();

    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(admin.id))
        .first_or_fail()
        .await?;

    assert_eq!(pref.theme_mode, "dark");
    assert!(pref.force_theme);
    assert_eq!(pref.active_accent, "#01a9ac");
    assert!(pref.sidebar_collapsed);

    Ok(())
}
