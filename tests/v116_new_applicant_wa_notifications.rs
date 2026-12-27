use app::actions::whatsapp::normalize_openwa_chat_id;
use app::jobs::SendWhatsAppJob;
use app::models::{
    AdmissionTrack, AdmissionWave, AuditLog, Major, NotificationLog, NotificationTemplate, Registration, SchoolSetting,
    TrackDocumentRequirement, User,
};
use app::seeders;
use laravel::model::update;
use laravel::queue;
use laravel::testing::prelude::*;

fn base_settings_payload(school: &SchoolSetting) -> serde_json::Value {
    json!({
        "app_name": school.app_name,
        "school_name": school.school_name,
        "school_level": school.school_level,
        "default_theme_mode": school.default_theme_mode,
        "enforce_global_theme": school.enforce_global_theme,
        "payment_module_enabled": school.payment_module_enabled,
        "openwa_enabled": true,
        "admin_wa_otp_enabled": false,
        "admin_wa_password_reset_enabled": false,
        "openwa_base_url": "http://127.0.0.1:8002",
        "openwa_endpoint_send_text": "/sendText",
        "openwa_auth_mode": "both",
        "openwa_timeout_seconds": 15,
    })
}

#[laravel::test]
async fn committee_new_applicant_wa_alerts_support_designated_phones_and_groups(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let fake_queue = queue::fake();

    let super_admin = User::factory().super_admin().create().await?;
    let mut school = SchoolSetting::current().await?;
    update!(school {
        openwa_enabled: true,
        openwa_base_url: Some("http://127.0.0.1:8002".to_owned()),
    })
    .await?;

    // 1. Default disabled -> registering sends ZERO committee alerts
    app.post("/daftar")
        .form([
            ("name", "Siswa Default Off"),
            ("previous_school_name", "SMPN 1 Desa"),
            ("birth_date", "2011-01-15"),
            ("phone", "081200001111"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let initial_alerts = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("admin_new_applicant_alert"))
        .count()
        .await?;
    assert_eq!(initial_alerts, 0);

    // 2. Validation rejects enabling without targets, invalid group ID, or group ID placed in personal phone field
    let mut p_empty = base_settings_payload(&school);
    p_empty["notify_new_applicant_enabled"] = json!(true);
    p_empty["notify_send_to_group"] = json!(false);
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(p_empty)
        .await
        .assert_invalid(&["notify_recipient_phones_text"]);

    let mut p_bad_group = base_settings_payload(&school);
    p_bad_group["notify_new_applicant_enabled"] = json!(true);
    p_bad_group["notify_send_to_group"] = json!(true);
    p_bad_group["notify_group_ids_text"] = json!("bukan-id-grup");
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(p_bad_group)
        .await
        .assert_invalid(&["notify_group_ids_text"]);

    let mut p_group_in_phone = base_settings_payload(&school);
    p_group_in_phone["notify_new_applicant_enabled"] = json!(true);
    p_group_in_phone["notify_recipient_phones_text"] = json!("120363042859123456@g.us");
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(p_group_in_phone)
        .await
        .assert_invalid(&["notify_recipient_phones_text"]);

    // 3. Save with duplicate personal numbers (`0812...` and `62812...`) + group ID while `send_to_group = false`
    let mut p_phone_only = base_settings_payload(&school);
    p_phone_only["notify_new_applicant_enabled"] = json!(true);
    p_phone_only["notify_on_register"] = json!(true);
    p_phone_only["notify_on_submit"] = json!(true);
    p_phone_only["notify_on_manual_create"] = json!(false);
    p_phone_only["notify_recipient_phones_text"] = json!("081299990001\n6281299990001");
    p_phone_only["notify_send_to_group"] = json!(false);
    p_phone_only["notify_group_ids_text"] = json!("120363042859123456");
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(p_phone_only)
        .await
        .assert_redirect_to("/admin/settings");

    let saved = SchoolSetting::current().await?;
    let cfg = saved.effective_new_applicant_wa_config();
    assert!(cfg.enabled);
    assert_eq!(cfg.recipient_phones, vec!["081299990001".to_owned()]);
    assert_eq!(cfg.group_ids, vec!["120363042859123456@g.us".to_owned()]);
    assert!(!cfg.send_to_group);

    // Register -> queues exactly 1 deduplicated personal alert (NO group alert because send_to_group=false)
    app.post("/daftar")
        .form([
            ("name", "Budi Pendaftar Baru"),
            ("previous_school_name", "MTs Negeri 1"),
            ("birth_date", "2011-04-10"),
            ("phone", "081200002222"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");
    fake_queue.assert_pushed::<SendWhatsAppJob>();

    let reg_alerts = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("admin_new_applicant_alert"))
        .order_by(NotificationLog::id.asc())
        .get()
        .await?;
    assert_eq!(reg_alerts.len(), 1);
    assert_eq!(reg_alerts[0].recipient_phone, "081299990001");
    assert!(reg_alerts[0].message_body.contains("Budi Pendaftar Baru"));
    assert!(reg_alerts[0].message_body.contains("MTs Negeri 1"));
    assert!(reg_alerts[0].message_body.contains("Pendaftar Baru (Akun Awal)"));

    // 4. Enable `send_to_group = true` and `notify_on_manual_create = false`
    let mut p_with_group = base_settings_payload(&saved);
    p_with_group["notify_new_applicant_enabled"] = json!(true);
    p_with_group["notify_on_register"] = json!(true);
    p_with_group["notify_on_submit"] = json!(true);
    p_with_group["notify_on_manual_create"] = json!(false);
    p_with_group["notify_recipient_phones_text"] = json!("081299990001");
    p_with_group["notify_send_to_group"] = json!(true);
    p_with_group["notify_group_ids_text"] = json!("120363042859123456@g.us");
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(p_with_group)
        .await
        .assert_redirect_to("/admin/settings");

    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .first_or_fail()
        .await?;
    let major = Major::query().filter(Major::is_active.eq(true)).first_or_fail().await?;

    // Clear required docs so submit test focuses strictly on submit alert dispatch
    let req_docs = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id))
        .get()
        .await?;
    for mut doc in req_docs {
        update!(doc { is_required: false }).await?;
    }

    let budi_user = User::query()
        .filter(User::name.eq("Budi Pendaftar Baru"))
        .first_or_fail()
        .await?;
    let budi_reg = Registration::query()
        .filter(Registration::user_id.eq(budi_user.id))
        .first_or_fail()
        .await?;

    app.post("/portal/registrations")
        .acting_as(&budi_user)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
        }))
        .await
        .assert_redirect_to("/portal");

    app.put(format!("/portal/registrations/{}/profile", budi_reg.id))
        .acting_as(&budi_user)
        .json(json!({
            "full_name": "Budi Pendaftar Baru",
            "nisn": "0077889900",
            "nik": "3509010101110099",
            "gender": "L",
            "birth_place": "Kota Nusantara",
            "birth_date": "2011-04-10",
            "phone_wa": "081200002222",
            "address_full": "Jl. Mawar No. 5",
            "previous_school_name": "MTs Negeri 1",
        }))
        .await
        .assert_redirect_to("/portal");

    app.post(format!("/portal/registrations/{}/submit", budi_reg.id))
        .acting_as(&budi_user)
        .await
        .assert_redirect_to("/portal");

    let submit_alerts = NotificationLog::query()
        .filter(
            NotificationLog::template_code.eq("admin_new_applicant_alert") & NotificationLog::id.gt(reg_alerts[0].id),
        )
        .order_by(NotificationLog::id.asc())
        .get()
        .await?;
    assert_eq!(submit_alerts.len(), 2);
    assert_eq!(submit_alerts[0].recipient_phone, "081299990001");
    assert_eq!(submit_alerts[1].recipient_phone, "120363042859123456@g.us");
    assert_eq!(
        normalize_openwa_chat_id(&submit_alerts[1].recipient_phone),
        "120363042859123456@g.us"
    );
    assert!(submit_alerts[1].message_body.contains("Formulir Baru Terkirim"));
    assert!(submit_alerts[1].message_body.contains(&major.name));
    assert!(submit_alerts[1].message_body.contains(&track.name));

    // 5. Manual create skipped while notify_on_manual_create=false
    let before_manual = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("admin_new_applicant_alert"))
        .count()
        .await?;

    app.post("/admin/registrations")
        .acting_as(&super_admin)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
            "full_name": "Manual Tanpa Alert",
            "nisn": "0011223344",
            "gender": "L",
            "birth_place": "Kota Nusantara",
            "birth_date": "2011-05-05",
            "phone_wa": "081233334444",
            "address_full": "Jl. Desa",
            "previous_school_name": "SMPN 2",
            "graduation_year": 2027,
            "send_whatsapp": false
        }))
        .await
        .assert_redirect();

    assert_eq!(
        NotificationLog::query()
            .filter(NotificationLog::template_code.eq("admin_new_applicant_alert"))
            .count()
            .await?,
        before_manual
    );

    // 6. Enable notify_on_manual_create=true -> manual create sends personal + group alerts
    let mut p_manual_on = base_settings_payload(&saved);
    p_manual_on["notify_new_applicant_enabled"] = json!(true);
    p_manual_on["notify_on_register"] = json!(true);
    p_manual_on["notify_on_submit"] = json!(true);
    p_manual_on["notify_on_manual_create"] = json!(true);
    p_manual_on["notify_recipient_phones_text"] = json!("081299990001");
    p_manual_on["notify_send_to_group"] = json!(true);
    p_manual_on["notify_group_ids_text"] = json!("120363042859123456@g.us");
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(p_manual_on)
        .await
        .assert_redirect_to("/admin/settings");

    app.post("/admin/registrations")
        .acting_as(&super_admin)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
            "full_name": "Manual Dengan Alert",
            "nisn": "0011223355",
            "gender": "P",
            "birth_place": "Kota Nusantara",
            "birth_date": "2011-06-06",
            "phone_wa": "081233335555",
            "address_full": "Jl. Desa 2",
            "previous_school_name": "SMPN 3",
            "graduation_year": 2027,
            "send_whatsapp": false
        }))
        .await
        .assert_redirect();

    assert_eq!(
        NotificationLog::query()
            .filter(NotificationLog::template_code.eq("admin_new_applicant_alert"))
            .count()
            .await?,
        before_manual + 2
    );

    // 7. Deactivating template stops further committee alerts cleanly
    let tpl = NotificationTemplate::query()
        .filter(NotificationTemplate::code.eq("admin_new_applicant_alert"))
        .first_or_fail()
        .await?;
    app.put(format!("/admin/settings/openwa-templates/{}", tpl.id))
        .acting_as(&super_admin)
        .json(json!({
            "body_template": tpl.body_template,
            "is_active": false,
        }))
        .await
        .assert_redirect_to("/admin/settings");

    app.post("/daftar")
        .form([
            ("name", "Siswa Template Nonaktif"),
            ("previous_school_name", "SMPN 4"),
            ("birth_date", "2011-07-07"),
            ("phone", "081200009999"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    assert_eq!(
        NotificationLog::query()
            .filter(NotificationLog::template_code.eq("admin_new_applicant_alert"))
            .count()
            .await?,
        before_manual + 2
    );

    // 8. Test OpenWA endpoint accepts `@g.us` group ID directly
    app.post("/admin/settings/openwa-test")
        .acting_as(&super_admin)
        .json(json!({
            "phone": "120363042859123456@g.us",
            "message": "Tes kirim grup panitia SPMB",
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let test_log = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("manual_test"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    assert_eq!(test_log.recipient_phone, "120363042859123456@g.us");

    // 9. Audit log recorded settings update
    let audit = AuditLog::query()
        .filter(AuditLog::action.eq("settings.update"))
        .order_by(AuditLog::id.desc())
        .first_or_fail()
        .await?;
    assert!(audit.after_json.is_some());

    Ok(())
}
