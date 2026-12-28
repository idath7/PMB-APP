use laravel::auth::RequestGuard;
use laravel::container::singleton;
use laravel::cookie::{Cookie, SameSite};
use laravel::prelude::*;
use laravel::str as lstr;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};

use crate::actions::documents;
use crate::models::User;

pub const ADMIN_COOKIE_NAME: &str = "spmb_admin_session";
pub const ADMIN_LOGIN_PATH: &str = "/panitia/auth";
pub const ADMIN_INTENDED_SESSION_KEY: &str = "admin.url.intended";

const DEFAULT_ADMIN_LIFETIME_SECS: i64 = 8 * 60 * 60;
const REMEMBER_ADMIN_LIFETIME_SECS: i64 = 30 * 24 * 60 * 60;

#[derive(Debug, Serialize, Deserialize)]
struct AdminCookiePayload {
    uid: u64,
    fp: String,
    exp: i64,
    rem: bool,
    sid: String,
}

/// Identifies routes that belong strictly to the private Admin/Committee auth zone.
pub fn is_admin_zone_path(path: &str) -> bool {
    path == "/admin"
        || path.starts_with("/admin/")
        || path == ADMIN_LOGIN_PATH
        || path == "/panitia"
        || path.starts_with("/panitia/")
}

fn password_fingerprint(user: &User) -> String {
    let secret = std::env::var("APP_KEY").unwrap_or_else(|_| "spmb-offline-secret".to_owned());
    let message = format!("admin-auth:{}:{}", user.id, user.password.as_str());
    documents::hmac_sha256_hex(secret.as_bytes(), message.as_bytes())
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.bytes().zip(b.bytes()).fold(0u8, |acc, (lhs, rhs)| acc | (lhs ^ rhs)) == 0
}

pub fn should_use_secure_cookie_for_request(request: Option<&Request>) -> bool {
    if let Ok(explicit) = std::env::var("SESSION_SECURE_COOKIE") {
        let lower = explicit.trim().to_ascii_lowercase();
        if matches!(lower.as_str(), "true" | "1" | "yes") {
            return true;
        }
        if matches!(lower.as_str(), "false" | "0" | "no") {
            return false;
        }
    }
    if let Some(req) = request {
        return req.full_url().trim_start().to_ascii_lowercase().starts_with("https://");
    }
    std::env::var("APP_URL")
        .map(|u| u.trim().to_ascii_lowercase().starts_with("https://"))
        .unwrap_or(false)
}

pub fn should_use_secure_cookie() -> bool {
    should_use_secure_cookie_for_request(None)
}

fn build_admin_cookie_with_secure(user: &User, remember: bool, secure: bool) -> laravel::Result<Cookie> {
    let now_ts = laravel::now().timestamp().as_second();
    let lifetime_secs = if remember {
        REMEMBER_ADMIN_LIFETIME_SECS
    } else {
        DEFAULT_ADMIN_LIFETIME_SECS
    };

    let payload = AdminCookiePayload {
        uid: user.id,
        fp: password_fingerprint(user),
        exp: now_ts.saturating_add(lifetime_secs),
        rem: remember,
        sid: lstr::uuid().to_string().replace('-', ""),
    };

    let encoded = serde_json::to_string(&payload)?;
    let mut cookie = Cookie::new(ADMIN_COOKIE_NAME, encoded)
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(secure);

    if remember {
        cookie = cookie.max_age(30.days());
    } else {
        cookie = cookie.max_age(8.hours());
    }

    Ok(cookie)
}

pub fn build_admin_cookie_for_request(user: &User, remember: bool, request: &Request) -> laravel::Result<Cookie> {
    build_admin_cookie_with_secure(user, remember, should_use_secure_cookie_for_request(Some(request)))
}

pub fn removal_admin_cookie_for_request(request: &Request) -> Cookie {
    Cookie::new(ADMIN_COOKIE_NAME, "")
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(should_use_secure_cookie_for_request(Some(request)))
}

/// Authenticates Admin/Committee users exclusively from the encrypted `spmb_admin_session` cookie.
/// Completely ignores the applicant `spmb_session` cookie so Admin & Applicant logins stay isolated.
#[singleton]
pub struct AdminCookieGuard;

impl RequestGuard for AdminCookieGuard {
    type User = User;

    async fn user(&self, request: &mut Request) -> laravel::Result<Option<User>> {
        let Some(raw_cookie) = request.cookie(ADMIN_COOKIE_NAME) else {
            return Ok(None);
        };

        let Ok(payload) = serde_json::from_str::<AdminCookiePayload>(&raw_cookie) else {
            return Ok(None);
        };

        if payload.exp <= laravel::now().timestamp().as_second() {
            return Ok(None);
        }

        let Some(user) = User::find(payload.uid).await? else {
            return Ok(None);
        };

        if !user.is_admin_panel_user() {
            return Ok(None);
        }

        let expected_fp = password_fingerprint(&user);
        if !constant_time_eq(&expected_fp, &payload.fp) {
            return Ok(None);
        }

        Ok(Some(user))
    }
}
