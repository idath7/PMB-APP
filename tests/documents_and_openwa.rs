use app::actions::{documents, rbac, whatsapp};
use app::jobs::SendWhatsAppJob;
use app::models::{
    AdmissionTrack, AdmissionWave, Major, NotificationLog, NotificationTemplate, Registration, Reregistration,
    SchoolSetting, TrackDocumentRequirement, User,
};
use app::seeders;
use laravel::http::Method;
use laravel::http::client::{self, Attachment};
use laravel::model::{create, update};
use laravel::queue;
use laravel::storage;
use laravel::testing::prelude::*;

#[laravel::test]
async fn qr_hmac_and_offline_pdf_card_and_skl_work_cleanly(app: Application) -> laravel::Result<()> {
    // 1. Verify pure-Rust RFC 4231 HMAC-SHA256 test vector
    let rfc_mac = documents::hmac_sha256_hex(b"Jefe", b"what do ya want for nothing?");
    assert_eq!(
        rfc_mac,
        "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
    );

    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;

    let applicant = User::factory().create().await?;
    let other_applicant = User::factory().create().await?;
    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .first_or_fail()
        .await?;
    let major = Major::query().filter(Major::is_active.eq(true)).first_or_fail().await?;

    app.post("/portal/registrations")
        .acting_as(&applicant)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
        }))
        .await
        .assert_redirect_to("/portal");

    let reg = Registration::query()
        .filter(Registration::user_id.eq(applicant.id))
        .first_or_fail()
        .await?;

    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": "Dina Kartika",
            "nisn": "0091122334",
            "gender": "P",
            "birth_place": "Yogyakarta",
            "phone_wa": "081234567899",
            "address_full": "Jl. Malioboro No. 8",
            "previous_school_name": "SMPN 5 Yogyakarta"
        }))
        .await
        .assert_redirect_to("/portal");

    let required_docs = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id) & TrackDocumentRequirement::is_required.eq(true))
        .get()
        .await?;
    for req_doc in &required_docs {
        app.post(format!("/portal/registrations/{}/documents/{}", reg.id, req_doc.id))
            .acting_as(&applicant)
            .attach(
                "file",
                Attachment::fake_image(format!("{}.png", req_doc.code), 240, 240),
            )
            .await
            .assert_redirect_to("/portal");
    }

    app.post(format!("/portal/registrations/{}/submit", reg.id))
        .acting_as(&applicant)
        .await
        .assert_redirect_to("/portal");

    let mut reg = Registration::find_or_fail(reg.id).await?;

    // 2. Owner downloads native offline Kartu Pendaftaran PDF
    let card_res = app
        .get(format!("/portal/registrations/{}/card.pdf", reg.id))
        .acting_as(&applicant)
        .await;
    card_res.assert_ok();
    assert_eq!(card_res.header("content-type"), Some("application/pdf"));
    assert!(card_res.bytes().starts_with(b"%PDF-"));

    // Cross-tenant PDF access returns 404
    app.get(format!("/portal/registrations/{}/card.pdf", reg.id))
        .acting_as(&other_applicant)
        .await
        .assert_not_found();

    // SKL PDF unavailable before acceptance
    app.get(format!("/portal/registrations/{}/skl.pdf", reg.id))
        .acting_as(&applicant)
        .await
        .assert_not_found();

    // 3. QR HMAC verification endpoint validates signature
    let valid_sig = documents::qr_hmac_signature(&reg.qr_token);
    app.get(format!("/verifikasi/{}?sig={valid_sig}", reg.qr_token))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/VerifyQr")
        .equals("verified", true)
        .equals("hmacVerified", true);

    app.get(format!("/verifikasi/{}?sig=0000000000000000", reg.qr_token))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/VerifyQr")
        .equals("verified", false)
        .equals("hmacVerified", false);

    // 4. After acceptance, SKL PDF generates cleanly
    update!(reg {
        status: "accepted".to_owned(),
    })
    .await?;
    create!(Reregistration {
        registration_id: reg.id,
        accepted_major_id: Some(major.id),
        status: "pending".to_owned(),
    })
    .await?;

    let skl_res = app
        .get(format!("/portal/registrations/{}/skl.pdf", reg.id))
        .acting_as(&applicant)
        .await;
    skl_res.assert_ok();
    assert_eq!(skl_res.header("content-type"), Some("application/pdf"));
    assert!(skl_res.bytes().starts_with(b"%PDF-"));

    Ok(())
}

#[laravel::test]
async fn admin_reports_exports_valid_xlsx_and_recap_pdf_with_rbac(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    let admin_spmb = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(admin_spmb.id, "admin_spmb", None).await?;

    // Verifikator lacks `registrations.export`
    app.get("/admin/reports")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();
    app.get("/admin/reports/export.xlsx")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();

    // Admin SPMB accesses hub, exports multi-sheet .xlsx (ZIP magic PK\x03\x04) & recap .pdf
    app.get("/admin/reports")
        .acting_as(&admin_spmb)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Reports/Index");

    let xlsx_res = app.get("/admin/reports/export.xlsx").acting_as(&admin_spmb).await;
    xlsx_res.assert_ok();
    assert_eq!(
        xlsx_res.header("content-type"),
        Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    );
    assert!(xlsx_res.bytes().starts_with(b"PK\x03\x04"));

    let pdf_res = app.get("/admin/reports/recap.pdf").acting_as(&admin_spmb).await;
    pdf_res.assert_ok();
    assert_eq!(pdf_res.header("content-type"), Some("application/pdf"));
    assert!(pdf_res.bytes().starts_with(b"%PDF-"));

    Ok(())
}

