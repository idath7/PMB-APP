use app::actions::rbac;
use app::jobs::SendWhatsAppJob;
use app::models::{
    AuditLog, AuthOtp, NotificationLog, OTP_PURPOSE_ADMIN_WA_LOGIN, OTP_PURPOSE_PASSWORD_RESET, SchoolSetting, User,
};
use app::seeders;
use laravel::model::update;
use laravel::queue;
use laravel::testing::prelude::*;

fn extract_six_digit_otp(message: &str) -> String {
    let bytes = message.as_bytes();
    for window in bytes.windows(6) {
        if window.iter().all(|b| b.is_ascii_digit()) {
            return String::from_utf8_lossy(window).into_owned();
        }
    }
    panic!("no 6-digit OTP found in message: {message}");
}

#[laravel::test]
async fn admin_forgot_password_is_opt_in_isolated_and_revokes_old_sessions(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let fake_queue = queue::fake();
    let super_admin = User::factory().super_admin().create().await?;

    let mut admin = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(admin.id, "verifikator", None).await?;
    update!(admin {
        phone: Some("081277778888".to_owned()),
    })
    .await?;
    let admin_email = admin.email.clone();

    // 1. Default off: page shows unavailable guidance, endpoints reject
    app.get("/panitia/lupa-sandi")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/AdminForgotPassword")
        .equals("adminResetAvailable", false);

    app.post("/panitia/lupa-sandi/request")
        .form([("identifier", admin_email.as_str())])
        .await
        .assert_invalid(&["identifier"]);

    // 2. Enable OpenWA + Admin Forgot Password via Settings
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "school_name": "SMKN 1 Reset",
            "school_level": "SMK",
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": true,
            "admin_wa_otp_enabled": false,
            "admin_wa_password_reset_enabled": true,
            "openwa_base_url": "http://127.0.0.1:8002",
            "openwa_endpoint_send_text": "/sendText"
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let school = SchoolSetting::current().await?;
    assert!(school.admin_wa_password_reset_enabled);

    app.get("/panitia/lupa-sandi")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/AdminForgotPassword")
        .equals("adminResetAvailable", true);

    // 3. Log in with old password so an existing `spmb_admin_session` cookie exists
    let login_res = app
        .post("/panitia/auth")
        .form([("email", admin_email.as_str()), ("password", "password")])
        .await;
    login_res.assert_redirect_to("/admin");
    let old_cookie_val = login_res
        .cookie("spmb_admin_session")
        .expect("admin session cookie must be set")
        .to_owned();

    // 4. Applicant account is strictly rejected
    let mut applicant = User::factory().create().await?;
    update!(applicant {
        phone: Some("081388889999".to_owned()),
    })
    .await?;
    app.post("/panitia/lupa-sandi/request")
        .form([("identifier", "081388889999")])
        .await
        .assert_invalid(&["identifier"]);

    // 5. Cross-purpose OTPs cannot be replayed against admin reset
    let (_, applicant_reset_code) = AuthOtp::issue(
        admin.id,
        OTP_PURPOSE_PASSWORD_RESET,
        "6281277778888",
        Some("127.0.0.1".to_owned()),
    )
    .await?;
    app.post("/panitia/lupa-sandi/reset")
        .form([
            ("identifier", admin_email.as_str()),
            ("otp_code", applicant_reset_code.as_str()),
            ("password", "SandiBaru123!"),
            ("password_confirmation", "SandiBaru123!"),
        ])
        .await
        .assert_invalid(&["otp_code"]);

    let (_, admin_login_code) = AuthOtp::issue(
        admin.id,
        OTP_PURPOSE_ADMIN_WA_LOGIN,
        "6281277778888",
        Some("127.0.0.1".to_owned()),
    )
    .await?;
    app.post("/panitia/lupa-sandi/reset")
        .form([
            ("identifier", admin_email.as_str()),
            ("otp_code", admin_login_code.as_str()),
            ("password", "SandiBaru123!"),
            ("password_confirmation", "SandiBaru123!"),
        ])
        .await
        .assert_invalid(&["otp_code"]);

    // 6. Request reset OTP using email -> queued via OpenWA, plain code never logged in audit
    app.post("/panitia/lupa-sandi/request")
        .form([("identifier", admin_email.as_str())])
        .await
        .assert_redirect();

    fake_queue.assert_pushed::<SendWhatsAppJob>();

    let notif = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_admin_otp_reset"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    let otp_code = extract_six_digit_otp(&notif.message_body);

    let req_audit = AuditLog::query()
        .filter(AuditLog::action.eq("auth.admin_password_reset_request"))
        .first_or_fail()
        .await?;
    assert!(!req_audit.description.unwrap_or_default().contains(&otp_code));

    // Cooldown rejects immediate duplicate request
    app.post("/panitia/lupa-sandi/request")
        .form([("identifier", "081277778888")])
        .await
        .assert_invalid(&["identifier"]);

    // 7. Reset password with valid OTP -> revokes old cookie, notifies via WA, allows login with new password
    app.post("/panitia/lupa-sandi/reset")
        .form([
            ("identifier", admin_email.as_str()),
            ("otp_code", otp_code.as_str()),
            ("password", "SandiPanitiaBaru#2026"),
            ("password_confirmation", "SandiPanitiaBaru#2026"),
        ])
        .await
        .assert_redirect_to("/panitia/auth");

    // Verify security notification queued WITHOUT leaking the new password
    let alert_notif = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_admin_password_changed"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    assert!(!alert_notif.message_body.contains("SandiPanitiaBaru#2026"));

    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("auth.admin_password_reset"))
            .exists()
            .await?
    );

    // Old admin cookie is revoked automatically because password fingerprint changed
    app.get("/admin")
        .cookie("spmb_admin_session", old_cookie_val)
        .await
        .assert_redirect_to("/panitia/auth");

    // Old password fails, new password succeeds
    app.post("/panitia/auth")
        .form([("email", admin_email.as_str()), ("password", "password")])
        .await
        .assert_invalid(&["email"]);

    app.post("/panitia/auth")
        .form([("email", admin_email.as_str()), ("password", "SandiPanitiaBaru#2026")])
        .await
        .assert_redirect_to("/admin");

    Ok(())
}
