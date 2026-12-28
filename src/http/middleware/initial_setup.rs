use laravel::http::{Json, Next, Redirect, Request, Response, StatusCode, middleware};
use serde_json::json;

use crate::actions::initial_setup;

pub const SETUP_PATH: &str = "/setup";

pub fn is_setup_exempt_path(path: &str) -> bool {
    path == SETUP_PATH
        || path == "/up"
        || path == "/robots.txt"
        || path == "/favicon.ico"
        || path.starts_with("/branding/")
        || path == "/api"
        || path.starts_with("/api/")
}

pub fn should_redirect_to_setup(is_production: bool, has_super_admin: bool, path: &str) -> bool {
    is_production && !has_super_admin && !is_setup_exempt_path(path)
}

/// On fresh production installations with zero Super Admin accounts, directs all web traffic
/// to the one-time `/setup` wizard before exposing the portal or admin login.
#[middleware]
pub async fn ensure_initial_setup(request: Request, next: Next) -> laravel::Result<Response> {
    let is_production = laravel::config().app.env.is_production();
    let path = request.path();

    if !is_production || is_setup_exempt_path(path) {
        return Ok(next.run(request).await);
    }

    let has_admin = initial_setup::has_super_admin().await?;
    if should_redirect_to_setup(is_production, has_admin, path) {
        if request.expects_json() {
            return Ok(Response::new(Json(json!({
                "message": "Pengaturan awal belum selesai. Buat akun Super Admin pertama melalui /setup."
            })))
            .with_status(StatusCode::SERVICE_UNAVAILABLE));
        }

        return Ok(Response::new(Redirect::to(SETUP_PATH)));
    }

    Ok(next.run(request).await)
}

/// Permanently locks `POST /setup` with `404` before request validation once a Super Admin exists.
#[middleware]
pub async fn require_setup_pending(request: Request, next: Next) -> laravel::Result<Response> {
    if initial_setup::has_super_admin().await? {
        laravel::abort!(404);
    }

    Ok(next.run(request).await)
}
