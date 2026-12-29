use std::collections::HashMap;

use laravel::auth::Auth;
use laravel::hash::{self, Password, PasswordHash};
use laravel::inertia::{self, Inertia, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::str as lstr;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::actions::{in_app_notifications, rbac, registration as reg_actions, seo};
use crate::http::handlers::applicant;
use crate::http::middleware::last_view;
use crate::jobs;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, AuthOtp, FormConfig, FormField, OTP_PURPOSE_ADMIN_PASSWORD_RESET,
    OTP_PURPOSE_ADMIN_WA_LOGIN, OTP_PURPOSE_PASSWORD_RESET, OTP_PURPOSE_WA_LOGIN, OTP_TTL_MINUTES, PortalContent,
    PortalTypographyView, Registration, SchoolSetting, User, WaveTrack,
};
use crate::support::{admin_auth, digits};

const PENDING_APPLICANT_PICK_KEY: &str = "pending_applicant_pick";
const PENDING_RESET_PICK_KEY: &str = "pending_reset_pick";
const PICKER_TTL_SECS: i64 = 5 * 60;
const MAX_PASSWORD_LOGIN_SHARED_ACCOUNTS: usize = 20;
const MAX_OTP_PICKER_ACCOUNTS: usize = 100;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PendingApplicantPick {
    user_ids: Vec<u64>,
    remember: bool,
    expires_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PendingResetPick {
    user_ids: Vec<u64>,
    password_hash: String,
    expires_at: i64,
}

#[derive(Serialize)]
struct AccountPickerItem {
    id: u64,
    name: String,
    previous_school_name: Option<String>,
    birth_date_label: Option<String>,
    nisn_masked: Option<String>,
    status_label: String,
}

fn format_birth_date_id(date: Date) -> String {
    const MONTHS: [&str; 12] = [
        "Januari",
        "Februari",
        "Maret",
        "April",
        "Mei",
        "Juni",
        "Juli",
        "Agustus",
        "September",
        "Oktober",
        "November",
        "Desember",
    ];
    let m = (date.month() as usize).clamp(1, 12) - 1;
    format!("{} {} {}", date.day(), MONTHS[m], date.year())
}

fn mask_nisn(nisn: &str) -> String {
    let trimmed = nisn.trim();
    if trimmed.len() <= 4 {
        return "****".to_owned();
    }
    let tail = &trimmed[trimmed.len() - 4..];
    format!("••••••{tail}")
}

fn short_status_label(status: &str) -> &'static str {
    match status {
        "draft" => "Belum Lengkap (Draft)",
        "pending_payment" => "Menunggu Pembayaran",
        "submitted" => "Terkirim",
        "under_review" => "Sedang Diperiksa",
        "revision_required" => "Perlu Revisi",
        "verified" => "Terverifikasi",
        "accepted" => "Diterima",
        "reregistered" => "Daftar Ulang Selesai",
        "rejected" => "Ditolak",
        _ => "Belum Mengisi Formulir",
    }
}

async fn build_account_picker_items(users: &[User]) -> laravel::Result<Vec<AccountPickerItem>> {
    let user_ids: Vec<u64> = users.iter().map(|u| u.id).collect();
    let mut latest_reg_by_user: HashMap<u64, Registration> = HashMap::new();
    if !user_ids.is_empty() {
        for reg in Registration::query()
            .filter(Registration::user_id.is_in(&user_ids))
            .order_by(Registration::id.desc())
            .get()
            .await?
        {
            latest_reg_by_user.entry(reg.user_id).or_insert(reg);
        }
    }

    Ok(users
        .iter()
        .map(|u| {
            let reg = latest_reg_by_user.get(&u.id);
            let prev_school = reg
                .and_then(|r| r.previous_school_name.clone())
                .or_else(|| u.previous_school_name.clone());
            let birth_date = reg.and_then(|r| r.birth_date).or(u.birth_date);
            let nisn = reg
                .and_then(|r| r.nisn.as_deref())
                .or(u.nisn.as_deref())
                .filter(|s| !s.trim().is_empty())
                .map(mask_nisn);
            let status_label = reg
                .map(|r| short_status_label(&r.status))
                .unwrap_or("Belum Mengisi Formulir")
                .to_owned();

            AccountPickerItem {
                id: u.id,
                name: u.name.clone(),
                previous_school_name: prev_school,
                birth_date_label: birth_date.map(format_birth_date_id),
                nisn_masked: nisn,
                status_label,
            }
        })
        .collect())
}

#[derive(Serialize)]
struct AuthPageContext {
    form_config: FormConfig,
    portal_typography: PortalTypographyView,
    active_year_name: Option<String>,
    open_wave_name: Option<String>,
    open_wave_free: bool,
    openwa_enabled: bool,
    helpdesk_whatsapp: Option<String>,
    contact_hours: Option<String>,
    previous_school_label: String,
    previous_school_placeholder: String,
    previous_school_help_text: Option<String>,
    full_name_label: String,
    full_name_placeholder: String,
    phone_label: String,
    phone_placeholder: String,
    birth_date_label: String,
    birth_date_placeholder: String,
    birth_date_help_text: Option<String>,
    nisn_label: String,
    nisn_placeholder: String,
}

