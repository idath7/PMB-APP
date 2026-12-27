use app::jobs::SendWhatsAppJob;
use app::models::{
    AdmissionTrack, AdmissionWave, AuditLog, AuthOtp, FormField, Major, NotificationLog, Registration,
    RegistrationMajorChoice, Role, SchoolSetting, User, UserRole,
};
use app::seeders;
use laravel::model::{create, update};
use laravel::queue;
use laravel::testing::prelude::*;

fn extract_six_digit_otp(body: &str) -> String {
    let start = body.find('*').expect("OTP wrapped in *code*");
    let rest = &body[start + 1..];
    let end = rest.find('*').expect("closing * for OTP");
    let code = rest[..end].trim();
    assert_eq!(code.len(), 6, "Expected 6-digit OTP, got {code}");
    assert!(code.chars().all(|c| c.is_ascii_digit()));
    code.to_owned()
}

#[laravel::test]
async fn rural_student_registers_without_email_logs_in_via_wa_or_nisn_and_prefills_portal(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    // 1. Register WITHOUT email, WITH Asal Sekolah, WA phone, and 10-digit NISN
    app.post("/daftar")
        .form([
            ("name", "Ahmad Fajar"),
            ("previous_school_name", "SMP Negeri 3 Pedesaan"),
            ("birth_date", "2011-02-14"),
            ("phone", "081234560011"),
            ("nisn", "0099112233"),
            ("password", "Rahasia123!"),
            ("password_confirmation", "Rahasia123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let student = User::query()
        .filter(User::nisn.eq("0099112233"))
        .first_or_fail()
        .await?;
    assert_eq!(student.user_type, "applicant");
    assert_eq!(student.previous_school_name.as_deref(), Some("SMP Negeri 3 Pedesaan"));
    assert!(
        student.email.ends_with("@pendaftar.spmb.local"),
        "Expected synthetic email when student omits email, got {}",
        student.email
    );
    assert!(!student.has_real_email());

    // 2. Flexible Login via local WA (08...)
    app.post("/login")
        .form([("identifier", "081234560011"), ("password", "Rahasia123!")])
        .await
        .assert_redirect_to("/portal");

    // 3. Flexible Login via international WA (628...)
    app.post("/login")
        .form([("identifier", "6281234560011"), ("password", "Rahasia123!")])
        .await
        .assert_redirect_to("/portal");

    // 4. Flexible Login via 10-digit NISN
    app.post("/login")
        .form([("identifier", "0099112233"), ("password", "Rahasia123!")])
        .await
        .assert_redirect_to("/portal");

    // 5. Starting registration draft auto-prefills previous_school_name & nisn from User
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
        .acting_as(&student)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
        }))
        .await
        .assert_redirect_to("/portal");

    let reg = Registration::query()
        .filter(Registration::user_id.eq(student.id))
        .first_or_fail()
        .await?;
    assert_eq!(reg.previous_school_name.as_deref(), Some("SMP Negeri 3 Pedesaan"));
    assert_eq!(reg.nisn.as_deref(), Some("0099112233"));

    Ok(())
}

