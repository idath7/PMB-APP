use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::ValidRequest;
use serde_json::json;

use crate::http::middleware::last_view;
use crate::models::{User, UserPreference};
use crate::support::admin_auth;

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateThemePreference {
    #[validate(required, max_length(16))]
    pub mode: String,
    #[serde(default = "default_true")]
    pub force_mode: bool,
    #[validate(required, max_length(16))]
    pub sidebar_theme: String,
    #[validate(required, max_length(16))]
    pub header_theme: String,
    #[validate(required, max_length(16))]
    pub active_accent: String,
    #[serde(default)]
    pub sidebar_collapsed: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SyncLastViewInput {
    #[validate(required, max_length(512))]
    pub url: String,
}

fn default_true() -> bool {
    true
}

pub async fn update_last_view(
    Authenticated(user): Authenticated<User>,
    session: Session,
    input: ValidRequest<SyncLastViewInput>,
) -> laravel::Result<Json<serde_json::Value>> {
    let (form, request) = input.into_parts();
    let is_admin_zone = admin_auth::is_admin_zone_path(request.path());
    let is_admin = if is_admin_zone {
        laravel::abort_unless(user.is_admin_panel_user(), 403)?;
        true
    } else {
        laravel::abort_unless(user.is_applicant_user(), 403)?;
        false
    };

    let state = last_view::sync_client_last_view(&user, Some(&session), &form.url, is_admin).await?;

    Ok(Json(json!({
        "ok": true,
        "lastViewUrl": state.last_view_url,
        "lastWorkingView": state.last_working_view,
        "recentViews": state.recent_views,
    })))
}

pub async fn clear_last_view(
    Authenticated(user): Authenticated<User>,
    session: Session,
    request: Request,
) -> laravel::Result<Json<serde_json::Value>> {
    let is_admin_zone = admin_auth::is_admin_zone_path(request.path());
    let is_admin = if is_admin_zone {
        laravel::abort_unless(user.is_admin_panel_user(), 403)?;
        true
    } else {
        laravel::abort_unless(user.is_applicant_user(), 403)?;
        false
    };

    last_view::clear_last_view_history(&user, Some(&session), is_admin).await?;

    Ok(Json(json!({
        "ok": true,
        "lastViewUrl": null,
        "lastWorkingView": null,
        "recentViews": [],
    })))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<UpdateThemePreference>,
) -> laravel::Result<Redirect> {
    let mode = match form.mode.as_str() {
        "dark" => "dark",
        "system" => "system",
        _ => "light",
    }
    .to_owned();

    let sidebar_theme = match form.sidebar_theme.as_str() {
        "light" => "light",
        _ => "dark",
    }
    .to_owned();

    let header_theme = match form.header_theme.as_str() {
        "dark" => "dark",
        _ => "light",
    }
    .to_owned();

    let active_accent = if form.active_accent.starts_with('#') && form.active_accent.len() <= 9 {
        form.active_accent
    } else {
        "#FE8A7D".to_owned()
    };

    if let Some(mut existing) = UserPreference::query()
        .filter(UserPreference::user_id.eq(user.id))
        .first()
        .await?
    {
        update!(existing {
            theme_mode: mode,
            force_theme: form.force_mode,
            sidebar_theme,
            header_theme,
            active_accent,
            sidebar_collapsed: form.sidebar_collapsed,
        })
        .await?;
    } else {
        create!(UserPreference {
            user_id: user.id,
            theme_mode: mode,
            force_theme: form.force_mode,
            sidebar_theme,
            header_theme,
            active_accent,
            sidebar_collapsed: form.sidebar_collapsed,
        })
        .await?;
    }

    Ok(Redirect::back())
}
