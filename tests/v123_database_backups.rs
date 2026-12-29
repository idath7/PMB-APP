use std::fs;
use std::io::Read;
use std::path::PathBuf;

use app::actions::db_backup::{self, NATIVE_FORMAT_HEADER, validate_backup_filename};
use app::actions::rbac;
use app::models::{AuditLog, Major, Permission, Role, SchoolSetting, User};
use app::seeders;
use flate2::read::GzDecoder;
use laravel::http::client::Attachment;
use laravel::model::{create, update};
use laravel::testing::prelude::*;

struct TempBackupDir(PathBuf);

impl TempBackupDir {
    fn new(suffix: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("spmb-v123-backups-{}-{}", std::process::id(), suffix));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp backup dir");
        // Safety: only a single integration test in this binary sets SPMB_BACKUPS_PATH
        unsafe {
            std::env::set_var("SPMB_BACKUPS_PATH", &dir);
        }
        Self(dir)
    }
}

impl Drop for TempBackupDir {
    fn drop(&mut self) {
        unsafe {
            std::env::remove_var("SPMB_BACKUPS_PATH");
        }
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[laravel::test]
async fn backup_filename_validator_blocks_path_traversal_and_bad_extensions(_app: Application) -> laravel::Result<()> {
    assert_eq!(
        validate_backup_filename("spmb-manual-20261227-120000.sql.gz").as_deref(),
        Some("spmb-manual-20261227-120000.sql.gz")
    );
    assert_eq!(
        validate_backup_filename("spmb-preupdate-20261227-120000.sql").as_deref(),
        Some("spmb-preupdate-20261227-120000.sql")
    );

    for bad in [
        "../.env",
        "..\\..\\Windows\\win.ini",
        "dir/spmb.sql.gz",
        "spmb..sql.gz",
        ".hidden.sql.gz",
        "spmb-backup.sh",
        "spmb backup.sql.gz",
        "a.sql",
        "spmb;rm.sql.gz",
    ] {
        assert_eq!(
            validate_backup_filename(bad),
            None,
            "bad filename {bad} must be rejected"
        );
    }

    Ok(())
}

#[laravel::test]
async fn admin_backup_schedule_download_restore_and_rbac_work_end_to_end(app: Application) -> laravel::Result<()> {
    let _temp_dir = TempBackupDir::new("e2e");

    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let super_admin = User::factory().super_admin().create().await?;
    let applicant = User::factory().create().await?;

    // Create a custom non-super-admin role with ONLY `backups.manage`
    let backup_perm = Permission::query()
        .filter(Permission::key.eq("backups.manage"))
        .first_or_fail()
        .await?;
    let custom_role = create!(Role {
        slug: "backup_operator_test".to_owned(),
        name: "Operator Backup Test".to_owned(),
        description: Some("Boleh backup/unduh/hapus tetapi bukan Super Admin".to_owned()),
        is_system: false,
    })
    .await?;
    rbac::sync_role_permissions(custom_role.id, &[backup_perm.id]).await?;
    let operator = User::factory().admin().create().await?;
    rbac::sync_user_roles(operator.id, &[custom_role.id], None).await?;

    // 1. Applicant cannot access /admin/backups
    let app_denied = app.get("/admin/backups").acting_as(&applicant).await;
    assert!(app_denied.status().is_redirection() || app_denied.status().as_u16() == 403);

    // 2. Super Admin opens /admin/backups with canRestore=true; operator gets canRestore=false
    app.get("/admin/backups")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Backups/Index")
        .equals("canRestore", true);

    app.get("/admin/backups")
        .acting_as(&operator)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Backups/Index")
        .equals("canRestore", false);

    // 3. Super Admin creates a manual native backup
    let initial_major = Major::query().order_by(Major::id.asc()).first_or_fail().await?;
    let original_major_name = initial_major.name.clone();

    app.post("/admin/backups")
        .acting_as(&super_admin)
        .form([("note", "Backup sebelum uji restore"), ("engine", "native")])
        .await
        .assert_redirect_to("/admin/backups");

    let backups = db_backup::list_backups().await?;
    assert_eq!(backups.len(), 1);
    let created = &backups[0];
    assert!(created.filename.starts_with("spmb-manual-"));
    assert!(created.filename.ends_with(".sql.gz"));
    assert_eq!(created.format, "native-sql-v1");
    assert!(created.can_web_restore);
    assert_eq!(created.note.as_deref(), Some("Backup sebelum uji restore"));

    // 4. Download backup & verify valid gzip SQL content + security headers
    let dl = app
        .get(format!("/admin/backups/{}/download", created.filename))
        .acting_as(&super_admin)
        .await;
    dl.assert_ok();
    assert_eq!(dl.header("x-content-type-options"), Some("nosniff"));
    assert_eq!(dl.header("content-type"), Some("application/gzip"));
    let mut decoder = GzDecoder::new(dl.bytes().as_ref());
    let mut sql_text = String::new();
    decoder.read_to_string(&mut sql_text)?;
    assert!(sql_text.contains(NATIVE_FORMAT_HEADER));
    assert!(sql_text.contains("TRUNCATE TABLE "));
    assert!(sql_text.contains(&original_major_name));

    // Path traversal download attempt returns 404
    let trav = app
        .get("/admin/backups/..%2F.env/download")
        .acting_as(&super_admin)
        .await;
    assert_eq!(trav.status().as_u16(), 404);

    // 5. Update auto-backup schedule + force-run scheduled backup & test retention pruning
    app.put("/admin/backups/schedule")
        .acting_as(&super_admin)
        .json(serde_json::json!({
            "auto_backup_enabled": true,
            "schedule_hour": 3,
            "retention_count": 3,
            "preferred_engine": "native",
        }))
        .await
        .assert_redirect_to("/admin/backups");

    let settings_after = SchoolSetting::current().await?;
    let sched_cfg = settings_after.effective_backup_config();
    assert!(sched_cfg.auto_backup_enabled);
    assert_eq!(sched_cfg.schedule_hour, 3);
    assert_eq!(sched_cfg.retention_count, 3);

    let auto_entry = db_backup::run_scheduled_auto_backup_if_due(true)
        .await?
        .expect("forced scheduled backup must create archive");
    assert!(auto_entry.filename.starts_with("spmb-auto-"));

    // 6. Mutate DB data, verify non-Super-Admin is forbidden from restoring, and wrong phrase rejected
    let mut mutated_major = initial_major;
    update!(mutated_major {
        name: "JURUSAN DIUBAH SEMENTARA".to_owned(),
    })
    .await?;

    let op_restore = app
        .post(format!("/admin/backups/{}/restore", created.filename))
        .acting_as(&operator)
        .form([("confirmation_text", "RESTORE DATABASE")])
        .await;
    assert_eq!(op_restore.status().as_u16(), 403);

    app.post(format!("/admin/backups/{}/restore", created.filename))
        .acting_as(&super_admin)
        .form([("confirmation_text", "salah ketik")])
        .await
        .assert_invalid(&["confirmation_text"]);

    // 7. Super Admin restores atomically -> data reverts AND emergency pre-restore backup is created
    app.post(format!("/admin/backups/{}/restore", created.filename))
        .acting_as(&super_admin)
        .form([("confirmation_text", "RESTORE DATABASE")])
        .await
        .assert_redirect_to("/admin/backups");

    let restored_major = Major::query()
        .filter(Major::id.eq(mutated_major.id))
        .first_or_fail()
        .await?;
    assert_eq!(restored_major.name, original_major_name);

    let backups_after_restore = db_backup::list_backups().await?;
    assert!(
        backups_after_restore
            .iter()
            .any(|b| b.filename.starts_with("spmb-prerestore-")),
        "restore must automatically create a pre-restore safety backup"
    );

    let restore_audit = AuditLog::query()
        .filter(AuditLog::action.eq("database_backup.restore"))
        .first()
        .await?;
    assert!(
        restore_audit.is_some(),
        "restore action must be recorded in audit_logs after commit"
    );

    // 8. Delete auto backup archive via endpoint
    app.delete(format!("/admin/backups/{}", auto_entry.filename))
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/backups");
    assert!(
        db_backup::resolve_existing_backup_path(&auto_entry.filename)?.is_none(),
        "deleted backup file must no longer exist"
    );

    // 9. Upload & Restore from local computer (.sql.gz and plain .sql) — Super Admin only
    let gz_payload = dl.bytes().to_vec();
    let plain_sql_payload = sql_text.as_bytes().to_vec();

    // Non-Super-Admin operator with backups.manage is strictly forbidden (403) from upload & upload-restore
    let op_upload = app
        .post("/admin/backups/upload")
        .acting_as(&operator)
        .attach("file", Attachment::from_data(gz_payload.clone(), "migrasi.sql.gz"))
        .await;
    assert_eq!(op_upload.status().as_u16(), 403);

    let op_upload_restore = app
        .post("/admin/backups/upload-restore")
        .acting_as(&operator)
        .form([("confirmation_text", "RESTORE DATABASE")])
        .attach("file", Attachment::from_data(gz_payload.clone(), "migrasi.sql.gz"))
        .await;
    assert_eq!(op_upload_restore.status().as_u16(), 403);

    // Reject invalid files (wrong extension, fake gzip, non-SQL HTML, truncated native backup)
    let count_before_invalid = db_backup::list_backups().await?.len();

    app.post("/admin/backups/upload")
        .acting_as(&super_admin)
        .attach(
            "file",
            Attachment::from_data(b"<html>not sql</html>".to_vec(), "evil.html"),
        )
        .await
        .assert_invalid(&["file"]);

    app.post("/admin/backups/upload")
        .acting_as(&super_admin)
        .attach(
            "file",
            Attachment::from_data(b"not-a-gzip-stream".to_vec(), "fake.sql.gz"),
        )
        .await
        .assert_invalid(&["file"]);

    app.post("/admin/backups/upload")
        .acting_as(&super_admin)
        .attach(
            "file",
            Attachment::from_data(
                format!("{NATIVE_FORMAT_HEADER}\nBEGIN;\n-- truncated without commit").into_bytes(),
                "broken.sql",
            ),
        )
        .await
        .assert_invalid(&["file"]);

    assert_eq!(
        db_backup::list_backups().await?.len(),
        count_before_invalid,
        "rejected uploads must never leave files behind in backups directory"
    );

    // Valid .sql.gz upload saves as spmb-upload-*.sql.gz with source='upload' and records audit
    app.post("/admin/backups/upload")
        .acting_as(&super_admin)
        .form([("note", "Arsip dari server lama")])
        .attach("file", Attachment::from_data(gz_payload, "backup-server-lama.sql.gz"))
        .await
        .assert_redirect_to("/admin/backups");

    let uploaded_entry = db_backup::list_backups()
        .await?
        .into_iter()
        .find(|b| b.filename.starts_with("spmb-upload-"))
        .expect("uploaded archive must appear in backup list");
    assert_eq!(uploaded_entry.source, "upload");
    assert!(uploaded_entry.can_web_restore);
    assert_eq!(uploaded_entry.note.as_deref(), Some("Arsip dari server lama"));
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("database_backup.upload"))
            .exists()
            .await?
    );

