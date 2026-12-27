use app::actions::rbac;
use app::models::{
    AdmissionTrack, AdmissionWave, Invoice, Major, Payment, Registration, RegistrationDocument, SchoolSetting,
    TrackDocumentRequirement, User,
};
use app::seeders;
use laravel::http::client::Attachment;
use laravel::model::update;
use laravel::numeric::Decimal;
use laravel::storage;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_are_redirected_and_applicants_can_register_and_access_portal(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    app.get("/portal").await.assert_redirect_to("/login");

    app.get("/daftar")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register");

    app.post("/daftar")
        .form([
            ("name", "Nadia Putri"),
            ("previous_school_name", "SMP Negeri 1 Nusantara"),
            ("birth_date", "2011-04-10"),
            ("email", "nadia@siswa.test"),
            ("phone", "081234567801"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let applicant = User::query()
        .filter(User::email.eq("nadia@siswa.test"))
        .first_or_fail()
        .await?;
    assert_eq!(applicant.user_type, "applicant");
    assert!(!applicant.is_super_admin);

    // Same phone prompts friendly confirmation first (not a dead-end block)
    app.post("/daftar")
        .form([
            ("name", "Siswa Lain"),
            ("previous_school_name", "SMP Negeri 2 Nusantara"),
            ("birth_date", "2012-06-15"),
            ("email", "lain@siswa.test"),
            ("phone", "081234567801"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_invalid(&["phone"]);

    // Confirming shared parent WA succeeds
    app.post("/daftar")
        .form([
            ("name", "Siswa Lain"),
            ("previous_school_name", "SMP Negeri 2 Nusantara"),
            ("birth_date", "2012-06-15"),
            ("email", "lain@siswa.test"),
            ("phone", "081234567801"),
            ("confirm_shared_phone", "true"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    // Applicant cannot access admin panel
    app.get("/admin").acting_as(&applicant).await.assert_forbidden();

    app.get("/portal")
        .acting_as(&applicant)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Applicant/Portal")
        .equals("requiresPayment", false);

    Ok(())
}

#[laravel::test]
async fn applicant_completes_default_free_registration_without_any_invoice(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let disk = storage::fake("local")?;

    let applicant = User::factory().create().await?;
    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .order_by(AdmissionTrack::sort_order.asc())
        .first_or_fail()
        .await?;
    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .get()
        .await?;
    let major_ids: Vec<u64> = majors
        .iter()
        .take(track.max_major_choices.max(1) as usize)
        .map(|m| m.id)
        .collect();

    // 1. Start registration draft
    app.post("/portal/registrations")
        .acting_as(&applicant)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": major_ids,
        }))
        .await
        .assert_redirect_to("/portal");

    let reg = Registration::query()
        .filter(Registration::user_id.eq(applicant.id))
        .first_or_fail()
        .await?;
    assert_eq!(reg.status, "draft");

    // 2. Update biodata & parents info
    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": "Bagas Pratama",
            "nisn": "0091234567",
            "nik": "3201010101090001",
            "gender": "L",
            "birth_place": "Bandung",
            "birth_date": "2011-05-12",
            "religion": "Islam",
            "phone_wa": "081234567890",
            "address_full": "Jl. Merdeka No. 12, Bandung",
            "previous_school_name": "SMPN 1 Bandung",
            "previous_school_npsn": "20219001",
            "graduation_year": 2027,
            "father_name": "Hendra Pratama",
            "father_phone": "08120000001",
            "father_job": "Karyawan",
            "mother_name": "Siti Rahma",
            "mother_phone": "08120000002",
            "mother_job": "Ibu Rumah Tangga"
        }))
        .await
        .assert_redirect_to("/portal");

    // 3. Submitting before uploading required documents is rejected
    app.post(format!("/portal/registrations/{}/submit", reg.id))
        .acting_as(&applicant)
        .await
        .assert_invalid(&["documents"]);

    // 4. Upload all required documents for this track
    let required_docs = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id) & TrackDocumentRequirement::is_required.eq(true))
        .get()
        .await?;
    assert!(!required_docs.is_empty());

    // Disallowed file extension rejected
    app.post(format!(
        "/portal/registrations/{}/documents/{}",
        reg.id, required_docs[0].id
    ))
    .acting_as(&applicant)
    .attach("file", Attachment::from_data("plain text", "notes.txt"))
    .await
    .assert_invalid(&["file"]);

    for req_doc in &required_docs {
        app.post(format!("/portal/registrations/{}/documents/{}", reg.id, req_doc.id))
            .acting_as(&applicant)
            .attach(
                "file",
                Attachment::fake_image(format!("{}.png", req_doc.code), 320, 240),
            )
            .await
            .assert_redirect_to("/portal");
    }

    let first_uploaded = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(reg.id))
        .first_or_fail()
        .await?;
    disk.assert_exists(&first_uploaded.file_path).await;

    // Owner can download private document
    app.get(format!("/portal/documents/{}", first_uploaded.id))
        .acting_as(&applicant)
        .await
        .assert_ok();

    // 5. Submit FREE registration -> immediately `submitted`, ZERO invoices created
    app.post(format!("/portal/registrations/{}/submit", reg.id))
        .acting_as(&applicant)
        .await
        .assert_redirect_to("/portal");

    let submitted = Registration::find_or_fail(reg.id).await?;
    assert_eq!(submitted.status, "submitted");
    let reg_number = submitted
        .registration_number
        .as_deref()
        .expect("registration_number generated");
    assert!(reg_number.starts_with("SPMB-"));
    assert_eq!(Invoice::query().count().await?, 0);

    // 6. Live Public Status & QR Verification reflect submitted registration
    app.get(format!("/cek-status?q={reg_number}"))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CheckStatus")
        .equals("result.registration_number", reg_number)
        .equals("result.full_name", "Bagas Pratama")
        .equals("result.status", "submitted");

    app.get(format!("/verifikasi/{}", submitted.qr_token))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/VerifyQr")
        .equals("verified", true)
        .equals("card.registration_number", reg_number);

    Ok(())
}

