use app::actions::rbac;
use app::models::{
    AdmissionTrack, AdmissionWave, AuditLog, FormField, Major, Registration, RegistrationMajorChoice, Reregistration,
    SchoolSetting, TrackDocumentRequirement, User,
};
use app::seeders;
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn default_flexible_workflow_lets_verifikator_accept_draft_bulk_and_revert_without_selection_overhead(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;
    let bendahara = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(bendahara.id, "bendahara", None).await?;

    // 1. Default admission config is simple & flexible (selection OFF, strict quota OFF, draft accept ON)
    app.get("/admin/registrations")
        .acting_as(&verifikator)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("school.admission_config.flow_mode", "direct_accept")
        .equals("school.admission_config.selection_module_enabled", false)
        .equals("school.admission_config.strict_quota_enforcement", false)
        .equals("school.admission_config.allow_accept_from_draft", true);

    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let mut major = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::id.asc())
        .first_or_fail()
        .await?;
    // Even with quota=1, default strict_quota_enforcement=false should NOT block panitia
    update!(major { total_quota: 1 }).await?;

    // 2. Verifikator can directly accept a Draft applicant without passing accepted_major_id; reg_number is auto-issued
    let u_draft = User::factory().create().await?;
    let reg_draft = create!(Registration {
        user_id: u_draft.id,
        wave_id: wave.id,
        track_id: track.id,
        qr_token: "flexqrdraft000000000000000000001".to_owned(),
        full_name: "Ahmad Draft Desa".to_owned(),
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
        .acting_as(&verifikator)
        .json(json!({}))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", reg_draft.id));

    let draft_after = Registration::find_or_fail(reg_draft.id).await?;
    assert_eq!(draft_after.status, "accepted");
    assert!(
        draft_after.registration_number.is_some(),
        "accepting a draft should auto-generate registration_number"
    );

    // 3. Bulk accept accepts 2 more applicants even over quota=1 because strict_quota_enforcement=false
    let u2 = User::factory().create().await?;
    let r2 = create!(Registration {
        user_id: u2.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-FLEX-002".to_owned()),
        qr_token: "flexqr00000000000000000000000002".to_owned(),
        full_name: "Budi Bulk Satu".to_owned(),
        status: "submitted".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r2.id,
        major_id: major.id,
        priority: 1_i16,
    })
    .await?;

    let u3 = User::factory().create().await?;
    let r3 = create!(Registration {
        user_id: u3.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-FLEX-003".to_owned()),
        qr_token: "flexqr00000000000000000000000003".to_owned(),
        full_name: "Candra Bulk Dua".to_owned(),
        status: "submitted".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r3.id,
        major_id: major.id,
        priority: 1_i16,
    })
    .await?;

    // Bendahara cannot call bulk-accept (403)
    app.post("/admin/registrations/bulk-accept")
        .acting_as(&bendahara)
        .json(json!({ "registration_ids": [r2.id, r3.id] }))
        .await
        .assert_forbidden();

    app.post("/admin/registrations/bulk-accept")
        .acting_as(&verifikator)
        .json(json!({
            "registration_ids": [r2.id, r3.id],
            "admin_note": "Diterima massal gelombang 1"
        }))
        .await
        .assert_redirect_to("/admin/registrations");

    assert_eq!(Registration::find_or_fail(r2.id).await?.status, "accepted");
    assert_eq!(Registration::find_or_fail(r3.id).await?.status, "accepted");
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("registration.accept_bulk"))
            .exists()
            .await?
    );

    // 4. Verifikator can freely revert an accepted registration back to submitted (cleans up reregistration)
    app.put(format!("/admin/registrations/{}/status", r3.id))
        .acting_as(&verifikator)
        .json(json!({
            "status": "submitted",
            "revision_note": "Koreksi status kembali ke antrean"
        }))
        .await
        .assert_redirect_to(format!("/admin/registrations/{}", r3.id));

    assert_eq!(Registration::find_or_fail(r3.id).await?.status, "submitted");
    assert!(
        Reregistration::query()
            .filter(Reregistration::registration_id.eq(r3.id))
            .first()
            .await?
            .is_none()
    );

    Ok(())
}