async fn load_auth_page_context() -> laravel::Result<AuthPageContext> {
    let school = SchoolSetting::current().await?;
    let portal_content = PortalContent::current().await?;
    let chrome = portal_content.chrome_view(&school);
    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;

    let open_wave = if let Some(ref year) = active_year {
        AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(year.id) & AdmissionWave::status.eq("open"))
            .order_by(AdmissionWave::registration_start_date.asc())
            .first()
            .await?
    } else {
        None
    };

    let open_wave_free = open_wave
        .as_ref()
        .is_none_or(|w| !school.payment_module_enabled || !w.is_paid_registration);

    // Single indexed lookup against unique `form_fields.field_key` to keep /daftar synced with Kelola Formulir
    let keys = ["previous_school_name", "full_name", "phone_wa", "birth_date", "nisn"];
    let synced_fields = FormField::query()
        .filter(FormField::field_key.is_in(keys))
        .get()
        .await?;
    let field_by_key = |key: &str| synced_fields.iter().find(|f| f.field_key == key);

    let prev_school = field_by_key("previous_school_name");
    let full_name = field_by_key("full_name");
    let phone_wa = field_by_key("phone_wa");
    let birth_date = field_by_key("birth_date");
    let nisn = field_by_key("nisn");

    Ok(AuthPageContext {
        form_config: school.effective_form_config(),
        portal_typography: portal_content.typography_view(),
        active_year_name: active_year.map(|y| y.name),
        open_wave_name: open_wave.map(|w| w.name),
        open_wave_free,
        openwa_enabled: school.openwa_enabled,
        helpdesk_whatsapp: chrome.helpdesk_whatsapp.or(chrome.topbar_whatsapp),
        contact_hours: chrome.contact_hours,
        previous_school_label: prev_school
            .map(|f| f.label.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Asal Sekolah (SMP / MTs / Sederajat)".to_owned()),
        previous_school_placeholder: prev_school
            .and_then(|f| f.placeholder.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| "Contoh: Nama SMP/MTs asal".to_owned()),
        previous_school_help_text: prev_school
            .and_then(|f| f.help_text.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned),
        full_name_label: full_name
            .map(|f| f.label.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Nama Lengkap Calon Murid".to_owned()),
        full_name_placeholder: full_name
            .and_then(|f| f.placeholder.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| "Sesuai Ijazah / Kartu Keluarga".to_owned()),
        phone_label: phone_wa
            .map(|f| f.label.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Nomor WhatsApp Aktif".to_owned()),
        phone_placeholder: phone_wa
            .and_then(|f| f.placeholder.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| "081234567890".to_owned()),
        birth_date_label: birth_date
            .map(|f| f.label.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Tanggal Lahir".to_owned()),
        birth_date_placeholder: birth_date
            .and_then(|f| f.placeholder.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| "Pilih tanggal lahir...".to_owned()),
        birth_date_help_text: birth_date
            .and_then(|f| f.help_text.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned),
        nisn_label: nisn
            .map(|f| f.label.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "NISN (10 Digit)".to_owned()),
        nisn_placeholder: nisn
            .and_then(|f| f.placeholder.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| "10 digit angka".to_owned()),
    })
}

#[laravel::input]
#[validate(anyone)]
pub struct ApplicantLoginInput {
    #[validate(max_length(190))]
    pub identifier: Option<String>,
    #[transform(lowercase)]
    #[validate(max_length(190))]
    pub email: Option<String>,
    #[serde(default)]
    pub password: Option<Password>,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct AdminLoginInput {
    #[validate(max_length(190))]
    pub identifier: Option<String>,
    #[transform(lowercase)]
    #[validate(max_length(190))]
    pub email: Option<String>,
    #[serde(default)]
    pub password: Option<Password>,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ForceAdminPasswordChangeInput {
    #[validate(required, password, confirmed)]
    pub password: Password,
}

#[laravel::input]
#[validate(anyone)]
pub struct RegisterApplicantInput {
    #[validate(required, max_length(150))]
    pub name: String,
    #[validate(required, max_length(150))]
    pub previous_school_name: String,
    #[validate(required, max_length(32))]
    pub phone: String,
    pub birth_date: Option<Date>,
    #[validate(max_length(20))]
    pub nisn: Option<String>,
    #[transform(lowercase)]
    #[validate(email, max_length(190))]
    pub email: Option<String>,
    #[validate(required, password, confirmed)]
    pub password: Password,
    #[serde(default)]
    pub confirm_shared_phone: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct SelectApplicantAccountInput {
    pub user_id: u64,
}

#[laravel::query]
#[derive(Default)]
pub struct ApplicantAuthPrefillQuery {
    pub tab: Option<String>,
    pub phone: Option<String>,
    pub identifier: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct RequestWaOtpInput {
    #[validate(required, max_length(32))]
    pub phone: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct VerifyWaOtpInput {
    #[validate(required, max_length(32))]
    pub phone: String,
    #[validate(required, max_length(10))]
    pub otp_code: String,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct RequestPasswordResetInput {
    #[validate(required, max_length(64))]
    pub identifier: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ResetPasswordWithOtpInput {
    #[validate(required, max_length(64))]
    pub identifier: String,
    #[validate(required, max_length(10))]
    pub otp_code: String,
    #[validate(required, password, confirmed)]
    pub password: Password,
}

fn mask_phone(phone: &str) -> String {
    let chars: Vec<char> = phone.chars().collect();
    if chars.len() <= 6 {
        return "****".to_owned();
    }
    let head: String = chars[..4].iter().collect();
    let tail: String = chars[chars.len() - 3..].iter().collect();
    format!("{head}****{tail}")
}

/// Resolves all matching applicant accounts from Email, 10-digit NISN, or WhatsApp phone.
async fn find_applicants_by_identifier(raw: &str) -> laravel::Result<Vec<User>> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    if trimmed.contains('@') {
        let email = trimmed.to_ascii_lowercase();
        let found = User::query().filter(User::email.eq(&email)).first().await?;
        return Ok(found.into_iter().collect());
    }

    if digits::is_valid_digits_identifier(trimmed) {
        let stripped = trimmed.strip_prefix('+').unwrap_or(trimmed);

        // 1. Try 10-digit NISN directly on users.nisn (or fallback to registrations.nisn)
        if stripped.len() == 10 {
            if let Some(user) = User::query()
                .filter(User::nisn.eq(stripped) & User::user_type.eq("applicant"))
                .first()
                .await?
            {
                return Ok(vec![user]);
            }
            if let Some(reg) = Registration::query()
                .filter(Registration::nisn.eq(stripped))
                .order_by(Registration::id.desc())
                .first()
                .await?
                && let Some(user) = User::find(reg.user_id).await?
                && user.user_type == "applicant"
            {
                return Ok(vec![user]);
            }
        }

        // 2. Try WhatsApp phone variants (`08...`, `628...`, `+628...`)
        let variants = digits::phone_lookup_variants(trimmed);
        if !variants.is_empty() {
            let users = User::query()
                .filter(User::phone.is_in(&variants) & User::user_type.eq("applicant"))
                .order_by(User::id.asc())
                .limit(MAX_OTP_PICKER_ACCOUNTS as u64)
                .get()
                .await?;
            return Ok(users);
        }
    }

    Ok(Vec::new())
}

#[laravel::auth::page(login)]
pub async fn show_login(Query(q): Query<ApplicantAuthPrefillQuery>, request: Request) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let portal = PortalContent::current().await?;
    let login_desc = format!(
        "Masuk ke Portal Calon Murid SPMB {} untuk melengkapi formulir dan memantau status berkas.",
        school.school_name.trim()
    );
    seo::apply_subpage_head(
        &request,
        &school,
        &portal,
        None,
        &seo::SubpageHeadSpec {
            canonical_path: "/login",
            page_title: "Masuk Akun Calon Murid",
            description: &login_desc,
            force_noindex: false,
            follow_links: true,
        },
    );
    let auth_context = load_auth_page_context().await?;
    let prefill_tab = match q.tab.as_deref() {
        Some("whatsapp") => Some("whatsapp"),
        Some("password") => Some("password"),
        _ => None,
    };
    let prefill_phone = q
        .phone
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(20).collect::<String>());
    let prefill_identifier = q
        .identifier
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(120).collect::<String>());

    Ok(inertia::render(
        "Auth/Login",
        props! {
            authContext => auth_context,
            prefill => json!({
                "tab": prefill_tab,
                "phone": prefill_phone,
                "identifier": prefill_identifier,
            }),
        },
    ))
}

pub async fn show_register(request: Request) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let portal = PortalContent::current().await?;
    let register_desc = format!(
        "Buat akun pendaftaran calon murid baru SPMB {} secara online dan mudah.",
        school.school_name.trim()
    );
    seo::apply_subpage_head(
        &request,
        &school,
        &portal,
        None,
        &seo::SubpageHeadSpec {
            canonical_path: "/daftar",
            page_title: "Daftar Calon Murid Baru",
            description: &register_desc,
            force_noindex: false,
            follow_links: true,
        },
    );
    let auth_context = load_auth_page_context().await?;
    Ok(inertia::render("Auth/Register", props! { authContext => auth_context }))
}

pub async fn show_forgot_password(
    Query(q): Query<ApplicantAuthPrefillQuery>,
    request: Request,
) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let portal = PortalContent::current().await?;
    let forgot_desc = format!(
        "Atur ulang kata sandi akun Portal Calon Murid SPMB {}.",
        school.school_name.trim()
    );
    seo::apply_subpage_head(
        &request,
        &school,
        &portal,
        None,
        &seo::SubpageHeadSpec {
            canonical_path: "/lupa-sandi",
            page_title: "Lupa Kata Sandi",
            description: &forgot_desc,
            force_noindex: true,
            follow_links: true,
        },
    );
    let auth_context = load_auth_page_context().await?;
    let prefill_identifier = q
        .identifier
        .as_deref()
        .or(q.phone.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(120).collect::<String>());

    Ok(inertia::render(
        "Auth/ForgotPassword",
        props! {
            authContext => auth_context,
            prefill => json!({
                "identifier": prefill_identifier,
            }),
        },
    ))
}

pub async fn show_admin_login() -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let admin_wa_otp_available = school.admin_wa_otp_enabled && school.openwa_enabled;
    let admin_reset_available = school.admin_wa_password_reset_enabled && school.openwa_enabled;
    Ok(inertia::render(
        "Auth/AdminLogin",
        props! {
            adminWaOtpAvailable => admin_wa_otp_available,
            adminPasswordResetAvailable => admin_reset_available,
        },
    ))
}

pub async fn show_admin_forgot_password() -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let admin_reset_available = school.admin_wa_password_reset_enabled && school.openwa_enabled;
    Ok(inertia::render(
        "Auth/AdminForgotPassword",
        props! {
            adminResetAvailable => admin_reset_available,
        },
    ))
}

pub async fn register(auth: Auth<User>, input: ValidRequest<RegisterApplicantInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();

    let clean_school = form.previous_school_name.trim().to_owned();
    if clean_school.len() < 3 {
        invalid!(previous_school_name => "Nama asal sekolah minimal 3 karakter.");
    }

    let today_date = laravel::now().date();
    let clean_birth_date = match form.birth_date {
        Some(d) => {
            if d.year() < 1980 || d > today_date {
                invalid!(birth_date => "Tanggal lahir tidak valid. Pilih tanggal sesuai Akta Kelahiran atau Kartu Keluarga.");
            }
            Some(d)
        }
        None => {
            if form_config.register_show_birth_date && form_config.register_require_birth_date {
                invalid!(birth_date => "Tanggal lahir wajib diisi sesuai Akta Kelahiran atau Kartu Keluarga.");
            }
            None
        }
    };

    let canonical_phone = match digits::normalize_wa_phone(&form.phone, "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };

    let clean_nisn = match form.nisn.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => match digits::validate_digits_only(raw, "NISN", 10, 10) {
            Ok(valid_nisn) => {
                let nisn_user_taken = User::query().filter(User::nisn.eq(&valid_nisn)).exists().await?;
                let nisn_reg_taken = if !nisn_user_taken {
                    Registration::query()
                        .filter(Registration::nisn.eq(&valid_nisn) & Registration::status.ne("rejected"))
                        .exists()
                        .await?
                } else {
                    false
                };
                if nisn_user_taken || nisn_reg_taken {
                    let _ = inertia::flash(
                        "register_recovery",
                        json!({
                            "reason": "nisn_exists",
                            "identifier": valid_nisn,
                            "phone": canonical_phone,
                            "masked_phone": mask_phone(&canonical_phone),
                            "can_continue_shared_phone": false,
                            "openwa_otp_available": school.openwa_enabled && form_config.allow_wa_otp_login,
                            "password_reset_available": school.openwa_enabled && form_config.allow_wa_password_reset,
                        }),
                    );
                    invalid!(nisn => "NISN ini sudah tercatat sebelumnya dan aman tersimpan. Anda tidak perlu mendaftar ulang — silakan masuk ke akun Anda.");
                }
                Some(valid_nisn)
            }
            Err(msg) => invalid!(nisn => msg),
        },
        None => None,
    };

    let clean_email = match form
        .email
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
    {
        Some(email) => {
            let taken = User::query().filter(User::email.eq(&email)).exists().await?;
            if taken {
                let _ = inertia::flash(
                    "register_recovery",
                    json!({
                        "reason": "email_exists",
                        "identifier": email,
                        "phone": canonical_phone,
                        "masked_phone": mask_phone(&canonical_phone),
                        "can_continue_shared_phone": false,
                        "openwa_otp_available": school.openwa_enabled && form_config.allow_wa_otp_login,
                        "password_reset_available": school.openwa_enabled && form_config.allow_wa_password_reset,
                    }),
                );
                invalid!(email => "Alamat email ini sudah tercatat pada akun sebelumnya. Anda tidak perlu mendaftar dari awal — silakan masuk atau atur ulang kata sandi.");
            }
            email
        }
        None => {
            if form_config.register_show_email && form_config.register_require_email {
                invalid!(email => "Alamat email wajib diisi.");
            }
            let suffix = lstr::uuid().to_string().replace('-', "");
            format!("wa.{}.{}@pendaftar.spmb.local", canonical_phone, &suffix[..16])
        }
    };

    // Shared WA check ONLY counts applicant accounts (so admin/committee parents' children register smoothly)
    let phone_variants = digits::phone_lookup_variants(&canonical_phone);
    let existing_wa_count = User::query()
        .filter(User::phone.is_in(&phone_variants) & User::user_type.eq("applicant"))
        .count()
        .await?;

    if existing_wa_count > 0 {
        let is_collective = form_config.is_unlimited_wa_phone(&canonical_phone);
        let max_cap = form_config.max_accounts_per_phone;
        let under_cap = is_collective || max_cap == 0 || existing_wa_count < u64::from(max_cap);
        let allowed_shared = form_config.allow_shared_wa_registration && under_cap;

        if !form_config.allow_shared_wa_registration {
            let _ = inertia::flash(
                "register_recovery",
                json!({
                    "reason": "phone_shared_disabled",
                    "phone": canonical_phone,
                    "masked_phone": mask_phone(&canonical_phone),
                    "existing_count": existing_wa_count,
                    "can_continue_shared_phone": false,
                    "openwa_otp_available": school.openwa_enabled && form_config.allow_wa_otp_login,
                    "password_reset_available": school.openwa_enabled && form_config.allow_wa_password_reset,
                }),
            );
            invalid!(phone => "Nomor WhatsApp ini sudah terdaftar. Jika lupa sandi atau ingin melengkapi data, silakan pilih salah satu tombol bantuan tepat di bawah ini.");
        }

        if !under_cap {
            let _ = inertia::flash(
                "register_recovery",
                json!({
                    "reason": "phone_limit_reached",
                    "phone": canonical_phone,
                    "masked_phone": mask_phone(&canonical_phone),
                    "existing_count": existing_wa_count,
                    "max_accounts": max_cap,
                    "can_continue_shared_phone": false,
                    "openwa_otp_available": school.openwa_enabled && form_config.allow_wa_otp_login,
                    "password_reset_available": school.openwa_enabled && form_config.allow_wa_password_reset,
                }),
            );
            invalid!(phone => format!(
                "Nomor WhatsApp ini sudah dipakai untuk {max_cap} akun peserta. Hubungi panitia SPMB jika mendaftarkan secara kolektif (guru / wali asrama)."
            ));
        }

        if !form.confirm_shared_phone {
            let _ = inertia::flash(
                "register_recovery",
                json!({
                    "reason": "phone_shared_prompt",
                    "phone": canonical_phone,
                    "masked_phone": mask_phone(&canonical_phone),
                    "existing_count": existing_wa_count,
                    "is_collective_phone": is_collective,
                    "max_accounts": max_cap,
                    "can_continue_shared_phone": allowed_shared,
                    "openwa_otp_available": school.openwa_enabled && form_config.allow_wa_otp_login,
                    "password_reset_available": school.openwa_enabled && form_config.allow_wa_password_reset,
                }),
            );
            invalid!(phone => "Nomor WhatsApp ini sudah pernah digunakan. Pilih masuk ke akun sebelumnya atau klik 'Ya, Daftar Anak / Peserta Lain' tepat di bawah ini.");
        }
    }

    let user = create!(User {
        name: form.name.trim().to_owned(),
        email: clean_email,
        phone: Some(canonical_phone.clone()),
        previous_school_name: Some(clean_school.clone()),
        birth_date: clean_birth_date,
        nisn: clean_nisn.clone(),
        user_type: "applicant".to_owned(),
        is_super_admin: false,
        is_active: true,
        password: &form.password,
    })
    .await?;

    // Immediately persist a draft row in `registrations` so the applicant shows up in the committee panel
    // even if they stop right after creating their account.
    let mut created_draft_id: Option<u64> = None;
    let mut created_track_name: Option<String> = None;
    if let Some(active_year) = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?
    {
        let open_wave = AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(active_year.id) & AdmissionWave::status.eq("open"))
            .order_by(AdmissionWave::registration_start_date.asc())
            .order_by(AdmissionWave::id.asc())
            .first()
            .await?;
        let active_tracks = AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(active_year.id) & AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .order_by(AdmissionTrack::id.asc())
            .get()
            .await?;
        let track_ids: Vec<u64> = active_tracks.iter().map(|t| t.id).collect();
        let wave_links = WaveTrack::wave_ids_by_track(&track_ids).await?;
        let default_track = open_wave.as_ref().and_then(|wave| {
            active_tracks.into_iter().find(|track| match wave_links.get(&track.id) {
                None => true,
                Some(allowed) => allowed.is_empty() || allowed.contains(&wave.id),
            })
        });

        if let (Some(wave), Some(track)) = (open_wave, default_track) {
            created_track_name = Some(track.name.clone());
            if let Ok(draft) = create!(Registration {
                qr_token: reg_actions::generate_qr_token(),
                user_id: user.id,
                wave_id: wave.id,
                track_id: track.id,
                status: "draft".to_owned(),
                input_source: "online".to_owned(),
                full_name: user.name.clone(),
                nisn: clean_nisn,
                birth_date: clean_birth_date,
                phone_wa: Some(canonical_phone.clone()),
                previous_school_name: Some(clean_school.clone()),
            })
            .await
            {
                created_draft_id = Some(draft.id);
            }
        }
    }

    auth.login(&user).await?;

    let _ = jobs::notify_committee_new_applicant(
        &school,
        jobs::NewApplicantAlertPayload {
            event_kind: "register",
            registration_id: created_draft_id,
            full_name: &user.name,
            previous_school: Some(&clean_school),
            phone_wa: Some(&canonical_phone),
            registration_number: None,
            track_name: created_track_name.as_deref(),
            major_name: None,
            status_label: "Draft (Belum Lengkap)",
        },
    )
    .await;

    let _ = in_app_notifications::notify_admins(in_app_notifications::AdminNotificationInput {
        permission_key: Some("registrations.view"),
        major_ids: &[],
        exclude_user_id: None,
        category: "applicant_registered",
        severity: "info",
        title: format!("Pendaftar Baru: {}", user.name),
        body: format!(
            "Akun awal dibuat dari {} (WA: {}). Menunggu kelengkapan formulir & pilihan jurusan.",
            clean_school, canonical_phone
        ),
        action_url: created_draft_id
            .map(|id| format!("/admin/registrations/{id}"))
            .or_else(|| Some("/admin/registrations".to_owned())),
        entity_type: Some("Registration"),
        entity_id: created_draft_id,
    })
    .await;

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.register_applicant",
        "User",
        Some(user.id.to_string()),
        format!(
            "Calon murid baru mendaftar akun: {} (WA: {}, Asal: {})",
            user.name, canonical_phone, clean_school
        ),
        None,
        Some(json!({
            "shared_wa_confirmed": existing_wa_count > 0,
            "existing_wa_count": existing_wa_count,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "sweet_alert",
        json!({
            "icon": "success",
            "title": "Data Awal Tersimpan!",
            "message": format!("Selamat datang, {}. Data Anda sudah tercatat aman — silakan lanjutkan mengisi formulir dan memilih jurusan.", user.name),
            "badge": "Calon Murid",
            "timer": 3000,
        }),
    )?;

    Ok(redirect!(applicant::portal::index))
}

async fn finish_applicant_login(
    auth: &Auth<User>,
    mut user: User,
    remember: bool,
    audit_action: &str,
    audit_desc: String,
    request: &Request,
) -> laravel::Result<Redirect> {
    auth.login(&user).remember(remember).await?;

    update!(user {
        last_login_at: Some(laravel::now()),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        audit_action,
        "User",
        Some(user.id.to_string()),
        audit_desc,
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "sweet_alert",
        json!({
            "icon": "success",
            "title": "Login Berhasil!",
            "message": format!(
                "Selamat datang kembali, {}. Mengarahkan ke portal pendaftaran Anda.",
                user.name
            ),
            "badge": "Calon Murid",
            "timer": 2800,
        }),
    )?;

    let explicit_intended = request
        .session()
        .ok()
        .and_then(|s| s.pull::<String>(last_view::APPLICANT_INTENDED_SESSION_KEY));

    if let Some(raw_intended) = explicit_intended
        && let Some(safe_intended) = last_view::resolve_safe_intended_url(&user, &raw_intended, false).await?
    {
        if let Ok(session) = request.session() {
            session.put(last_view::APPLICANT_LAST_VIEW_SESSION_KEY, &safe_intended);
        }
        return Ok(Redirect::to(safe_intended));
    }

    let has_framework_intended = request
        .session()
        .ok()
        .is_some_and(|s| s.has("url.intended") || s.has("_intended") || s.has("intended"));

    if has_framework_intended {
        return Ok(Redirect::intended(applicant::portal::index, ()));
    }

    let target = last_view::resolve_safe_last_view_url(&user, false).await?;
    if let Ok(session) = request.session() {
        session.put(last_view::APPLICANT_LAST_VIEW_SESSION_KEY, &target);
    }
    Ok(Redirect::to(target))
}

/// Public Flexible Applicant Login (`POST /login`).
/// Accepts WhatsApp number (`08...`/`628...`), 10-digit NISN, or Email + Password.
/// Strictly accepts `applicant` accounts only and never leaks or logs in Admin/Committee accounts.
pub async fn login(auth: Auth<User>, input: ValidRequest<ApplicantLoginInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let used_legacy_email_field = form.identifier.is_none() && form.email.is_some();

    let raw_identifier = form
        .identifier
        .as_deref()
        .or(form.email.as_deref())
        .map(str::trim)
        .unwrap_or("");

    let mut errors = laravel::validation::InvalidInput::new();
    if raw_identifier.is_empty() {
        let field = if used_legacy_email_field { "email" } else { "identifier" };
        errors.add(field, "Nomor WhatsApp, NISN, atau alamat email wajib diisi.");
    }
    let Some(password) = form.password else {
        errors.add("password", "Kolom kata sandi wajib diisi.");
        return Err(errors.into());
    };
    if !errors.is_empty() {
        return Err(errors.into());
    }

    let throttle_key = format!(
        "applicant_login:{}|{}",
        raw_identifier.to_ascii_lowercase(),
        request.ip_network()
    );

    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(5)).await? {
        let secs = err.retry_after().as_secs().max(1);
        let msg = format!("Terlalu banyak percobaan masuk. Silakan coba lagi dalam {secs} detik.");
        if used_legacy_email_field {
            invalid!(email => msg);
        }
        invalid!(identifier => msg);
    }

    let candidates = find_applicants_by_identifier(raw_identifier).await?;
    let applicant_candidates: Vec<User> = candidates
        .into_iter()
        .filter(|u| !u.is_super_admin && u.user_type == "applicant")
        .collect();

    if applicant_candidates.len() > MAX_PASSWORD_LOGIN_SHARED_ACCOUNTS {
        let msg = "Nomor WhatsApp ini terdaftar untuk banyak peserta kolektif. Silakan masuk menggunakan NISN anak atau pilih tab Masuk via WA (OTP) agar lebih mudah.";
        if used_legacy_email_field {
            invalid!(email => msg);
        }
        invalid!(identifier => msg);
    }

    let mut matched_active: Vec<User> = Vec::new();
    let mut matched_inactive = false;

    if applicant_candidates.is_empty() {
        // Constant-time mitigation against timing oracle
        let _ = auth
            .validate("__nonexistent_spmb_user__@invalid.local", &password)
            .await?;
    } else {
        for cand in applicant_candidates {
            if hash::check(&password, &cand.password).await {
                if cand.is_active {
                    matched_active.push(cand);
                } else {
                    matched_inactive = true;
                }
            }
        }
    }

    if matched_active.is_empty() {
        if matched_inactive {
            let msg = "Akun peserta Anda sedang dinonaktifkan. Hubungi panitia SPMB.";
            if used_legacy_email_field {
                invalid!(email => msg);
            }
            invalid!(identifier => msg);
        }
        let msg = "Nomor WhatsApp / NISN / email atau kata sandi tidak sesuai dengan data akun peserta.";
        if used_legacy_email_field {
            invalid!(email => msg);
        }
        invalid!(identifier => msg);
    }

    let _ = rate_limit::clear(&throttle_key).await;

    if matched_active.len() > 1 {
        let user_ids: Vec<u64> = matched_active.iter().map(|u| u.id).collect();
        let expires_at = laravel::now().timestamp().as_second().saturating_add(PICKER_TTL_SECS);
        if let Ok(session) = request.session() {
            session.put(
                PENDING_APPLICANT_PICK_KEY,
                PendingApplicantPick {
                    user_ids,
                    remember: form.remember,
                    expires_at,
                },
            );
        }
        let picker_items = build_account_picker_items(&matched_active).await?;
        inertia::flash(
            "account_picker",
            json!({
                "reason": "password_login",
                "accounts": picker_items,
            }),
        )?;
        return Ok(Redirect::back());
    }

    let user = matched_active.remove(0);
    let desc = format!("Login peserta berhasil untuk {} ({})", user.name, raw_identifier);
    finish_applicant_login(&auth, user, form.remember, "auth.applicant_login", desc, &request).await
}

/// Complete login when a verified parent/guardian/teacher chooses one student account (`POST /login/select-account`).
pub async fn select_applicant_account(
    auth: Auth<User>,
    input: ValidRequest<SelectApplicantAccountInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let Ok(session) = request.session() else {
        invalid!(user_id => "Sesi pemilihan akun tidak tersedia. Silakan masuk kembali.");
    };

    let Some(pending) = session.get::<PendingApplicantPick>(PENDING_APPLICANT_PICK_KEY) else {
        invalid!(user_id => "Waktu pemilihan akun sudah habis. Silakan masuk kembali.");
    };

    if pending.expires_at <= laravel::now().timestamp().as_second() {
        session.forget(PENDING_APPLICANT_PICK_KEY);
        invalid!(user_id => "Waktu pemilihan akun sudah habis. Silakan masuk kembali.");
    }

    if !pending.user_ids.contains(&form.user_id) {
        invalid!(user_id => "Pilihan akun peserta tidak valid untuk sesi ini.");
    }

    let Some(user) = User::find(form.user_id).await? else {
        session.forget(PENDING_APPLICANT_PICK_KEY);
        invalid!(user_id => "Akun peserta tidak ditemukan.");
    };

    if !user.is_applicant_user() {
        session.forget(PENDING_APPLICANT_PICK_KEY);
        invalid!(user_id => "Akun peserta sedang dinonaktifkan. Hubungi panitia SPMB.");
    }

    session.forget(PENDING_APPLICANT_PICK_KEY);

    let desc = format!("Login peserta via pemilih akun WA bersama berhasil untuk {}", user.name);
    finish_applicant_login(
        &auth,
        user,
        pending.remember,
        "auth.applicant_login_picker",
        desc,
        &request,
    )
    .await
}

/// Request 6-digit WhatsApp OTP for passwordless applicant login (`POST /login/whatsapp/request`).
pub async fn request_wa_login_otp(input: ValidRequest<RequestWaOtpInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();

    if !form_config.allow_wa_otp_login || !school.openwa_enabled {
        invalid!(phone => "Layanan masuk dengan kode OTP WhatsApp sedang tidak diaktifkan sekolah. Gunakan tab Masuk dengan Sandi atau hubungi panitia.");
    }

    let canonical_phone = match digits::normalize_wa_phone(&form.phone, "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };

    let throttle_key = format!("wa_otp_login_req:{canonical_phone}|{}", request.ip_network());
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(3)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(phone => format!("Terlalu banyak permintaan kode OTP. Tunggu {secs} detik lagi."));
    }

    let cooldown = AuthOtp::cooldown_remaining_secs(&canonical_phone, OTP_PURPOSE_WA_LOGIN).await?;
    if cooldown > 0 {
        invalid!(phone => format!("Kode OTP baru saja dikirim. Silakan tunggu {cooldown} detik sebelum meminta ulang."));
    }

    let variants = digits::phone_lookup_variants(&canonical_phone);
    let all_users = User::query()
        .filter(User::phone.is_in(&variants) & User::user_type.eq("applicant"))
        .order_by(User::id.asc())
        .limit(MAX_OTP_PICKER_ACCOUNTS as u64)
        .get()
        .await?;

    if all_users.is_empty() {
        invalid!(phone => "Nomor WhatsApp belum terdaftar sebagai akun calon murid. Silakan daftar terlebih dahulu.");
    }

    let active_users: Vec<&User> = all_users.iter().filter(|u| u.is_active).collect();
    let Some(anchor_user) = active_users.first().copied() else {
        invalid!(phone => "Akun peserta Anda sedang dinonaktifkan. Hubungi panitia SPMB.");
    };

    let (_otp_rec, plain_code) = AuthOtp::issue(
        anchor_user.id,
        OTP_PURPOSE_WA_LOGIN,
        &canonical_phone,
        Some(request.ip().to_string()),
    )
    .await?;

    let recipient_note = if active_users.len() > 1 {
        format!("{} akun peserta terdaftar", active_users.len())
    } else {
        anchor_user.name.clone()
    };

    let message = format!(
        "Kode OTP Masuk {} ({}): *{}*\n\nBerlaku selama {} menit. Jangan berikan kode ini kepada siapa pun termasuk pihak yang mengaku panitia.",
        school.school_name, recipient_note, plain_code, OTP_TTL_MINUTES
    );

    let _ = jobs::queue_whatsapp_message(
        Some("auth_otp_login"),
        &canonical_phone,
        Some(&recipient_note),
        None,
        message,
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Kode OTP 6 digit telah dikirim ke WhatsApp {}.",
            mask_phone(&canonical_phone)
        ),
    )?;
    inertia::flash(
        "wa_otp_sent",
        json!({
            "phone": canonical_phone,
            "masked": mask_phone(&canonical_phone),
            "cooldown": 60,
        }),
    )?;

    Ok(Redirect::back())
}

/// Verify 6-digit WhatsApp OTP and sign applicant in (or show student picker if shared WA) (`POST /login/whatsapp/verify`).
pub async fn verify_wa_login_otp(auth: Auth<User>, input: ValidRequest<VerifyWaOtpInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let canonical_phone = match digits::normalize_wa_phone(&form.phone, "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };
    let clean_code = match digits::validate_digits_only(&form.otp_code, "Kode OTP", 6, 6) {
        Ok(c) => c,
        Err(msg) => invalid!(otp_code => msg),
    };

    let throttle_key = format!("wa_otp_login_verify:{canonical_phone}|{}", request.ip_network());
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(10)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(otp_code => format!("Terlalu banyak percobaan verifikasi. Coba lagi dalam {secs} detik."));
    }

    let variants = digits::phone_lookup_variants(&canonical_phone);
    let mut active_users = User::query()
        .filter(User::phone.is_in(&variants) & User::user_type.eq("applicant") & User::is_active.eq(true))
        .order_by(User::id.asc())
        .limit(MAX_OTP_PICKER_ACCOUNTS as u64)
        .get()
        .await?;

    if active_users.is_empty() {
        invalid!(otp_code => "Kode OTP tidak valid atau akun tidak ditemukan.");
    }

    if let Err(err_msg) =
        AuthOtp::verify_and_consume_for_phone(&canonical_phone, OTP_PURPOSE_WA_LOGIN, &clean_code).await?
    {
        invalid!(otp_code => err_msg);
    }
    let _ = AuthOtp::invalidate_for_phone(&canonical_phone, OTP_PURPOSE_WA_LOGIN).await;
    let _ = rate_limit::clear(&throttle_key).await;

    if active_users.len() > 1 {
        let user_ids: Vec<u64> = active_users.iter().map(|u| u.id).collect();
        let expires_at = laravel::now().timestamp().as_second().saturating_add(PICKER_TTL_SECS);
        if let Ok(session) = request.session() {
            session.put(
                PENDING_APPLICANT_PICK_KEY,
                PendingApplicantPick {
                    user_ids,
                    remember: form.remember,
                    expires_at,
                },
            );
        }
        let picker_items = build_account_picker_items(&active_users).await?;
        inertia::flash(
            "account_picker",
            json!({
                "reason": "wa_otp",
                "accounts": picker_items,
            }),
        )?;
        return Ok(Redirect::back());
    }

    let user = active_users.remove(0);
    let desc = format!(
        "Login peserta melalui OTP WhatsApp berhasil untuk {} ({})",
        user.name, canonical_phone
    );
    finish_applicant_login(
        &auth,
        user,
        form.remember,
        "auth.applicant_wa_otp_login",
        desc,
        &request,
    )
    .await
}

/// Request 6-digit WhatsApp OTP to reset forgotten applicant password (`POST /lupa-sandi/request`).
pub async fn request_password_reset_otp(input: ValidRequest<RequestPasswordResetInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();

    if !form_config.allow_wa_password_reset || !school.openwa_enabled {
        invalid!(identifier => "Layanan pemulihan sandi via WhatsApp otomatis sedang tidak aktif. Silakan hubungi panitia melalui WhatsApp Helpdesk.");
    }

    let raw_id = form.identifier.trim();
    let throttle_key = format!("wa_reset_req:{}|{}", raw_id.to_ascii_lowercase(), request.ip_network());
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(3)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(identifier => format!("Terlalu banyak permintaan pemulihan sandi. Tunggu {secs} detik lagi."));
    }

    let candidates = find_applicants_by_identifier(raw_id).await?;
    let active_users: Vec<User> = candidates.into_iter().filter(User::is_applicant_user).collect();

    let Some(anchor_user) = active_users.first() else {
        invalid!(identifier => "Akun calon murid tidak ditemukan. Pastikan Nomor WhatsApp atau NISN sudah benar.");
    };

    let Some(ref raw_phone) = anchor_user.phone else {
        invalid!(identifier => "Akun ini belum memiliki nomor WhatsApp terdaftar. Silakan hubungi panitia SPMB.");
    };
    let canonical_phone = digits::normalize_wa_phone(raw_phone, "Nomor WhatsApp").unwrap_or_else(|_| raw_phone.clone());

    let cooldown = AuthOtp::cooldown_remaining_secs(&canonical_phone, OTP_PURPOSE_PASSWORD_RESET).await?;
    if cooldown > 0 {
        invalid!(identifier => format!("Kode pemulihan baru saja dikirim. Silakan tunggu {cooldown} detik lagi."));
    }

    let (_otp_rec, plain_code) = AuthOtp::issue(
        anchor_user.id,
        OTP_PURPOSE_PASSWORD_RESET,
        &canonical_phone,
        Some(request.ip().to_string()),
    )
    .await?;

    let recipient_note = if active_users.len() > 1 {
        format!("{} akun peserta terdaftar", active_users.len())
    } else {
        anchor_user.name.clone()
    };

    let message = format!(
        "Kode Pemulihan Kata Sandi {} ({}): *{}*\n\nBerlaku selama {} menit. Abaikan pesan ini jika Anda tidak meminta pengaturan ulang kata sandi.",
        school.school_name, recipient_note, plain_code, OTP_TTL_MINUTES
    );

    let _ = jobs::queue_whatsapp_message(
        Some("auth_otp_reset"),
        &canonical_phone,
        Some(&recipient_note),
        None,
        message,
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Kode pemulihan 6 digit telah dikirim ke WhatsApp {}.",
            mask_phone(&canonical_phone)
        ),
    )?;
    inertia::flash(
        "reset_otp_sent",
        json!({
            "identifier": raw_id,
            "masked": mask_phone(&canonical_phone),
            "cooldown": 60,
        }),
    )?;

    Ok(Redirect::back())
}

