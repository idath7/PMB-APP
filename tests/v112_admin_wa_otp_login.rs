use app::actions::rbac;
use app::jobs::SendWhatsAppJob;
use app::models::{AuditLog, AuthOtp, NotificationLog, OTP_PURPOSE_WA_LOGIN, SchoolSetting, User};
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
async fn admin_wa_otp_is_disabled_by_default_and_can_be_toggled_via_settings(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let fake_queue = queue::fake();
    let super_admin = User::factory().super_admin().create().await?;

    let mut admin_user = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(admin_user.id, "verifikator", None).await?;
    update!(admin_user {
        phone: Some("081234567890".to_owned()),
    })
    .await?;

    // 1. Default off: login page hides OTP tab & endpoints reject requests
    app.get("/panitia/auth")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/AdminLogin")
        .equals("adminWaOtpAvailable", false);

    app.post("/panitia/auth/whatsapp/request")
        .form([("phone", "081234567890")])
        .await
        .assert_invalid(&["phone"]);

    // 2. Enable OpenWA + Admin WA OTP in school settings
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "school_name": "SMKN 1 Test",
            "school_level": "SMK",
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": true,
            "admin_wa_otp_enabled": true,
            "openwa_base_url": "http://127.0.0.1:8002",
            "openwa_endpoint_send_text": "/sendText"
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let school = SchoolSetting::current().await?;
    assert!(school.admin_wa_otp_enabled);

    app.get("/panitia/auth")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/AdminLogin")
        .equals("adminWaOtpAvailable", true);

    // 3. Applicant phone & inactive admin phone are strictly rejected
    let mut applicant = User::factory().create().await?;
    update!(applicant {
        phone: Some("081399990001".to_owned()),
    })
    .await?;
    app.post("/panitia/auth/whatsapp/request")
        .form([("phone", "081399990001")])
        .await
        .assert_invalid(&["phone"]);

    let mut inactive_admin = User::factory().admin().inactive().create().await?;
    update!(inactive_admin {
        phone: Some("081399990002".to_owned()),
    })
    .await?;
    app.post("/panitia/auth/whatsapp/request")
        .form([("phone", "081399990002")])
        .await
        .assert_invalid(&["phone"]);

    // 4. Cross-portal OTP replay protection: applicant-purpose OTP cannot sign into admin panel
    let (_, applicant_purpose_code) = AuthOtp::issue(
        admin_user.id,
        OTP_PURPOSE_WA_LOGIN,
        "6281234567890",
        Some("127.0.0.1".to_owned()),
    )
    .await?;
    app.post("/panitia/auth/whatsapp/verify")
        .form([("phone", "081234567890"), ("otp_code", applicant_purpose_code.as_str())])
        .await
        .assert_invalid(&["otp_code"]);

    // 5. Active admin requests OTP -> queued, cooldown enforced, plain code NEVER leaked in audit logs
    app.post("/panitia/auth/whatsapp/request")
        .form([("phone", "081234567890")])
        .await
        .assert_redirect();

    fake_queue.assert_pushed::<SendWhatsAppJob>();

    let notif = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_admin_otp_login"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    let otp_code = extract_six_digit_otp(&notif.message_body);

    let req_audit = AuditLog::query()
        .filter(AuditLog::action.eq("auth.admin_wa_otp_request"))
        .first_or_fail()
        .await?;
    assert!(!req_audit.description.unwrap_or_default().contains(&otp_code));

    // Cooldown rejects immediate duplicate request
    app.post("/panitia/auth/whatsapp/request")
        .form([("phone", "081234567890")])
        .await
        .assert_invalid(&["phone"]);

    // Wrong OTP is rejected
    let wrong_code = if otp_code == "000000" { "111111" } else { "000000" };
    app.post("/panitia/auth/whatsapp/verify")
        .form([("phone", "081234567890"), ("otp_code", wrong_code)])
        .await
        .assert_invalid(&["otp_code"]);

    // Valid OTP signs admin in with isolated admin cookie and redirects to /admin
    let login_res = app
        .post("/panitia/auth/whatsapp/verify")
        .form([
            ("phone", "081234567890"),
            ("otp_code", otp_code.as_str()),
            ("remember", "true"),
        ])
        .await;
    login_res.assert_redirect_to("/admin");

    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("auth.admin_wa_otp_login"))
            .exists()
            .await?
    );

    // 6. Disabling openwa_enabled automatically hides OTP login option on /panitia/auth
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "school_name": "SMKN 1 Test",
            "school_level": "SMK",
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": false,
            "admin_wa_otp_enabled": true,
            "openwa_base_url": "http://127.0.0.1:8002",
            "openwa_endpoint_send_text": "/sendText"
        }))
        .await
        .assert_redirect_to("/admin/settings");

    app.get("/panitia/auth")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("adminWaOtpAvailable", false);

    Ok(())
}