#[laravel::test]
async fn auto_accept_mode_without_majors_and_optional_nisn_works_end_to_end_plus_manual_accept(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let super_admin = User::factory().super_admin().create().await?;

    // 1. Configure school as SMP with Auto-Accept, no majors, no reregistration module
    let current = SchoolSetting::current().await?;
    app.put("/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "app_name": current.app_name,
            "school_name": "SMP Nusantara Terbuka",
            "school_level": "SMP",
            "default_theme_mode": "light",
            "enforce_global_theme": false,
            "payment_module_enabled": false,
            "openwa_enabled": false,
            "openwa_endpoint_send_text": "/sendText",
            "admission_flow_mode": "auto_accept",
            "selection_module_enabled": false,
            "reregistration_module_enabled": false,
            "strict_quota_enforcement": false,
            "major_selection_enabled": false,
            "allow_accept_from_draft": true
        }))
        .await
        .assert_redirect_to("/admin/settings");

    let saved = SchoolSetting::current().await?;
    assert_eq!(saved.school_level, "SMP");
    let cfg = saved.effective_admission_config();
    assert_eq!(cfg.flow_mode, "auto_accept");
    assert!(!cfg.major_selection_enabled);
    assert!(!cfg.reregistration_module_enabled);

    // 2. Make NISN optional in FormField settings
    let form_fields = FormField::ensure_defaults().await?;
    let mut nisn_field = form_fields
        .into_iter()
        .find(|f| f.field_key == "nisn")
        .expect("nisn field must exist");
    assert!(!nisn_field.is_locked, "nisn field should be unlocked");
    update!(nisn_field { is_required: false }).await?;

    // Make sure a track has no mandatory docs so applicant can submit smoothly
    let wave = AdmissionWave::query()
        .filter(AdmissionWave::status.eq("open"))
        .first_or_fail()
        .await?;
    let track = AdmissionTrack::query()
        .filter(AdmissionTrack::academic_year_id.eq(wave.academic_year_id))
        .first_or_fail()
        .await?;
    for mut req in TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id))
        .get()
        .await?
    {
        update!(req { is_required: false }).await?;
    }

    // 3. Applicant registers with NO majors and NO NISN, submits -> immediately Auto-Accepted!
    let applicant = User::factory().create().await?;
    app.post("/portal/registrations")
        .acting_as(&applicant)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": []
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
            "full_name": "Dewi Tanpa Jurusan",
            "nisn": "",
            "gender": "P",
            "birth_place": "Kota Nusantara",
            "phone_wa": "081234560099",
            "address_full": "Jl. Melati No. 10",
            "previous_school_name": "SDN 1 Nusantara"
        }))
        .await
        .assert_redirect_to("/portal");

    app.post(format!("/portal/registrations/{}/submit", reg.id))
        .acting_as(&applicant)
        .await
        .assert_redirect_to("/portal");

    let reg_after = Registration::find_or_fail(reg.id).await?;
    assert_eq!(reg_after.status, "accepted");
    assert!(reg_after.nisn.is_none());

    let rereg = Reregistration::query()
        .filter(Reregistration::registration_id.eq(reg.id))
        .first_or_fail()
        .await?;
    assert!(rereg.accepted_major_id.is_none());

    // SKL PDF renders cleanly even with accepted_major_id = None, no score, and reregistration OFF
    let skl = app
        .get(format!("/portal/registrations/{}/skl.pdf", reg.id))
        .acting_as(&applicant)
        .await;
    skl.assert_ok();
    assert!(skl.bytes().starts_with(b"%PDF-"));

    // 4. Manual registration with initial_status="accepted", empty majors, and empty NISN also works directly
    app.post("/admin/registrations")
        .acting_as(&super_admin)
        .json(json!({
            "wave_id": wave.id,
            "track_id": track.id,
            "major_ids": [],
            "full_name": "Eko Manual Diterima",
            "nisn": "",
            "gender": "L",
            "birth_place": "Kota Nusantara",
            "phone_wa": "081234560088",
            "address_full": "Jl. Kenanga No. 5",
            "previous_school_name": "SDN 2 Nusantara",
            "initial_status": "accepted",
            "send_whatsapp": false
        }))
        .await
        .assert_redirect();

    let manual_reg = Registration::query()
        .filter(Registration::full_name.eq("Eko Manual Diterima"))
        .first_or_fail()
        .await?;
    assert_eq!(manual_reg.status, "accepted");
    assert!(manual_reg.nisn.is_none());

    // Both appear cleanly in /admin/accepted
    app.get("/admin/accepted")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("stats.total_accepted", 2)
        .equals("students.total", 2);

    Ok(())
}
