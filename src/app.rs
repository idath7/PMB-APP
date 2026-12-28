use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Media, OgType, Robots, TwitterCard};
use laravel::{Application, inertia, model};

use crate::http::middleware::{
    HandleInertiaRequests, adaptive_inertia_history_encryption, app_security_headers, ensure_initial_setup,
    localize_app, scope_admin_zone_auth, track_last_view,
};
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

fn configured_trusted_proxies() -> Vec<String> {
    let raw = std::env::var("TRUSTED_PROXIES")
        .unwrap_or_else(|_| "127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1".to_owned());
    raw.split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .collect()
}

pub fn resolve_trusted_hosts(trusted_hosts_env: Option<&str>, app_url_env: Option<&str>) -> Vec<String> {
    if let Some(raw) = trusted_hosts_env {
        let explicit: Vec<String> = raw
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .collect();
        if !explicit.is_empty() {
            return explicit;
        }
    }

    let app_url = app_url_env.unwrap_or_default().trim();
    if app_url.is_empty() {
        return vec!["*".to_owned()];
    }

    let without_scheme = app_url.split_once("://").map_or(app_url, |(_, rest)| rest);
    let authority = without_scheme.split(['/', '?', '#']).next().unwrap_or("");
    let host = if let Some(rest) = authority.strip_prefix('[') {
        rest.split_once(']')
            .map_or(authority, |(ip, _)| &authority[..ip.len() + 2])
    } else {
        authority.split(':').next().unwrap_or("")
    }
    .trim()
    .to_ascii_lowercase();

    if host.is_empty() || matches!(host.as_str(), "localhost" | "127.0.0.1" | "[::1]") {
        // Multi-domain / flexible IP & LAN mode (restrict explicitly via TRUSTED_HOSTS if desired).
        return vec!["*".to_owned()];
    }

    // Single-domain lock mode: trust APP_URL host, subdomains, and loopback for /up healthcheck.
    vec![
        host.clone(),
        format!("*.{host}"),
        "localhost".to_owned(),
        "127.0.0.1".to_owned(),
        "[::1]".to_owned(),
    ]
}

fn configured_trusted_hosts() -> Vec<String> {
    let trusted_env = std::env::var("TRUSTED_HOSTS").ok();
    let app_url_env = std::env::var("APP_URL").ok();
    resolve_trusted_hosts(trusted_env.as_deref(), app_url_env.as_deref())
}

pub fn configure() -> ApplicationBuilder {
    let trusted_proxies = configured_trusted_proxies();
    let trusted_hosts = configured_trusted_hosts();

    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_head(|head, config| {
            head.defaults(
                Head::new()
                    .title_template(format!("%s — {}", config.app.name))
                    .description("Portal Sistem Penerimaan Murid Baru (SPMB).")
                    .og_type(OgType::Website)
                    .og_site_name(&config.app.name)
                    .og_locale("id_ID")
                    .twitter_card(TwitterCard::SummaryLargeImage)
                    .theme_color("#01a9ac")
                    .theme_color_for(Media::Dark, "#222b3b")
                    .application_name(&config.app.name),
            );
            head.errors(Head::new().robots([Robots::NoIndex, Robots::Follow]));
            head.error(
                404,
                Head::new().description("Halaman yang Anda cari tidak ditemukan atau telah dipindahkan."),
            );
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(move |middleware, _| {
            middleware.trust_hosts(trusted_hosts.clone());
            if !trusted_proxies.is_empty() {
                middleware.trust_proxies(trusted_proxies.clone());
            }
            middleware.append(app_security_headers).web(|web| {
                web.append(localize_app);
                web.append(scope_admin_zone_auth);
                web.append(ensure_initial_setup);
                web.append(track_last_view);
                web.append(inertia::middleware(HandleInertiaRequests));
                web.append(adaptive_inertia_history_encryption);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
