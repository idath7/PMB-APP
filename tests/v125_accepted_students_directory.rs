use app::actions::rbac;
use app::models::{
    AdmissionTrack, AdmissionWave, AdmissionWorkflowConfig, AuditLog, Major, Registration, RegistrationMajorChoice,
    Reregistration, SchoolSetting, User,
};
use app::seeders;
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn direct_accept_validates_rbac_draft_quota_creates_reregistration_and_logs_audit(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    // Enable strict quota & disallow draft acceptance explicitly to verify guard behavior
    let mut settings = SchoolSetting::current().await?;
    update!(settings {
        admission_config_json: Some(AdmissionWorkflowConfig {
            flow_mode: "direct_accept".to_owned(),
            selection_module_enabled: false,
            reregistration_module_enabled: true,
            strict_quota_enforcement: true,
            major_selection_enabled: true,
            allow_accept_from_draft: false,
        }),
    })
    .await?;

    let super_admin = User::factory().super_admin().create().await?;
    let bendahara = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(bendahara.id, "bendahara", None).await?;

    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let mut major = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::id.asc())
        .first_or_fail()
        .await?;
    // Tight quota of 1 seat to verify quota guard + explicit override
    update!(major { total_quota: 1 }).await?;

    // 1. Draft registration cannot be directly accepted when allow_accept_from_draft=false
    let u_draft = User::factory().create().await?;
    let reg_draft = create!(Registration {
        user_id: u_draft.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-ACC-DRAFT".to_owned()),
        qr_token: "accqrdraft0000000000000000000001".to_owned(),
        full_name: "Siswa Masih Draft".to_owned(),
        status: "draft".to_owned(),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: reg_draft.id,
        major_id: major.id,
        priority: 1_i16,
    })
    .await?;

    app.post(format!("/admin/registrations/{}/accept", reg_draft.id))
        .acting_as(&super_admin)
        .json(json!({ "accepted_major_id": major.id }))
        .await
        .assert_invalid(&["accepted_major_id"]);

    // 2. Bendahara (without registrations.verify or selection.finalize) is forbidden (403)
    let u1 = User::factory().create().await?;
    let reg1 = create!(Registration {
        user_id: u1.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-ACC-001".to_owned()),
        qr_token: "accqr000000000000000000000000001".to_owned(),
        full_name: "Siswa Diterima Pertama".to_owned(),
        nisn: Some("0055112201".to_owned()),
        status: "verified".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: reg1.id,
        major_id: major.id,
        priority: 1_i16,
    })
    .await?;

    app.post(format!("/admin/registrations/{}/accept", reg1.id))
        .acting_as(&bendahara)
        .json(json!({ "accepted_major_id": major.id }))
        .await
        .assert_forbidden();

    // 3. Super Admin directly accepts reg1 -> status = accepted, reregistration created, audit logged
    app.post(format!("/admin/registrations/{}/accept", reg1.id))
        .acting_as(&super_admin)
        .json(json!({
            "accepted_major_id": major.id,
            "admin_note": "Diterima langsung rapat panitia"
        }))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", reg1.id));

    let refreshed1 = Registration::find_or_fail(reg1.id).await?;
    assert_eq!(refreshed1.status, "accepted");

    let rereg1 = Reregistration::query()
        .filter(Reregistration::registration_id.eq(reg1.id))
        .first_or_fail()
        .await?;
    assert_eq!(rereg1.accepted_major_id, Some(major.id));
    assert_eq!(rereg1.status, "pending");

    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("registration.accept_direct") & AuditLog::entity_id.eq(reg1.id.to_string()))
            .exists()
            .await?
    );

    // 4. Second applicant hits strict quota guard unless allow_over_quota = true
    let u2 = User::factory().create().await?;
    let reg2 = create!(Registration {
        user_id: u2.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-ACC-002".to_owned()),
        qr_token: "accqr000000000000000000000000002".to_owned(),
        full_name: "Siswa Diterima Kedua".to_owned(),
        nisn: Some("0055112202".to_owned()),
        status: "verified".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: reg2.id,
        major_id: major.id,
        priority: 1_i16,
    })
    .await?;

    app.post(format!("/admin/registrations/{}/accept", reg2.id))
        .acting_as(&super_admin)
        .json(json!({
            "accepted_major_id": major.id,
            "allow_over_quota": false
        }))
        .await
        .assert_invalid(&["accepted_major_id"]);

    app.post(format!("/admin/registrations/{}/accept", reg2.id))
        .acting_as(&super_admin)
        .json(json!({
            "accepted_major_id": major.id,
            "allow_over_quota": true,
            "admin_note": "Disetujui kursi tambahan"
        }))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", reg2.id));

    let refreshed2 = Registration::find_or_fail(reg2.id).await?;
    assert_eq!(refreshed2.status, "accepted");

    Ok(())
}