#[laravel::test]
async fn whatsapp_otp_login_issues_hashed_otp_enforces_cooldown_and_authenticates(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let fake_queue = queue::fake();

    // Register applicant
    app.post("/daftar")
        .form([
            ("name", "Siti Aisyah"),
            ("previous_school_name", "MTs Nurul Huda"),
            ("birth_date", "2011-07-03"),
            ("phone", "081345670022"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    // When OpenWA is disabled, WA OTP request is cleanly rejected in Indonesian
    app.post("/login/whatsapp/request")
        .form([("phone", "081345670022")])
        .await
        .assert_invalid(&["phone"]);

    // Enable OpenWA
    let mut school = SchoolSetting::current().await?;
    update!(school {
        openwa_enabled: true,
        openwa_base_url: Some("http://127.0.0.1:8002".to_owned()),
    })
    .await?;

    // Request WA Login OTP
    app.post("/login/whatsapp/request")
        .form([("phone", "081345670022")])
        .await
        .assert_redirect();

    fake_queue.assert_pushed::<SendWhatsAppJob>();

    let log = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_otp_login"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    let otp_code = extract_six_digit_otp(&log.message_body);

    // Stored OTP in auth_otps MUST be hashed (not plain 6-digit)
    let otp_rec = AuthOtp::query().order_by(AuthOtp::id.desc()).first_or_fail().await?;
    assert_ne!(otp_rec.code_hash, otp_code);
    assert!(otp_rec.consumed_at.is_none());

    // Immediate resend blocked by 60-second cooldown
    app.post("/login/whatsapp/request")
        .form([("phone", "081345670022")])
        .await
        .assert_invalid(&["phone"]);

    // Wrong OTP fails and increments attempts
    let wrong_code = if otp_code == "000000" { "111111" } else { "000000" };
    app.post("/login/whatsapp/verify")
        .form([("phone", "081345670022"), ("otp_code", wrong_code)])
        .await
        .assert_invalid(&["otp_code"]);

    let after_wrong = AuthOtp::find_or_fail(otp_rec.id).await?;
    assert_eq!(after_wrong.attempts, 1);

    // Valid OTP authenticates applicant and consumes OTP
    app.post("/login/whatsapp/verify")
        .form([("phone", "081345670022"), ("otp_code", otp_code.as_str())])
        .await
        .assert_redirect_to("/portal");

    let consumed = AuthOtp::find_or_fail(otp_rec.id).await?;
    assert!(consumed.consumed_at.is_some());

    // Reusing consumed OTP fails
    app.post("/login/whatsapp/verify")
        .form([("phone", "081345670022"), ("otp_code", otp_code.as_str())])
        .await
        .assert_invalid(&["otp_code"]);

    Ok(())
}

#[laravel::test]
async fn forgot_password_via_otp_and_admin_password_reset_work_with_scoping_and_audit(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let fake_queue = queue::fake();

    let mut school = SchoolSetting::current().await?;
    update!(school {
        openwa_enabled: true,
        openwa_base_url: Some("http://127.0.0.1:8002".to_owned()),
    })
    .await?;

    // 1. Register applicant
    app.post("/daftar")
        .form([
            ("name", "Budi Santoso"),
            ("previous_school_name", "SMP Negeri 5 Desa"),
            ("birth_date", "2011-09-19"),
            ("phone", "081566770033"),
            ("nisn", "0077665544"),
            ("password", "SandiLama123!"),
            ("password_confirmation", "SandiLama123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let student = User::query()
        .filter(User::nisn.eq("0077665544"))
        .first_or_fail()
        .await?;

    // 2. Visit /lupa-sandi & request OTP using NISN
    app.get("/lupa-sandi")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/ForgotPassword");

    app.post("/lupa-sandi/request")
        .form([("identifier", "0077665544")])
        .await
        .assert_redirect();

    fake_queue.assert_pushed::<SendWhatsAppJob>();

    let reset_log = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_otp_reset"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    let reset_code = extract_six_digit_otp(&reset_log.message_body);

    // 3. Complete password reset with OTP
    app.post("/lupa-sandi/reset")
        .form([
            ("identifier", "0077665544"),
            ("otp_code", reset_code.as_str()),
            ("password", "SandiBaru999!"),
            ("password_confirmation", "SandiBaru999!"),
        ])
        .await
        .assert_redirect_to("/login");

    // Old password rejected, new password succeeds
    app.post("/login")
        .form([("identifier", "081566770033"), ("password", "SandiLama123!")])
        .await
        .assert_invalid(&["identifier"]);

    app.post("/login")
        .form([("identifier", "081566770033"), ("password", "SandiBaru999!")])
        .await
        .assert_redirect_to("/portal");

    // 4. Admin Reset Applicant Password (with major scoping & audit log)
    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query().order_by(Major::id.asc()).get().await?;
    assert!(majors.len() >= 2);
    let major_a = &majors[0];
    let major_b = &majors[1];

    let reg = if let Some(mut existing) = Registration::query()
        .filter(Registration::user_id.eq(student.id) & Registration::wave_id.eq(wave.id))
        .first()
        .await?
    {
        update!(existing {
            track_id: track.id,
            registration_number: Some("SPMB-2026-88001".to_owned()),
            status: "submitted".to_owned(),
            full_name: student.name.clone(),
            nisn: student.nisn.clone(),
            phone_wa: student.phone.clone(),
        })
        .await?;
        existing
    } else {
        create!(Registration {
            qr_token: "resetpwdqrtoken1234567890abcdef1234567890".to_owned(),
            user_id: student.id,
            wave_id: wave.id,
            track_id: track.id,
            registration_number: Some("SPMB-2026-88001".to_owned()),
            status: "submitted".to_owned(),
            full_name: student.name.clone(),
            nisn: student.nisn.clone(),
            phone_wa: student.phone.clone(),
        })
        .await?
    };
    create!(RegistrationMajorChoice {
        registration_id: reg.id,
        major_id: major_a.id,
        priority: 1,
    })
    .await?;

    // Operator scoped ONLY to major_b cannot reset major_a applicant -> 404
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

    app.post(format!("/admin/registrations/{}/reset-password", reg.id))
        .acting_as(&op_b)
        .json(json!({
            "new_password": "PanitiaReset99!",
            "send_whatsapp": false
        }))
        .await
        .assert_not_found();

    // Super admin resets applicant password cleanly
    let super_admin = User::factory().super_admin().create().await?;
    app.post(format!("/admin/registrations/{}/reset-password", reg.id))
        .acting_as(&super_admin)
        .json(json!({
            "new_password": "PanitiaReset99!",
            "send_whatsapp": true
        }))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", reg.id));

    // Audit log recorded
    let audit = AuditLog::query()
        .filter(AuditLog::action.eq("applicant.password_reset_by_admin"))
        .first()
        .await?;
    assert!(audit.is_some());

    // Applicant logs in with admin-reset password
    app.post("/login")
        .form([("identifier", "081566770033"), ("password", "PanitiaReset99!")])
        .await
        .assert_redirect_to("/portal");

    Ok(())
}

#[laravel::test]
async fn strict_numeric_validation_rejects_letters_and_spaces_with_indonesian_messages(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    // 1. Register rejects missing fields with 100% Indonesian validation messages from lang/id.json
    let bad_reg_json = app
        .post("/daftar")
        .json(json!({
            "name": "",
            "previous_school_name": "",
            "phone": "",
            "password": "123",
            "password_confirmation": "456"
        }))
        .await;
    bad_reg_json.assert_invalid(&["name", "previous_school_name", "phone", "password"]);
    let err_body = bad_reg_json.text();
    assert!(
        err_body.contains("wajib diisi"),
        "Expected Indonesian validation message ('wajib diisi'), got: {err_body}"
    );
    assert!(
        !err_body.contains("is required"),
        "Must not leak English validation message, got: {err_body}"
    );

    // Rejects letters/spaces in phone
    app.post("/daftar")
        .form([
            ("name", "Dina"),
            ("previous_school_name", "SMPN 1"),
            ("birth_date", "2011-03-05"),
            ("phone", "0812 abc 999"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_invalid(&["phone"]);

    // 2. Applicant profile rejects letters/spaces in NISN, NIK, phone_wa, previous_school_npsn
    let applicant = User::factory().create().await?;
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

    // Bad NISN (letters)
    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": "Dina Putri",
            "nisn": "00912ABCD7",
            "nik": "3201010101090001",
            "gender": "P",
            "birth_place": "Malang",
            "phone_wa": "081234567890",
            "address_full": "Jl. Mawar 1",
            "previous_school_name": "SMPN 1 Malang"
        }))
        .await
        .assert_invalid(&["nisn"]);

    // Bad NIK (spaces + wrong length)
    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": "Dina Putri",
            "nisn": "0091234567",
            "nik": "3201 0101 0109",
            "gender": "P",
            "birth_place": "Malang",
            "phone_wa": "081234567890",
            "address_full": "Jl. Mawar 1",
            "previous_school_name": "SMPN 1 Malang"
        }))
        .await
        .assert_invalid(&["nik"]);

    // Bad NPSN (letters)
    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": "Dina Putri",
            "nisn": "0091234567",
            "nik": "3201010101090001",
            "gender": "P",
            "birth_place": "Malang",
            "phone_wa": "081234567890",
            "address_full": "Jl. Mawar 1",
            "previous_school_name": "SMPN 1 Malang",
            "previous_school_npsn": "2021ABCD"
        }))
        .await
        .assert_invalid(&["previous_school_npsn"]);

    // 3. Admin Settings rejects non-digit NPSN
    let admin = User::factory().super_admin().create().await?;
    app.put("/admin/settings")
        .acting_as(&admin)
        .json(json!({
            "app_name": "Portal SPMB",
            "school_name": "SMK Nusantara",
            "school_level": "SMK",
            "npsn": "2021ABCD",
            "phone": "081234567890",
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": false,
            "openwa_endpoint_send_text": "/sendText"
        }))
        .await
        .assert_invalid(&["npsn"]);

    Ok(())
}