    // Upload & Restore directly from plain .sql: wrong phrase fails without modifying live DB
    let mut major_again = Major::query()
        .filter(Major::id.eq(mutated_major.id))
        .first_or_fail()
        .await?;
    update!(major_again {
        name: "DIUBAH SEBELUM UPLOAD RESTORE".to_owned(),
    })
    .await?;

    app.post("/admin/backups/upload-restore")
        .acting_as(&super_admin)
        .form([("confirmation_text", "SALAH KETIK")])
        .attach(
            "file",
            Attachment::from_data(plain_sql_payload.clone(), "plain-backup.sql"),
        )
        .await
        .assert_invalid(&["confirmation_text"]);

    assert_eq!(
        Major::find_or_fail(major_again.id).await?.name,
        "DIUBAH SEBELUM UPLOAD RESTORE"
    );

    // Upload & Restore directly with exact phrase restores atomically & logs database_backup.upload_restore
    app.post("/admin/backups/upload-restore")
        .acting_as(&super_admin)
        .form([
            ("confirmation_text", "RESTORE DATABASE"),
            ("note", "Pulihkan langsung dari berkas lokal"),
        ])
        .attach("file", Attachment::from_data(plain_sql_payload, "plain-backup.sql"))
        .await
        .assert_redirect_to("/admin/backups");

    assert_eq!(Major::find_or_fail(major_again.id).await?.name, original_major_name);
    assert!(
        AuditLog::query()
            .filter(AuditLog::action.eq("database_backup.upload_restore"))
            .exists()
            .await?,
        "upload-restore must be recorded in audit_logs after atomic commit"
    );

    Ok(())
}
