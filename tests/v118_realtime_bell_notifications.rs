use app::actions::in_app_notifications::{
    self, AUDIENCE_ADMIN, AUDIENCE_APPLICANT, AdminNotificationInput, ApplicantNotificationDraft,
};
use app::actions::rbac;
use app::models::{AppNotification, Major, Permission, Role, User, UserPreference};
use app::seeders;
use laravel::db::{self, col, values};
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use laravel::time::{Dates, ToSpan};

#[laravel::test]
async fn admin_fanout_respects_rbac_and_major_scope(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::id.asc())
        .limit(2)
        .get()
        .await?;
    assert!(majors.len() >= 2, "Need at least 2 seeded majors");
    let major_a = majors[0].id;
    let major_b = majors[1].id;

    let super_admin = User::factory().super_admin().create().await?;
    let mut op_a = User::factory().create().await?;
    update!(op_a {
        user_type: "admin".to_owned(),
        is_active: true,
        is_super_admin: false,
    })
    .await?;
    let mut op_b = User::factory().create().await?;
    update!(op_b {
        user_type: "admin".to_owned(),
        is_active: true,
        is_super_admin: false,
    })
    .await?;
    let mut no_perm_admin = User::factory().create().await?;
    update!(no_perm_admin {
        user_type: "admin".to_owned(),
        is_active: true,
        is_super_admin: false,
    })
    .await?;

    let verifier_role = Role::query()
        .filter(Role::slug.eq("operator_jurusan"))
        .first()
        .await?
        .expect("seeded operator_jurusan role");
    let no_perm_role = create!(Role {
        slug: "audit_only_test".to_owned(),
        name: "Pemantau Audit".to_owned(),
        is_system: false,
    })
    .await?;
    let audit_perm = Permission::query()
        .filter(Permission::key.eq("audit.view"))
        .first()
        .await?
        .expect("seeded audit.view perm");
    rbac::sync_role_permissions(no_perm_role.id, &[audit_perm.id]).await?;

    rbac::sync_user_roles(op_a.id, &[verifier_role.id], Some(major_a as i64)).await?;
    rbac::sync_user_roles(op_b.id, &[verifier_role.id], Some(major_b as i64)).await?;
    rbac::sync_user_roles(no_perm_admin.id, &[no_perm_role.id], None).await?;

    let inserted = in_app_notifications::notify_admins(AdminNotificationInput {
        permission_key: Some("registrations.view"),
        major_ids: &[major_a],
        exclude_user_id: None,
        category: "applicant_submitted",
        severity: "info",
        title: "Pendaftar Jurusan A".to_owned(),
        body: "Berkas masuk untuk jurusan pertama.".to_owned(),
        action_url: Some("/admin/registrations/1".to_owned()),
        entity_type: Some("Registration"),
        entity_id: Some(1),
    })
    .await?;

    assert_eq!(inserted, 2, "Only super_admin + operator A should receive");
    assert_eq!(
        in_app_notifications::unread_count(super_admin.id, AUDIENCE_ADMIN).await?,
        1
    );
    assert_eq!(in_app_notifications::unread_count(op_a.id, AUDIENCE_ADMIN).await?, 1);
    assert_eq!(in_app_notifications::unread_count(op_b.id, AUDIENCE_ADMIN).await?, 0);
    assert_eq!(
        in_app_notifications::unread_count(no_perm_admin.id, AUDIENCE_ADMIN).await?,
        0
    );

    // Exclude actor on manual entry
    let inserted_excl = in_app_notifications::notify_admins(AdminNotificationInput {
        permission_key: Some("registrations.view"),
        major_ids: &[major_a],
        exclude_user_id: Some(super_admin.id),
        category: "applicant_manual_created",
        severity: "info",
        title: "Input Manual Jurusan A".to_owned(),
        body: "Dibuat oleh super admin.".to_owned(),
        action_url: Some("/admin/registrations/2".to_owned()),
        entity_type: Some("Registration"),
        entity_id: Some(2),
    })
    .await?;
    assert_eq!(inserted_excl, 1);
    assert_eq!(
        in_app_notifications::unread_count(super_admin.id, AUDIENCE_ADMIN).await?,
        1
    );
    assert_eq!(in_app_notifications::unread_count(op_a.id, AUDIENCE_ADMIN).await?, 2);

    Ok(())
}

