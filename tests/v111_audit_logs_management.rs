use app::actions::rbac;
use app::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, AuditLog, Major, Permission, Registration, RegistrationMajorChoice,
    User,
};
use app::seeders;
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::time::{ToSpan, civil};

#[laravel::test]
async fn audit_logs_support_server_pagination_custom_per_page_clamping_and_filters(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let super_admin = User::factory().super_admin().create().await?;
    let actor_b = User::factory().admin().create().await?;

    let now = laravel::now();
    for i in 0..18 {
        let ts = now
            .checked_sub(i64::from(i).hours())
            .expect("valid timestamp")
            .timestamp();
        create!(AuditLog {
            actor_user_id: Some(if i % 2 == 0 { super_admin.id } else { actor_b.id }),
            action: if i % 3 == 0 {
                format!("settings.update_{i}")
            } else {
                format!("majors.view_{i}")
            },
            entity_type: if i % 3 == 0 {
                "SchoolSetting".to_owned()
            } else {
                "Major".to_owned()
            },
            entity_id: Some(i.to_string()),
            description: Some(format!("Aktivitas pengujian nomor {i} uniktoken")),
            before_json: None,
            after_json: None,
            ip_address: Some("127.0.0.1".to_owned()),
            created_at: ts,
        })
        .await?;
    }

    // Custom per_page = 7 on page 1
    app.get("/admin/audit-logs?per_page=7")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/AuditLogs/Index")
        .equals("logs.per_page", 7)
        .equals("logs.total", 18)
        .equals("logs.current_page", 1)
        .equals("logs.last_page", 3)
        .has_count("logs.data", 7);

    // Page 3 gets remaining 4 rows
    app.get("/admin/audit-logs?per_page=7&page=3")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/AuditLogs/Index")
        .equals("logs.current_page", 3)
        .has_count("logs.data", 4);

    // Out-of-range page clamps cleanly back to last_page (3)
    app.get("/admin/audit-logs?per_page=7&page=99")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/AuditLogs/Index")
        .equals("logs.current_page", 3)
        .has_count("logs.data", 4);

    // Extreme per_page clamps to [1, 500]
    app.get("/admin/audit-logs?per_page=9999")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("logs.per_page", 500)
        .has_count("logs.data", 18);

    app.get("/admin/audit-logs?per_page=0")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("logs.per_page", 1)
        .has_count("logs.data", 1);

    // Combined entity + case-insensitive actor/search filter
    app.get(format!(
        "/admin/audit-logs?entity=SchoolSetting&search={}&per_page=10",
        "UNIKTOKEN"
    ))
    .acting_as(&super_admin)
    .await
    .assert_ok()
    .assert_inertia()
    .equals("logs.total", 6)
    .has_count("logs.data", 6);

    app.get(format!("/admin/audit-logs?search={}", actor_b.email))
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("logs.total", 9);

    Ok(())
}

#[laravel::test]
async fn audit_delete_permission_is_super_admin_only_by_default_and_logs_meta_audit(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let super_admin = User::factory().super_admin().create().await?;
    let admin_spmb = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(admin_spmb.id, "admin_spmb", None).await?;

    assert!(
        Permission::query()
            .filter(Permission::key.eq("audit.delete"))
            .exists()
            .await?
    );
    assert!(rbac::user_has_permission(&super_admin, "audit.delete").await?);
    assert!(!rbac::user_has_permission(&admin_spmb, "audit.delete").await?);

    let now = laravel::now();
    let old_ts = now.checked_sub(45.days()).expect("valid ts").timestamp();
    let recent_ts = now.timestamp();

    let log_old = create!(AuditLog {
        actor_user_id: Some(super_admin.id),
        action: "test.old".to_owned(),
        entity_type: "Major".to_owned(),
        entity_id: Some("1".to_owned()),
        description: Some("Catatan lama".to_owned()),
        before_json: None,
        after_json: None,
        ip_address: Some("127.0.0.1".to_owned()),
        created_at: old_ts,
    })
    .await?;

    let log_a = create!(AuditLog {
        actor_user_id: Some(super_admin.id),
        action: "test.a".to_owned(),
        entity_type: "Role".to_owned(),
        entity_id: Some("2".to_owned()),
        description: Some("Catatan A".to_owned()),
        before_json: None,
        after_json: None,
        ip_address: Some("127.0.0.1".to_owned()),
        created_at: recent_ts,
    })
    .await?;

    let log_b = create!(AuditLog {
        actor_user_id: Some(super_admin.id),
        action: "test.b".to_owned(),
        entity_type: "Role".to_owned(),
        entity_id: Some("3".to_owned()),
        description: Some("Catatan B".to_owned()),
        before_json: None,
        after_json: None,
        ip_address: Some("127.0.0.1".to_owned()),
        created_at: recent_ts,
    })
    .await?;

    // admin_spmb can view, CANNOT delete/bulk-delete/purge
    app.get("/admin/audit-logs").acting_as(&admin_spmb).await.assert_ok();

    app.delete(format!("/admin/audit-logs/{}", log_a.id))
        .acting_as(&admin_spmb)
        .await
        .assert_forbidden();

    app.post("/admin/audit-logs/bulk-delete")
        .acting_as(&admin_spmb)
        .json(json!({ "ids": [log_a.id, log_b.id] }))
        .await
        .assert_forbidden();

    app.post("/admin/audit-logs/purge")
        .acting_as(&admin_spmb)
        .json(json!({ "mode": "older_than_days", "days": 30 }))
        .await
        .assert_forbidden();

    // super_admin deletes 1 record -> leaves 1 meta-audit row
    app.delete(format!("/admin/audit-logs/{}", log_a.id))
        .acting_as(&super_admin)
        .await
        .assert_redirect();

    assert!(AuditLog::find(log_a.id).await?.is_none());
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("audit_logs.delete"))
            .exists()
            .await?
    );

    // Bulk delete validation: reject empty & >500 IDs
    app.post("/admin/audit-logs/bulk-delete")
        .acting_as(&super_admin)
        .json(json!({ "ids": [] }))
        .await
        .assert_invalid(&["ids"]);

    let too_many: Vec<u64> = (1..=501).collect();
    app.post("/admin/audit-logs/bulk-delete")
        .acting_as(&super_admin)
        .json(json!({ "ids": too_many }))
        .await
        .assert_invalid(&["ids"]);

    // Bulk delete valid
    app.post("/admin/audit-logs/bulk-delete")
        .acting_as(&super_admin)
        .json(json!({ "ids": [log_b.id] }))
        .await
        .assert_redirect();

    assert!(AuditLog::find(log_b.id).await?.is_none());
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("audit_logs.bulk_delete"))
            .exists()
            .await?
    );

    // Purge older than 30 days removes log_old, keeps recent meta-audits
    app.post("/admin/audit-logs/purge")
        .acting_as(&super_admin)
        .json(json!({ "mode": "older_than_days", "days": 30 }))
        .await
        .assert_redirect_to("/admin/audit-logs");

    assert!(AuditLog::find(log_old.id).await?.is_none());

    // Purge filtered with empty criteria is rejected
    app.post("/admin/audit-logs/purge")
        .acting_as(&super_admin)
        .json(json!({ "mode": "filtered" }))
        .await
        .assert_invalid(&["mode"]);

    // Purge all requires exact HAPUS confirmation
    app.post("/admin/audit-logs/purge")
        .acting_as(&super_admin)
        .json(json!({ "mode": "all", "confirm_text": "hapus" }))
        .await
        .assert_invalid(&["confirm_text"]);

    app.post("/admin/audit-logs/purge")
        .acting_as(&super_admin)
        .json(json!({ "mode": "all", "confirm_text": "HAPUS" }))
        .await
        .assert_redirect_to("/admin/audit-logs");

    // Option A: exactly 1 summary meta-audit record remains after full purge
    let remaining = AuditLog::query().get().await?;
    assert_eq!(remaining.len(), 1);
    assert_eq!(remaining[0].action, "audit_logs.purge");

    Ok(())
}