#[laravel::test]
async fn optional_paid_wave_generates_invoice_and_accepts_payment_proof(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let disk = storage::fake("local")?;

    // Explicitly enable optional payment module & paid wave fee
    let mut school = SchoolSetting::current().await?;
    update!(school {
        payment_module_enabled: true,
    })
    .await?;

    let mut wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let fee: Decimal = "150000.00".parse()?;
    update!(wave {
        is_paid_registration: true,
        registration_fee: fee.clone(),
    })
    .await?;

    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true) & AdmissionTrack::is_free_override.eq(false))
        .first_or_fail()
        .await?;
    let major = Major::query().filter(Major::is_active.eq(true)).first_or_fail().await?;
    let applicant = User::factory().create().await?;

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
            "full_name": "Rani Lestari",
            "nisn": "0099998888",
            "gender": "P",
            "birth_place": "Surabaya",
            "phone_wa": "081299998888",
            "address_full": "Jl. Pahlawan No. 5",
            "previous_school_name": "SMPN 2 Surabaya"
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

    // Submit -> enters `pending_payment` and creates 1 unpaid invoice
    app.post(format!("/portal/registrations/{}/submit", reg.id))
        .acting_as(&applicant)
        .await
        .assert_redirect_to("/portal");

    let reg = Registration::find_or_fail(reg.id).await?;
    assert_eq!(reg.status, "pending_payment");

    let invoice = Invoice::query()
        .filter(Invoice::registration_id.eq(reg.id))
        .first_or_fail()
        .await?;
    assert_eq!(invoice.status, "unpaid");
    assert_eq!(invoice.amount, fee);

    app.get("/portal")
        .acting_as(&applicant)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Applicant/Portal")
        .equals("requiresPayment", true);

    // Upload transfer proof -> invoice becomes `waiting_verification`
    app.post(format!("/portal/registrations/{}/payment-proof", reg.id))
        .acting_as(&applicant)
        .attach("proof", Attachment::fake_image("bukti-transfer.png", 400, 400))
        .form([("external_reference", "BRI-REF-991122")])
        .await
        .assert_redirect_to("/portal");

    let invoice = Invoice::find_or_fail(invoice.id).await?;
    assert_eq!(invoice.status, "waiting_verification");

    let payment = Payment::query()
        .filter(Payment::invoice_id.eq(invoice.id))
        .first_or_fail()
        .await?;
    assert_eq!(payment.external_reference.as_deref(), Some("BRI-REF-991122"));
    let proof_path = payment.proof_file_path.as_deref().expect("proof stored");
    disk.assert_exists(proof_path).await;

    Ok(())
}

#[laravel::test]
async fn cross_tenant_applicant_access_returns_404_while_verifikator_can_view_document(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;

    let applicant_a = User::factory().create().await?;
    let applicant_b = User::factory().create().await?;
    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .first_or_fail()
        .await?;
    let major = Major::query().filter(Major::is_active.eq(true)).first_or_fail().await?;
    let req_doc = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id))
        .first_or_fail()
        .await?;

    app.post("/portal/registrations")
        .acting_as(&applicant_a)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [major.id],
        }))
        .await
        .assert_redirect_to("/portal");

    let reg_a = Registration::query()
        .filter(Registration::user_id.eq(applicant_a.id))
        .first_or_fail()
        .await?;

    app.post(format!("/portal/registrations/{}/documents/{}", reg_a.id, req_doc.id))
        .acting_as(&applicant_a)
        .attach("file", Attachment::fake_image("kk.png", 200, 200))
        .await
        .assert_redirect_to("/portal");

    let doc_a = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(reg_a.id))
        .first_or_fail()
        .await?;

    // Applicant B cannot download A's private document or modify/submit A's registration
    app.get(format!("/portal/documents/{}", doc_a.id))
        .acting_as(&applicant_b)
        .await
        .assert_not_found();

    app.put(format!("/portal/registrations/{}/profile", reg_a.id))
        .acting_as(&applicant_b)
        .json(json!({
            "full_name": "Hacker",
            "nisn": "0000000000",
            "gender": "L",
            "birth_place": "X",
            "phone_wa": "0800",
            "address_full": "X",
            "previous_school_name": "X"
        }))
        .await
        .assert_not_found();

    app.post(format!("/portal/registrations/{}/submit", reg_a.id))
        .acting_as(&applicant_b)
        .await
        .assert_not_found();

    // Verifikator with `registrations.view` permission views/downloads private document via isolated /admin route
    app.get(format!("/admin/documents/{}", doc_a.id))
        .acting_as(&verifikator)
        .await
        .assert_ok();

    // Direct /portal access by admin/verifikator is rejected (strict portal isolation)
    app.get(format!("/portal/documents/{}", doc_a.id))
        .acting_as(&verifikator)
        .await
        .assert_forbidden();

    Ok(())
}
