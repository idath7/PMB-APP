use std::collections::HashSet;

use laravel::auth::Auth;
use laravel::http::{Method, Next, Request, Response, middleware};
use laravel::model::{create, update};
use laravel::prelude::Session;

use crate::actions::rbac;
use crate::models::{
    RecentViewItem, RecentViewList, Registration, RegistrationMajorChoice, SchoolSetting, User, UserPreference,
};
use crate::support::admin_auth;

pub const ADMIN_LAST_VIEW_SESSION_KEY: &str = "admin_last_view_url";
pub const APPLICANT_LAST_VIEW_SESSION_KEY: &str = "applicant_last_view_url";
pub const APPLICANT_INTENDED_SESSION_KEY: &str = "applicant.url.intended";

/// Maximum distinct pages retained per user for per-menu Sidebar memory & Navbar recent dropdown.
pub const MAX_RECENT_VIEWS: usize = 15;

/// Snapshot returned after recording or reading a user's `last_view` state.
#[derive(Clone, Debug, Default)]
pub struct LastViewState {
    pub last_view_url: Option<String>,
    pub last_working_view: Option<RecentViewItem>,
    pub recent_views: Vec<RecentViewItem>,
}

/// Normalizes a path by removing trailing slashes (except root `/`).
pub fn normalize_base_path(path: &str) -> String {
    let trimmed = path.trim();
    if trimmed.len() > 1 {
        trimmed.trim_end_matches('/').to_owned()
    } else {
        trimmed.to_owned()
    }
}

fn parse_registration_detail_id(path: &str) -> Option<u64> {
    let rest = path.strip_prefix("/admin/registrations/")?;
    if rest.is_empty() || rest.contains('/') {
        return None;
    }
    rest.parse::<u64>().ok().filter(|&id| id > 0)
}

/// Returns true only for known interactive GET page routes inside each role's zone.
pub fn is_known_page_path(path: &str, is_admin: bool) -> bool {
    let norm = normalize_base_path(path);
    if is_admin {
        matches!(
            norm.as_str(),
            "/admin"
                | "/admin/academic"
                | "/admin/majors"
                | "/admin/tracks"
                | "/admin/quotas"
                | "/admin/form-fields"
                | "/admin/registrations"
                | "/admin/registrations/create"
                | "/admin/accepted"
                | "/admin/payments"
                | "/admin/selection"
                | "/admin/reregistrations"
                | "/admin/reports"
                | "/admin/portal-manager"
                | "/admin/admins"
                | "/admin/roles"
                | "/admin/settings"
                | "/admin/audit-logs"
                | "/admin/backups"
                | "/admin/notifications"
                | "/admin/profile"
        ) || parse_registration_detail_id(&norm).is_some()
    } else {
        matches!(norm.as_str(), "/portal" | "/portal/profile")
    }
}

fn is_trackable_page_path(path: &str, is_admin: bool) -> bool {
    if !path.starts_with('/') || path.starts_with("//") || path.contains('\\') {
        return false;
    }

    // Never track auth, health, preferences, branding assets, API, or binary downloads.
    let excluded_prefixes = [
        "/login",
        "/logout",
        "/daftar",
        "/lupa-sandi",
        "/panitia",
        "/admin/login",
        "/admin/logout",
        "/admin/ganti-sandi-wajib",
        "/admin/preferences",
        "/preferences",
        "/branding",
        "/robots.txt",
        "/sitemap.xml",
        "/up",
        "/api",
        "/setup",
    ];
    if excluded_prefixes.iter().any(|p| path.starts_with(p)) {
        return false;
    }

    let lower = path.to_lowercase();
    if lower.ends_with(".pdf")
        || lower.ends_with(".xlsx")
        || lower.ends_with(".sql.gz")
        || lower.ends_with(".sql")
        || lower.ends_with("/download")
        || lower.ends_with("/export.xlsx")
        || lower.ends_with("/export.pdf")
        || lower.ends_with("/recap.pdf")
        || lower.ends_with("/form-print")
        || lower.ends_with("/blank-form-print")
        || lower.starts_with("/formulir-kosong")
        || lower.contains("/documents/")
        || lower.contains("/print-assets/")
        || lower.ends_with("/proof")
        || lower.ends_with("/avatar")
        || lower.contains("/notifications/feed")
        || lower.contains("/notifications/stream")
    {
        return false;
    }

    if is_admin {
        (path == "/admin" || path.starts_with("/admin/")) && is_known_page_path(path, true)
    } else {
        (path == "/portal" || path.starts_with("/portal/")) && is_known_page_path(path, false)
    }
}

