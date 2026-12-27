use app::actions::rbac;
use app::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Invoice, Major, NewApplicantWaConfig, Payment, Permission,
    Registration, RegistrationMajorChoice, Role, SchoolSetting, User,
};
use app::seeders;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn public_portal_and_applicant_props_never_leak_internal_school_settings(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let mut settings = SchoolSetting::current().await?;
    let mut form_cfg = settings.effective_form_config();
    form_cfg.unlimited_wa_phones = vec!["081555444333".to_owned()];

    let wa_cfg = NewApplicantWaConfig {
        enabled: true,
        notify_on_register: true,
        notify_on_submit: true,
        notify_on_manual_create: false,
        recipient_phones: vec!["081999888777".to_owned()],
        send_to_group: true,
        group_ids: vec!["120363999888777666@g.us".to_owned()],
    };

    update!(settings {
        openwa_enabled: true,
        openwa_base_url: Some("http://192.168.99.55:8002".to_owned()),
        openwa_session_name: Some("secret-session-01".to_owned()),
        admin_wa_otp_enabled: true,
        admin_wa_password_reset_enabled: true,
        form_config_json: Some(form_cfg),
        new_applicant_wa_config_json: Some(wa_cfg),
    })
    .await?;

    let applicant = User::factory().create().await?;
    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let reg = create!(Registration {
        user_id: applicant.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("SPMB-2026-9901".to_owned()),
        qr_token: "aabbccddeeff00112233445566778899".to_owned(),
        full_name: "Calon Murid Uji".to_owned(),
        nisn: Some("0099112233".to_owned()),
        phone_wa: Some("081234560099".to_owned()),
        status: "submitted".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;

    let verifikator = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    let forbidden_secret_values = [
        "192.168.99.55",
        "secret-session-01",
        "081999888777",
        "120363999888777666@g.us",
        "081555444333",
    ];

    let responses = [
        ("/", app.get("/").await),
        ("/cek-status", app.get("/cek-status?q=SPMB-2026-9901").await),
        ("/verifikasi", app.get(format!("/verifikasi/{}", reg.qr_token)).await),
        ("/portal", app.get("/portal").acting_as(&applicant).await),
        ("/admin", app.get("/admin").acting_as(&verifikator).await),
    ];

    for (label, res) in responses {
        res.assert_ok();
        let body = res.text();
        for needle in forbidden_secret_values {
            assert!(
                !body.contains(needle),
                "route {label} leaked sensitive internal setting value `{needle}` into page HTML"
            );
        }
        res.assert_inertia()
            .missing("schoolDetail.openwa_base_url")
            .missing("schoolDetail.openwa_session_name")
            .missing("schoolDetail.openwa_api_key_encrypted")
            .missing("schoolDetail.new_applicant_wa_config_json")
            .missing("schoolDetail.form_config_json")
            .missing("schoolDetail.admin_wa_otp_enabled")
            .missing("schoolDetail.admin_wa_password_reset_enabled");
    }

    Ok(())
}

#[laravel::test]
async fn non_super_admin_cannot_escalate_via_roles_or_admins_endpoints(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;

    let delegated_role = create!(Role {
        slug: "delegated_manager".to_owned(),
        name: "Delegated Manager".to_owned(),
        description: Some("Has admins.manage and rbac.manage only".to_owned()),
        is_system: false,
    })
    .await?;

    let allowed_perm_ids: Vec<u64> = Permission::query()
        .filter(
            Permission::key.eq("dashboard.view")
                | Permission::key.eq("admins.manage")
                | Permission::key.eq("rbac.manage"),
        )
        .get()
        .await?
        .into_iter()
        .map(|p| p.id)
        .collect();
    rbac::sync_role_permissions(delegated_role.id, &allowed_perm_ids).await?;

    let actor = User::factory().admin().create().await?;
    rbac::sync_user_roles(actor.id, &[delegated_role.id], None).await?;

    let super_admin_role = Role::query()
        .filter(Role::slug.eq("super_admin"))
        .first_or_fail()
        .await?;
    let backup_perm = Permission::query()
        .filter(Permission::key.eq("backups.manage"))
        .first_or_fail()
        .await?;

    // 1. Cannot create an admin with super_admin role_id
    app.post("/admin/admins")
        .acting_as(&actor)
        .json(json!({
            "name": "Escalated Admin",
            "email": "escalated@spmb.local",
            "is_super_admin": false,
            "is_active": true,
            "role_ids": [super_admin_role.id]
        }))
        .await
        .assert_invalid(&["role_ids"]);

    // 2. Cannot target an applicant account through /admin/admins/{user}
    let applicant = User::factory().create().await?;
    app.put(format!("/admin/admins/{}", applicant.id))
        .acting_as(&actor)
        .json(json!({
            "name": "Hijacked Applicant",
            "email": applicant.email,
            "is_super_admin": false,
            "is_active": true,
            "role_ids": [delegated_role.id]
        }))
        .await
        .assert_not_found();

    app.delete(format!("/admin/admins/{}", applicant.id))
        .acting_as(&actor)
        .await
        .assert_not_found();

    // 3. Cannot edit super_admin role definition
    app.put(format!("/admin/roles/{}", super_admin_role.id))
        .acting_as(&actor)
        .json(json!({
            "name": "Hacked Super Admin",
            "description": "Tampered",
            "permission_ids": allowed_perm_ids
        }))
        .await
        .assert_forbidden();

    // 4. Cannot create a role granting permissions above actor's own authority
    app.post("/admin/roles")
        .acting_as(&actor)
        .json(json!({
            "slug": "escalated_role",
            "name": "Escalated Role",
            "permission_ids": [backup_perm.id]
        }))
        .await
        .assert_invalid(&["permission_ids"]);

    Ok(())
}

#[laravel::test]
async fn dashboard_sql_aggregation_supports_active_year_all_years_wave_and_major_scope(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let super_admin = User::factory().super_admin().create().await?;
    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first_or_fail()
        .await?;
    let wave1 = AdmissionWave::query()
        .filter(AdmissionWave::academic_year_id.eq(active_year.id))
        .order_by(AdmissionWave::id.asc())
        .first_or_fail()
        .await?;

    // Add Wave 2 in the SAME active academic year
    let wave2 = create!(AdmissionWave {
        academic_year_id: active_year.id,
        code: "GEL-2-TEST".to_owned(),
        name: "Gelombang 2 Uji".to_owned(),
        registration_start_date: wave1.registration_start_date,
        registration_end_date: wave1.registration_end_date,
        is_paid_registration: false,
        registration_fee: Decimal::from(0),
        is_paid_reregistration: false,
        reregistration_fee: Decimal::from(0),
        status: "open".to_owned(),
    })
    .await?;

    // Add Archived Year + Wave 3
    let old_year = create!(AcademicYear {
        name: "2024/2025".to_owned(),
        is_active: false,
    })
    .await?;
    let old_wave = create!(AdmissionWave {
        academic_year_id: old_year.id,
        code: "GEL-OLD".to_owned(),
        name: "Gelombang Tahun Lama".to_owned(),
        registration_start_date: wave1.registration_start_date,
        registration_end_date: wave1.registration_end_date,
        is_paid_registration: false,
        registration_fee: Decimal::from(0),
        is_paid_reregistration: false,
        reregistration_fee: Decimal::from(0),
        status: "closed".to_owned(),
    })
    .await?;

    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::id.asc())
        .get()
        .await?;
    assert!(majors.len() >= 2);
    let m1 = &majors[0];
    let m2 = &majors[1];

    // Create 3 submitted/verified registrations across Wave 1 (M1), Wave 2 (M2), and Old Wave (M1)
    for (idx, (w_id, m_id, st)) in [
        (wave1.id, m1.id, "submitted"),
        (wave2.id, m2.id, "verified"),
        (old_wave.id, m1.id, "verified"),
    ]
    .into_iter()
    .enumerate()
    {
        let u = User::factory().create().await?;
        let r = create!(Registration {
            user_id: u.id,
            wave_id: w_id,
            track_id: track.id,
            registration_number: Some(format!("REG-DASH-00{idx}")),
            qr_token: format!("dashqr0000000000000000000000000{idx}"),
            full_name: format!("Siswa Dashboard {idx}"),
            status: st.to_owned(),
            submitted_at: Some(laravel::now()),
        })
        .await?;
        create!(RegistrationMajorChoice {
            registration_id: r.id,
            major_id: m_id,
            priority: 1_i16,
        })
        .await?;
    }

    // 1. Default `/admin` shows ALL waves in Active Year (Wave 1 + Wave 2 = 2, excluding Old Year)
    app.get("/admin")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("activeScope", "active_year")
        .equals("stats.total_applicants", 2)
        .equals("stats.pending_verifications", 1)
        .equals("stats.verified_applicants", 1);

    // 2. `/admin?scope=all` shows ALL years (Wave 1 + Wave 2 + Old Wave = 3)
    app.get("/admin?scope=all")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("activeScope", "all")
        .equals("stats.total_applicants", 3)
        .equals("stats.verified_applicants", 2);

    // 3. `/admin?wave_id=<wave2>` filters specifically to Wave 2 (= 1)
    app.get(format!("/admin?wave_id={}", wave2.id))
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("activeScope", "wave")
        .equals("stats.total_applicants", 1)
        .equals("stats.verified_applicants", 1);

    // 4. Scoped operator_jurusan for M1 on `?scope=all` sees only M1 registrations (Wave 1 + Old Wave = 2)
    let op_m1 = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(op_m1.id, "operator_jurusan", Some(m1.id as i64)).await?;
    app.get("/admin?scope=all")
        .acting_as(&op_m1)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("stats.total_applicants", 2)
        .equals("stats.total_majors", 1);

    Ok(())
}

#[laravel::test]
async fn reports_and_payments_enforce_sql_major_scoping(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let wave = AdmissionWave::query().first_or_fail().await?;
    let track = AdmissionTrack::query().first_or_fail().await?;
    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::id.asc())
        .get()
        .await?;
    let m1 = &majors[0];
    let m2 = &majors[1];

    // Create scoped role with reports + payments permissions bound only to M1
    let scoped_role = create!(Role {
        slug: "scoped_report_pay".to_owned(),
        name: "Scoped Report & Payment".to_owned(),
        is_system: false,
    })
    .await?;
    let perm_ids: Vec<u64> = Permission::query()
        .filter(
            Permission::key.eq("registrations.export")
                | Permission::key.eq("payments.view")
                | Permission::key.eq("payments.verify"),
        )
        .get()
        .await?
        .into_iter()
        .map(|p| p.id)
        .collect();
    rbac::sync_role_permissions(scoped_role.id, &perm_ids).await?;

    let scoped_admin = User::factory().admin().create().await?;
    rbac::sync_user_roles(scoped_admin.id, &[scoped_role.id], Some(m1.id as i64)).await?;

    let u1 = User::factory().create().await?;
    let r1 = create!(Registration {
        user_id: u1.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-SCP-1".to_owned()),
        qr_token: "scpqr111111111111111111111111111".to_owned(),
        full_name: "Siswa Jurusan Satu".to_owned(),
        status: "pending_payment".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r1.id,
        major_id: m1.id,
        priority: 1_i16,
    })
    .await?;

    let u2 = User::factory().create().await?;
    let r2 = create!(Registration {
        user_id: u2.id,
        wave_id: wave.id,
        track_id: track.id,
        registration_number: Some("REG-SCP-2".to_owned()),
        qr_token: "scpqr222222222222222222222222222".to_owned(),
        full_name: "Siswa Jurusan Dua".to_owned(),
        status: "pending_payment".to_owned(),
        submitted_at: Some(laravel::now()),
    })
    .await?;
    create!(RegistrationMajorChoice {
        registration_id: r2.id,
        major_id: m2.id,
        priority: 1_i16,
    })
    .await?;

    let inv1 = create!(Invoice {
        registration_id: r1.id,
        invoice_number: "INV-SCP-001".to_owned(),
        purpose: "registration".to_owned(),
        amount: Decimal::from(50000),
        status: "pending_verification".to_owned(),
    })
    .await?;
    let _pay1 = create!(Payment {
        invoice_id: inv1.id,
        provider: "manual_transfer".to_owned(),
        amount_paid: Decimal::from(50000),
        proof_file_path: Some("payments/proof1.png".to_owned()),
    })
    .await?;

    let inv2 = create!(Invoice {
        registration_id: r2.id,
        invoice_number: "INV-SCP-002".to_owned(),
        purpose: "registration".to_owned(),
        amount: Decimal::from(50000),
        status: "pending_verification".to_owned(),
    })
    .await?;
    let pay2 = create!(Payment {
        invoice_id: inv2.id,
        provider: "manual_transfer".to_owned(),
        amount_paid: Decimal::from(50000),
        proof_file_path: Some("payments/proof2.png".to_owned()),
    })
    .await?;

    // 1. `/admin/reports` only aggregates M1 (1 applicant, 1 major)
    app.get("/admin/reports")
        .acting_as(&scoped_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Reports/Index")
        .equals("summary.total_applicants", 1)
        .has_count("majors", 1);

    // 2. `/admin/payments` only lists M1 invoice (INV-SCP-001), never INV-SCP-002
    let pay_res = app.get("/admin/payments").acting_as(&scoped_admin).await;
    pay_res.assert_ok();
    let pay_body = pay_res.text();
    assert!(pay_body.contains("INV-SCP-001"));
    assert!(!pay_body.contains("INV-SCP-002"));

    // 3. Downloading or verifying M2 payment proof is blocked with 404
    app.get(format!("/admin/payments/{}/proof", pay2.id))
        .acting_as(&scoped_admin)
        .await
        .assert_not_found();

    app.put(format!("/admin/payments/{}/verify", pay2.id))
        .acting_as(&scoped_admin)
        .json(json!({ "action": "approve" }))
        .await
        .assert_not_found();

    Ok(())
}