#[laravel::test]
async fn registrations_pagination_respects_sql_major_scope(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let super_admin = User::factory().super_admin().create().await?;

    let year = create!(AcademicYear {
        name: "2026/2027".to_owned(),
        is_active: true,
    })
    .await?;
    let wave = create!(AdmissionWave {
        academic_year_id: year.id,
        code: "G1".to_owned(),
        name: "Gelombang 1".to_owned(),
        registration_start_date: civil::date(2026, 1, 1),
        registration_end_date: civil::date(2026, 12, 31),
        is_paid_registration: false,
        is_paid_reregistration: false,
        status: "open".to_owned(),
    })
    .await?;
    let track = create!(AdmissionTrack {
        academic_year_id: year.id,
        code: "REG".to_owned(),
        name: "Reguler".to_owned(),
        is_active: true,
        sort_order: 1,
    })
    .await?;
    let major_a = create!(Major {
        code: "RPL".to_owned(),
        name: "Rekayasa Perangkat Lunak".to_owned(),
        total_quota: 36,
        is_active: true,
        sort_order: 1,
    })
    .await?;
    let major_b = create!(Major {
        code: "TKJ".to_owned(),
        name: "Teknik Komputer Jaringan".to_owned(),
        total_quota: 36,
        is_active: true,
        sort_order: 2,
    })
    .await?;

    let scoped_admin = User::factory().admin().create().await?;
    rbac::assign_role_by_slug(scoped_admin.id, "operator_jurusan", Some(major_a.id as i64)).await?;

    let now = laravel::now();
    for i in 0..5_i64 {
        let applicant = User::factory().create().await?;
        let submitted_at = now.checked_add(i.seconds()).expect("valid timestamp").timestamp();
        let reg = create!(Registration {
            user_id: applicant.id,
            wave_id: wave.id,
            track_id: track.id,
            qr_token: format!("qr-v111-{i}"),
            registration_number: Some(format!("SPMB-2026-{i:04}")),
            full_name: format!("Calon Murid {i}"),
            status: "submitted".to_owned(),
            input_source: "self".to_owned(),
            submitted_at: Some(submitted_at),
        })
        .await?;
        let major_id = if i < 3 { major_a.id } else { major_b.id };
        create!(RegistrationMajorChoice {
            registration_id: reg.id,
            major_id,
            priority: 1,
        })
        .await?;
    }

    // Super admin sees all 5 with custom per_page=2
    app.get("/admin/registrations?per_page=2&page=1")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Registrations/Index")
        .equals("registrations.total", 5)
        .equals("registrations.per_page", 2)
        .has_count("registrations.data", 2);

    // Scoped operator sees ONLY 3 (never leaks major_b count!)
    app.get("/admin/registrations?per_page=2&page=1")
        .acting_as(&scoped_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Registrations/Index")
        .equals("registrations.total", 3)
        .equals("registrations.last_page", 2)
        .has_count("registrations.data", 2);

    Ok(())
}
