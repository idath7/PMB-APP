use laravel::auth::Authenticated;
use laravel::http::{Response, UploadedFile};
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::db_backup::{self, BackupEngine, BackupSource};
use crate::actions::rbac;
use crate::models::{SchoolSetting, User};

#[laravel::input]
#[validate(authenticated)]
pub struct CreateBackupInput {
    #[validate(max_length(160))]
    pub note: Option<String>,
    #[validate(max_length(24))]
    pub engine: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateBackupScheduleInput {
    #[serde(default)]
    pub auto_backup_enabled: bool,
    pub schedule_hour: Option<i32>,
    pub retention_count: Option<i32>,
    #[validate(max_length(24))]
    pub preferred_engine: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RestoreBackupInput {
    #[validate(required, max_length(64))]
    pub confirmation_text: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadBackupInput {
    #[validate(required, max_kilobytes(51200))]
    pub file: UploadedFile,
    #[validate(max_length(160))]
    pub note: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadRestoreBackupInput {
    #[validate(required, max_kilobytes(51200))]
    pub file: UploadedFile,
    #[validate(max_length(160))]
    pub note: Option<String>,
    #[validate(required, max_length(64))]
    pub confirmation_text: String,
}

pub async fn index(Authenticated(actor): Authenticated<User>) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let backups = db_backup::list_backups().await?;
    let tools = db_backup::detect_pg_tools().await;
    let schedule = school.effective_backup_config();
    let total_size_bytes: u64 = backups.iter().map(|b| b.size_bytes).sum();

    Ok(inertia::render(
        "Admin/Backups/Index",
        props! {
            backups => backups,
            totalSizeBytes => total_size_bytes,
            tools => tools,
            schedule => schedule,
            schoolTimezone => school.timezone,
            canRestore => actor.is_super_admin,
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<CreateBackupInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let engine = BackupEngine::from_str_or_native(form.engine.as_deref());
    let created = db_backup::create_backup(BackupSource::Manual, engine, form.note.as_deref()).await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.create",
        "DatabaseBackup",
        Some(created.filename.clone()),
        &format!(
            "Membuat backup database manual ({}, {} byte)",
            created.format, created.size_bytes
        ),
        None,
        Some(json!({
            "filename": created.filename,
            "format": created.format,
            "size_bytes": created.size_bytes,
            "tables_count": created.tables_count,
            "rows_count": created.rows_count,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Backup database berhasil dibuat: {}", created.filename),
    )?;

    Ok(redirect!(index))
}

pub async fn update_schedule(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UpdateBackupScheduleInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let hour = form.schedule_hour.unwrap_or(2);
    if !(0..=23).contains(&hour) {
        invalid!(schedule_hour => "Jam jadwal backup otomatis harus antara 00 hingga 23.");
    }
    let retention = form.retention_count.unwrap_or(14);
    if !(3..=90).contains(&retention) {
        invalid!(retention_count => "Jumlah simpan arsip otomatis harus antara 3 hingga 90 berkas.");
    }

    let engine = BackupEngine::from_str_or_native(form.preferred_engine.as_deref());
    let mut school = SchoolSetting::current().await?;
    let mut cfg = school.effective_backup_config();
    cfg.auto_backup_enabled = form.auto_backup_enabled;
    cfg.schedule_hour = hour as u8;
    cfg.retention_count = retention as u16;
    cfg.preferred_engine = engine.as_str().to_owned();

    let cfg_audit = cfg.clone();
    update!(school {
        backup_config_json: Some(cfg),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.schedule_update",
        "SchoolSetting",
        Some(school.id.to_string()),
        "Memperbarui pengaturan jadwal backup database otomatis",
        None,
        Some(json!({
            "auto_backup_enabled": cfg_audit.auto_backup_enabled,
            "schedule_hour": cfg_audit.schedule_hour,
            "retention_count": cfg_audit.retention_count,
            "preferred_engine": cfg_audit.preferred_engine,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Pengaturan jadwal backup otomatis berhasil disimpan.")?;

    Ok(redirect!(index))
}

pub async fn download(
    Authenticated(actor): Authenticated<User>,
    Params(filename): Params<String>,
    request: Request,
) -> laravel::Result<Response> {
    let Some((safe_name, path)) = db_backup::resolve_existing_backup_path(&filename)? else {
        laravel::abort!(404);
    };

    let bytes = tokio::fs::read(&path).await?;
    let content_type = if safe_name.ends_with(".sql.gz") {
        "application/gzip"
    } else {
        "application/sql; charset=utf-8"
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.download",
        "DatabaseBackup",
        Some(safe_name.clone()),
        &format!("Mengunduh arsip backup database {safe_name}"),
        None,
        Some(json!({ "filename": safe_name, "size_bytes": bytes.len() })),
        Some(request.ip().to_string()),
    )
    .await;

    Ok(Response::new(bytes).with_headers([
        ("content-type", content_type.to_owned()),
        ("content-disposition", format!("attachment; filename=\"{safe_name}\"")),
        ("x-content-type-options", "nosniff".to_owned()),
        ("cache-control", "no-store, private".to_owned()),
    ]))
}

pub async fn restore(
    Authenticated(actor): Authenticated<User>,
    Params(filename): Params<String>,
    input: ValidRequest<RestoreBackupInput>,
) -> laravel::Result<Redirect> {
    // Strictly restricted to Super Admin regardless of custom role permissions
    laravel::abort_unless(actor.is_super_admin, 403)?;

    let (form, request) = input.into_parts();
    if form.confirmation_text.trim() != "RESTORE DATABASE" {
        invalid!(confirmation_text => "Ketik tepat \"RESTORE DATABASE\" untuk mengonfirmasi pemulihan database.");
    }

    if db_backup::resolve_existing_backup_path(&filename)?.is_none() {
        laravel::abort!(404);
    }

    let outcome = match db_backup::restore_backup(&filename).await {
        Ok(res) => res,
        Err(err) => {
            invalid!(confirmation_text => format!("Pemulihan database dibatalkan: {err}"));
        }
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.restore",
        "DatabaseBackup",
        Some(outcome.restored_file.clone()),
        &format!(
            "Memulihkan database dari {} (backup darurat otomatis: {})",
            outcome.restored_file, outcome.pre_restore_backup_file
        ),
        None,
        Some(json!({
            "restored_file": outcome.restored_file,
            "pre_restore_backup_file": outcome.pre_restore_backup_file,
            "engine_used": outcome.engine_used,
            "tables_restored": outcome.tables_restored,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!(
            "Database berhasil dipulihkan dari {}. Backup darurat sebelum pemulihan tersimpan di {}.",
            outcome.restored_file, outcome.pre_restore_backup_file
        ),
    )?;

    Ok(redirect!(index))
}

pub async fn upload(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadBackupInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(actor.is_super_admin, 403)?;

    let (form, request) = input.into_parts();
    let client_name = form.file.client_name().to_owned();
    let imported =
        match db_backup::import_uploaded_backup(form.file.path(), Some(&client_name), form.note.as_deref()).await {
            Ok(entry) => entry,
            Err(err) => invalid!(file => err.to_string()),
        };

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.upload",
        "DatabaseBackup",
        Some(imported.filename.clone()),
        &format!(
            "Mengunggah arsip backup database {} ({}, {} byte)",
            imported.filename, imported.format, imported.size_bytes
        ),
        None,
        Some(json!({
            "filename": imported.filename,
            "client_name": client_name,
            "format": imported.format,
            "size_bytes": imported.size_bytes,
            "can_web_restore": imported.can_web_restore,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!(
            "Arsip backup berhasil diunggah: {}. Anda dapat memeriksa detailnya atau memulihkannya dari daftar arsip.",
            imported.filename
        ),
    )?;

    Ok(redirect!(index))
}

pub async fn upload_and_restore(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadRestoreBackupInput>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(actor.is_super_admin, 403)?;

    let (form, request) = input.into_parts();
    if form.confirmation_text.trim() != "RESTORE DATABASE" {
        invalid!(confirmation_text => "Ketik tepat \"RESTORE DATABASE\" untuk mengonfirmasi pemulihan database.");
    }

    let client_name = form.file.client_name().to_owned();
    let imported =
        match db_backup::import_uploaded_backup(form.file.path(), Some(&client_name), form.note.as_deref()).await {
            Ok(entry) => entry,
            Err(err) => invalid!(file => err.to_string()),
        };

    if !imported.can_web_restore {
        let _ = db_backup::delete_backup(&imported.filename);
        invalid!(file => "Berkas ini berformat pg_dump penuh dan biner psql tidak tersedia di server. Gunakan mode Simpan ke Daftar Arsip lalu jalankan perintah restore melalui terminal server.");
    }

    let outcome = match db_backup::restore_backup(&imported.filename).await {
        Ok(res) => res,
        Err(err) => {
            invalid!(confirmation_text => format!("Pemulihan database dibatalkan: {err}"));
        }
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.upload_restore",
        "DatabaseBackup",
        Some(outcome.restored_file.clone()),
        &format!(
            "Mengunggah & memulihkan database dari {} (sumber: {}, backup darurat: {})",
            outcome.restored_file, client_name, outcome.pre_restore_backup_file
        ),
        None,
        Some(json!({
            "restored_file": outcome.restored_file,
            "client_name": client_name,
            "pre_restore_backup_file": outcome.pre_restore_backup_file,
            "engine_used": outcome.engine_used,
            "tables_restored": outcome.tables_restored,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!(
            "Database berhasil dipulihkan dari berkas unggahan ({}). Backup darurat tersimpan di {}.",
            outcome.restored_file, outcome.pre_restore_backup_file
        ),
    )?;

    Ok(redirect!(index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    Params(filename): Params<String>,
    request: Request,
) -> laravel::Result<Redirect> {
    let Some(removed) = db_backup::delete_backup(&filename)? else {
        laravel::abort!(404);
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "database_backup.delete",
        "DatabaseBackup",
        Some(removed.clone()),
        &format!("Menghapus berkas backup database {removed}"),
        None,
        Some(json!({ "filename": removed })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Berkas backup {removed} berhasil dihapus."))?;

    Ok(redirect!(index))
}
