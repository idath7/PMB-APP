use laravel::auth::Authenticated;
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::{User, UserPreference};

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

fn default_true() -> bool {
    true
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