/// Verify WhatsApp OTP and set new applicant password (or show account picker if shared WA) (`POST /lupa-sandi/reset`).
pub async fn reset_password_with_otp(input: ValidRequest<ResetPasswordWithOtpInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let raw_id = form.identifier.trim();

    let clean_code = match digits::validate_digits_only(&form.otp_code, "Kode OTP", 6, 6) {
        Ok(c) => c,
        Err(msg) => invalid!(otp_code => msg),
    };

    let throttle_key = format!(
        "wa_reset_verify:{}|{}",
        raw_id.to_ascii_lowercase(),
        request.ip_network()
    );
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(10)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(otp_code => format!("Terlalu banyak percobaan. Coba lagi dalam {secs} detik."));
    }

    let candidates = find_applicants_by_identifier(raw_id).await?;
    let mut active_users: Vec<User> = candidates.into_iter().filter(User::is_applicant_user).collect();

    if active_users.is_empty() {
        invalid!(identifier => "Akun calon murid tidak ditemukan atau sedang dinonaktifkan.");
    }

    let Some(raw_phone) = active_users[0].phone.clone() else {
        invalid!(identifier => "Akun ini belum memiliki nomor WhatsApp terdaftar.");
    };
    let canonical_phone =
        digits::normalize_wa_phone(&raw_phone, "Nomor WhatsApp").unwrap_or_else(|_| raw_phone.clone());

    if let Err(err_msg) =
        AuthOtp::verify_and_consume_for_phone(&canonical_phone, OTP_PURPOSE_PASSWORD_RESET, &clean_code).await?
    {
        invalid!(otp_code => err_msg);
    }
    let _ = AuthOtp::invalidate_for_phone(&canonical_phone, OTP_PURPOSE_PASSWORD_RESET).await;
    let _ = rate_limit::clear(&throttle_key).await;

    let new_hash = hash::make(&form.password).await?;

    if active_users.len() > 1 {
        let user_ids: Vec<u64> = active_users.iter().map(|u| u.id).collect();
        let expires_at = laravel::now().timestamp().as_second().saturating_add(PICKER_TTL_SECS);
        if let Ok(session) = request.session() {
            session.put(
                PENDING_RESET_PICK_KEY,
                PendingResetPick {
                    user_ids,
                    password_hash: new_hash.into_string(),
                    expires_at,
                },
            );
        }
        let picker_items = build_account_picker_items(&active_users).await?;
        inertia::flash(
            "reset_account_picker",
            json!({
                "accounts": picker_items,
            }),
        )?;
        return Ok(Redirect::back());
    }

    let mut user = active_users.remove(0);
    update!(user {
        password: new_hash,
        must_change_password: false,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.applicant_password_reset",
        "User",
        Some(user.id.to_string()),
        format!("Peserta {} mengatur ulang kata sandi via OTP WhatsApp", user.name),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        "Kata sandi baru berhasil disimpan. Silakan masuk menggunakan kata sandi baru Anda.",
    )?;

    Ok(Redirect::to("/login").with(
        "status",
        "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.",
    ))
}