#[laravel::test]
async fn form_customizer_manages_digits_fields_column_width_settings_and_reorder(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;

    // 1. Add custom strict `digits` field (No. KIP) with third column width & length bounds
    app.post("/admin/form-fields")
        .acting_as(&admin)
        .json(json!({
            "section": "tambahan",
            "field_key": "nomor_kip",
            "label": "Nomor Kartu Indonesia Pintar (KIP)",
            "field_type": "digits",
            "column_width": "third",
            "min_length": 6,
            "max_length": 16,
            "placeholder": "Angka saja",
            "is_required": true,
            "is_visible": true,
            "sort_order": 500
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    let custom_field = FormField::query()
        .filter(FormField::field_key.eq("nomor_kip"))
        .first_or_fail()
        .await?;
    assert_eq!(custom_field.field_type, "digits");
    assert_eq!(custom_field.column_width, "third");
    assert_eq!(custom_field.min_length, Some(6));
    assert_eq!(custom_field.max_length, Some(16));

    // 2. Save Form & Auth Settings via PUT /admin/form-fields/settings
    app.put("/admin/form-fields/settings")
        .acting_as(&admin)
        .json(json!({
            "form_title": "Formulir Penerimaan Siswa Baru 2027",
            "form_subtitle": "Isi data dengan teliti sesuai dokumen resmi.",
            "form_intro_notice": "Siapkan KK dan NISN sebelum mengisi.",
            "section_biodata_title": "Data Diri Siswa",
            "section_asal_sekolah_title": "Sekolah Asal",
            "section_orang_tua_title": "Data Wali",
            "section_tambahan_title": "Keterangan Tambahan",
            "declaration_text": "Data saya benar dan sah.",
            "register_show_email": true,
            "register_require_email": false,
            "register_show_nisn": true,
            "register_require_nisn": false,
            "allow_wa_otp_login": true,
            "allow_wa_password_reset": true
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    let school = SchoolSetting::current().await?;
    let cfg = school.effective_form_config();
    assert_eq!(cfg.form_title, "Formulir Penerimaan Siswa Baru 2027");
    assert_eq!(
        cfg.form_intro_notice.as_deref(),
        Some("Siapkan KK dan NISN sebelum mengisi.")
    );

    // 3. Reorder fields via POST /admin/form-fields/reorder (add a second field in same section and move up)
    app.post("/admin/form-fields")
        .acting_as(&admin)
        .json(json!({
            "section": "tambahan",
            "field_key": "nomor_pkh",
            "label": "Nomor PKH",
            "field_type": "digits",
            "column_width": "third",
            "is_required": false,
            "is_visible": true,
            "sort_order": 510
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    let second_field = FormField::query()
        .filter(FormField::field_key.eq("nomor_pkh"))
        .first_or_fail()
        .await?;

    app.post("/admin/form-fields/reorder")
        .acting_as(&admin)
        .json(json!({ "field_id": second_field.id, "direction": "up" }))
        .await
        .assert_redirect_to("/admin/form-fields");

    let moved_second = FormField::find_or_fail(second_field.id).await?;
    let moved_first = FormField::find_or_fail(custom_field.id).await?;
    assert!(
        moved_second.sort_order < moved_first.sort_order,
        "Expected nomor_pkh ({}) to move before nomor_kip ({})",
        moved_second.sort_order,
        moved_first.sort_order
    );

    // 4. Applicant submitting non-digit value for custom `digits` field is rejected, valid digits pass
    let applicant = User::factory().create().await?;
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
            "full_name": "Rudi Hartono",
            "nisn": "0055443322",
            "gender": "L",
            "birth_place": "Solo",
            "phone_wa": "081234561122",
            "address_full": "Jl. Slamet Riyadi 10",
            "previous_school_name": "SMPN 1 Solo",
            "custom_fields": {
                "nomor_kip": "ABC-12345"
            }
        }))
        .await
        .assert_invalid(&["custom_fields"]);

    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": "Rudi Hartono",
            "nisn": "0055443322",
            "gender": "L",
            "birth_place": "Solo",
            "phone_wa": "081234561122",
            "address_full": "Jl. Slamet Riyadi 10",
            "previous_school_name": "SMPN 1 Solo",
            "custom_fields": {
                "nomor_kip": "1234567890"
            }
        }))
        .await
        .assert_redirect_to("/portal");

    let saved_reg = Registration::find_or_fail(reg.id).await?;
    assert_eq!(
        saved_reg
            .custom_fields_json
            .as_ref()
            .and_then(|v| v.get("nomor_kip"))
            .and_then(|v| v.as_str()),
        Some("1234567890")
    );

    // 5. Updating `previous_school_name` label/placeholder in Form Fields propagates directly to `/daftar`
    let school_field = FormField::query()
        .filter(FormField::field_key.eq("previous_school_name"))
        .first_or_fail()
        .await?;
    app.put(format!("/admin/form-fields/{}", school_field.id))
        .acting_as(&admin)
        .json(json!({
            "section": "asal_sekolah",
            "label": "Nama Sekolah Asal (SMP/MTs)",
            "field_type": "text",
            "column_width": "half",
            "placeholder": "Contoh: SMPN 1 Kota Anda",
            "help_text": "Tulis sesuai nama pada rapor",
            "is_required": true,
            "is_visible": true,
            "sort_order": 5
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    app.get("/daftar")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register")
        .equals("authContext.previous_school_label", "Nama Sekolah Asal (SMP/MTs)")
        .equals("authContext.previous_school_placeholder", "Contoh: SMPN 1 Kota Anda")
        .equals("authContext.previous_school_help_text", "Tulis sesuai nama pada rapor");

    // 6. Tab 2 inline customization atomically updates /daftar & /login texts AND `form_fields`
    app.put("/admin/form-fields/settings")
        .acting_as(&admin)
        .json(json!({
            "form_title": "Formulir Penerimaan Siswa Baru 2027",
            "form_subtitle": "Isi data dengan teliti sesuai dokumen resmi.",
            "section_biodata_title": "Data Diri Siswa",
            "section_asal_sekolah_title": "Sekolah Asal",
            "section_orang_tua_title": "Data Wali",
            "section_tambahan_title": "Keterangan Tambahan",
            "declaration_text": "Data saya benar dan sah.",
            "register_show_email": true,
            "register_require_email": false,
            "register_show_nisn": true,
            "register_require_nisn": false,
            "allow_wa_otp_login": true,
            "allow_wa_password_reset": true,
            "register_title": "Buat Akun Siswa Baru",
            "register_subtitle": "Cukup isi data dasar untuk memulai.",
            "register_email_placeholder": "email.aktif@contoh.id",
            "login_title": "Masuk Portal Peserta",
            "login_identifier_placeholder": "Masukkan WA atau NISN",
            "reg_previous_school_label": "Asal SMP / MTs",
            "reg_previous_school_placeholder": "Tulis nama sekolah asal Anda",
            "reg_previous_school_help": "Contoh: SMPN 2 Kecamatan"
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    app.get("/daftar")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register")
        .equals("authContext.form_config.register_title", "Buat Akun Siswa Baru")
        .equals(
            "authContext.form_config.register_email_placeholder",
            "email.aktif@contoh.id",
        )
        .equals("authContext.previous_school_label", "Asal SMP / MTs")
        .equals(
            "authContext.previous_school_placeholder",
            "Tulis nama sekolah asal Anda",
        )
        .equals("authContext.previous_school_help_text", "Contoh: SMPN 2 Kecamatan");

    app.get("/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .equals("authContext.form_config.login_title", "Masuk Portal Peserta")
        .equals(
            "authContext.form_config.login_identifier_placeholder",
            "Masukkan WA atau NISN",
        );

    Ok(())
}

#[laravel::test]
async fn optional_announcement_toggle_off_replaces_portal_widget_and_hides_public_lookup(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;
    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;

    create!(Registration {
        qr_token: "hideannounceqrtoken1234567890abcdef123456".to_owned(),
        user_id: applicant.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("SPMB-2026-99009".to_owned()),
        status: "submitted".to_owned(),
        full_name: "Peserta Rahasia".to_owned(),
        nisn: Some("0066554433".to_owned()),
    })
    .await?;

    // Seed default portal content & slides by loading public portal once
    app.get("/").await.assert_ok();

    // Turn OFF announcement feature & customize alternative Hero info card while keeping announcement items in DB
    app.put("/admin/portal-manager")
        .acting_as(&admin)
        .json(json!({
            "announcement_banner_enabled": false,
            "show_stats_strip": true,
            "show_waves_section": true,
            "show_quotas_section": true,
            "show_tracks_section": true,
            "show_flow_section": true,
            "show_faq_section": true,
            "announcement_feature_enabled": false,
            "hero_alt_card_title": "Panduan Layanan Pendaftaran Langsung",
            "hero_alt_card_subtitle": "Daftar online atau langsung di ruang panitia sekolah.",
            "hero_alt_card_points": [
                "Pendaftaran 100% gratis tanpa pungutan",
                "Bawa fotokopi KK dan Rapor saat verifikasi"
            ],
            "flow_steps": [
                {
                    "title": "Buat Akun & Pilih Jalur",
                    "description": "Daftarkan akun calon murid."
                },
                {
                    "title": "Pengumuman & Daftar Ulang",
                    "description": "Pantau hasil kelulusan melalui portal dan konfirmasi daftar ulang."
                }
            ],
            "highlights": [],
            "faq_items": [
                {
                    "question": "Apakah pendaftaran gratis?",
                    "answer": "Ya, gratis untuk gelombang reguler."
                },
                {
                    "question": "Bagaimana cara memeriksa status verifikasi dan kelulusan?",
                    "answer": "Klik tombol Cek Status & Pengumuman lalu masukkan NISN."
                }
            ]
        }))
        .await
        .assert_redirect_to("/admin/portal-manager");

    // 1. Public Welcome page exposes announcementEnabled=false & filters announcement copy across timeline, slides, flow & FAQ
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("announcementEnabled", false)
        .equals("portalChrome.announcement_feature_enabled", false)
        .equals("heroAltCard.title", "Panduan Layanan Pendaftaran Langsung")
        .has_count("timelineItems", 4)
        .equals("timelineItems.3.date_label", "Tahap 4")
        .each("timelineItems", |item| {
            item.satisfies("title", |t: String| !t.to_ascii_lowercase().contains("pengumuman"))
                .etc()
        })
        .has_count("slides", 2)
        .each("slides", |slide| {
            slide
                .satisfies("title", |t: String| !t.to_ascii_lowercase().contains("pengumuman"))
                .satisfies("cta_primary_url", |u: Option<String>| {
                    u.as_deref() != Some("/cek-status")
                })
                .satisfies("cta_secondary_url", |u: Option<String>| {
                    u.as_deref() != Some("/cek-status")
                })
                .etc()
        })
        .has_count("portalContent.flow_steps_json", 2)
        .equals("portalContent.flow_steps_json.1.title", "Daftar Ulang Murid Baru")
        .has_count("portalContent.faq_items_json", 1)
        .equals("portalContent.faq_items_json.0.question", "Apakah pendaftaran gratis?");

    // 2. Admin portal manager retains ALL original saved items (non-destructive)
    app.get("/admin/portal-manager")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/PortalManager/Index")
        .has_count("timelineItems", 5)
        .has_count("portalContent.faq_items_json", 2)
        .has_count("slides", 3);

    // 3. /cek-status returns friendly info page with result=null even when querying an existing reg number
    app.get("/cek-status?q=SPMB-2026-99009")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CheckStatus")
        .equals("announcementEnabled", false)
        .equals("result", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn all_admin_and_auth_validation_errors_render_in_indonesian_with_translated_labels(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let admin = User::factory().super_admin().create().await?;

    let forbidden_en = [
        "is required",
        "must be",
        "The ",
        "already been taken",
        "does not match",
        "valid email",
        "openwa base url",
        "password confirmation",
        "max size kb",
        "total quota",
        "registration start date",
    ];

    // 1. Store admin with invalid email & blank name
    let admin_res = app
        .post("/admin/admins")
        .acting_as(&admin)
        .json(json!({
            "name": "",
            "email": "bukan-email",
            "nip": "12AB",
            "role_ids": []
        }))
        .await;
    admin_res.assert_invalid(&["name", "email"]);
    let admin_body = admin_res.text();
    assert!(admin_body.contains("wajib diisi"), "got: {admin_body}");
    assert!(admin_body.contains("alamat email"), "got: {admin_body}");
    for needle in forbidden_en {
        assert!(
            !admin_body.contains(needle),
            "Admin validation leaked English '{needle}': {admin_body}"
        );
    }

    // 2. Major blank name/code & negative quota
    let major_res = app
        .post("/admin/majors")
        .acting_as(&admin)
        .json(json!({
            "code": "",
            "name": "",
            "total_quota": -1,
            "sort_order": 0
        }))
        .await;
    major_res.assert_invalid(&["code", "name", "total_quota"]);
    let major_body = major_res.text();
    assert!(major_body.contains("total daya tampung"), "got: {major_body}");
    for needle in forbidden_en {
        assert!(
            !major_body.contains(needle),
            "Major validation leaked English '{needle}': {major_body}"
        );
    }

    // 3. Settings invalid OpenWA timeout & blank fields
    let settings_res = app
        .put("/admin/settings")
        .acting_as(&admin)
        .json(json!({
            "app_name": "",
            "school_name": "",
            "school_level": "",
            "email": "email-salah",
            "default_theme_mode": "light",
            "openwa_endpoint_send_text": "",
            "openwa_timeout_seconds": 999
        }))
        .await;
    settings_res.assert_invalid(&["school_name", "school_level", "email", "openwa_endpoint_send_text"]);
    let settings_body = settings_res.text();
    assert!(
        settings_body.contains("jalur kirim pesan OpenWA"),
        "got: {settings_body}"
    );
    for needle in forbidden_en {
        assert!(
            !settings_body.contains(needle),
            "Settings validation leaked English '{needle}': {settings_body}"
        );
    }

    // 4. Force password change with mismatched confirmation & short password
    let force_res = app
        .post("/admin/ganti-sandi-wajib")
        .acting_as(&admin)
        .json(json!({
            "password": "abc",
            "password_confirmation": "xyz"
        }))
        .await;
    force_res.assert_invalid(&["password"]);
    let force_body = force_res.text();
    assert!(force_body.contains("kata sandi"), "got: {force_body}");
    for needle in forbidden_en {
        assert!(
            !force_body.contains(needle),
            "Force password validation leaked English '{needle}': {force_body}"
        );
    }

    // 5. Track document requirement with out-of-bounds max_size_kb
    let track = AdmissionTrack::query().first_or_fail().await?;
    let doc_res = app
        .post(format!("/admin/tracks/{}/documents", track.id))
        .acting_as(&admin)
        .json(json!({
            "code": "",
            "label": "",
            "allowed_mimes": "",
            "max_size_kb": 10
        }))
        .await;
    doc_res.assert_invalid(&["code", "label", "allowed_mimes", "max_size_kb"]);
    let doc_body = doc_res.text();
    assert!(doc_body.contains("ukuran maksimum berkas (KB)"), "got: {doc_body}");
    for needle in forbidden_en {
        assert!(
            !doc_body.contains(needle),
            "Track doc validation leaked English '{needle}': {doc_body}"
        );
    }

    Ok(())
}
