use laravel::auth::{Auth, Authenticated};
use laravel::hash::{self, Password};
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::storage;
use laravel::str as lstr;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::rbac;
use crate::http::handlers::branding;
use crate::models::{Major, Registration, User};
use crate::support::{admin_auth, digits};

#[derive(Serialize)]
struct ProfileView {
    id: u64,
    name: String,
    email: String,
    has_real_email: bool,
    phone: Option<String>,
    nip: Option<String>,
    previous_school_name: Option<String>,
    birth_place: Option<String>,
    birth_date: Option<String>,
    gender: Option<String>,
    address: Option<String>,
    nisn: Option<String>,
    avatar_url: Option<String>,
    user_type: String,
    is_super_admin: bool,
    is_active: bool,
    last_login_at: Option<String>,
    created_at: String,
    roles: Vec<String>,
    scoped_majors: Vec<String>,
    nisn_locked: bool,
    registration_status: Option<String>,
    registration_number: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateAdminProfileInput {
    #[validate(required, max_length(150))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(190))]
    pub email: String,
    #[validate(max_length(32))]
    pub phone: Option<String>,
    #[validate(max_length(32))]
    pub nip: Option<String>,
    #[validate(max_length(100))]
    pub birth_place: Option<String>,
    pub birth_date: Option<Date>,
    #[validate(max_length(1))]
    pub gender: Option<String>,
    #[validate(max_length(1000))]
    pub address: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateApplicantProfileInput {
    #[validate(required, max_length(150))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(email, max_length(190))]
    pub email: Option<String>,
    #[validate(max_length(32))]
    pub phone: Option<String>,
    #[validate(max_length(150))]
    pub previous_school_name: Option<String>,
    #[validate(max_length(20))]
    pub nisn: Option<String>,
    #[validate(max_length(100))]
    pub birth_place: Option<String>,
    pub birth_date: Option<Date>,
    #[validate(max_length(1))]
    pub gender: Option<String>,
    #[validate(max_length(1000))]
    pub address: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadAvatarInput {
    #[validate(required, max_kilobytes(2048))]
    pub avatar: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdatePasswordInput {
    #[validate(required)]
    pub current_password: Password,
    #[validate(required, password, confirmed)]
    pub password: Password,
}

fn normalize_gender(raw: Option<&str>) -> Result<Option<String>, String> {
    let Some(trimmed) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    match trimmed.to_ascii_uppercase().as_str() {
        "L" => Ok(Some("L".to_owned())),
        "P" => Ok(Some("P".to_owned())),
        _ => Err("Pilihan jenis kelamin harus Laki-laki (L) atau Perempuan (P).".to_owned()),
    }
}

fn validate_birth_date(date: Option<Date>) -> Result<Option<Date>, String> {
    let Some(d) = date else {
        return Ok(None);
    };
    if d.year() < 1940 || d > laravel::now().date() {
        return Err("Tanggal lahir tidak valid.".to_owned());
    }
    Ok(Some(d))
}

fn clean_opt(raw: Option<String>) -> Option<String> {
    raw.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty())
}

async fn build_profile_view(user: &User) -> laravel::Result<ProfileView> {
    let is_admin = user.is_super_admin || user.user_type == "admin";
    let (roles, scoped_majors) = if is_admin {
        let role_names = rbac::user_roles(user.id)
            .await?
            .into_iter()
            .map(|r| r.name)
            .collect::<Vec<_>>();
        let major_names = match rbac::user_scoped_major_ids(user).await? {
            Some(ids) if !ids.is_empty() => Major::query()
                .filter(Major::id.is_in(&ids))
                .order_by(Major::name.asc())
                .get()
                .await?
                .into_iter()
                .map(|m| m.name)
                .collect(),
            _ => Vec::new(),
        };
        (role_names, major_names)
    } else {
        (Vec::new(), Vec::new())
    };

    let (nisn_locked, registration_status, registration_number) = if !is_admin {
        let latest = Registration::query()
            .filter(Registration::user_id.eq(user.id))
            .order_by(Registration::id.desc())
            .first()
            .await?;
        let locked = latest
            .as_ref()
            .is_some_and(|r| r.status != "draft" && r.status != "revision_required");
        (
            locked,
            latest.as_ref().map(|r| r.status.clone()),
            latest.and_then(|r| r.registration_number),
        )
    } else {
        (false, None, None)
    };

    Ok(ProfileView {
        id: user.id,
        name: user.name.clone(),
        email: if user.has_real_email() {
            user.email.clone()
        } else {
            String::new()
        },
        has_real_email: user.has_real_email(),
        phone: user.phone.clone(),
        nip: user.nip.clone(),
        previous_school_name: user.previous_school_name.clone(),
        birth_place: user.birth_place.clone(),
        birth_date: user.birth_date.map(|d| d.to_string()),
        gender: user.gender.clone(),
        address: user.address.clone(),
        nisn: user.nisn.clone(),
        avatar_url: user.avatar_url(),
        user_type: user.user_type.clone(),
        is_super_admin: user.is_super_admin,
        is_active: user.is_active,
        last_login_at: user.last_login_at.map(|t| t.to_string()),
        created_at: user.created_at.to_string(),
        roles,
        scoped_majors,
        nisn_locked,
        registration_status,
        registration_number,
    })
}

async fn save_cropped_avatar(user: &mut User, file: &UploadedFile, actor_ip: Option<String>) -> laravel::Result<()> {
    let raw_bytes = file.bytes().await?;
    let Some((_mime, ext)) = branding::detect_safe_raster_mime(&raw_bytes) else {
        invalid!(avatar => "Format foto profil harus JPG, PNG, atau WEBP yang valid.");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let suffix = lstr::uuid().to_string().replace('-', "");
    let new_path = format!("avatars/user-{}-{ts}-{}.{ext}", user.id, &suffix[..8]);
    let old_path = user.avatar_path.clone();

    disk.put(&new_path, raw_bytes).await?;

    update!(user {
        avatar_path: Some(new_path.clone()),
    })
    .await?;

    if let Some(prev) = old_path.filter(|p| !p.trim().is_empty() && p != &new_path) {
        if disk.exists(&prev).await.unwrap_or(false) {
            let _ = disk.delete(&prev).await;
        }
    }

    let _ = rbac::record_audit(
        Some(user.id),
        "profile.avatar_upload",
        "User",
        Some(user.id.to_string()),
        format!("Memperbarui foto profil akun {}", user.name),
        None,
        Some(json!({ "ext": ext })),
        actor_ip,
    )
    .await;

    Ok(())
}

async fn remove_avatar(user: &mut User, actor_ip: Option<String>) -> laravel::Result<()> {
    let old_path = user.avatar_path.clone();
    update!(user { avatar_path: None }).await?;

    if let Some(prev) = old_path.filter(|p| !p.trim().is_empty()) {
        if let Ok(disk) = storage::disk("local") {
            if disk.exists(&prev).await.unwrap_or(false) {
                let _ = disk.delete(&prev).await;
            }
        }
    }

    let _ = rbac::record_audit(
        Some(user.id),
        "profile.avatar_delete",
        "User",
        Some(user.id.to_string()),
        format!("Menghapus foto profil akun {}", user.name),
        None,
        None,
        actor_ip,
    )
    .await;

    Ok(())
}

async fn serve_user_avatar(user: &User) -> laravel::Result<Response> {
    let Some(rel_path) = user.avatar_path.as_deref().filter(|p| !p.trim().is_empty()) else {
        laravel::abort!(404);
    };

    let disk = storage::disk("local")?;
    if !disk.exists(rel_path).await? {
        laravel::abort!(404);
    }

    let bytes = disk.get(rel_path).await?;
    let mime = branding::detect_safe_raster_mime(&bytes)
        .map(|(m, _)| m)
        .unwrap_or_else(|| branding::mime_from_path(rel_path));

    Ok(bytes.with_headers([
        ("content-type", mime),
        ("cache-control", "private, max-age=3600"),
        ("x-content-type-options", "nosniff"),
    ]))
}

async fn check_and_hash_new_password(
    user: &User,
    current: &Password,
    next: &Password,
    throttle_prefix: &str,
    ip_net: &str,
    is_admin: bool,
) -> laravel::Result<hash::PasswordHash> {
    let key = format!("{throttle_prefix}:{}:{ip_net}", user.id);
    if let Err(err) = rate_limit::attempt(&key, Limit::per_minute(5)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(current_password => format!("Terlalu banyak percobaan kata sandi. Silakan coba lagi dalam {secs} detik."));
    }

    if !hash::check(current, &user.password).await {
        invalid!(current_password => "Kata sandi saat ini tidak sesuai.");
    }

    if hash::check(next, &user.password).await {
        invalid!(password => "Kata sandi baru harus berbeda dari kata sandi saat ini.");
    }

    if is_admin {
        let default_hash = hash::make(crate::http::handlers::admin::admins::DEFAULT_ADMIN_PASSWORD).await?;
        if hash::check(next, &default_hash).await {
            invalid!(password => "Kata sandi baru tidak boleh sama dengan kata sandi default (12345678).");
        }
    }

    let _ = rate_limit::clear(&key).await;
    hash::make(next).await
}

// ============================================================================
// Admin / Committee Profile (`/admin/profile`)
// ============================================================================

pub async fn show_admin(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let profile = build_profile_view(&user).await?;
    Ok(inertia::render("Admin/Profile/Edit", props! { profile }))
}

pub async fn avatar_admin(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    serve_user_avatar(&user).await
}

pub async fn upload_avatar_admin(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<UploadAvatarInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    save_cropped_avatar(&mut user, &form.avatar, Some(request.ip().to_string())).await?;
    inertia::flash("toast", "Foto profil berhasil diperbarui.")?;
    Ok(redirect!(show_admin))
}

pub async fn delete_avatar_admin(
    Authenticated(mut user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Redirect> {
    remove_avatar(&mut user, Some(request.ip().to_string())).await?;
    inertia::flash("toast", "Foto profil berhasil dihapus.")?;
    Ok(redirect!(show_admin))
}

pub async fn update_admin(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<UpdateAdminProfileInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let clean_name = form.name.trim().to_owned();
    let clean_email = form.email.trim().to_ascii_lowercase();

    let email_taken = User::query()
        .filter(User::email.eq(&clean_email) & User::id.ne(user.id))
        .exists()
        .await?;
    if email_taken {
        invalid!(email => "Alamat email ini sudah digunakan akun lain.");
    }

    let clean_phone = match digits::normalize_optional_wa_phone(form.phone.as_deref(), "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };
    if let Some(ref phone) = clean_phone {
        let variants = digits::phone_lookup_variants(phone);
        let phone_taken = User::query()
            .filter(
                User::phone.is_in(&variants)
                    & User::id.ne(user.id)
                    & (User::user_type.eq("admin") | User::is_super_admin.eq(true)),
            )
            .exists()
            .await?;
        if phone_taken {
            invalid!(phone => "Nomor WhatsApp ini sudah digunakan akun panitia lain.");
        }
    }

    let clean_nip = match digits::validate_optional_digits(form.nip.as_deref(), "NIP", 6, 20) {
        Ok(v) => v,
        Err(msg) => invalid!(nip => msg),
    };
    if let Some(ref nip) = clean_nip {
        let nip_taken = User::query()
            .filter(
                User::nip.eq(nip)
                    & User::id.ne(user.id)
                    & (User::user_type.eq("admin") | User::is_super_admin.eq(true)),
            )
            .exists()
            .await?;
        if nip_taken {
            invalid!(nip => "NIP ini sudah terdaftar pada akun panitia lain.");
        }
    }

    let clean_gender = match normalize_gender(form.gender.as_deref()) {
        Ok(g) => g,
        Err(msg) => invalid!(gender => msg),
    };
    let clean_birth_date = match validate_birth_date(form.birth_date) {
        Ok(d) => d,
        Err(msg) => invalid!(birth_date => msg),
    };

    let before = json!({
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "nip": user.nip,
    });

    update!(user {
        name: clean_name,
        email: clean_email,
        phone: clean_phone,
        nip: clean_nip,
        birth_place: clean_opt(form.birth_place),
        birth_date: clean_birth_date,
        gender: clean_gender,
        address: clean_opt(form.address),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "profile.update",
        "User",
        Some(user.id.to_string()),
        format!("Panitia {} memperbarui biodata profil", user.name),
        Some(before),
        Some(json!({
            "name": user.name,
            "email": user.email,
            "phone": user.phone,
            "nip": user.nip,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Biodata profil Anda berhasil disimpan.")?;
    Ok(redirect!(show_admin))
}

pub async fn update_password_admin(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<UpdatePasswordInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let new_hash = check_and_hash_new_password(
        &user,
        &form.current_password,
        &form.password,
        "profile_pwd_admin",
        &request.ip_network().to_string(),
        true,
    )
    .await?;

    update!(user {
        password: new_hash,
        must_change_password: false,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "profile.password_update",
        "User",
        Some(user.id.to_string()),
        format!("Panitia {} memperbarui kata sandi profil", user.email),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    let fresh_cookie = admin_auth::build_admin_cookie(&user, false)?;
    inertia::flash(
        "toast",
        "Kata sandi berhasil diperbarui. Sesi perangkat lain otomatis dikeluarkan demi keamanan.",
    )?;
    Ok(Redirect::to("/admin/profile").with_cookie(fresh_cookie))
}

// ============================================================================
// Applicant Profile (`/portal/profile`)
// ============================================================================

pub async fn show_applicant(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let profile = build_profile_view(&user).await?;
    Ok(inertia::render("Applicant/Profile", props! { profile }))
}

pub async fn avatar_applicant(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    serve_user_avatar(&user).await
}

pub async fn upload_avatar_applicant(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<UploadAvatarInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    save_cropped_avatar(&mut user, &form.avatar, Some(request.ip().to_string())).await?;
    inertia::flash("toast", "Foto profil berhasil diperbarui.")?;
    Ok(redirect!(show_applicant))
}

pub async fn delete_avatar_applicant(
    Authenticated(mut user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Redirect> {
    remove_avatar(&mut user, Some(request.ip().to_string())).await?;
    inertia::flash("toast", "Foto profil berhasil dihapus.")?;
    Ok(redirect!(show_applicant))
}

pub async fn update_applicant(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<UpdateApplicantProfileInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let clean_name = form.name.trim().to_owned();

    let next_email = match form
        .email
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
    {
        Some(email) => {
            let taken = User::query()
                .filter(User::email.eq(&email) & User::id.ne(user.id))
                .exists()
                .await?;
            if taken {
                invalid!(email => "Alamat email ini sudah digunakan akun lain.");
            }
            email
        }
        None => {
            if user.has_real_email() {
                let canonical = user.phone.as_deref().filter(|p| !p.trim().is_empty()).unwrap_or("akun");
                let suffix = lstr::uuid().to_string().replace('-', "");
                format!("wa.{canonical}.{}@pendaftar.spmb.local", &suffix[..16])
            } else {
                user.email.clone()
            }
        }
    };

    // Applicant WA numbers may be shared across siblings/parents (no global unique block)
    let clean_phone = match digits::normalize_optional_wa_phone(form.phone.as_deref(), "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };

    let clean_gender = match normalize_gender(form.gender.as_deref()) {
        Ok(g) => g,
        Err(msg) => invalid!(gender => msg),
    };
    let clean_birth_date = match validate_birth_date(form.birth_date) {
        Ok(d) => d,
        Err(msg) => invalid!(birth_date => msg),
    };
    let clean_birth_place = clean_opt(form.birth_place);
    let clean_address = clean_opt(form.address);
    let clean_school = clean_opt(form.previous_school_name);

    let latest_reg = Registration::query()
        .filter(Registration::user_id.eq(user.id))
        .order_by(Registration::id.desc())
        .first()
        .await?;
    let nisn_locked = latest_reg
        .as_ref()
        .is_some_and(|r| r.status != "draft" && r.status != "revision_required");

    let next_nisn = if nisn_locked {
        user.nisn.clone()
    } else {
        match form.nisn.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(raw) => match digits::validate_digits_only(raw, "NISN", 10, 10) {
                Ok(valid_nisn) => {
                    let user_taken = User::query()
                        .filter(User::nisn.eq(&valid_nisn) & User::id.ne(user.id))
                        .exists()
                        .await?;
                    let reg_taken = if !user_taken {
                        Registration::query()
                            .filter(
                                Registration::nisn.eq(&valid_nisn)
                                    & Registration::user_id.ne(user.id)
                                    & Registration::status.ne("rejected"),
                            )
                            .exists()
                            .await?
                    } else {
                        false
                    };
                    if user_taken || reg_taken {
                        invalid!(nisn => "NISN ini sudah tercatat pada akun peserta lain.");
                    }
                    Some(valid_nisn)
                }
                Err(msg) => invalid!(nisn => msg),
            },
            None => None,
        }
    };

    update!(user {
        name: clean_name.clone(),
        email: next_email,
        phone: clean_phone.clone(),
        previous_school_name: clean_school.clone(),
        nisn: next_nisn.clone(),
        birth_place: clean_birth_place.clone(),
        birth_date: clean_birth_date,
        gender: clean_gender.clone(),
        address: clean_address.clone(),
    })
    .await?;

    // Keep latest editable draft registration synchronized with updated profile biodata
    if let Some(mut reg) = latest_reg {
        if reg.status == "draft" || reg.status == "revision_required" {
            let _ = update!(reg {
                full_name: clean_name,
                phone_wa: clean_phone,
                previous_school_name: clean_school,
                nisn: next_nisn,
                birth_place: clean_birth_place,
                birth_date: clean_birth_date,
                gender: clean_gender,
                address_full: clean_address,
            })
            .await;
        }
    }

    let _ = rbac::record_audit(
        Some(user.id),
        "profile.update",
        "User",
        Some(user.id.to_string()),
        format!("Calon murid {} memperbarui biodata profil", user.name),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Biodata profil Anda berhasil disimpan.")?;
    Ok(redirect!(show_applicant))
}

pub async fn update_password_applicant(
    auth: Auth<User>,
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<UpdatePasswordInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let new_hash = check_and_hash_new_password(
        &user,
        &form.current_password,
        &form.password,
        "profile_pwd_applicant",
        &request.ip_network().to_string(),
        false,
    )
    .await?;

    update!(user { password: new_hash }).await?;

    auth.login(&user).await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "profile.password_update",
        "User",
        Some(user.id.to_string()),
        format!("Calon murid {} memperbarui kata sandi akun", user.name),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Kata sandi akun Anda berhasil diperbarui.")?;
    Ok(redirect!(show_applicant))
}
