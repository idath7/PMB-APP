use laravel::auth::{Auth, Authenticate};
use laravel::http::{Method, Next, Redirect, Request, Response, middleware};
use laravel::prelude::Session;

use crate::actions::rbac;
use crate::http::middleware::last_view;
use crate::models::User;
use crate::support::admin_auth;

/// Runs inside the `web` middleware stack before `track_last_view` and Inertia sharing.
/// Forces `/admin/*` and `/panitia/auth` to resolve identity ONLY from `AdminCookieGuard`
/// (preserving test `.acting_as()`), completely ignoring any applicant session.
#[middleware]
pub async fn scope_admin_zone_auth(request: Request, next: Next) -> laravel::Result<Response> {
    if admin_auth::is_admin_zone_path(request.path()) {
        return Authenticate::via::<admin_auth::AdminCookieGuard>()
            .optional()
            .handle(request, next)
            .await;
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_admin_auth(
    auth: Auth<User>,
    session: Session,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        if request.expects_json() {
            laravel::abort!(401);
        }

        if *request.method() == Method::GET && !request.prefetch() {
            let path = request.path();
            if last_view::sanitize_last_view_url(path, true).is_some() {
                let full_url = match request.full_url().split_once('?') {
                    Some((_, q)) if !q.is_empty() => format!("{path}?{q}"),
                    _ => path.to_owned(),
                };
                if let Some(safe_intended) = last_view::sanitize_last_view_url(&full_url, true) {
                    session.put(admin_auth::ADMIN_INTENDED_SESSION_KEY, safe_intended);
                }
            }
        }

        return Ok(Response::new(Redirect::to(admin_auth::ADMIN_LOGIN_PATH)));
    };

    laravel::abort_unless(user.is_admin_panel_user(), 403)?;

    let path = request.path();
    let allowed_while_forced =
        path == "/admin/ganti-sandi-wajib" || path == "/admin/logout" || path == "/admin/preferences/theme";
    if user.must_change_password && !allowed_while_forced {
        if request.expects_json() {
            laravel::abort!(403);
        }
        return Ok(Response::new(Redirect::to("/admin/ganti-sandi-wajib")));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn redirect_if_admin_authenticated(
    auth: Auth<User>,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    if let Some(user) = auth.user().await?
        && user.is_admin_panel_user()
    {
        if user.must_change_password {
            return Ok(Response::new(Redirect::to("/admin/ganti-sandi-wajib")));
        }

        let target = last_view::resolve_safe_last_view_url(&user, true).await?;

        return Ok(Response::new(Redirect::to(target)));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_applicant_auth(
    auth: Auth<User>,
    session: Session,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        if request.expects_json() {
            laravel::abort!(401);
        }

        if *request.method() == Method::GET && !request.prefetch() {
            let path = request.path();
            if last_view::sanitize_last_view_url(path, false).is_some() {
                let full_url = match request.full_url().split_once('?') {
                    Some((_, q)) if !q.is_empty() => format!("{path}?{q}"),
                    _ => path.to_owned(),
                };
                if let Some(safe_intended) = last_view::sanitize_last_view_url(&full_url, false) {
                    session.put(last_view::APPLICANT_INTENDED_SESSION_KEY, safe_intended);
                }
            }
        }

        return Ok(Response::new(Redirect::to("/login")));
    };

    laravel::abort_unless(user.is_applicant_user(), 403)?;

    Ok(next.run(request).await)
}

#[middleware]
pub async fn redirect_if_applicant_authenticated(
    auth: Auth<User>,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    if let Some(user) = auth.user().await?
        && user.is_applicant_user()
    {
        let target = last_view::resolve_safe_last_view_url(&user, false).await?;
        return Ok(Response::new(Redirect::to(target)));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_permission(
    auth: Auth<User>,
    request: Request,
    next: Next,
    permission: &'static str,
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        laravel::abort!(403);
    };

    let allowed = user.is_active && rbac::user_has_permission(&user, permission).await?;
    laravel::abort_unless(allowed, 403)?;

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_any_permission(
    auth: Auth<User>,
    request: Request,
    next: Next,
    permissions: &'static [&'static str],
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        laravel::abort!(403);
    };

    if !user.is_active {
        laravel::abort!(403);
    }

    let mut allowed = false;
    for &perm in permissions {
        if rbac::user_has_permission(&user, perm).await? {
            allowed = true;
            break;
        }
    }
    laravel::abort_unless(allowed, 403)?;

    Ok(next.run(request).await)
}
