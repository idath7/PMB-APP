use laravel::auth::Auth;
use laravel::http::{Method, Next, Request, Response, middleware};
use laravel::model::{create, update};
use laravel::prelude::Session;

use crate::models::{User, UserPreference};
use crate::support::admin_auth;

pub const ADMIN_LAST_VIEW_SESSION_KEY: &str = "admin_last_view_url";
pub const APPLICANT_LAST_VIEW_SESSION_KEY: &str = "applicant_last_view_url";

fn is_trackable_page_path(path: &str, is_admin: bool) -> bool {
    if !path.starts_with('/') || path.starts_with("//") || path.contains('\\') {
        return false;
    }

    // Never track auth, health, preferences, branding assets, or binary downloads as a resumable page view.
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
        || lower.ends_with("/form-print")
        || lower.ends_with("/blank-form-print")
        || lower.starts_with("/formulir-kosong")
        || lower.contains("/documents/")
        || lower.ends_with("/proof")
        || lower.ends_with("/avatar")
        || lower.contains("/notifications/feed")
        || lower.contains("/notifications/stream")
    {
        return false;
    }

    if is_admin {
        path == "/admin" || path.starts_with("/admin/")
    } else {
        path == "/portal" || path.starts_with("/portal/")
    }
}

/// Validates a stored `last_view_url` against open-redirect attacks and role boundaries.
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

    let path = trimmed.split('?').next().unwrap_or(trimmed);
    if !is_trackable_page_path(path, is_admin) {
        return None;
    }

    Some(trimmed.to_owned())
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

    if !is_trackable_page_path(&path, is_admin) {
        return Ok(response);
    }

    let full_url = match query.as_deref() {
        Some(q) if !q.is_empty() => format!("{path}?{q}"),
        _ => path,
    };

    let Some(safe_url) = sanitize_last_view_url(&full_url, is_admin) else {
        return Ok(response);
    };

    let session_key = if is_admin {
        ADMIN_LAST_VIEW_SESSION_KEY
    } else {
        APPLICANT_LAST_VIEW_SESSION_KEY
    };

    // Performance optimization: skip DB write if session already holds this exact URL.
    let previous = session.get::<String>(session_key);
    if previous.as_deref() == Some(safe_url.as_str()) {
        return Ok(response);
    }

    session.put(session_key, &safe_url);

    let now = laravel::now().timestamp();
    if let Some(mut pref) = UserPreference::query()
        .filter(UserPreference::user_id.eq(user.id))
        .first()
        .await?
    {
        if pref.last_visited_url.as_deref() != Some(safe_url.as_str()) {
            let _ = update!(pref {
                last_visited_url: Some(safe_url),
                last_visited_at: Some(now),
            })
            .await;
        }
    } else {
        let _ = create!(UserPreference {
            user_id: user.id,
            last_visited_url: Some(safe_url),
            last_visited_at: Some(now),
        })
        .await;
    }

    Ok(response)
}