/// Complete password reset when a verified shared-WA holder selects which student's password to update.
pub async fn select_password_reset_account(
    input: ValidRequest<SelectApplicantAccountInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let Ok(session) = request.session() else {
        invalid!(user_id => "Sesi pemulihan tidak tersedia. Silakan ulangi proses lupa kata sandi.");
    };

    let Some(pending) = session.get::<PendingResetPick>(PENDING_RESET_PICK_KEY) else {
        invalid!(user_id => "Waktu pemilihan akun sudah habis. Silakan ulangi proses lupa kata sandi.");
    };

    if pending.expires_at <= laravel::now().timestamp().as_second() {
        session.forget(PENDING_RESET_PICK_KEY);
        invalid!(user_id => "Waktu pemilihan akun sudah habis. Silakan ulangi proses lupa kata sandi.");
    }

    if !pending.user_ids.contains(&form.user_id) {
        invalid!(user_id => "Pilihan akun peserta tidak valid untuk sesi ini.");
    }

    let Some(mut user) = User::find(form.user_id).await? else {
        session.forget(PENDING_RESET_PICK_KEY);
        invalid!(user_id => "Akun peserta tidak ditemukan.");
    };

    if !user.is_applicant_user() {
        session.forget(PENDING_RESET_PICK_KEY);
        invalid!(user_id => "Akun peserta sedang dinonaktifkan. Hubungi panitia SPMB.");
    }

    let hash_to_apply = PasswordHash::from(pending.password_hash);
    session.forget(PENDING_RESET_PICK_KEY);

    update!(user {
        password: hash_to_apply,
        must_change_password: false,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.applicant_password_reset_picker",
        "User",
        Some(user.id.to_string()),
        format!(
            "Peserta {} mengatur ulang kata sandi via pemilih akun OTP WhatsApp",
            user.name
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Kata sandi baru untuk {} berhasil disimpan. Silakan masuk.", user.name),
    )?;

    Ok(Redirect::to("/login").with(
        "status",
        format!(
            "Kata sandi untuk {} berhasil diperbarui. Silakan masuk dengan kata sandi baru.",
            user.name
        ),
    ))
}

/// Public Applicant Logout (`POST /logout`).
/// Invalidates only the applicant session (`spmb_session`) and leaves any Admin cookie untouched.
pub async fn logout(auth: Auth<User>, inertia: Inertia, request: Request) -> laravel::Result<Redirect> {
    if let Some(user) = auth.user().await? {
        let _ = rbac::record_audit(
            Some(user.id),
            "auth.applicant_logout",
            "User",
            Some(user.id.to_string()),
            format!("Logout peserta oleh {}", user.email),
            None,
            None,
            Some(request.ip().to_string()),
        )
        .await;
    }

    if let Ok(session) = request.session() {
        session.forget(last_view::APPLICANT_LAST_VIEW_SESSION_KEY);
        session.forget(last_view::APPLICANT_INTENDED_SESSION_KEY);
    }

    auth.logout().await?;
    inertia.clear_history();

    Ok(redirect!(show_login))
}

pub async fn show_admin_force_password_change(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    if !user.must_change_password {
        return Ok(Response::new(Redirect::to("/admin")));
    }

    Ok(inertia::render(
        "Admin/Auth/ForcePasswordChange",
        props! {
            defaultPasswordRule => "Minimal 8 karakter dan tidak boleh sama dengan password default.",
        },
    )
    .into_response())
}

pub async fn submit_admin_force_password_change(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<ForceAdminPasswordChangeInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let default_hash = hash::make(crate::http::handlers::admin::admins::DEFAULT_ADMIN_PASSWORD).await?;
    if hash::check(&form.password, &default_hash).await {
        invalid!(password => "Kata sandi baru tidak boleh sama dengan kata sandi default (12345678).");
    }

    if hash::check(&form.password, &user.password).await {
        invalid!(password => "Kata sandi baru harus berbeda dari kata sandi sebelumnya.");
    }

    let new_hash = hash::make(&form.password).await?;
    update!(user {
        password: new_hash,
        must_change_password: false,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.admin_force_password_change",
        "User",
        Some(user.id.to_string()),
        format!(
            "Panitia {} menyelesaikan penggantian kata sandi wajib login pertama",
            user.email
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "sweet_alert",
        json!({
            "icon": "success",
            "title": "Kata Sandi Diperbarui!",
            "message": format!("Terima kasih, {}. Akun Anda kini aman dan siap digunakan.", user.name),
            "badge": "Keamanan Akun",
            "timer": 2800,
        }),
    )?;

    let fresh_cookie = admin_auth::build_admin_cookie_for_request(&user, false, &request)?;

    Ok(Redirect::to("/admin").with_cookie(fresh_cookie))
}

async fn finish_admin_login(
    mut user: User,
    remember: bool,
    audit_action: &str,
    audit_description: String,
    request: &Request,
) -> laravel::Result<Redirect> {
    update!(user {
        last_login_at: Some(laravel::now()),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        audit_action,
        "User",
        Some(user.id.to_string()),
        audit_description,
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    let admin_cookie = admin_auth::build_admin_cookie_for_request(&user, remember, request)?;

    if user.must_change_password {
        inertia::flash(
            "toast",
            "Demi keamanan, silakan ganti kata sandi default Anda terlebih dahulu.",
        )?;
        return Ok(Redirect::to("/admin/ganti-sandi-wajib").with_cookie(admin_cookie));
    }

    let role_badge = if user.is_super_admin {
        "Super Admin".to_owned()
    } else {
        rbac::user_roles(user.id)
            .await
            .ok()
            .and_then(|roles| roles.into_iter().next().map(|r| r.name))
            .unwrap_or_else(|| "Panitia SPMB".to_owned())
    };

    inertia::flash(
        "sweet_alert",
        json!({
            "icon": "success",
            "title": "Login Berhasil!",
            "message": format!(
                "Selamat datang kembali, {}. Mengarahkan ke Panel Administrasi SPMB.",
                user.name
            ),
            "badge": role_badge,
            "timer": 2800,
        }),
    )?;

    let raw_intended = request
        .session()
        .ok()
        .and_then(|session| session.pull::<String>(admin_auth::ADMIN_INTENDED_SESSION_KEY));

    let intended = if let Some(raw) = raw_intended {
        last_view::resolve_safe_intended_url(&user, &raw, true).await?
    } else {
        None
    };

    let target = if let Some(intended_url) = intended {
        intended_url
    } else {
        let resolved = last_view::resolve_safe_last_view_url(&user, true).await?;
        if let Ok(session) = request.session() {
            session.put(last_view::ADMIN_LAST_VIEW_SESSION_KEY, &resolved);
        }
        resolved
    };

    Ok(Redirect::to(target).with_cookie(admin_cookie))
}

/// Private Admin/Committee Login (`POST /panitia/auth`).
/// Accepts Email, NIP, or registered WhatsApp phone and issues the isolated `spmb_admin_session` cookie.
pub async fn admin_login(input: ValidRequest<AdminLoginInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let raw_id = form
        .identifier
        .as_deref()
        .or(form.email.as_deref())
        .map(str::trim)
        .unwrap_or("");

    let mut errors = laravel::validation::InvalidInput::new();
    if raw_id.is_empty() {
        errors.add("identifier", "Email atau NIP panitia wajib diisi.");
    }
    let Some(password) = form.password else {
        errors.add("password", "Kolom kata sandi wajib diisi.");
        return Err(errors.into());
    };
    if !errors.is_empty() {
        return Err(errors.into());
    }

    let throttle_key = format!("admin_login:{}|{}", raw_id.to_ascii_lowercase(), request.ip_network());

    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(5)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(email => format!(
            "Terlalu banyak percobaan masuk. Silakan coba lagi dalam {secs} detik."
        ));
    }

    let Some(user) = find_admin_by_identifier(raw_id).await? else {
        invalid!(email => "Email / NIP atau kata sandi panitia tidak sesuai.");
    };

    if !hash::check(&password, &user.password).await {
        invalid!(email => "Email / NIP atau kata sandi panitia tidak sesuai.");
    }

    if !user.is_super_admin && user.user_type != "admin" {
        invalid!(email => "Email / NIP atau kata sandi panitia tidak sesuai.");
    }

    if !user.is_active {
        invalid!(email => "Akun panitia Anda sedang dinonaktifkan. Hubungi Super Admin.");
    }

    let _ = rate_limit::clear(&throttle_key).await;

    let desc = format!("Login panitia berhasil untuk {} ({})", user.name, user.email);
    finish_admin_login(user, form.remember, "auth.admin_login", desc, &request).await
}

/// Request 6-digit WhatsApp OTP for private Admin/Committee login (`POST /panitia/auth/whatsapp/request`).
pub async fn request_admin_wa_login_otp(input: ValidRequest<RequestWaOtpInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;

    if !school.admin_wa_otp_enabled || !school.openwa_enabled {
        invalid!(phone => "Opsi masuk panitia dengan OTP WhatsApp sedang dinonaktifkan.");
    }

    let canonical_phone = match digits::normalize_wa_phone(&form.phone, "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };

    let throttle_key = format!("admin_wa_otp_req:{canonical_phone}|{}", request.ip_network());
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(3)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(phone => format!("Terlalu banyak permintaan kode OTP. Tunggu {secs} detik lagi."));
    }

    let cooldown = AuthOtp::cooldown_remaining_secs(&canonical_phone, OTP_PURPOSE_ADMIN_WA_LOGIN).await?;
    if cooldown > 0 {
        invalid!(phone => format!("Kode OTP baru saja dikirim. Silakan tunggu {cooldown} detik sebelum meminta ulang."));
    }

    let variants = digits::phone_lookup_variants(&canonical_phone);
    let Some(user) = User::query()
        .filter(User::phone.is_in(&variants) & (User::user_type.eq("admin") | User::is_super_admin.eq(true)))
        .first()
        .await?
    else {
        invalid!(phone => "Nomor WhatsApp tidak terdaftar pada akun panitia aktif.");
    };

    if !user.is_active {
        invalid!(phone => "Akun panitia Anda sedang dinonaktifkan. Hubungi Super Admin.");
    }

    let (_otp_rec, plain_code) = AuthOtp::issue(
        user.id,
        OTP_PURPOSE_ADMIN_WA_LOGIN,
        &canonical_phone,
        Some(request.ip().to_string()),
    )
    .await?;

    let message = format!(
        "Kode OTP Masuk Panel Panitia {}: *{}*\n\nBerlaku selama {} menit. Jangan bagikan kode ini kepada siapa pun demi keamanan data sekolah.",
        school.school_name, plain_code, OTP_TTL_MINUTES
    );

    let _ = jobs::queue_whatsapp_message(
        Some("auth_admin_otp_login"),
        &canonical_phone,
        Some(&user.name),
        None,
        message,
    )
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.admin_wa_otp_request",
        "User",
        Some(user.id.to_string()),
        format!(
            "Permintaan OTP WhatsApp panel panitia untuk {} ({})",
            user.name,
            mask_phone(&canonical_phone)
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!(
            "Kode OTP 6 digit telah dikirim ke WhatsApp panitia {}.",
            mask_phone(&canonical_phone)
        ),
    )?;
    inertia::flash(
        "admin_wa_otp_sent",
        json!({
            "phone": canonical_phone,
            "masked": mask_phone(&canonical_phone),
            "cooldown": 60,
        }),
    )?;

    Ok(Redirect::back())
}

/// Verify 6-digit WhatsApp OTP and sign Admin/Committee in (`POST /panitia/auth/whatsapp/verify`).
pub async fn verify_admin_wa_login_otp(input: ValidRequest<VerifyWaOtpInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;

    if !school.admin_wa_otp_enabled || !school.openwa_enabled {
        invalid!(otp_code => "Opsi masuk panitia dengan OTP WhatsApp sedang dinonaktifkan.");
    }

    let canonical_phone = match digits::normalize_wa_phone(&form.phone, "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };
    let clean_code = match digits::validate_digits_only(&form.otp_code, "Kode OTP", 6, 6) {
        Ok(c) => c,
        Err(msg) => invalid!(otp_code => msg),
    };

    let throttle_key = format!("admin_wa_otp_verify:{canonical_phone}|{}", request.ip_network());
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(5)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(otp_code => format!("Terlalu banyak percobaan verifikasi. Coba lagi dalam {secs} detik."));
    }

    let variants = digits::phone_lookup_variants(&canonical_phone);
    let Some(user) = User::query()
        .filter(User::phone.is_in(&variants) & (User::user_type.eq("admin") | User::is_super_admin.eq(true)))
        .first()
        .await?
    else {
        invalid!(otp_code => "Kode OTP tidak valid atau akun panitia tidak ditemukan.");
    };

    if !user.is_active {
        invalid!(phone => "Akun panitia Anda sedang dinonaktifkan. Hubungi Super Admin.");
    }

    if let Err(err_msg) = AuthOtp::verify_and_consume(user.id, OTP_PURPOSE_ADMIN_WA_LOGIN, &clean_code).await? {
        invalid!(otp_code => err_msg);
    }

    let _ = rate_limit::clear(&throttle_key).await;

    let desc = format!(
        "Login panitia melalui OTP WhatsApp berhasil untuk {} ({})",
        user.name,
        mask_phone(&canonical_phone)
    );
    finish_admin_login(user, form.remember, "auth.admin_wa_otp_login", desc, &request).await
}

/// Resolves a committee/admin account from Email, NIP, or normalized WhatsApp phone.
async fn find_admin_by_identifier(raw: &str) -> laravel::Result<Option<User>> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    if trimmed.contains('@') {
        let email = trimmed.to_ascii_lowercase();
        return User::query()
            .filter(User::email.eq(&email) & (User::user_type.eq("admin") | User::is_super_admin.eq(true)))
            .first()
            .await;
    }

    if digits::is_valid_digits_identifier(trimmed) {
        let stripped = trimmed.strip_prefix('+').unwrap_or(trimmed);

        if let Some(user) = User::query()
            .filter(User::nip.eq(stripped) & (User::user_type.eq("admin") | User::is_super_admin.eq(true)))
            .first()
            .await?
        {
            return Ok(Some(user));
        }

        let variants = digits::phone_lookup_variants(trimmed);
        if !variants.is_empty() {
            return User::query()
                .filter(User::phone.is_in(&variants) & (User::user_type.eq("admin") | User::is_super_admin.eq(true)))
                .first()
                .await;
        }
    }

    Ok(None)
}

/// Request 6-digit WhatsApp OTP to reset a forgotten Admin/Committee password (`POST /panitia/lupa-sandi/request`).
pub async fn request_admin_password_reset_otp(
    input: ValidRequest<RequestPasswordResetInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;

    if !school.admin_wa_password_reset_enabled || !school.openwa_enabled {
        invalid!(identifier => "Pemulihan kata sandi panitia via WhatsApp belum diaktifkan. Hubungi Super Admin sekolah Anda.");
    }

    let raw_id = form.identifier.trim();
    let throttle_key = format!(
        "admin_wa_reset_req:{}|{}",
        raw_id.to_ascii_lowercase(),
        request.ip_network()
    );
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(3)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(identifier => format!("Terlalu banyak permintaan kode pemulihan. Tunggu {secs} detik lagi."));
    }

    let Some(user) = find_admin_by_identifier(raw_id).await? else {
        invalid!(identifier => "Akun panitia tidak ditemukan. Pastikan email atau nomor WhatsApp sudah benar.");
    };

    if !user.is_active {
        invalid!(identifier => "Akun panitia Anda sedang dinonaktifkan. Hubungi Super Admin.");
    }

    let Some(ref raw_phone) = user.phone else {
        invalid!(identifier => "Akun panitia ini belum memiliki nomor WhatsApp terdaftar. Hubungi Super Admin untuk mengatur ulang kata sandi.");
    };
    let canonical_phone = digits::normalize_wa_phone(raw_phone, "Nomor WhatsApp").unwrap_or_else(|_| raw_phone.clone());

    let cooldown = AuthOtp::cooldown_remaining_secs(&canonical_phone, OTP_PURPOSE_ADMIN_PASSWORD_RESET).await?;
    if cooldown > 0 {
        invalid!(identifier => format!("Kode pemulihan baru saja dikirim. Silakan tunggu {cooldown} detik lagi."));
    }

    let (_otp_rec, plain_code) = AuthOtp::issue(
        user.id,
        OTP_PURPOSE_ADMIN_PASSWORD_RESET,
        &canonical_phone,
        Some(request.ip().to_string()),
    )
    .await?;

    let message = format!(
        "Kode Pemulihan Kata Sandi Panel Panitia {}: *{}*\n\nBerlaku selama {} menit. Abaikan pesan ini jika Anda tidak meminta pengaturan ulang kata sandi dan segera informasikan ke Super Admin.",
        school.school_name, plain_code, OTP_TTL_MINUTES
    );

    let _ = jobs::queue_whatsapp_message(
        Some("auth_admin_otp_reset"),
        &canonical_phone,
        Some(&user.name),
        None,
        message,
    )
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.admin_password_reset_request",
        "User",
        Some(user.id.to_string()),
        format!(
            "Permintaan kode pemulihan kata sandi panitia untuk {} ({})",
            user.name,
            mask_phone(&canonical_phone)
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!(
            "Kode pemulihan 6 digit telah dikirim ke WhatsApp panitia {}.",
            mask_phone(&canonical_phone)
        ),
    )?;
    inertia::flash(
        "admin_reset_otp_sent",
        json!({
            "identifier": raw_id,
            "masked": mask_phone(&canonical_phone),
            "cooldown": 60,
        }),
    )?;

    Ok(Redirect::back())
}

/// Verify WhatsApp OTP and set new Admin/Committee password (`POST /panitia/lupa-sandi/reset`).
/// Updating the hashed password automatically invalidates all existing `spmb_admin_session` cookies.
pub async fn reset_admin_password_with_otp(
    input: ValidRequest<ResetPasswordWithOtpInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;

    if !school.admin_wa_password_reset_enabled || !school.openwa_enabled {
        invalid!(otp_code => "Pemulihan kata sandi panitia via WhatsApp belum diaktifkan.");
    }

    let raw_id = form.identifier.trim();
    let clean_code = match digits::validate_digits_only(&form.otp_code, "Kode OTP", 6, 6) {
        Ok(c) => c,
        Err(msg) => invalid!(otp_code => msg),
    };

    let throttle_key = format!(
        "admin_wa_reset_verify:{}|{}",
        raw_id.to_ascii_lowercase(),
        request.ip_network()
    );
    if let Err(err) = rate_limit::attempt(&throttle_key, Limit::per_minute(5)).await? {
        let secs = err.retry_after().as_secs().max(1);
        invalid!(otp_code => format!("Terlalu banyak percobaan. Coba lagi dalam {secs} detik."));
    }

    let Some(mut user) = find_admin_by_identifier(raw_id).await? else {
        invalid!(identifier => "Akun panitia tidak ditemukan.");
    };

    if !user.is_active {
        invalid!(identifier => "Akun panitia Anda sedang dinonaktifkan. Hubungi Super Admin.");
    }

    if let Err(err_msg) = AuthOtp::verify_and_consume(user.id, OTP_PURPOSE_ADMIN_PASSWORD_RESET, &clean_code).await? {
        invalid!(otp_code => err_msg);
    }

    let new_hash = hash::make(&form.password).await?;
    update!(user {
        password: new_hash,
        must_change_password: false,
    })
    .await?;

    let _ = rate_limit::clear(&throttle_key).await;

    if let Some(ref phone) = user.phone {
        let notify_msg = format!(
            "Pemberitahuan Keamanan {}: Kata sandi akun Panel Panitia ({}) baru saja diperbarui. Seluruh sesi lama telah dikeluarkan. Jika ini bukan Anda, segera hubungi Super Admin.",
            school.school_name, user.email
        );
        let _ = jobs::queue_whatsapp_message(
            Some("auth_admin_password_changed"),
            phone,
            Some(&user.name),
            None,
            notify_msg,
        )
        .await;
    }

    let _ = rbac::record_audit(
        Some(user.id),
        "auth.admin_password_reset",
        "User",
        Some(user.id.to_string()),
        format!(
            "Panitia {} mengatur ulang kata sandi melalui OTP WhatsApp (sesi lama otomatis dicabut)",
            user.email
        ),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        "Kata sandi panitia berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.",
    )?;

    Ok(Redirect::to(admin_auth::ADMIN_LOGIN_PATH).with(
        "status",
        "Kata sandi panitia berhasil diperbarui. Seluruh sesi lama telah dikeluarkan demi keamanan.",
    ))
}

/// Private Admin/Committee Logout (`POST /admin/logout`).
/// Removes only `spmb_admin_session` and admin session keys without invalidating any active Applicant session.
pub async fn admin_logout(
    auth: Auth<User>,
    session: Session,
    inertia: Inertia,
    request: Request,
) -> laravel::Result<Redirect> {
    if let Some(user) = auth.user().await? {
        let _ = rbac::record_audit(
            Some(user.id),
            "auth.admin_logout",
            "User",
            Some(user.id.to_string()),
            format!("Logout panitia oleh {}", user.email),
            None,
            None,
            Some(request.ip().to_string()),
        )
        .await;
    }

    session.forget(last_view::ADMIN_LAST_VIEW_SESSION_KEY);
    session.forget(admin_auth::ADMIN_INTENDED_SESSION_KEY);
    inertia.clear_history();

    Ok(Redirect::to(admin_auth::ADMIN_LOGIN_PATH)
        .without_cookie(admin_auth::removal_admin_cookie_for_request(&request)))
}
