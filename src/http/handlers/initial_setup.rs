use laravel::inertia::{self, props};
use laravel::prelude::*;
use laravel::validation::{InvalidInput, ValidRequest, invalid};
use serde_json::json;

use crate::actions::initial_setup::{self, InitialSetupError, InitialSetupPayload};
use crate::models::SchoolSetting;
use crate::support::admin_auth;

#[laravel::input]
#[validate(anyone)]
pub struct InitialSetupInput {
    #[validate(required, max_length(200))]
    pub school_name: String,
    #[validate(max_length(120))]
    pub app_name: Option<String>,
    #[validate(max_length(16))]
    pub school_level: Option<String>,
    #[validate(required, max_length(150))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(190))]
    pub email: String,
    #[validate(max_length(32))]
    pub phone: Option<String>,
    #[validate(required, min_length(8), max_length(128))]
    pub password: String,
    #[validate(required, max_length(128))]
    pub password_confirmation: String,
}

pub async fn show() -> laravel::Result<Response> {
    if initial_setup::has_super_admin().await? {
        return Ok(Response::new(Redirect::to(admin_auth::ADMIN_LOGIN_PATH)));
    }

    let settings = SchoolSetting::current().await?;

    Ok(Response::new(inertia::render(
        "Setup/InitialAdmin",
        props! {
            defaultAppName => settings.app_name,
            defaultSchoolLevel => settings.school_level,
        },
    )))
}

pub async fn store(input: ValidRequest<InitialSetupInput>) -> laravel::Result<Redirect> {
    if initial_setup::has_super_admin().await? {
        laravel::abort!(404);
    }

    let (form, request) = input.into_parts();

    if form.password != form.password_confirmation {
        invalid!(password_confirmation => "Konfirmasi kata sandi tidak cocok.");
    }

    if initial_setup::is_weak_initial_password(&form.password) {
        invalid!(password => "Gunakan kata sandi yang lebih kuat (minimal 8 karakter, bukan 'password' atau '12345678').");
    }

    let user = match initial_setup::complete_initial_setup(InitialSetupPayload {
        school_name: form.school_name,
        app_name: form.app_name,
        school_level: form.school_level.unwrap_or_else(|| "Umum".to_owned()),
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        ip_address: Some(request.ip().to_string()),
    })
    .await
    {
        Ok(user) => user,
        Err(InitialSetupError::AlreadyCompleted) => laravel::abort!(404),
        Err(InitialSetupError::Validation { field, message }) => {
            let mut errors = InvalidInput::new();
            errors.add(field, message);
            return Err(errors.into());
        }
        Err(InitialSetupError::Internal(err)) => return Err(err),
    };

    let admin_cookie = admin_auth::build_admin_cookie_for_request(&user, false, &request)?;

    inertia::flash(
        "sweet_alert",
        json!({
            "icon": "success",
            "title": "Akun Super Admin Siap!",
            "message": format!(
                "Selamat datang, {}. Sistem siap digunakan tanpa data contoh — silakan mulai dengan mengatur Tahun Ajaran, Gelombang, dan Program.",
                user.name
            ),
            "badge": "Super Admin",
            "timer": 4200,
        }),
    )?;

    Ok(Redirect::to("/admin").with_cookie(admin_cookie))
}
