use laravel::http::{Next, middleware};
use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::actions::in_app_notifications::{self, AUDIENCE_ADMIN, AUDIENCE_APPLICANT};
use crate::actions::rbac::{self, RoleSummary};
use crate::config::version;
use crate::http::middleware::{last_view, security_headers};
use crate::models::{AdmissionWorkflowConfig, SchoolSetting, User, UserPreference};
use crate::support::admin_auth;

#[derive(Serialize)]
struct AuthUserProp {
    id: u64,
    name: String,
    email: String,
    phone: Option<String>,
    nip: Option<String>,
    avatar_url: Option<String>,
    user_type: String,
    is_super_admin: bool,
    is_active: bool,
    must_change_password: bool,
}

#[derive(Serialize)]
struct AuthProp {
    user: Option<AuthUserProp>,
    roles: Vec<RoleSummary>,
    permissions: Vec<String>,
}

#[derive(Serialize)]
struct SchoolProp {
    app_name: String,
    school_name: String,
    school_level: String,
    npsn: Option<String>,
    school_logo_url: Option<String>,
    app_logo_url: Option<String>,
    regional_locale: String,
    timezone: String,
    date_format: String,
    use_24_hour_clock: bool,
    payment_module_enabled: bool,
    admission_config: AdmissionWorkflowConfig,
    openwa_enabled: bool,
    default_theme_mode: String,
    enforce_global_theme: bool,
}

#[derive(Serialize)]
struct NotificationsSummaryProp {
    unread_count: i64,
}

#[derive(Serialize)]
struct ThemePreferenceProp {
    mode: String,
    force_mode: bool,
    sidebar_theme: String,
    header_theme: String,
    active_accent: String,
    sidebar_collapsed: bool,
}

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let school = SchoolSetting::current().await?;
        let path = request.path();
        let is_admin_zone = admin_auth::is_admin_zone_path(path);
        let is_admin_panel_route = path == "/admin" || path.starts_with("/admin/");

        // Strict zone-based user filtering:
        // - Admin zone only exposes active admin users (resolved via AdminCookieGuard)
        // - Public & applicant zones only expose active applicant users (never admin sessions)
        let raw_user: Option<User> = request.user().await?;
        let user: Option<User> = raw_user.filter(|u| {
            if is_admin_zone {
                u.is_admin_panel_user()
            } else {
                u.is_applicant_user()
            }
        });

        let share_changelog = is_admin_panel_route && user.as_ref().is_some_and(User::is_admin_panel_user);

        let (auth_prop, theme_prop, last_view_state, notifications_summary) = if let Some(user) = user {
            let is_admin = user.is_admin_panel_user();
            let audience = if is_admin { AUDIENCE_ADMIN } else { AUDIENCE_APPLICANT };

            let rbac_fut = async {
                if is_admin {
                    rbac::user_roles_and_permissions(&user).await
                } else {
                    Ok((Vec::new(), Vec::new()))
                }
            };
            let unread_fut = async { Ok(in_app_notifications::unread_count(user.id, audience).await.unwrap_or(0)) };
            let pref_fut = UserPreference::query()
                .filter(UserPreference::user_id.eq(user.id))
                .first();

            let ((roles, permissions), unread_count, pref) = tokio::try_join!(rbac_fut, unread_fut, pref_fut)?;

            let last_view_state =
                last_view::build_shared_last_view_state(&user, &school, &permissions, pref.as_ref(), is_admin);

            let theme = if let Some(pref) = pref {
                ThemePreferenceProp {
                    mode: pref.theme_mode,
                    force_mode: pref.force_theme,
                    sidebar_theme: pref.sidebar_theme,
                    header_theme: pref.header_theme,
                    active_accent: pref.active_accent,
                    sidebar_collapsed: pref.sidebar_collapsed,
                }
            } else {
                ThemePreferenceProp {
                    mode: school.default_theme_mode.clone(),
                    force_mode: true,
                    sidebar_theme: "dark".to_owned(),
                    header_theme: "light".to_owned(),
                    active_accent: "#FE8A7D".to_owned(),
                    sidebar_collapsed: false,
                }
            };

            let avatar_url = user.avatar_url();
            let auth = AuthProp {
                user: Some(AuthUserProp {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone,
                    nip: user.nip,
                    avatar_url,
                    user_type: user.user_type,
                    is_super_admin: user.is_super_admin,
                    is_active: user.is_active,
                    must_change_password: user.must_change_password,
                }),
                roles,
                permissions,
            };

            (auth, theme, last_view_state, NotificationsSummaryProp { unread_count })
        } else {
            (
                AuthProp {
                    user: None,
                    roles: Vec::new(),
                    permissions: Vec::new(),
                },
                ThemePreferenceProp {
                    mode: school.default_theme_mode.clone(),
                    force_mode: true,
                    sidebar_theme: "dark".to_owned(),
                    header_theme: "light".to_owned(),
                    active_accent: "#FE8A7D".to_owned(),
                    sidebar_collapsed: false,
                },
                last_view::LastViewState::default(),
                NotificationsSummaryProp { unread_count: 0 },
            )
        };

        let status = request
            .session()
            .ok()
            .and_then(|session| session.get::<String>("status"));

        let app_name = school.school_name.clone();
        let school_logo_url = school.school_logo_url();
        let app_logo_url = school.app_logo_url();
        let admission_config = school.effective_admission_config();
        let school_prop = SchoolProp {
            app_name: school.app_name,
            school_name: school.school_name,
            school_level: school.school_level,
            npsn: school.npsn,
            school_logo_url,
            app_logo_url,
            regional_locale: school.regional_locale,
            timezone: school.timezone,
            date_format: school.date_format,
            use_24_hour_clock: school.use_24_hour_clock,
            payment_module_enabled: school.payment_module_enabled,
            admission_config,
            openwa_enabled: school.openwa_enabled,
            default_theme_mode: school.default_theme_mode,
            enforce_global_theme: school.enforce_global_theme,
        };

        let changelog_releases = if share_changelog {
            version::changelog_releases()
        } else {
            Vec::new()
        };

        Ok(props! {
            name => app_name,
            appVersion => version::APP_VERSION,
            changelog => changelog_releases,
            lastViewUrl => last_view_state.last_view_url,
            lastWorkingView => last_view_state.last_working_view,
            recentViews => last_view_state.recent_views,
            auth => auth_prop,
            school => school_prop,
            themePreference => theme_prop,
            notificationsSummary => notifications_summary,
            status => status,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        // Inertia history encryption requires browser Web Crypto (`window.crypto.subtle`),
        // which is unavailable on plain HTTP LAN/server-IP origins and throws `Unable to encrypt history`.
        // Enable it dynamically per request inside `adaptive_inertia_history_encryption`.
        config.encrypt_history(false)
    }
}

/// Enables Inertia client-side history encryption only on trustworthy browser origins
/// (HTTPS or loopback) so plain-HTTP IP/LAN navigation (login, logout, SPA transitions)
/// never freezes waiting on unavailable `window.crypto.subtle`.
#[middleware]
pub async fn adaptive_inertia_history_encryption(request: Request, next: Next) -> Response {
    let trustworthy = security_headers::is_trustworthy_origin(request.is_secure(), &request.host());
    let _ = inertia::encrypt_history(trustworthy);
    next.run(request).await
}