/// Validates and canonicalizes a stored `last_view_url` against open-redirect attacks,
/// non-view endpoints, and cross-role boundaries.
pub fn sanitize_last_view_url(raw: &str, is_admin: bool) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.len() > 512
        || trimmed.chars().any(|c| c.is_control())
        || !trimmed.starts_with('/')
        || trimmed.starts_with("//")
        || trimmed.contains("://")
        || trimmed.contains('\\')
    {
        return None;
    }

    let without_hash = trimmed.split('#').next().unwrap_or(trimmed).trim();
    if without_hash.is_empty() {
        return None;
    }

    let (raw_path, raw_query) = match without_hash.split_once('?') {
        Some((p, q)) => (p, Some(q)),
        None => (without_hash, None),
    };

    let norm_path = normalize_base_path(raw_path);
    if !is_trackable_page_path(&norm_path, is_admin) {
        return None;
    }

    let canonical = match raw_query {
        Some(q) if !q.is_empty() => format!("{norm_path}?{q}"),
        _ => norm_path,
    };

    if canonical.len() > 512 {
        return None;
    }

    Some(canonical)
}

/// Returns the RBAC permission key required to view an admin page path.
/// Returns `None` for admin pages available to every active committee user (`/admin/profile`, `/admin/notifications`).
pub fn required_permission_for_admin_path(path: &str) -> Option<&'static str> {
    let norm = normalize_base_path(path);
    match norm.as_str() {
        "/admin" => Some("dashboard.view"),
        "/admin/academic" => Some("academic.manage"),
        "/admin/majors" => Some("majors.manage"),
        "/admin/tracks" | "/admin/quotas" => Some("tracks.manage"),
        "/admin/form-fields" => Some("form_fields.manage"),
        "/admin/registrations/create" => Some("registrations.create"),
        "/admin/registrations" | "/admin/accepted" => Some("registrations.view"),
        "/admin/payments" => Some("payments.view"),
        "/admin/selection" => Some("selection.simulate"),
        "/admin/reregistrations" => Some("reregistrations.manage"),
        "/admin/reports" => Some("registrations.export"),
        "/admin/portal-manager" => Some("portal.manage"),
        "/admin/admins" => Some("admins.manage"),
        "/admin/roles" => Some("rbac.manage"),
        "/admin/settings" => Some("settings.manage"),
        "/admin/audit-logs" => Some("audit.view"),
        "/admin/backups" => Some("backups.manage"),
        "/admin/profile" | "/admin/notifications" => None,
        _ if parse_registration_detail_id(&norm).is_some() => Some("registrations.view"),
        _ => Some("__denied__"),
    }
}

/// Checks whether the school's currently enabled modules allow visiting the given admin path.
pub fn is_module_enabled_for_admin_path(path: &str, school: &SchoolSetting) -> bool {
    let norm = normalize_base_path(path);
    let cfg = school.effective_admission_config();
    match norm.as_str() {
        "/admin/payments" => school.payment_module_enabled,
        "/admin/selection" | "/admin/quotas" => cfg.selection_module_enabled,
        "/admin/reregistrations" => cfg.reregistration_module_enabled,
        "/admin/majors" => cfg.major_selection_enabled,
        _ => true,
    }
}