#[laravel::test]
async fn notification_endpoints_isolate_zones_prevent_idor_and_skip_last_view(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin_a = User::factory().super_admin().create().await?;
    let admin_b = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;

    in_app_notifications::notify_admins(AdminNotificationInput {
        permission_key: None,
        major_ids: &[],
        exclude_user_id: Some(admin_b.id),
        category: "applicant_registered",
        severity: "info",
        title: "Notif Khusus Admin A".to_owned(),
        body: "Detail internal panitia.".to_owned(),
        action_url: Some("/admin/registrations".to_owned()),
        entity_type: Some("Registration"),
        entity_id: Some(99),
    })
    .await?;

    let notif_a = AppNotification::query()
        .filter(AppNotification::user_id.eq(admin_a.id) & AppNotification::audience.eq(AUDIENCE_ADMIN))
        .first_or_fail()
        .await?;

    // 1. Open redirect & cross-zone action_url sanitization
    assert_eq!(
        in_app_notifications::sanitize_action_url(Some("https://evil.test"), AUDIENCE_ADMIN),
        None
    );
    assert_eq!(
        in_app_notifications::sanitize_action_url(Some("//evil.test/admin"), AUDIENCE_ADMIN),
        None
    );
    assert_eq!(
        in_app_notifications::sanitize_action_url(Some("/portal"), AUDIENCE_ADMIN),
        None
    );
    assert_eq!(
        in_app_notifications::sanitize_action_url(Some("/admin/registrations"), AUDIENCE_APPLICANT),
        None
    );
    assert_eq!(
        in_app_notifications::sanitize_action_url(Some("/portal"), AUDIENCE_APPLICANT),
        Some("/portal".to_owned())
    );

    // 2. Applicant blocked from admin notifications (redirected to /panitia/auth or forbidden)
    let cross_resp = app.get("/admin/notifications/feed").acting_as(&applicant).await;
    assert!(
        cross_resp.status() == 302 || cross_resp.status() == 403,
        "Expected applicant to be blocked from admin notifications, got {}",
        cross_resp.status()
    );

    // 3. Anti-IDOR: admin_b cannot mark read or delete admin_a's notification
    app.post(format!("/admin/notifications/{}/read", notif_a.id))
        .acting_as(&admin_b)
        .await
        .assert_not_found();
    app.delete(format!("/admin/notifications/{}", notif_a.id))
        .acting_as(&admin_b)
        .await
        .assert_not_found();

    // 4. Shared Inertia prop & last_view skips /feed
    app.get("/admin/registrations")
        .acting_as(&admin_a)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("notificationsSummary.unread_count", 1);

    let feed_resp = app.get("/admin/notifications/feed?limit=10").acting_as(&admin_a).await;
    feed_resp
        .assert_ok()
        .assert_json_path("unread_count", 1)
        .assert_json_path("items.0.id", notif_a.id);

    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(admin_a.id))
        .first_or_fail()
        .await?;
    assert_eq!(pref.last_visited_url.as_deref(), Some("/admin/registrations"));

    // 5. Full Inertia notifications page renders
    app.get("/admin/notifications")
        .acting_as(&admin_a)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Notifications/Index")
        .equals("unreadCount", 1);

    // 6. Mark read + applicant batch notification + read-all
    app.post(format!("/admin/notifications/{}/read", notif_a.id))
        .acting_as(&admin_a)
        .await
        .assert_ok()
        .assert_json_path("unread_count", 0);

    in_app_notifications::notify_applicants_batch(vec![ApplicantNotificationDraft {
        user_id: applicant.id,
        category: "selection_announced".to_owned(),
        severity: "success",
        title: "Selamat Diterima".to_owned(),
        body: "Silakan lakukan daftar ulang.".to_owned(),
        action_url: Some("/portal".to_owned()),
        entity_type: Some("SelectionRun".to_owned()),
        entity_id: Some(1),
    }])
    .await?;

    app.get("/portal/notifications/feed")
        .acting_as(&applicant)
        .await
        .assert_ok()
        .assert_json_path("unread_count", 1);

    app.post("/portal/notifications/read-all")
        .acting_as(&applicant)
        .await
        .assert_ok()
        .assert_json_path("unread_count", 0);

    // 7. Delete one owned notification
    app.delete(format!("/admin/notifications/{}", notif_a.id))
        .acting_as(&admin_a)
        .await
        .assert_ok()
        .assert_json_path("ok", true);

    Ok(())
}

