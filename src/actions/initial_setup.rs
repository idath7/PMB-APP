use laravel::db;
use laravel::hash;
use laravel::model::{create, update};
use serde_json::json;

use crate::actions::rbac;
use crate::models::{PortalContent, SchoolSetting, User};
use crate::seeders;
use crate::support::digits;

const SETUP_ADVISORY_LOCK_KEY: i64 = 7_301_928_451_001;

pub struct InitialSetupPayload {
    pub school_name: String,
    pub app_name: Option<String>,
    pub school_level: String,
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub password: String,
    pub ip_address: Option<String>,
}

pub enum InitialSetupError {
    AlreadyCompleted,
    Validation { field: &'static str, message: String },
    Internal(laravel::Error),
}

impl From<laravel::Error> for InitialSetupError {
    fn from(err: laravel::Error) -> Self {
        Self::Internal(err)
    }
}

pub async fn has_super_admin() -> laravel::Result<bool> {
    User::query().filter(User::is_super_admin.eq(true)).exists().await
}

pub async fn needs_setup() -> laravel::Result<bool> {
    Ok(!has_super_admin().await?)
}

pub fn normalize_school_level(raw: &str) -> String {
    match raw.trim() {
        "SD" => "SD",
        "MI" => "MI",
        "SMP" => "SMP",
        "MTs" => "MTs",
        "SMA" => "SMA",
        "MA" => "MA",
        "SMK" => "SMK",
        "Pesantren" => "Pesantren",
        "PKBM" => "PKBM",
        _ => "Umum",
    }
    .to_owned()
}

pub fn is_weak_initial_password(password: &str) -> bool {
    let trimmed = password.trim();
    if trimmed.len() < 8 {
        return true;
    }

    let lower = trimmed.to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "password"
            | "password123"
            | "12345678"
            | "123456789"
            | "1234567890"
            | "admin123"
            | "admin1234"
            | "superadmin"
            | "qwerty123"
            | "spmb1234"
    )
}

fn is_valid_basic_email(email: &str) -> bool {
    let Some((local, domain)) = email.split_once('@') else {
        return false;
    };
    !local.is_empty()
        && !domain.is_empty()
        && !email.chars().any(char::is_whitespace)
        && domain.contains('.')
        && !domain.starts_with('.')
        && !domain.ends_with('.')
}

pub async fn complete_initial_setup(payload: InitialSetupPayload) -> Result<User, InitialSetupError> {
    let school_name = payload.school_name.trim().to_owned();
    if school_name.chars().count() < 2 || school_name.chars().count() > 200 {
        return Err(InitialSetupError::Validation {
            field: "school_name",
            message: "Nama sekolah / lembaga wajib diisi (2–200 karakter).".to_owned(),
        });
    }

    let app_name = payload
        .app_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| "Portal SPMB".to_owned());
    if app_name.chars().count() > 120 {
        return Err(InitialSetupError::Validation {
            field: "app_name",
            message: "Nama aplikasi maksimal 120 karakter.".to_owned(),
        });
    }

    let school_level = normalize_school_level(&payload.school_level);

    let name = payload.name.trim().to_owned();
    if name.chars().count() < 2 || name.chars().count() > 150 {
        return Err(InitialSetupError::Validation {
            field: "name",
            message: "Nama lengkap Super Admin wajib diisi (2–150 karakter).".to_owned(),
        });
    }

    let email = payload.email.trim().to_ascii_lowercase();
    if email.len() > 190 || !is_valid_basic_email(&email) {
        return Err(InitialSetupError::Validation {
            field: "email",
            message: "Masukkan alamat email Super Admin yang valid.".to_owned(),
        });
    }

    let phone = match payload.phone.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => match digits::normalize_wa_phone(raw, "Nomor WhatsApp") {
            Ok(norm) => Some(norm),
            Err(msg) => {
                return Err(InitialSetupError::Validation {
                    field: "phone",
                    message: msg,
                });
            }
        },
        None => None,
    };

    if is_weak_initial_password(&payload.password) {
        return Err(InitialSetupError::Validation {
            field: "password",
            message: "Kata sandi minimal 8 karakter dan tidak boleh menggunakan kata sandi umum seperti 'password' atau '12345678'.".to_owned(),
        });
    }

    // Hash password outside the DB transaction so bcrypt does not hold the advisory lock.
    let password_hash = hash::make(&payload.password).await?;
    let ip_address = payload.ip_address;

    db::transaction(async |tx| {
        db::query!(tx, "SELECT pg_advisory_xact_lock({SETUP_ADVISORY_LOCK_KEY})")
            .select_one()
            .await?;

        if has_super_admin().await? {
            return Ok(Err(InitialSetupError::AlreadyCompleted));
        }

        if User::query().filter(User::email.eq(&email)).exists().await? {
            return Ok(Err(InitialSetupError::Validation {
                field: "email",
                message: "Alamat email sudah terdaftar.".to_owned(),
            }));
        }

        if let Some(ref norm_phone) = phone
            && User::query().filter(User::phone.eq(norm_phone)).exists().await?
        {
            return Ok(Err(InitialSetupError::Validation {
                field: "phone",
                message: "Nomor WhatsApp sudah terdaftar.".to_owned(),
            }));
        }

        // Ensure core RBAC permissions, system roles, built-in form fields & WA templates exist
        // without injecting any dummy master data or demo accounts.
        seeders::rbac().await?;

        let mut settings = SchoolSetting::current().await?;
        let previous_school_name = settings.school_name.clone();
        let previous_app_name = settings.app_name.clone();
        update!(settings {
            app_name: app_name.clone(),
            school_name: school_name.clone(),
            school_level: school_level.clone(),
        })
        .await?;

        let mut portal = PortalContent::current().await?;
        let default_title_before = format!("Penerimaan Murid Baru {previous_school_name}");
        let default_badge_before = format!("Portal {previous_app_name}");
        let should_sync_title = portal.hero_title.trim().is_empty() || portal.hero_title == default_title_before;
        let should_sync_badge = portal.hero_badge.trim().is_empty()
            || portal.hero_badge == default_badge_before
            || portal.hero_badge.starts_with("SPMB Umum");
        if should_sync_title || should_sync_badge {
            let next_title = if should_sync_title {
                format!("Penerimaan Murid Baru {school_name}")
            } else {
                portal.hero_title.clone()
            };
            let next_badge = if should_sync_badge {
                format!("Portal {app_name}")
            } else {
                portal.hero_badge.clone()
            };
            update!(portal {
                hero_badge: next_badge,
                hero_title: next_title,
            })
            .await?;
        }

        let user = create!(User {
            name: name.clone(),
            email: email.clone(),
            phone: phone.clone(),
            user_type: "admin".to_owned(),
            is_super_admin: true,
            is_active: true,
            must_change_password: false,
            email_verified_at: Some(laravel::now()),
            password: password_hash.clone(),
        })
        .await?;

        rbac::assign_role_by_slug(user.id, "super_admin", None).await?;

        rbac::record_audit(
            Some(user.id),
            "system.initial_setup",
            "User",
            Some(user.id.to_string()),
            format!("Pengaturan awal sistem dan pembuatan akun Super Admin pertama ({email})"),
            None,
            Some(json!({
                "school_name": school_name,
                "app_name": app_name,
                "school_level": school_level,
                "super_admin_email": email,
            })),
            ip_address.clone(),
        )
        .await?;

        Ok(Ok(user))
    })
    .await?
}
