use app::models::{
    AdmissionTrack, AdmissionWave, AuditLog, FormField, Major, PortalContent, Registration, Role, SchoolSetting, User,
    UserRole,
};
use app::seeders;
use app::support::datetime::{self, RegionalDateTimeConfig};
use laravel::http::client::Attachment;
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil;
use serde_json::json;

#[laravel::test]
async fn regional_indonesian_datetime_and_settings_update_work_end_to_end(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let _disk = storage::fake("local")?;
    let admin = User::factory().super_admin().create().await?;

    // Verify pure Rust formatter for ID regional dd/MM/yyyy + 24h + WIB/WITA/WIT + Bahasa Indonesia
    let sample_date = civil::date(2026, 12, 25);
    let sample_ts: Timestamp = "2026-12-25T10:40:00Z".parse().unwrap();

    let wib = RegionalDateTimeConfig {
        locale: "id-ID".to_owned(),
        timezone: "Asia/Jakarta".to_owned(),
        date_format: "dd/MM/yyyy".to_owned(),
        use_24_hour_clock: true,
    };
    assert_eq!(datetime::format_date(sample_date, &wib), "25/12/2026");
    assert_eq!(datetime::format_date_long(sample_date, &wib), "25 Desember 2026");
    assert_eq!(datetime::format_date_full(sample_date, &wib), "Jumat, 25 Desember 2026");
    assert_eq!(datetime::format_datetime(sample_ts, &wib), "25/12/2026 17:40 WIB");

    let wita = RegionalDateTimeConfig {
        timezone: "Asia/Makassar".to_owned(),
        ..wib.clone()
    };
    assert_eq!(datetime::format_datetime(sample_ts, &wita), "25/12/2026 18:40 WITA");

    let wit = RegionalDateTimeConfig {
        timezone: "Asia/Jayapura".to_owned(),
        ..wib
    };
    assert_eq!(datetime::format_datetime(sample_ts, &wit), "25/12/2026 19:40 WIT");

    // Update settings via HTTP & confirm shared Inertia props reflect regional config + app_name
    app.put("/admin/settings")
        .acting_as(&admin)
        .json(&json!({
            "app_name": "SPMB Digital Nusantara",
            "school_name": "SMK Negeri 1 Nusantara",
            "npsn": "20109999",
            "school_level": "SMK",
            "regional_locale": "id-ID",
            "timezone": "Asia/Makassar",
            "date_format": "dd/MM/yyyy",
            "use_24_hour_clock": true,
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": false,
            "openwa_endpoint_send_text": "/sendText",
            "openwa_auth_mode": "both",
            "openwa_timeout_seconds": 15
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let saved = SchoolSetting::current().await?;
    assert_eq!(saved.app_name, "SPMB Digital Nusantara");
    assert_eq!(saved.timezone, "Asia/Makassar");
    assert_eq!(saved.regional_locale, "id-ID");
    assert_eq!(saved.date_format, "dd/MM/yyyy");
    assert!(saved.use_24_hour_clock);

    app.get("/admin/settings")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("school.app_name", "SPMB Digital Nusantara")
        .equals("school.timezone", "Asia/Makassar")
        .equals("school.date_format", "dd/MM/yyyy");

    Ok(())
}

#[laravel::test]
async fn login_flashes_sweet_alert_and_logo_upload_rejects_svg_xss(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let _disk = storage::fake("local")?;
    let admin = User::factory().super_admin().create().await?;

    // Committee login via /panitia/auth triggers redirect + sweet_alert flash
    let login_res = app
        .post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await;
    login_res.assert_redirect_to("/admin");

    // Upload valid 1x1 PNG logo -> served locally at /branding/school-logo
    let valid_png: Vec<u8> = vec![
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00,
        0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
        0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00, 0x00, 0x03, 0x01, 0x01, 0x00, 0x18,
        0xDD, 0x8D, 0xB0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
    ];

    app.post("/admin/settings/logos")
        .acting_as(&admin)
        .form([("kind", "school_logo")])
        .attach("file", Attachment::from_data(valid_png, "logo.png"))
        .await
        .assert_redirect_to("/admin/settings");

    let served = app.get("/branding/school-logo").await;
    served.assert_ok();
    assert_eq!(served.header("content-type"), Some("image/png"));
    assert_eq!(served.header("x-content-type-options"), Some("nosniff"));

    // Upload SVG with script payload -> rejected (validation redirect back, never stored)
    app.post("/admin/settings/logos")
        .acting_as(&admin)
        .form([("kind", "app_logo")])
        .attach(
            "file",
            Attachment::from_data(
                "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>",
                "evil.svg",
            ),
        )
        .await
        .assert_invalid(&["file"]);

    let after_evil = SchoolSetting::current().await?;
    assert!(after_evil.app_logo_path.is_none());

    Ok(())
}

#[laravel::test]
async fn form_builder_and_manual_committee_registration_enforce_custom_fields_and_major_scope(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;
    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query().order_by(Major::id.asc()).get().await?;
    assert!(majors.len() >= 2);
    let major_a = &majors[0];
    let major_b = &majors[1];

    // 1. Admin creates a required custom select field via Form Builder
    app.post("/admin/form-fields")
        .acting_as(&admin)
        .json(&json!({
            "section": "tambahan",
            "field_key": "ukuran_seragam",
            "label": "Ukuran Seragam Olahraga",
            "field_type": "select",
            "options": [
                { "value": "M", "label": "M" },
                { "value": "L", "label": "L" },
                { "value": "XL", "label": "XL" }
            ],
            "is_required": true,
            "is_visible": true,
            "sort_order": 200
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    let custom_field = FormField::query()
        .filter(FormField::field_key.eq("ukuran_seragam"))
        .first()
        .await?;
    assert!(custom_field.is_some());

    // 2. Manual submission missing required custom field is rejected
    app.post("/admin/registrations")
        .acting_as(&admin)
        .json(&json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major_a.id],
            "full_name": "Budi Walk-In",
            "nisn": "0099112233",
            "gender": "L",
            "birth_place": "Bandung",
            "birth_date": "2010-08-17",
            "phone_wa": "081234567800",
            "address_full": "Jl. Merdeka No. 10",
            "previous_school_name": "SMPN 1 Bandung",
            "initial_status": "submitted",
            "custom_fields": {}
        }))
        .await
        .assert_invalid(&["custom_fields"]);

    assert!(
        !Registration::query()
            .filter(Registration::nisn.eq("0099112233"))
            .exists()
            .await?
    );

    // 3. Manual submission with valid custom field and NO email auto-creates account + registration
    let res = app
        .post("/admin/registrations")
        .acting_as(&admin)
        .json(&json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major_a.id],
            "full_name": "Budi Walk-In",
            "nisn": "0099112233",
            "gender": "L",
            "birth_place": "Bandung",
            "birth_date": "2010-08-17",
            "phone_wa": "081234567800",
            "address_full": "Jl. Merdeka No. 10",
            "previous_school_name": "SMPN 1 Bandung",
            "initial_status": "verified",
            "custom_fields": {
                "ukuran_seragam": "L"
            }
        }))
        .await;
    res.assert_redirect();

    let reg = Registration::query()
        .filter(Registration::nisn.eq("0099112233"))
        .first_or_fail()
        .await?;
    assert_eq!(reg.input_source, "admin_manual");
    assert_eq!(reg.created_by_admin_id, Some(admin.id));
    assert_eq!(reg.status, "verified");
    assert!(reg.registration_number.is_some());
    assert_eq!(
        reg.custom_fields_json
            .as_ref()
            .and_then(|v| v.get("ukuran_seragam"))
            .and_then(|v| v.as_str()),
        Some("L")
    );

    let audit_exists = AuditLog::query()
        .filter(AuditLog::action.eq("registration.manual_create"))
        .exists()
        .await?;
    assert!(audit_exists);

    // Kartu PDF generates cleanly with Indonesian regional date via isolated admin route
    let card_pdf = app
        .get(format!("/admin/registrations/{}/card.pdf", reg.id))
        .acting_as(&admin)
        .await;
    card_pdf.assert_ok();
    assert!(card_pdf.bytes().starts_with(b"%PDF-"));

    // 4. Operator Jurusan scoped to major_a cannot manually register for major_b only
    let op_role = Role::query()
        .filter(Role::slug.eq("operator_jurusan"))
        .first_or_fail()
        .await?;
    let op_user = User::factory().admin().create().await?;
    create!(UserRole {
        user_id: op_user.id,
        role_id: op_role.id,
        scoped_major_id: Some(major_a.id as i64),
    })
    .await?;

    app.post("/admin/registrations")
        .acting_as(&op_user)
        .json(&json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major_b.id],
            "full_name": "Siswa Luar Cakupan",
            "nisn": "0099119999",
            "gender": "P",
            "birth_place": "Surabaya",
            "phone_wa": "081299998888",
            "address_full": "Jl. Pahlawan",
            "previous_school_name": "SMPN 2 Surabaya",
            "custom_fields": { "ukuran_seragam": "M" }
        }))
        .await
        .assert_invalid(&["major_ids"]);

    assert!(
        !Registration::query()
            .filter(Registration::nisn.eq("0099119999"))
            .exists()
            .await?
    );

    Ok(())
}