#[laravel::test]
async fn openwa_hybrid_lan_provider_queues_delivers_and_logs_results(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;

    assert_eq!(
        whatsapp::normalize_openwa_chat_id("0812-3456-7890"),
        "6281234567890@c.us"
    );

    let mut school = SchoolSetting::current().await?;
    update!(school {
        openwa_enabled: true,
        openwa_base_url: Some("http://192.168.1.50:8002".to_owned()),
        openwa_endpoint_send_text: "/sendText".to_owned(),
    })
    .await?;

    let super_admin = User::factory().super_admin().create().await?;

    // 1. Test button dispatches SendWhatsAppJob asynchronously
    let queue_fake = queue::fake();
    app.post("/admin/settings/openwa-test")
        .acting_as(&super_admin)
        .json(json!({
            "phone": "081234567890",
            "message": "Tes koneksi OpenWA lokal LAN"
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let log = NotificationLog::query()
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    assert_eq!(log.status, "queued");
    queue_fake.assert_pushed_where::<SendWhatsAppJob>(|job| job.log_id == log.id);
    drop(queue_fake);

    // 2. Execute SendWhatsAppJob directly against faked LAN OpenWA server (200 OK)
    let http = client::fake().with(
        "192.168.1.50:8002/sendText",
        json!({ "success": true, "id": "msg-001" }),
    );

    app.job(SendWhatsAppJob { log_id: log.id }).await.assert_succeeded();

    http.assert_sent(|req| {
        req.method() == Method::POST
            && req.url() == "http://192.168.1.50:8002/sendText"
            && req.data()["chatId"] == "6281234567890@c.us"
            && req.data()["args"]["content"] == "Tes koneksi OpenWA lokal LAN"
    });

    let delivered = NotificationLog::find_or_fail(log.id).await?;
    assert_eq!(delivered.status, "sent");
    assert_eq!(delivered.http_status, Some(200));
    assert!(delivered.sent_at.is_some());
    drop(http);

    // 3. Error response is captured cleanly in notification_logs without crashing worker
    let fail_log = create!(NotificationLog {
        channel: "whatsapp".to_owned(),
        recipient_phone: "081200000000".to_owned(),
        message_body: "Tes gagal".to_owned(),
        provider: "openwa".to_owned(),
        status: "queued".to_owned(),
    })
    .await?;

    let http_err = client::fake().with("192.168.1.50:8002/sendText", 503);
    app.job(SendWhatsAppJob { log_id: fail_log.id })
        .await
        .assert_succeeded();
    http_err.assert_sent_count(1);

    let failed = NotificationLog::find_or_fail(fail_log.id).await?;
    assert_eq!(failed.status, "failed");
    assert_eq!(failed.http_status, Some(503));
    assert!(failed.error_message.is_some());

    Ok(())
}

#[laravel::test]
async fn openwa_api_key_is_encrypted_in_settings_ui_and_never_leaked_in_props(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let super_admin = User::factory().super_admin().create().await?;

    // Save OpenWA API Key + auth mode + session via Settings UI
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "school_name": "SMK Negeri Portal SPMB",
            "school_level": "SMK",
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": true,
            "openwa_base_url": "https://wa.sekolah.sch.id",
            "openwa_endpoint_send_text": "/api/sendText",
            "openwa_api_key": "secret-openwa-key-123",
            "openwa_auth_mode": "x_api_key",
            "openwa_session_name": "spmb-bot",
            "openwa_timeout_seconds": 20
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let saved = SchoolSetting::current().await?;
    let encrypted = saved
        .openwa_api_key_encrypted
        .as_deref()
        .expect("encrypted api key stored");
    assert_ne!(encrypted, "secret-openwa-key-123");
    assert_eq!(saved.openwa_auth_mode, "x_api_key");
    assert_eq!(saved.openwa_session_name.as_deref(), Some("spmb-bot"));
    assert_eq!(saved.openwa_timeout_seconds, 20);

    // Settings page NEVER exposes encrypted key in Inertia props
    app.get("/admin/settings")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Settings/Edit")
        .missing("settings.openwa_api_key_encrypted")
        .equals("openwaKeyStatus.configured", true)
        .equals("openwaKeyStatus.source", "database");

    // Job decrypts key and sends exact header + session
    let log = create!(NotificationLog {
        channel: "whatsapp".to_owned(),
        recipient_phone: "081299990000".to_owned(),
        message_body: "Uji key terenkripsi".to_owned(),
        provider: "openwa".to_owned(),
        status: "queued".to_owned(),
    })
    .await?;

    let http = client::fake().with("wa.sekolah.sch.id/api/sendText", 200);
    app.job(SendWhatsAppJob { log_id: log.id }).await.assert_succeeded();

    http.assert_sent(|req| req.has_header("x-api-key", "secret-openwa-key-123") && req.data()["session"] == "spmb-bot");

    // Update WhatsApp message template from Settings UI
    let tpl = NotificationTemplate::query().first_or_fail().await?;
    app.put(format!("/admin/settings/openwa-templates/{}", tpl.id))
        .acting_as(&super_admin)
        .json(json!({
            "body_template": "Halo {{name}}, status SPMB Anda diperbarui!",
            "is_active": true
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let updated_tpl = NotificationTemplate::find_or_fail(tpl.id).await?;
    assert_eq!(updated_tpl.body_template, "Halo {{name}}, status SPMB Anda diperbarui!");

    Ok(())
}