#[laravel::test]
async fn accepted_directory_filters_paginates_exports_xlsx_pdf_and_enforces_major_scope(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let super_admin = User::factory().super_admin().create().await?;
    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::id.asc())
        .get()
        .await?;
    assert!(majors.len() >= 2);
    let m1 = &majors[0];
    let m2 = &majors[1];

    // Accepted (pending DU) in M1
    let u1 = User::factory().create().await?;
    let r1 = create!(Registration {
        user_id: u1.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-DIR-001".to_owned()),
        qr_token: "dirqr000000000000000000000000001".to_owned(),
        full_name: "Anisa Diterima M1".to_owned(),
        nisn: Some("0066112201".to_owned()),
        status: "accepted".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r1.id,
        major_id: m1.id,
        priority: 1_i16,
    })
    .await?;
    create!(Reregistration {
        registration_id: r1.id,
        accepted_major_id: Some(m1.id),
        status: "pending".to_owned(),
    })
    .await?;

    // Reregistered (verified DU) in M2
    let u2 = User::factory().create().await?;
    let r2 = create!(Registration {
        user_id: u2.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-DIR-002".to_owned()),
        qr_token: "dirqr000000000000000000000000002".to_owned(),
        full_name: "Bagus Diterima M2".to_owned(),
        nisn: Some("0066112202".to_owned()),
        status: "reregistered".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r2.id,
        major_id: m2.id,
        priority: 1_i16,
    })
    .await?;
    create!(Reregistration {
        registration_id: r2.id,
        accepted_major_id: Some(m2.id),
        status: "verified".to_owned(),
    })
    .await?;

    // Submitted (NOT accepted) should NEVER appear in /admin/accepted or status=accepted_all
    let u3 = User::factory().create().await?;
    let r3 = create!(Registration {
        user_id: u3.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-DIR-003".to_owned()),
        qr_token: "dirqr000000000000000000000000003".to_owned(),
        full_name: "Citra Belum Diterima".to_owned(),
        status: "submitted".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r3.id,
        major_id: m1.id,
        priority: 1_i16,
    })
    .await?;

    // 1. `/admin/accepted` lists both accepted & reregistered with accurate SQL KPIs
    app.get("/admin/accepted")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Accepted/Index")
        .equals("stats.total_accepted", 2)
        .equals("stats.rereg_verified", 1)
        .equals("stats.rereg_pending", 1)
        .equals("students.total", 2);

    // 2. Filter by major_id & rereg_status=verified
    app.get(format!("/admin/accepted?major_id={}&rereg_status=verified", m2.id))
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("students.total", 1);

    // 3. Combined filter `status=accepted_all` in `/admin/registrations` returns both accepted & reregistered (2)
    app.get("/admin/registrations?status=accepted_all")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Registrations/Index")
        .equals("registrations.total", 2);

    // 4. Scoped operator_jurusan for M1 only sees M1 accepted student (total_accepted = 1)
    let op_m1 = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(op_m1.id, "operator_jurusan", Some(m1.id as i64)).await?;

    let scoped_res = app.get("/admin/accepted").acting_as(&op_m1).await;
    scoped_res.assert_ok();
    scoped_res
        .assert_inertia()
        .equals("stats.total_accepted", 1)
        .equals("students.total", 1);
    let scoped_html = scoped_res.text();
    assert!(scoped_html.contains("Anisa Diterima M1"));
    assert!(!scoped_html.contains("Bagus Diterima M2"));

    // 5. Excel & PDF exports succeed with valid binary signatures & record audit logs
    let xlsx = app.get("/admin/accepted/export.xlsx").acting_as(&super_admin).await;
    xlsx.assert_ok();
    assert!(
        xlsx.bytes().starts_with(b"PK\x03\x04"),
        "expected valid XLSX zip header"
    );

    let pdf = app.get("/admin/accepted/export.pdf").acting_as(&super_admin).await;
    pdf.assert_ok();
    assert!(pdf.bytes().starts_with(b"%PDF-"), "expected valid PDF header");

    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("accepted.export_xlsx"))
            .exists()
            .await?
    );
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("accepted.export_pdf"))
            .exists()
            .await?
    );

    Ok(())
}