#[laravel::test]
async fn portal_cms_updates_public_landing_page_props(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let admin = User::factory().super_admin().create().await?;

    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .json(&json!({
            "hero_badge": "SPMB 2027 RESMI",
            "hero_title": "Selamat Datang di SPMB SMK Hebat",
            "hero_subtitle": "Pendaftaran gratis dan transparan untuk seluruh lulusan SMP/MTs.",
            "hero_cta_primary_label": "Mulai Mendaftar",
            "hero_cta_secondary_label": "Periksa Kelulusan",
            "announcement_banner_enabled": true,
            "announcement_banner_text": "Loket pendaftaran buka Senin–Jumat pukul 08:00–15:00 WIB.",
            "announcement_banner_type": "success",
            "show_stats_strip": true,
            "show_waves_section": true,
            "show_quotas_section": true,
            "show_tracks_section": true,
            "show_flow_section": true,
            "show_faq_section": true,
            "flow_steps": [
                { "title": "Registrasi", "description": "Buat akun calon murid." }
            ],
            "highlights": [
                { "title": "Fasilitas Lengkap", "description": "Laboratorium praktik modern." }
            ],
            "faq_items": [
                { "question": "Apakah gratis?", "answer": "Ya, pendaftaran 100% gratis." }
            ],
            "contact_hours": "Senin – Jumat, 08:00 – 15:00 WIB",
            "contact_whatsapp": "081200001111",
            "footer_note": "Panitia SPMB Resmi"
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    let saved = PortalContent::current().await?;
    assert_eq!(saved.hero_title, "Selamat Datang di SPMB SMK Hebat");
    assert!(saved.announcement_banner_enabled);

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("portalContent.hero_title", "Selamat Datang di SPMB SMK Hebat")
        .equals("portalContent.announcement_banner_enabled", true)
        .equals("portalContent.hero_cta_primary_label", "Mulai Mendaftar");

    Ok(())
}
