use app::actions::rbac;
use app::models::{
    AdmissionTrack, AdmissionWave, AuditLog, Invoice, Major, Payment, Registration, RegistrationDocument,
    Reregistration, SchoolSetting, SelectionResult, SelectionRun, TrackDocumentRequirement, TrackMajorQuota,
    TrackScoringComponent, User,
};
use app::seeders;
use laravel::http::client::Attachment;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::storage;
use laravel::testing::prelude::*;

async fn create_submitted_applicant(
    app: &Application,
    wave: &AdmissionWave,
    track: &AdmissionTrack,
    major_ids: &[u64],
    full_name: &str,
    nisn: &str,
) -> laravel::Result<(User, Registration)> {
    let applicant = User::factory().create().await?;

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

    app.put(format!("/portal/registrations/{}/profile", reg.id))
        .acting_as(&applicant)
        .json(json!({
            "full_name": full_name,
            "nisn": nisn,
            "gender": "L",
            "birth_place": "Jakarta",
            "phone_wa": format!("0812{nisn}"),
            "address_full": "Jl. Pendidikan No. 1",
            "previous_school_name": "SMPN 1 Nusantara"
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

    let reg = Registration::find_or_fail(reg.id).await?;
    Ok((applicant, reg))
}

#[laravel::test]
async fn committee_verification_and_operator_jurusan_major_scoping(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;

    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .first_or_fail()
        .await?;
    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .get()
        .await?;
    assert!(majors.len() >= 2);
    let major_a = &majors[0];
    let major_b = &majors[1];

    let (_, reg_a) = create_submitted_applicant(&app, &wave, &track, &[major_a.id], "Siswa RPL", "1000000001").await?;
    let (_, reg_b) = create_submitted_applicant(&app, &wave, &track, &[major_b.id], "Siswa TKJ", "1000000002").await?;

    // Operator Jurusan scoped strictly to major_a
    let op_a = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(op_a.id, "operator_jurusan", Some(major_a.id as i64)).await?;

    app.get(format!("/admin/registrations/{}", reg_a.id))
        .acting_as(&op_a)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Registrations/Show");

    // Out-of-scope registration returns 404
    app.get(format!("/admin/registrations/{}", reg_b.id))
        .acting_as(&op_a)
        .await
        .assert_not_found();

    app.put(format!("/admin/registrations/{}/status", reg_b.id))
        .acting_as(&op_a)
        .json(json!({ "status": "verified" }))
        .await
        .assert_not_found();

    // Verifikator can verify document & approve registration, but cannot input scores or finalize
    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    let doc = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(reg_a.id))
        .first_or_fail()
        .await?;

    // Revision without note is rejected
    app.put(format!("/admin/registration-documents/{}/verify", doc.id))
        .acting_as(&verifikator)
        .json(json!({ "status": "revision_required", "reviewer_note": "" }))
        .await
        .assert_invalid(&["reviewer_note"]);

    app.put(format!("/admin/registration-documents/{}/verify", doc.id))
        .acting_as(&verifikator)
        .json(json!({ "status": "approved", "reviewer_note": "Berkas jelas & sesuai KK" }))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", reg_a.id));

    let doc = RegistrationDocument::find_or_fail(doc.id).await?;
    assert_eq!(doc.status, "approved");

    app.put(format!("/admin/registrations/{}/status", reg_a.id))
        .acting_as(&verifikator)
        .json(json!({ "status": "verified" }))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", reg_a.id));

    let reg_a = Registration::find_or_fail(reg_a.id).await?;
    assert_eq!(reg_a.status, "verified");
    assert!(reg_a.verified_at.is_some());

    // RBAC boundaries enforced
    app.put(format!("/admin/registrations/{}/scores", reg_a.id))
        .acting_as(&verifikator)
        .json(json!({ "entries": [] }))
        .await
        .assert_forbidden();

    app.post("/admin/selection/finalize")
        .acting_as(&verifikator)
        .json(json!({ "wave_id": wave.id }))
        .await
        .assert_forbidden();

    assert!(AuditLog::query().count().await? >= 2);

    Ok(())
}

#[laravel::test]
async fn optional_payment_verification_promotes_pending_payment_to_submitted(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;

    let mut school = SchoolSetting::current().await?;
    update!(school {
        payment_module_enabled: true,
    })
    .await?;

    let mut wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let fee: Decimal = "125000.00".parse()?;
    update!(wave {
        is_paid_registration: true,
        registration_fee: fee,
    })
    .await?;

    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true) & AdmissionTrack::is_free_override.eq(false))
        .first_or_fail()
        .await?;
    let major = Major::query().filter(Major::is_active.eq(true)).first_or_fail().await?;

    let (applicant, reg) =
        create_submitted_applicant(&app, &wave, &track, &[major.id], "Siswa Berbayar", "2000000001").await?;
    assert_eq!(reg.status, "pending_payment");

    app.post(format!("/portal/registrations/{}/payment-proof", reg.id))
        .acting_as(&applicant)
        .attach("proof", Attachment::fake_image("transfer.png", 300, 300))
        .form([("external_reference", "MANDIRI-778899")])
        .await
        .assert_redirect_to("/portal");

    let invoice = Invoice::query()
        .filter(Invoice::registration_id.eq(reg.id))
        .first_or_fail()
        .await?;
    let payment = Payment::query()
        .filter(Payment::invoice_id.eq(invoice.id))
        .first_or_fail()
        .await?;

    // Verifikator without payments.view is forbidden
    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;
    app.get("/admin/payments")
        .acting_as(&verifikator)
        .await
        .assert_forbidden();

    // Keuangan admin can inspect proof & approve payment
    let keuangan = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(keuangan.id, "keuangan", None).await?;

    app.get("/admin/payments")
        .acting_as(&keuangan)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Payments/Index");

    app.get(format!("/admin/payments/{}/proof", payment.id))
        .acting_as(&keuangan)
        .await
        .assert_ok();

    app.put(format!("/admin/payments/{}/verify", payment.id))
        .acting_as(&keuangan)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_to("/admin/payments");

    let invoice = Invoice::find_or_fail(invoice.id).await?;
    assert_eq!(invoice.status, "paid");

    let reg = Registration::find_or_fail(reg.id).await?;
    assert_eq!(reg.status, "submitted");

    Ok(())
}