#[laravel::test]
async fn register_triggers_bell_openwa_throttles_and_prune_removes_old_read(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;

    // 1. Registering a new applicant creates an admin bell notification
    app.post("/daftar")
        .form([
            ("name", "Budi Santoso"),
            ("previous_school_name", "SMPN 1 Nusantara"),
            ("phone", "081234567890"),
            ("birth_date", "2011-05-12"),
            ("email", ""),
            ("password", "Rahasia123!"),
            ("password_confirmation", "Rahasia123!"),
        ])
        .await
        .assert_redirect_to("/portal");

    let reg_notifs = AppNotification::query()
        .filter(AppNotification::user_id.eq(admin.id) & AppNotification::category.eq("applicant_registered"))
        .get()
        .await?;
    assert_eq!(reg_notifs.len(), 1);
    assert!(reg_notifs[0].title.contains("Budi Santoso"));

    // 2. OpenWA failure alert throttles duplicates within cooldown window
    let first = in_app_notifications::notify_openwa_failure_throttled("628111", Some("timeout")).await?;
    let second = in_app_notifications::notify_openwa_failure_throttled("628222", Some("timeout")).await?;
    assert!(first, "First OpenWA failure alert must be created");
    assert!(!second, "Second OpenWA failure alert within 5m must be throttled");

    // 3. Prune removes only read notifications older than retention window
    let old_ts = laravel::now().minus(120.days());
    db::table("app_notifications")
        .insert([
            values! {
                user_id: admin.id as i64,
                audience: AUDIENCE_ADMIN,
                category: "applicant_registered",
                severity: "info",
                title: "Old Read".to_owned(),
                body: "Should be pruned".to_owned(),
                read_at: Some(old_ts.clone()),
                created_at: old_ts.clone(),
            },
            values! {
                user_id: admin.id as i64,
                audience: AUDIENCE_ADMIN,
                category: "applicant_registered",
                severity: "info",
                title: "Old Unread".to_owned(),
                body: "Must stay because unread".to_owned(),
                read_at: Option::<laravel::time::Timestamp>::None,
                created_at: old_ts.clone(),
            },
        ])
        .await?;

    let pruned = in_app_notifications::prune_read_notifications(90).await?;
    assert_eq!(pruned, 1);

    let remaining_titles: Vec<String> = AppNotification::query()
        .filter(AppNotification::user_id.eq(admin.id))
        .get()
        .await?
        .into_iter()
        .map(|n| n.title)
        .collect();
    assert!(!remaining_titles.contains(&"Old Read".to_owned()));
    assert!(remaining_titles.contains(&"Old Unread".to_owned()));

    // Verify route registration for bulk operations
    let unread_id = AppNotification::query()
        .filter(AppNotification::user_id.eq(admin.id) & AppNotification::title.eq("Old Unread"))
        .first_or_fail()
        .await?
        .id;

    app.post("/admin/notifications/bulk-read")
        .acting_as(&admin)
        .json(&serde_json::json!({ "ids": [unread_id] }))
        .await
        .assert_ok()
        .assert_json_path("affected", 1);

    app.post("/admin/notifications/bulk-delete")
        .acting_as(&admin)
        .json(&serde_json::json!({ "ids": [], "read_only": true }))
        .await
        .assert_ok()
        .assert_json_path("ok", true);

    let left = db::table("app_notifications")
        .filter(col("user_id").eq(admin.id as i64) & col("read_at").is_not_null())
        .count()
        .await?;
    assert_eq!(left, 0);

    Ok(())
}