fn has_permission_in_set(user: &User, perm_set: &HashSet<&str>, key: &str) -> bool {
    if !user.is_active {
        return false;
    }
    if user.is_super_admin {
        return true;
    }
    perm_set.contains("*") || perm_set.contains(key)
}

fn is_url_accessible_in_memory(
    raw_url: &str,
    user: &User,
    school: &SchoolSetting,
    perm_set: &HashSet<&str>,
    is_admin: bool,
) -> Option<String> {
    let safe_url = sanitize_last_view_url(raw_url, is_admin)?;
    if !is_admin {
        return Some(safe_url);
    }

    let path = safe_url.split('?').next().unwrap_or(&safe_url);
    if !is_module_enabled_for_admin_path(path, school) {
        return None;
    }

    if let Some(perm) = required_permission_for_admin_path(path)
        && !has_permission_in_set(user, perm_set, perm)
    {
        return None;
    }

    Some(safe_url)
}

fn query_param<'a>(query: &'a str, key: &str) -> Option<&'a str> {
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=')
            && k == key
            && !v.is_empty()
        {
            return Some(v);
        }
    }
    None
}

/// Derives a clean, trustworthy Indonesian label & section purely on the server from the URL.
pub fn describe_last_view_url(url: &str, is_admin: bool) -> (String, String) {
    let (raw_path, query) = match url.split_once('?') {
        Some((p, q)) => (p, q),
        None => (url, ""),
    };
    let path = normalize_base_path(raw_path);

    if !is_admin {
        return match path.as_str() {
            "/portal" => {
                let step_label = match query_param(query, "step") {
                    Some("1") => Some("Gelombang & Jurusan"),
                    Some("2") => Some("Biodata & Wali"),
                    Some("3") => Some("Unggah Berkas"),
                    Some("4") => Some("Review & Kirim"),
                    Some("5") => Some("Pembayaran"),
                    _ => None,
                };
                let label = match step_label {
                    Some(sub) => format!("Portal Pendaftar · {sub}"),
                    None => "Portal Pendaftar".to_owned(),
                };
                (label, "Portal Pendaftar".to_owned())
            }
            "/portal/profile" => {
                let sub = match query_param(query, "tab") {
                    Some("password") => Some("Kata Sandi"),
                    Some("biodata") => Some("Biodata"),
                    _ => None,
                };
                let label = match sub {
                    Some(s) => format!("Profil Akun · {s}"),
                    None => "Profil Akun".to_owned(),
                };
                (label, "Akun Peserta".to_owned())
            }
            _ => ("Portal Pendaftar".to_owned(), "Portal Pendaftar".to_owned()),
        };
    }

    if let Some(reg_id) = parse_registration_detail_id(&path) {
        return (format!("Detail Pendaftar #{reg_id}"), "Operasional SPMB".to_owned());
    }

    match path.as_str() {
        "/admin" => {
            let suffix = if query_param(query, "scope") == Some("all") {
                Some("Semua Tahun")
            } else if query_param(query, "wave_id").is_some() {
                Some("Filter Gelombang")
            } else {
                None
            };
            let label = match suffix {
                Some(s) => format!("Dashboard SPMB · {s}"),
                None => "Dashboard SPMB".to_owned(),
            };
            (label, "Navigasi Utama".to_owned())
        }
        "/admin/academic" => ("Tapel & Gelombang".to_owned(), "Master SPMB".to_owned()),
        "/admin/majors" => ("Jurusan / Peminatan".to_owned(), "Master SPMB".to_owned()),
        "/admin/tracks" => {
            let sub = match query_param(query, "tab") {
                Some("scoring") => Some("Komponen Nilai"),
                Some("documents") => Some("Syarat Berkas"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Jalur & Syarat · {s}"),
                None => "Jalur & Syarat Berkas".to_owned(),
            };
            (label, "Master SPMB".to_owned())
        }
        "/admin/quotas" => ("Matriks Kuota".to_owned(), "Master SPMB".to_owned()),
        "/admin/form-fields" => {
            let sub = match query_param(query, "tab") {
                Some("fields") => Some("Daftar Field"),
                Some("customize") => Some("Kustomisasi"),
                Some("preview") => Some("Pratinjau"),
                Some("print") => Some("Cetak Formulir"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Kelola Formulir · {s}"),
                None => "Kelola Formulir".to_owned(),
            };
            (label, "Master SPMB".to_owned())
        }
        "/admin/registrations/create" => ("Input Siswa Manual".to_owned(), "Operasional SPMB".to_owned()),
        "/admin/registrations" => {
            let status_sub = match query_param(query, "status") {
                Some("submitted") => Some("Antre Verifikasi"),
                Some("under_review") => Some("Sedang Diperiksa"),
                Some("revision_required") => Some("Perlu Revisi"),
                Some("verified") => Some("Terverifikasi"),
                Some("accepted") => Some("Diterima"),
                Some("reregistered") => Some("Daftar Ulang"),
                Some("pending_payment") => Some("Menunggu Bayar"),
                Some("rejected") => Some("Tidak Lolos"),
                Some("draft") => Some("Draf"),
                _ => None,
            };
            let label = match status_sub {
                Some(s) => format!("Data Pendaftar · {s}"),
                None if query_param(query, "q").is_some() => "Data Pendaftar · Pencarian".to_owned(),
                None => match query_param(query, "page").filter(|&p| p != "1") {
                    Some(p) => format!("Data Pendaftar · Hal. {p}"),
                    None => "Data Pendaftar".to_owned(),
                },
            };
            (label, "Operasional SPMB".to_owned())
        }
        "/admin/selection" => {
            let sub = match query_param(query, "decision") {
                Some("accepted") => Some("Lolos"),
                Some("reserve") | Some("waitlist") => Some("Cadangan"),
                Some("not_accepted") | Some("rejected") => Some("Tidak Lolos"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Seleksi & Perangkingan · {s}"),
                None => "Seleksi & Perangkingan".to_owned(),
            };
            (label, "Operasional SPMB".to_owned())
        }
        "/admin/accepted" => {
            let sub = match query_param(query, "rereg_status") {
                Some("verified") => Some("Daftar Ulang Sah"),
                Some("confirmed") => Some("Menunggu Verifikasi"),
                Some("pending") => Some("Belum Konfirmasi"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Murid Diterima · {s}"),
                None => "Murid Diterima".to_owned(),
            };
            (label, "Operasional SPMB".to_owned())
        }
        "/admin/reregistrations" => {
            let sub = match query_param(query, "status") {
                Some("verified") => Some("Terverifikasi"),
                Some("confirmed") => Some("Menunggu Verifikasi"),
                Some("pending") => Some("Belum Konfirmasi"),
                Some("withdrawn") => Some("Mengundurkan Diri"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Daftar Ulang · {s}"),
                None => "Daftar Ulang".to_owned(),
            };
            (label, "Operasional SPMB".to_owned())
        }
        "/admin/payments" => {
            let sub = match query_param(query, "status") {
                Some("pending") => Some("Menunggu Verifikasi"),
                Some("verified") => Some("Terverifikasi"),
                Some("rejected") => Some("Ditolak"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Pembayaran · {s}"),
                None => "Pembayaran".to_owned(),
            };
            (label, "Operasional SPMB".to_owned())
        }
        "/admin/reports" => ("Laporan Excel & PDF".to_owned(), "Operasional SPMB".to_owned()),
        "/admin/portal-manager" => {
            let sub = match query_param(query, "tab") {
                Some("slider") => Some("Hero Slider"),
                Some("banners") => Some("Banner Informasi"),
                Some("spotlight") => Some("Periode & Program"),
                Some("appearance") => Some("Tipografi & Navbar"),
                Some("timeline") => Some("Linimasa & Bagian"),
                Some("flow") => Some("Alur & Keunggulan"),
                Some("faq") => Some("Helpdesk & FAQ"),
                Some("location") => Some("Lokasi & Peta"),
                Some("seo") => Some("SEO & Open Graph"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Kelola Portal · {s}"),
                None => "Kelola Halaman Portal".to_owned(),
            };
            (label, "Pengaturan & Akses".to_owned())
        }
        "/admin/admins" => ("Akun Panitia".to_owned(), "Pengaturan & Akses".to_owned()),
        "/admin/roles" => ("Hak Akses & Role".to_owned(), "Pengaturan & Akses".to_owned()),
        "/admin/settings" => {
            let sub = match query_param(query, "tab") {
                Some("school") => Some("Identitas & Logo"),
                Some("workflow") => Some("Alur Penerimaan"),
                Some("regional") => Some("Regional & Waktu"),
                Some("theme") => Some("Tampilan & Tema"),
                Some("payment") => Some("Biaya Pendaftaran"),
                Some("openwa") => Some("WhatsApp (OpenWA)"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Pengaturan · {s}"),
                None => "Pengaturan".to_owned(),
            };
            (label, "Pengaturan & Akses".to_owned())
        }
        "/admin/audit-logs" => ("Riwayat Aktivitas".to_owned(), "Pengaturan & Akses".to_owned()),
        "/admin/backups" => {
            let sub = match query_param(query, "source") {
                Some("manual") => Some("Manual"),
                Some("scheduled") => Some("Terjadwal"),
                Some("upload") => Some("Unggahan"),
                Some("pre_restore") => Some("Pra-Restore"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Backup & Restore · {s}"),
                None => "Backup & Restore".to_owned(),
            };
            (label, "Pengaturan & Akses".to_owned())
        }
        "/admin/notifications" => ("Pusat Notifikasi".to_owned(), "Akun".to_owned()),
        "/admin/profile" => {
            let sub = match query_param(query, "tab") {
                Some("password") => Some("Kata Sandi"),
                Some("biodata") => Some("Biodata"),
                _ => None,
            };
            let label = match sub {
                Some(s) => format!("Profil Saya · {s}"),
                None => "Profil Saya".to_owned(),
            };
            (label, "Akun".to_owned())
        }
        _ => ("Panel Admin".to_owned(), "Navigasi Utama".to_owned()),
    }
}

fn is_working_view_url(safe_url: &str, base_path: &str, is_admin: bool) -> bool {
    if is_admin {
        base_path != "/admin"
    } else {
        safe_url != "/portal"
    }
}

fn upsert_recent_views(existing: Vec<RecentViewItem>, item: RecentViewItem) -> Vec<RecentViewItem> {
    let mut updated = Vec::with_capacity(MAX_RECENT_VIEWS);
    updated.push(item.clone());
    for entry in existing {
        if entry.base_path == item.base_path {
            continue;
        }
        if updated.len() >= MAX_RECENT_VIEWS {
            break;
        }
        updated.push(entry);
    }
    updated
}

/// Builds a filtered, RBAC- and module-aware `LastViewState` purely in memory using
/// already-fetched `UserPreference`, `SchoolSetting`, and `permissions` (0 extra DB queries).
pub fn build_shared_last_view_state(
    user: &User,
    school: &SchoolSetting,
    permissions: &[String],
    pref: Option<&UserPreference>,
    is_admin: bool,
) -> LastViewState {
    let Some(pref) = pref else {
        return LastViewState::default();
    };

    let perm_set: HashSet<&str> = permissions.iter().map(String::as_str).collect();

    let last_view_url = pref
        .last_visited_url
        .as_deref()
        .and_then(|u| is_url_accessible_in_memory(u, user, school, &perm_set, is_admin));

    let mut recent_views: Vec<RecentViewItem> = Vec::new();
    let mut seen_bases: HashSet<String> = HashSet::new();

    if let Some(list) = pref.recent_views_json.as_ref() {
        for raw_item in &list.0 {
            let Some(safe_url) = is_url_accessible_in_memory(&raw_item.url, user, school, &perm_set, is_admin) else {
                continue;
            };
            let base_path = normalize_base_path(safe_url.split('?').next().unwrap_or(&safe_url));
            if !seen_bases.insert(base_path.clone()) {
                continue;
            }
            let (label, section) = describe_last_view_url(&safe_url, is_admin);
            recent_views.push(RecentViewItem {
                url: safe_url,
                base_path,
                label,
                section,
                visited_at: raw_item.visited_at,
            });
            if recent_views.len() >= MAX_RECENT_VIEWS {
                break;
            }
        }
    }

    // Resolve `last_working_view`: prefer stored `last_working_url`, otherwise fall back
    // to the newest non-home entry in `recent_views`.
    let mut last_working_view = pref
        .last_working_url
        .as_deref()
        .and_then(|u| is_url_accessible_in_memory(u, user, school, &perm_set, is_admin))
        .and_then(|safe_url| {
            let base_path = normalize_base_path(safe_url.split('?').next().unwrap_or(&safe_url));
            if !is_working_view_url(&safe_url, &base_path, is_admin) {
                return None;
            }
            let existing_ts = recent_views
                .iter()
                .find(|item| item.base_path == base_path)
                .map(|item| item.visited_at)
                .or_else(|| pref.last_visited_at.map(|ts| ts.as_second()))
                .unwrap_or(0);
            let (label, section) = describe_last_view_url(&safe_url, is_admin);
            Some(RecentViewItem {
                url: safe_url,
                base_path,
                label,
                section,
                visited_at: existing_ts,
            })
        });

    if last_working_view.is_none() {
        last_working_view = recent_views
            .iter()
            .find(|item| is_working_view_url(&item.url, &item.base_path, is_admin))
            .cloned();
    }

    LastViewState {
        last_view_url,
        last_working_view,
        recent_views,
    }
}

/// Validates a candidate URL through all 4 guard layers (including Layer 4 entity existence &
/// major-scope check for `/admin/registrations/{id}`).
async fn validate_candidate_with_entity_guard(
    raw_url: &str,
    user: &User,
    school: &SchoolSetting,
    perm_set: &HashSet<&str>,
    is_admin: bool,
) -> laravel::Result<Option<String>> {
    let Some(safe_url) = is_url_accessible_in_memory(raw_url, user, school, perm_set, is_admin) else {
        return Ok(None);
    };

    if !is_admin {
        return Ok(Some(safe_url));
    }

    let path = safe_url.split('?').next().unwrap_or(&safe_url);
    if let Some(reg_id) = parse_registration_detail_id(path) {
        let Some(_reg) = Registration::find(reg_id).await? else {
            // Registration no longer exists -> safely land on the list instead of 404.
            return Ok(Some("/admin/registrations".to_owned()));
        };

        if let Some(scoped_majors) = rbac::user_scoped_major_ids(user).await? {
            let in_scope = RegistrationMajorChoice::query()
                .filter(
                    RegistrationMajorChoice::registration_id.eq(reg_id)
                        & RegistrationMajorChoice::major_id.is_in(&scoped_majors),
                )
                .exists()
                .await?;
            if !in_scope {
                return Ok(Some("/admin/registrations".to_owned()));
            }
        }
    }

    Ok(Some(safe_url))
}

/// Resolves the safest post-login or already-authenticated redirect target using the 4-layer guard:
/// 1) Open-redirect & role boundary sanitization
/// 2) Live RBAC permission verification
/// 3) Active school module check
/// 4) Entity existence & major-scope check for detail routes
pub async fn resolve_safe_last_view_url(user: &User, is_admin: bool) -> laravel::Result<String> {
    let school = SchoolSetting::current().await?;
    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(user.id))
        .first()
        .await?;

    let permissions: Vec<String> = if is_admin {
        rbac::user_permissions(user).await?
    } else {
        Vec::new()
    };
    let perm_set: HashSet<&str> = permissions.iter().map(String::as_str).collect();

    if let Some(pref) = pref {
        if let Some(ref primary) = pref.last_visited_url
            && let Some(valid) =
                validate_candidate_with_entity_guard(primary, user, &school, &perm_set, is_admin).await?
        {
            return Ok(valid);
        }

        if let Some(ref working) = pref.last_working_url
            && let Some(valid) =
                validate_candidate_with_entity_guard(working, user, &school, &perm_set, is_admin).await?
        {
            return Ok(valid);
        }

        if let Some(ref recent) = pref.recent_views_json {
            for item in &recent.0 {
                if let Some(valid) =
                    validate_candidate_with_entity_guard(&item.url, user, &school, &perm_set, is_admin).await?
                {
                    return Ok(valid);
                }
            }
        }
    }

    if is_admin {
        if has_permission_in_set(user, &perm_set, "dashboard.view") {
            Ok("/admin".to_owned())
        } else {
            Ok("/admin/profile".to_owned())
        }
    } else {
        Ok("/portal".to_owned())
    }
}

/// Validates an intended URL (saved before redirecting an unauthenticated user to login)
/// through the same 4-layer guard so login never bounces into a `403` or `404`.
pub async fn resolve_safe_intended_url(
    user: &User,
    raw_intended: &str,
    is_admin: bool,
) -> laravel::Result<Option<String>> {
    let school = SchoolSetting::current().await?;
    let permissions: Vec<String> = if is_admin {
        rbac::user_permissions(user).await?
    } else {
        Vec::new()
    };
    let perm_set: HashSet<&str> = permissions.iter().map(String::as_str).collect();
    validate_candidate_with_entity_guard(raw_intended, user, &school, &perm_set, is_admin).await
}

/// Records a sanitized `last_view` URL in Session and `user_preferences` (updating `last_visited_url`,
/// `last_working_url`, and deduplicated `recent_views_json`).
/// Returns `Ok(Some(safe_url))` when valid (skipping DB writes if Session already matches unless `force_sync` is true).
pub async fn record_last_view_for_user(
    user: &User,
    session: Option<&Session>,
    raw_url: &str,
    is_admin: bool,
    force_sync: bool,
) -> laravel::Result<Option<String>> {
    let Some(safe_url) = sanitize_last_view_url(raw_url, is_admin) else {
        return Ok(None);
    };

    let session_key = if is_admin {
        ADMIN_LAST_VIEW_SESSION_KEY
    } else {
        APPLICANT_LAST_VIEW_SESSION_KEY
    };

    // Performance optimization: skip DB write if session already holds this exact URL.
    if !force_sync
        && let Some(sess) = session
        && sess.get::<String>(session_key).as_deref() == Some(safe_url.as_str())
    {
        return Ok(Some(safe_url));
    }

    if let Some(sess) = session {
        sess.put(session_key, &safe_url);
    }

    let now = laravel::now().timestamp();
    let now_secs = now.as_second();
    let base_path = normalize_base_path(safe_url.split('?').next().unwrap_or(&safe_url));
    let (label, section) = describe_last_view_url(&safe_url, is_admin);
    let working = is_working_view_url(&safe_url, &base_path, is_admin);
    let new_item = RecentViewItem {
        url: safe_url.clone(),
        base_path,
        label,
        section,
        visited_at: now_secs,
    };

    if let Some(mut pref) = UserPreference::query()
        .filter(UserPreference::user_id.eq(user.id))
        .first()
        .await?
    {
        let existing_recent = pref.recent_views_json.clone().map(|list| list.0).unwrap_or_default();
        let needs_recent_update = existing_recent.first().map(|item| item.url.as_str()) != Some(safe_url.as_str());
        let needs_url_update = pref.last_visited_url.as_deref() != Some(safe_url.as_str());
        let next_working_url = if working {
            Some(safe_url.clone())
        } else {
            pref.last_working_url.clone()
        };
        let needs_working_update = pref.last_working_url != next_working_url;

        if needs_url_update || needs_working_update || needs_recent_update {
            let merged_recent = upsert_recent_views(existing_recent, new_item);
            let _ = update!(pref {
                last_visited_url: Some(safe_url.clone()),
                last_visited_at: Some(now),
                last_working_url: next_working_url,
                recent_views_json: Some(RecentViewList(merged_recent)),
            })
            .await;
        }
    } else {
        let next_working_url = working.then(|| safe_url.clone());
        let _ = create!(UserPreference {
            user_id: user.id,
            last_visited_url: Some(safe_url.clone()),
            last_visited_at: Some(now),
            last_working_url: next_working_url,
            recent_views_json: Some(RecentViewList(vec![new_item])),
        })
        .await;
    }

    Ok(Some(safe_url))
}

/// Clears `last_working_url` and `recent_views_json` for a user (while keeping current session intact).
pub async fn clear_last_view_history(user: &User, session: Option<&Session>, is_admin: bool) -> laravel::Result<()> {
    let session_key = if is_admin {
        ADMIN_LAST_VIEW_SESSION_KEY
    } else {
        APPLICANT_LAST_VIEW_SESSION_KEY
    };
    if let Some(sess) = session {
        sess.forget(session_key);
    }

    if let Some(mut pref) = UserPreference::query()
        .filter(UserPreference::user_id.eq(user.id))
        .first()
        .await?
    {
        let _ = update!(pref {
            last_visited_url: None::<String>,
            last_visited_at: None::<laravel::time::Timestamp>,
            last_working_url: None::<String>,
            recent_views_json: Some(RecentViewList(Vec::new())),
        })
        .await;
    }

    Ok(())
}

/// Validates and records a client-submitted URL (e.g. tab/step/filter change) through
/// the full 4-layer access guard before writing to Session & `user_preferences`.
pub async fn sync_client_last_view(
    user: &User,
    session: Option<&Session>,
    raw_url: &str,
    is_admin: bool,
) -> laravel::Result<LastViewState> {
    let school = SchoolSetting::current().await?;
    let permissions: Vec<String> = if is_admin {
        rbac::user_permissions(user).await?
    } else {
        Vec::new()
    };
    let perm_set: HashSet<&str> = permissions.iter().map(String::as_str).collect();

    if let Some(safe_url) = validate_candidate_with_entity_guard(raw_url, user, &school, &perm_set, is_admin).await? {
        let _ = record_last_view_for_user(user, session, &safe_url, is_admin, true).await?;
    }

    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(user.id))
        .first()
        .await?;
    Ok(build_shared_last_view_state(
        user,
        &school,
        &permissions,
        pref.as_ref(),
        is_admin,
    ))
}

#[middleware]
pub async fn track_last_view(
    auth: Auth<User>,
    session: Session,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    let method = request.method().clone();
    let is_prefetch = request.prefetch();
    let path = request.path().to_owned();
    let query = request.full_url().split_once('?').map(|(_, q)| q.to_owned());

    let response = next.run(request).await;

    if method != Method::GET || is_prefetch || !response.status().is_success() {
        return Ok(response);
    }

    let Some(user) = auth.user().await? else {
        return Ok(response);
    };

    let is_admin_zone = admin_auth::is_admin_zone_path(&path);
    let is_admin = if is_admin_zone {
        if !user.is_admin_panel_user() {
            return Ok(response);
        }
        true
    } else {
        if !user.is_applicant_user() {
            return Ok(response);
        }
        false
    };

    let full_url = match query.as_deref() {
        Some(q) if !q.is_empty() => format!("{path}?{q}"),
        _ => path,
    };

    let _ = record_last_view_for_user(&user, Some(&session), &full_url, is_admin, false).await?;

    Ok(response)
}
