use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Media, OgType, Robots, TwitterCard};
use laravel::{Application, inertia, model};

use crate::http::middleware::{
    HandleInertiaRequests, app_security_headers, localize_app, scope_admin_zone_auth, track_last_view,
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

pub fn configure() -> ApplicationBuilder {
    let trusted_proxies = configured_trusted_proxies();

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
                    .description("Portal resmi Sistem Penerimaan Murid Baru (SPMB).")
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
            if !trusted_proxies.is_empty() {
                middleware.trust_proxies(trusted_proxies.clone());
            }
            middleware.append(app_security_headers).web(|web| {
                web.append(localize_app);
                web.append(scope_admin_zone_auth);
                web.append(track_last_view);
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
