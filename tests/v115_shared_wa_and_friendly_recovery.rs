use app::jobs::SendWhatsAppJob;
use app::models::{
    AdmissionTrack, AdmissionWave, AuditLog, Major, NotificationLog, Registration, RegistrationMajorChoice, Role,
    SchoolSetting, User, UserRole,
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
async fn register_uses_birth_date_saves_draft_immediately_and_allows_shared_parent_wa(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;
    let mut admin_mut = admin.clone();
    update!(admin_mut {
        phone: Some("081277770001".to_owned()),
    })
    .await?;

    // 1. Missing birth_date is rejected politely on /daftar
    app.post("/daftar")
        .json(json!({
            "name": "Ahmad Anak Panitia",
            "previous_school_name": "SMPN 1 Desa",
            "phone": "081277770001",
            "password": "Password123!",
            "password_confirmation": "Password123!"
        }))
        .await
        .assert_invalid(&["birth_date"]);

    // 2. Child of an admin/committee member can register directly using the admin's WA (without confirm_shared_phone)
    app.post("/daftar")
        .form([
            ("name", "Ahmad Anak Panitia"),
            ("previous_school_name", "SMPN 1 Desa"),
            ("birth_date", "2011-05-12"),
            ("phone", "081277770001"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let child1 = User::query()
        .filter(User::name.eq("Ahmad Anak Panitia"))
        .first_or_fail()
        .await?;
    assert_eq!(child1.birth_date.map(|d| d.to_string()).as_deref(), Some("2011-05-12"));
    assert!(child1.nisn.is_none());

    // Immediately persisted in `registrations` as `draft` with birth_date prefilled!
    let draft1 = Registration::query()
        .filter(Registration::user_id.eq(child1.id))
        .first_or_fail()
        .await?;
    assert_eq!(draft1.status, "draft");
    assert_eq!(draft1.birth_date.map(|d| d.to_string()).as_deref(), Some("2011-05-12"));
    assert_eq!(draft1.phone_wa.as_deref(), Some("081277770001"));

    // Immediately visible in Admin Registrations queue!
    app.get("/admin/registrations")
        .acting_as(&admin_mut)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Registrations/Index")
        .equals("registrations.total", 1)
        .equals("registrations.data.0.status", "draft")
        .equals("registrations.data.0.full_name", "Ahmad Anak Panitia");

    // 3. Second sibling (even with SAME name!) using SAME parent WA prompts friendly confirmation first
    let prompt_res = app
        .post("/daftar")
        .header("X-Inertia", "true")
        .header("Referer", "/daftar")
        .form([
            ("name", "Ahmad Anak Panitia"),
            ("previous_school_name", "MTs Al-Ikhlas"),
            ("birth_date", "2012-08-20"),
            ("phone", "081277770001"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await;
    prompt_res.assert_redirect();

    // Verify Inertia actually delivers `flash.register_recovery` on the redirected GET /daftar page!
    app.get("/daftar")
        .with_cookies_from(&prompt_res)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register")
        .equals("errors.phone", "Nomor WhatsApp ini sudah pernah digunakan. Pilih masuk ke akun sebelumnya atau klik 'Ya, Daftar Anak / Peserta Lain' tepat di bawah ini.")
        .flash("register_recovery.reason", "phone_shared_prompt")
        .flash("register_recovery.can_continue_shared_phone", true)
        .flash("register_recovery.existing_count", 1);

    // Confirming shared phone creates second account & second draft seamlessly (name equality NEVER blocked!)
    app.post("/daftar")
        .form([
            ("name", "Ahmad Anak Panitia"),
            ("previous_school_name", "MTs Al-Ikhlas"),
            ("birth_date", "2012-08-20"),
            ("phone", "081277770001"),
            ("confirm_shared_phone", "true"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let shared_count = Registration::query()
        .filter(Registration::phone_wa.eq("081277770001"))
        .count()
        .await?;
    assert_eq!(shared_count, 2);

    // 4. Step 1 `/portal/registrations` reuses the existing draft (no duplicate draft rows!)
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
        .acting_as(&child1)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
        }))
        .await
        .assert_redirect_to("/portal");

    let child1_reg_count = Registration::query()
        .filter(Registration::user_id.eq(child1.id))
        .count()
        .await?;
    assert_eq!(child1_reg_count, 1);

    // 5. Step 2 Biodata fills NISN & NIK and syncs NISN back to users; duplicate NISN/NIK on sibling is rejected
    let child2 = User::query()
        .filter(User::phone.eq("081277770001") & User::user_type.eq("applicant") & User::id.ne(child1.id))
        .first_or_fail()
        .await?;
    let draft2 = Registration::query()
        .filter(Registration::user_id.eq(child2.id))
        .first_or_fail()
        .await?;

    app.put(format!("/portal/registrations/{}/profile", draft1.id))
        .acting_as(&child1)
        .json(json!({
            "full_name": "Ahmad Anak Panitia",
            "nisn": "0099887766",
            "nik": "3509010101110001",
            "gender": "L",
            "birth_place": "Kota Nusantara",
            "birth_date": "2011-05-12",
            "phone_wa": "081277770001",
            "address_full": "Jl. Desa 1",
            "previous_school_name": "SMPN 1 Desa"
        }))
        .await
        .assert_redirect_to("/portal");

    let synced_child1 = User::find_or_fail(child1.id).await?;
    assert_eq!(synced_child1.nisn.as_deref(), Some("0099887766"));

    // Sibling attempting same NISN is politely stopped AND receives `flash.portal_duplicate_help`
    let dup_nisn_res = app
        .put(format!("/portal/registrations/{}/profile", draft2.id))
        .acting_as(&child2)
        .header("X-Inertia", "true")
        .header("Referer", "/portal")
        .form([
            ("full_name", "Ahmad Anak Panitia"),
            ("nisn", "0099887766"),
            ("nik", "3509010101120002"),
            ("gender", "L"),
            ("birth_place", "Kota Nusantara"),
            ("birth_date", "2012-08-20"),
            ("phone_wa", "081277770001"),
            ("address_full", "Jl. Desa 1"),
            ("previous_school_name", "MTs Al-Ikhlas"),
        ])
        .await;
    dup_nisn_res.assert_redirect();
    app.get("/portal")
        .acting_as(&child2)
        .with_cookies_from(&dup_nisn_res)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Applicant/Portal")
        .has("errors.nisn")
        .flash("portal_duplicate_help.field", "nisn")
        .flash("portal_duplicate_help.value", "0099887766");

    // Sibling attempting same NIK (even with different NISN) is politely stopped
    app.put(format!("/portal/registrations/{}/profile", draft2.id))
        .acting_as(&child2)
        .json(json!({
            "full_name": "Ahmad Anak Panitia",
            "nisn": "0099887755",
            "nik": "3509010101110001",
            "gender": "L",
            "birth_place": "Kota Nusantara",
            "birth_date": "2012-08-20",
            "phone_wa": "081277770001",
            "address_full": "Jl. Desa 1",
            "previous_school_name": "MTs Al-Ikhlas"
        }))
        .await
        .assert_invalid(&["nik"]);

    Ok(())
}

#[laravel::test]
async fn collective_wa_settings_and_multi_account_login_otp_reset_work_safely(app: Application) -> laravel::Result<()> {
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

    // 1. Configure max_accounts_per_phone = 1 and add collective teacher WA to unlimited list
    app.put("/admin/form-fields/settings")
        .acting_as(&super_admin)
        .json(json!({
            "form_title": "Formulir SPMB",
            "form_subtitle": "Isi lengkap.",
            "section_biodata_title": "Biodata",
            "section_asal_sekolah_title": "Asal Sekolah",
            "section_orang_tua_title": "Orang Tua",
            "section_tambahan_title": "Tambahan",
            "declaration_text": "Benar.",
            "register_show_email": true,
            "register_require_email": false,
            "register_show_nisn": true,
            "register_require_nisn": false,
            "register_show_birth_date": true,
            "register_require_birth_date": true,
            "allow_shared_wa_registration": true,
            "max_accounts_per_phone": 1,
            "unlimited_wa_phones_text": "081399990000",
            "allow_wa_otp_login": true,
            "allow_wa_password_reset": true
        }))
        .await
        .assert_redirect_to("/admin/form-fields");

    // Regular parent phone blocked after 1 account
    app.post("/daftar")
        .form([
            ("name", "Siswa Reguler 1"),
            ("previous_school_name", "SMPN 1"),
            ("birth_date", "2011-01-10"),
            ("phone", "081288881111"),
            ("password", "SandiSama123!"),
            ("password_confirmation", "SandiSama123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    app.post("/daftar")
        .form([
            ("name", "Siswa Reguler 2"),
            ("previous_school_name", "SMPN 1"),
            ("birth_date", "2011-02-10"),
            ("phone", "081288881111"),
            ("confirm_shared_phone", "true"),
            ("password", "SandiSama123!"),
            ("password_confirmation", "SandiSama123!"),
        ])
        .await
        .assert_invalid(&["phone"]);

    // Collective teacher phone exempt from cap (can register 2+ accounts cleanly)
    app.post("/daftar")
        .form([
            ("name", "Santri Satu"),
            ("previous_school_name", "MTs Pondok A"),
            ("birth_date", "2011-03-11"),
            ("phone", "081399990000"),
            ("password", "SandiSama123!"),
            ("password_confirmation", "SandiSama123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    app.post("/daftar")
        .form([
            ("name", "Santri Dua"),
            ("previous_school_name", "MTs Pondok A"),
            ("birth_date", "2011-04-12"),
            ("phone", "081399990000"),
            ("confirm_shared_phone", "true"),
            ("password", "SandiSama123!"),
            ("password_confirmation", "SandiSama123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let santri1 = User::query()
        .filter(User::name.eq("Santri Satu"))
        .first_or_fail()
        .await?;
    let santri2 = User::query()
        .filter(User::name.eq("Santri Dua"))
        .first_or_fail()
        .await?;

    // 2. Password login with shared WA + same password opens picker session (IDOR blocked)
    let pick_login = app
        .post("/login")
        .header("X-Inertia", "true")
        .header("Referer", "/login")
        .form([("identifier", "081399990000"), ("password", "SandiSama123!")])
        .await;
    pick_login.assert_redirect();

    app.get("/login")
        .with_cookies_from(&pick_login)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .flash("account_picker.reason", "password_login")
        .has_flash("account_picker.accounts.0.name")
        .has_flash("account_picker.accounts.1.name");

    // Selecting someone else's user_id (e.g. super_admin) is strictly rejected!
    app.post("/login/select-account")
        .with_cookies_from(&pick_login)
        .form([("user_id", super_admin.id.to_string())])
        .await
        .assert_invalid(&["user_id"]);

    // Selecting santri2 succeeds and logs into santri2's portal
    app.post("/login/select-account")
        .with_cookies_from(&pick_login)
        .form([("user_id", santri2.id.to_string())])
        .await
        .assert_redirect_to("/portal");

    // 3. OTP WA login with shared WA verifies OTP then picks student
    app.post("/login/whatsapp/request")
        .form([("phone", "081399990000")])
        .await
        .assert_redirect();
    fake_queue.assert_pushed::<SendWhatsAppJob>();

    let login_log = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_otp_login"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    let otp = extract_six_digit_otp(&login_log.message_body);

    let otp_verify = app
        .post("/login/whatsapp/verify")
        .header("X-Inertia", "true")
        .header("Referer", "/login")
        .form([("phone", "081399990000"), ("otp_code", otp.as_str())])
        .await;
    otp_verify.assert_redirect();

    app.get("/login")
        .with_cookies_from(&otp_verify)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .flash("account_picker.reason", "wa_otp")
        .has_flash("account_picker.accounts.1.id");

    app.post("/login/select-account")
        .with_cookies_from(&otp_verify)
        .form([("user_id", santri1.id.to_string())])
        .await
        .assert_redirect_to("/portal");

    // 4. Forgot password via OTP with shared WA resets ONLY the chosen student's password
    app.post("/lupa-sandi/request")
        .form([("identifier", "081399990000")])
        .await
        .assert_redirect();

    let reset_log = NotificationLog::query()
        .filter(NotificationLog::template_code.eq("auth_otp_reset"))
        .order_by(NotificationLog::id.desc())
        .first_or_fail()
        .await?;
    let reset_otp = extract_six_digit_otp(&reset_log.message_body);

    let reset_res = app
        .post("/lupa-sandi/reset")
        .header("X-Inertia", "true")
        .header("Referer", "/lupa-sandi")
        .form([
            ("identifier", "081399990000"),
            ("otp_code", reset_otp.as_str()),
            ("password", "SandiSantri2Baru!"),
            ("password_confirmation", "SandiSantri2Baru!"),
        ])
        .await;
    reset_res.assert_redirect();

    app.get("/lupa-sandi")
        .with_cookies_from(&reset_res)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/ForgotPassword")
        .has_flash("reset_account_picker.accounts.0.id")
        .has_flash("reset_account_picker.accounts.1.id");

    app.post("/lupa-sandi/select-account")
        .with_cookies_from(&reset_res)
        .form([("user_id", santri2.id.to_string())])
        .await
        .assert_redirect_to("/login");

    // Now logging in with SandiSantri2Baru! matches ONLY santri2 (goes straight to /portal!)
    let single_login = app
        .post("/login")
        .form([("identifier", "081399990000"), ("password", "SandiSantri2Baru!")])
        .await;
    single_login.assert_redirect_to("/portal");

    Ok(())
}

#[laravel::test]
async fn admin_can_delete_only_draft_respecting_major_scope_and_manual_shared_wa(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let super_admin = User::factory().super_admin().create().await?;
    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .first_or_fail()
        .await?;
    let majors = Major::query().order_by(Major::id.asc()).get().await?;
    let major_a = &majors[0];
    let major_b = &majors[1];

    // 1. Committee manual entry creates 2 siblings with the exact same parent WA without DB error
    for (idx, (nm, nisn)) in [("Anak Satu", "0055001101"), ("Anak Dua", "0055001102")]
        .iter()
        .enumerate()
    {
        app.post("/admin/registrations")
            .acting_as(&super_admin)
            .json(json!({
                "wave_id": wave.id,
                "track_id": track.id,
                "major_ids": [major_a.id],
                "full_name": nm,
                "nisn": nisn,
                "gender": if idx == 0 { "L" } else { "P" },
                "birth_place": "Kota Nusantara",
                "birth_date": "2011-05-10",
                "phone_wa": "081255556666",
                "address_full": "Jl. Kembar No. 1",
                "previous_school_name": "SMPN 2 Desa",
                "graduation_year": 2027,
                "send_whatsapp": false
            }))
            .await
            .assert_redirect();
    }

    let count = Registration::query()
        .filter(Registration::phone_wa.eq("081255556666"))
        .count()
        .await?;
    assert_eq!(count, 2);

    // Submitted registration CANNOT be deleted via destroy_draft
    let submitted_reg = Registration::query()
        .filter(Registration::nisn.eq("0055001101"))
        .first_or_fail()
        .await?;
    app.delete(format!("/admin/registrations/{}/draft", submitted_reg.id))
        .acting_as(&super_admin)
        .await
        .assert_invalid(&["status"]);

    // 2. Draft in major_a cannot be deleted by operator scoped to major_b (404), succeeds for super_admin
    let draft_user = User::factory().create().await?;
    let draft_reg = create!(Registration {
        qr_token: "draftdelqrtoken1234567890abcdef12345678".to_owned(),
        user_id: draft_user.id,
        wave_id: wave.id,
        track_id: track.id,
        status: "draft".to_owned(),
        full_name: "Draft Kosong".to_owned(),
        phone_wa: Some("081255556666".to_owned()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: draft_reg.id,
        major_id: major_a.id,
        priority: 1,
    })
    .await?;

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

    app.delete(format!("/admin/registrations/{}/draft", draft_reg.id))
        .acting_as(&op_b)
        .await
        .assert_not_found();

    app.delete(format!("/admin/registrations/{}/draft", draft_reg.id))
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/registrations");

    assert!(Registration::find(draft_reg.id).await?.is_none());
    let audit = AuditLog::query()
        .filter(AuditLog::action.eq("registration.delete_draft"))
        .first()
        .await?;
    assert!(audit.is_some());

    Ok(())
}