#[laravel::test]
async fn scoring_ranking_spillover_finalize_and_reregistration_end_to_end(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;
    let _disk = storage::fake("local")?;

    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let mut track = AdmissionTrack::query()
        .filter(AdmissionTrack::is_active.eq(true))
        .order_by(AdmissionTrack::sort_order.asc())
        .first_or_fail()
        .await?;
    update!(track {
        max_major_choices: 2,
        allow_second_choice_spillover: true,
    })
    .await?;

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .get()
        .await?;
    let major_1 = &majors[0];
    let major_2 = &majors[1];

    // Configure exact quota: 1 seat on major_1, 1 seat on major_2 for this wave+track
    for &mid in &[major_1.id, major_2.id] {
        if let Some(mut q) = TrackMajorQuota::query()
            .filter(
                TrackMajorQuota::wave_id.eq(wave.id)
                    & TrackMajorQuota::track_id.eq(track.id)
                    & TrackMajorQuota::major_id.eq(mid),
            )
            .first()
            .await?
        {
            update!(q { quota: 1 }).await?;
        } else {
            create!(TrackMajorQuota {
                wave_id: wave.id,
                track_id: track.id,
                major_id: mid,
                quota: 1,
            })
            .await?;
        }
    }

    let (user_a, mut reg_a) = create_submitted_applicant(
        &app,
        &wave,
        &track,
        &[major_1.id, major_2.id],
        "Andi Peringkat 1",
        "3000000001",
    )
    .await?;
    let (_user_b, mut reg_b) = create_submitted_applicant(
        &app,
        &wave,
        &track,
        &[major_1.id, major_2.id],
        "Budi Spillover 2",
        "3000000002",
    )
    .await?;
    let (_user_c, mut reg_c) = create_submitted_applicant(
        &app,
        &wave,
        &track,
        &[major_1.id, major_2.id],
        "Citra Tidak Lolos",
        "3000000003",
    )
    .await?;

    // Mark all 3 verified
    for r in [&mut reg_a, &mut reg_b, &mut reg_c] {
        update!(r {
            status: "verified".to_owned(),
            verified_at: Some(laravel::now().timestamp()),
        })
        .await?;
    }

    let components = TrackScoringComponent::query()
        .filter(TrackScoringComponent::track_id.eq(track.id) & TrackScoringComponent::is_active.eq(true))
        .get()
        .await?;
    assert!(!components.is_empty());

    let tim_seleksi = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(tim_seleksi.id, "tim_seleksi", None).await?;

    let admin_spmb = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(admin_spmb.id, "admin_spmb", None).await?;

    // Input distinct scores via HTTP handler
    for (reg_id, score_str) in [(reg_a.id, "94.00"), (reg_b.id, "86.00"), (reg_c.id, "72.00")] {
        let entries: Vec<_> = components
            .iter()
            .map(|c| {
                json!({
                    "scoring_component_id": c.id,
                    "raw_value": score_str,
                    "notes": "Dinilai tim seleksi"
                })
            })
            .collect();

        app.put(format!("/admin/registrations/{reg_id}/scores"))
            .acting_as(&tim_seleksi)
            .json(json!({ "entries": entries }))
            .await
            .assert_redirect_to(format!("/admin/registrations/{reg_id}"));
    }

    // 1. Run Simulation as Tim Seleksi
    app.post("/admin/selection/simulate")
        .acting_as(&tim_seleksi)
        .json(json!({ "wave_id": wave.id, "reserve_slots_per_track": 0 }))
        .await
        .assert_redirect();

    let sim_run = SelectionRun::query()
        .filter(SelectionRun::wave_id.eq(wave.id) & SelectionRun::run_type.eq("simulation"))
        .order_by(SelectionRun::id.desc())
        .first_or_fail()
        .await?;

    let sim_results = SelectionResult::query()
        .filter(SelectionResult::selection_run_id.eq(sim_run.id))
        .order_by(SelectionResult::rank_position.asc())
        .get()
        .await?;
    assert_eq!(sim_results.len(), 3);

    // Rank 1 (A) -> accepted major_1 (Priority 1)
    assert_eq!(sim_results[0].registration_id, reg_a.id);
    assert_eq!(sim_results[0].decision, "accepted");
    assert_eq!(sim_results[0].assigned_major_id, Some(major_1.id));
    assert_eq!(sim_results[0].assigned_choice_priority, Some(1));

    // Rank 2 (B) -> spillover accepted major_2 (Priority 2)
    assert_eq!(sim_results[1].registration_id, reg_b.id);
    assert_eq!(sim_results[1].decision, "accepted");
    assert_eq!(sim_results[1].assigned_major_id, Some(major_2.id));
    assert_eq!(sim_results[1].assigned_choice_priority, Some(2));

    // Rank 3 (C) -> not_accepted (quotas full)
    assert_eq!(sim_results[2].registration_id, reg_c.id);
    assert_eq!(sim_results[2].decision, "not_accepted");
    assert_eq!(sim_results[2].assigned_major_id, None);

    // Simulation must NOT mutate registration status yet
    assert_eq!(Registration::find_or_fail(reg_a.id).await?.status, "verified");

    // Tim seleksi cannot finalize
    app.post("/admin/selection/finalize")
        .acting_as(&tim_seleksi)
        .json(json!({ "wave_id": wave.id }))
        .await
        .assert_forbidden();

    // 2. Finalize as Admin SPMB
    app.post("/admin/selection/finalize")
        .acting_as(&admin_spmb)
        .json(json!({ "wave_id": wave.id, "reserve_slots_per_track": 0 }))
        .await
        .assert_redirect();

    let wave = AdmissionWave::find_or_fail(wave.id).await?;
    assert_eq!(wave.status, "announced");

    let reg_a = Registration::find_or_fail(reg_a.id).await?;
    let reg_b = Registration::find_or_fail(reg_b.id).await?;
    let reg_c = Registration::find_or_fail(reg_c.id).await?;
    assert_eq!(reg_a.status, "accepted");
    assert_eq!(reg_b.status, "accepted");
    assert_eq!(reg_c.status, "rejected");

    // Public Check Status shows accepted status & major
    let reg_a_num = reg_a.registration_number.as_deref().unwrap();
    app.get(format!("/cek-status?q={reg_a_num}"))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Public/CheckStatus")
        .equals("result.status", "accepted")
        .has("result.accepted_major");

    // 3. Applicant A confirms Re-registration
    app.post(format!("/portal/registrations/{}/reregister", reg_a.id))
        .acting_as(&user_a)
        .json(json!({ "applicant_note": "Siap hadir membawa berkas asli hari Senin" }))
        .await
        .assert_redirect_to("/portal");

    let rereg_a = Reregistration::query()
        .filter(Reregistration::registration_id.eq(reg_a.id))
        .first_or_fail()
        .await?;
    assert_eq!(rereg_a.status, "confirmed");
    assert!(rereg_a.confirmed_at.is_some());

    // 4. Admin SPMB verifies Re-registration -> registration becomes `reregistered`
    app.get("/admin/reregistrations")
        .acting_as(&admin_spmb)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Reregistrations/Index");

    app.put(format!("/admin/reregistrations/{}/verify", rereg_a.id))
        .acting_as(&admin_spmb)
        .json(json!({ "action": "verify", "admin_note": "Berkas asli lengkap & sah" }))
        .await
        .assert_redirect_to("/admin/reregistrations");

    let rereg_a = Reregistration::find_or_fail(rereg_a.id).await?;
    assert_eq!(rereg_a.status, "verified");
    let reg_a = Registration::find_or_fail(reg_a.id).await?;
    assert_eq!(reg_a.status, "reregistered");

    Ok(())
}
