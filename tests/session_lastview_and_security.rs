use app::config::version;
use app::http::middleware::last_view;
use app::models::{User, UserPreference};
use app::seeders;
use laravel::model::{create, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn admin_session_lastview_persists_across_logout_and_relogin_and_skips_downloads(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;

    // Visit filtered admin page -> recorded in session & user_preferences
    app.get("/admin/registrations?status=submitted")
        .acting_as(&admin)
        .await
        .assert_ok();

    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(admin.id))
        .first_or_fail()
        .await?;
    assert_eq!(
        pref.last_visited_url.as_deref(),
        Some("/admin/registrations?status=submitted")
    );
    assert!(pref.last_visited_at.is_some());

    // Downloading PDF export must NOT overwrite last_visited_url
    app.get("/admin/reports/recap.pdf").acting_as(&admin).await.assert_ok();

    let pref_after_pdf = UserPreference::query()
        .filter(UserPreference::user_id.eq(admin.id))
        .first_or_fail()
        .await?;
    assert_eq!(
        pref_after_pdf.last_visited_url.as_deref(),
        Some("/admin/registrations?status=submitted")
    );

    // Fresh committee login automatically redirects back to the last viewed URL
    app.post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin/registrations?status=submitted");

    Ok(())
}

#[laravel::test]
async fn lastview_sanitizer_blocks_open_redirects_and_cross_role_urls(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;

    // Unit validation of open-redirect & role boundaries
    assert_eq!(last_view::sanitize_last_view_url("//evil.com/admin", true), None);
    assert_eq!(last_view::sanitize_last_view_url("https://evil.com/admin", true), None);
    assert_eq!(last_view::sanitize_last_view_url("/login", true), None);
    assert_eq!(
        last_view::sanitize_last_view_url("/admin/reports/export.xlsx", true),
        None
    );
    assert_eq!(
        last_view::sanitize_last_view_url("/admin/tracks?year_id=2", true),
        Some("/admin/tracks?year_id=2".to_owned())
    );
    // Cross-role isolation
    assert_eq!(last_view::sanitize_last_view_url("/admin/tracks", false), None);
    assert_eq!(last_view::sanitize_last_view_url("/portal", true), None);
    assert_eq!(
        last_view::sanitize_last_view_url("/portal", false),
        Some("/portal".to_owned())
    );

    // Tampered DB URL safely falls back to default home route on login
    let admin = User::factory().super_admin().create().await?;
    let mut pref = create!(UserPreference {
        user_id: admin.id,
        last_visited_url: Some("https://evil.example/phish".to_owned()),
    })
    .await?;
    update!(pref {
        last_visited_url: Some("//evil.example/phish".to_owned()),
    })
    .await?;

    app.post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin");

    Ok(())
}

#[laravel::test]
async fn security_headers_and_version_changelog_shared_props_are_present(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    let admin = User::factory().super_admin().create().await?;

    let response = app.get("/admin").header("Host", "localhost").acting_as(&admin).await;
    response.assert_ok();
    assert_eq!(response.header("x-content-type-options"), Some("nosniff"));
    assert_eq!(response.header("x-frame-options"), Some("DENY"));
    assert_eq!(response.header("cross-origin-opener-policy"), Some("same-origin"));
    assert_eq!(response.header("cross-origin-resource-policy"), Some("same-origin"));
    assert_eq!(
        response.header("referrer-policy"),
        Some("strict-origin-when-cross-origin")
    );
    assert!(response.header("permissions-policy").is_some());
    let admin_csp = response
        .header("content-security-policy")
        .expect("CSP header must be present on admin routes");
    assert!(admin_csp.contains("frame-ancestors 'none'"));
    assert!(admin_csp.contains("object-src 'none'"));

    let public_res = app.get("/").await;
    public_res.assert_ok();
    assert_eq!(public_res.header("x-frame-options"), Some("DENY"));
    assert_eq!(public_res.header("cross-origin-resource-policy"), Some("same-origin"));
    let public_csp = public_res
        .header("content-security-policy")
        .expect("CSP header must be present on public routes");
    assert!(public_csp.contains("frame-ancestors 'none'"));
    assert!(public_csp.contains("object-src 'none'"));

    let api_res = app
        .get("/api/version")
        .header("Origin", "https://external-portal.example")
        .await;
    assert_eq!(api_res.status().as_u16(), 403);
    assert_eq!(api_res.header("access-control-allow-origin"), None);

    response
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("appVersion", version::APP_VERSION)
        .has("changelog");

    assert!(!version::changelog_releases().is_empty());

    Ok(())
}

#[laravel::test]
async fn plain_http_ip_disables_history_encryption_and_coop_while_https_and_localhost_enable_both(
    app: Application,
) -> laravel::Result<()> {
    use app::http::middleware::security_headers::is_trustworthy_origin;

    assert!(is_trustworthy_origin(true, "spmb.example"));
    assert!(is_trustworthy_origin(false, "localhost"));
    assert!(is_trustworthy_origin(false, "sub.localhost"));
    assert!(is_trustworthy_origin(false, "127.0.0.1"));
    assert!(is_trustworthy_origin(false, "[::1]"));
    assert!(!is_trustworthy_origin(false, "192.168.10.5"));
    assert!(!is_trustworthy_origin(false, "203.0.113.25"));
    assert!(!is_trustworthy_origin(false, "spmb.example"));

    app.seed(seeders::rbac).await;
    let admin = User::factory().super_admin().create().await?;

    // 1. Plain HTTP via LAN/server IP: COOP omitted & encryptHistory = false (initial HTML + Inertia XHR)
    let http_ip_login_html = app
        .get("/panitia/auth")
        .header("Host", "192.168.10.5:8007")
        .header("X-Forwarded-Proto", "http")
        .await;
    http_ip_login_html.assert_ok();
    assert_eq!(http_ip_login_html.header("cross-origin-opener-policy"), None);
    assert_eq!(http_ip_login_html.header("x-frame-options"), Some("DENY"));
    assert!(http_ip_login_html.header("content-security-policy").is_some());
    let inertia_version = http_ip_login_html.assert_inertia().page().version.clone();
    assert!(!http_ip_login_html.assert_inertia().page().encrypt_history);

    // Login POST over plain HTTP IP succeeds and redirects cleanly; dashboard XHR visit keeps encryptHistory = false
    app.post("/panitia/auth")
        .header("Host", "192.168.10.5:8007")
        .header("X-Forwarded-Proto", "http")
        .header("X-Inertia", "true")
        .header("X-Inertia-Version", inertia_version.as_str())
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin");

    let http_ip_admin = app
        .get("/admin")
        .acting_as(&admin)
        .header("Host", "192.168.10.5:8007")
        .header("X-Forwarded-Proto", "http")
        .header("X-Inertia", "true")
        .header("X-Inertia-Version", inertia_version.as_str())
        .await;
    http_ip_admin.assert_ok();
    assert_eq!(http_ip_admin.header("cross-origin-opener-policy"), None);
    assert!(!http_ip_admin.assert_inertia().page().encrypt_history);

    // Logout POST over plain HTTP IP redirects cleanly and login XHR keeps encryptHistory = false
    app.post("/admin/logout")
        .acting_as(&admin)
        .header("Host", "192.168.10.5:8007")
        .header("X-Forwarded-Proto", "http")
        .header("X-Inertia", "true")
        .header("X-Inertia-Version", inertia_version.as_str())
        .await
        .assert_redirect_to("/panitia/auth");

    let http_ip_after_logout = app
        .get("/panitia/auth")
        .header("Host", "192.168.10.5:8007")
        .header("X-Forwarded-Proto", "http")
        .header("X-Inertia", "true")
        .header("X-Inertia-Version", inertia_version.as_str())
        .await;
    http_ip_after_logout.assert_ok();
    assert!(!http_ip_after_logout.assert_inertia().page().encrypt_history);

    // 2. HTTPS behind reverse proxy: COOP = same-origin & encryptHistory = true
    let https_admin = app
        .get("/admin")
        .acting_as(&admin)
        .header("Host", "spmb.example")
        .header("X-Forwarded-Proto", "https")
        .header("X-Inertia", "true")
        .header("X-Inertia-Version", inertia_version.as_str())
        .await;
    https_admin.assert_ok();
    assert_eq!(https_admin.header("cross-origin-opener-policy"), Some("same-origin"));
    assert!(https_admin.assert_inertia().page().encrypt_history);

    // 3. Loopback HTTP (localhost): trustworthy origin -> COOP = same-origin & encryptHistory = true
    let localhost_page = app
        .get("/panitia/auth")
        .header("Host", "localhost:8007")
        .header("X-Forwarded-Proto", "http")
        .header("X-Inertia", "true")
        .header("X-Inertia-Version", inertia_version.as_str())
        .await;
    localhost_page.assert_ok();
    assert_eq!(localhost_page.header("cross-origin-opener-policy"), Some("same-origin"));
    assert!(localhost_page.assert_inertia().page().encrypt_history);

    Ok(())
}

#[laravel::test]
async fn environment_compatibility_docker_windows_and_health_route_are_valid(app: Application) -> laravel::Result<()> {
    // 1. Health endpoint required by Docker HEALTHCHECK & reverse proxy load balancers
    app.get("/up").await.assert_ok();

    // 2. Verify Linux Docker production artifacts include all compile-time & runtime assets
    let dockerfile = std::fs::read_to_string("docker/Dockerfile")?;
    assert!(
        dockerfile.contains("CHANGELOG.md"),
        "docker/Dockerfile must copy CHANGELOG.md for include_str! in src/config/version.rs"
    );
    assert!(
        dockerfile.contains("COPY lang /app/lang"),
        "docker/Dockerfile runtime stage must copy lang/ for Indonesian validation messages"
    );
    assert!(
        dockerfile.contains("GET /up"),
        "docker/Dockerfile HEALTHCHECK must probe /up"
    );
    assert!(
        dockerfile.contains("node:26-trixie-slim")
            && dockerfile.contains("rust:1-slim-trixie")
            && dockerfile.contains("debian:trixie-slim")
            && dockerfile.contains("libssl3t64")
            && !dockerfile.contains("bookworm")
            && !dockerfile.contains("node:22")
            && !dockerfile.contains("node:24"),
        "docker/Dockerfile must stay on up-to-date Active LTS & Debian Trixie images (no oldstable/legacy versions)"
    );

    let compose = std::fs::read_to_string("docker-compose.yml")?;
    assert!(
        !std::path::Path::new("docker/docker-compose.yml").exists(),
        "docker-compose.yml must live at repository root (no stale docker/docker-compose.yml)"
    );
    assert!(
        compose.lines().all(|l| l.trim() != "build:")
            && compose.matches("ghcr.io/idath7/pmb-app").count() == 3
            && compose.matches("SPMB_IMAGE_TAG").count() == 3,
        "root docker-compose.yml must be zero-clone image-only (no build: section) using GHCR image on app/queue/scheduler"
    );
    let build_override = std::fs::read_to_string("docker/docker-compose.build.yml")?;
    assert!(
        build_override.contains("context: .") && build_override.contains("dockerfile: docker/Dockerfile"),
        "docker/docker-compose.build.yml must provide optional source build override from context '.'"
    );
    let ci_yml = std::fs::read_to_string(".github/workflows/ci.yml")?;
    assert!(
        !std::path::Path::new(".github/workflows/docker-publish.yml").exists(),
        "CI and GHCR publish must stay unified in a single .github/workflows/ci.yml pipeline"
    );
    assert!(
        ci_yml.contains("postgres:19-alpine")
            && ci_yml.contains("node-version: 26")
            && ci_yml.contains("publish-docker:")
            && ci_yml.contains("needs: [changes, rust, frontend]")
            && ci_yml.contains("packages: write")
            && ci_yml.contains("platforms: linux/amd64")
            && ci_yml.contains("docker/build-push-action@v7")
            && ci_yml.contains("ghcr.io/")
            && ci_yml.contains("cancel-in-progress: ${{ !startsWith(github.ref, 'refs/tags/') }}"),
        ".github/workflows/ci.yml must run unified PostgreSQL 19, Node 26, and test-gated GHCR publish"
    );
    assert!(
        compose.contains("postgres:19-alpine")
            && compose.contains("redis:8-alpine")
            && !compose.contains("redis:7-alpine"),
        "docker-compose.yml must use up-to-date postgres:19-alpine and redis:8-alpine"
    );
    assert!(
        std::path::Path::new("docker/.env.example").exists(),
        "docker/.env.example must exist as the production Docker environment template"
    );
    assert!(
        compose.lines().filter(|l| l.trim() == "env_file:").count() == 3
            && compose.lines().filter(|l| l.trim() == "- .env").count() == 3
            && !compose.contains("- ../.env")
            && compose
                .lines()
                .all(|l| !l.contains("docker/.env") || l.contains("docker/.env.example")),
        "root docker-compose.yml must load standard root .env on all 3 app services (never docker/.env)"
    );
    let postgres_block = compose
        .split("\n    postgres:\n")
        .nth(1)
        .and_then(|s| s.split("\n    # Pub/Sub").next())
        .expect("postgres service block must exist");
    let redis_block = compose
        .split("\n    redis:\n")
        .nth(1)
        .and_then(|s| s.split("\nnetworks:").next())
        .expect("redis service block must exist");
    assert!(
        !postgres_block.contains("ports:") && !redis_block.contains("ports:"),
        "docker-compose.yml must not publish PostgreSQL or Redis ports to the host"
    );
    assert!(
        postgres_block.contains("- data")
            && redis_block.contains("- data")
            && compose.contains("internal: true")
            && !compose.contains("POSTGRES_BIND_HOST")
            && !compose.contains("POSTGRES_PORT"),
        "docker-compose.yml must isolate postgres and redis on an internal Docker network"
    );
    let ports_count = compose.lines().filter(|l| l.trim() == "ports:").count();
    assert_eq!(
        ports_count, 1,
        "only the app service should publish a host port in docker-compose.yml"
    );
    assert!(
        compose.contains("TRUSTED_PROXIES"),
        "docker-compose.yml must configure TRUSTED_PROXIES for reverse proxy deployments"
    );
    assert!(
        !compose.contains(":-8000") && !compose.contains(":-18080"),
        "docker-compose.yml must not hardcode a default host APP_PORT"
    );
    assert!(
        compose.contains("${APP_BIND_HOST:-0.0.0.0}:${APP_PORT:?") && compose.contains(":${CONTAINER_PORT:-8080}"),
        "docker-compose.yml must require explicit APP_PORT from server operator"
    );
    assert!(
        !dockerfile.contains("SERVER_PORT=8000") && dockerfile.contains("${SERVER_PORT:-8080}"),
        "docker/Dockerfile must read SERVER_PORT dynamically without hardcoding 8000"
    );
    assert!(
        dockerfile.contains("ARG SPMB_UID=1000") && dockerfile.contains("ARG SPMB_GID=1000"),
        "docker/Dockerfile must support configurable SPMB_UID and SPMB_GID for bind-mount permissions"
    );
    assert!(
        dockerfile.contains("pub fn _stub()")
            && dockerfile.contains("touch src/lib.rs src/main.rs")
            && dockerfile.contains("cargo build --release --locked"),
        "docker/Dockerfile must pre-build dependencies in a cached layer before copying src/"
    );
    for var in [
        "SPMB_STORAGE_DIR:-./data/storage",
        "SPMB_PG_DATA_DIR:-./data/postgres",
        "SPMB_REDIS_DATA_DIR:-./data/redis",
        "SPMB_BACKUPS_DIR:-./data/backups",
        "APP_KEY:?",
        "POSTGRES_PASSWORD:?",
    ] {
        assert!(compose.contains(var), "docker-compose.yml must configure {var}");
    }
    assert!(
        compose.contains("POSTGRES_SHARED_BUFFERS") && compose.contains("REDIS_MAXMEMORY"),
        "docker-compose.yml must expose manual PostgreSQL and Redis tuning variables"
    );
    assert!(
        compose.contains(":/var/lib/postgresql") && !compose.contains(":/var/lib/postgresql/data"),
        "docker-compose.yml must mount postgres:19-alpine to /var/lib/postgresql (PG 18/19+ standard)"
    );
    assert!(
        compose.contains("QUEUE_WORK_CONCURRENCY") && compose.contains("QUEUE_WORK_SLEEP"),
        "docker-compose.yml must wire queue worker tuning from root .env"
    );
    assert!(
        compose.contains("REDIS_PASSWORD")
            && compose
                .matches("REDIS_URL=\"redis://:$${REDIS_PASSWORD}@redis:6379\"")
                .count()
                == 3
            && compose.contains("redis://:<password>@redis:6379"),
        "docker-compose.yml must auto-derive authenticated REDIS_URL from REDIS_PASSWORD and fail fast on explicit unauthenticated URL"
    );
    let docker_env_example = std::fs::read_to_string("docker/.env.example")?;
    assert!(
        docker_env_example.contains("DB_MAX_CONNECTIONS=")
            && docker_env_example.contains("SERVER_MAX_CONNECTIONS=")
            && docker_env_example.contains("QUEUE_WORK_CONCURRENCY="),
        "docker/.env.example must expose real runtime tuning knobs read by laravel-rust"
    );
    for inactive_key in ["INERTIA_SSR=", "MAIL_MAILER=", "RESEND_API_KEY=", "FILESYSTEM_DISK="] {
        assert!(
            !docker_env_example
                .lines()
                .any(|l| l.trim_start().starts_with(inactive_key)),
            "docker/.env.example must not expose inactive/no-op variable {inactive_key}"
        );
    }
    assert!(
        compose.matches(":/app/storage/app/private/backups").count() == 3,
        "docker-compose.yml must mount SPMB_BACKUPS_DIR on app, queue, and scheduler"
    );

    // Verify cross-OS terminal updaters (Linux update.sh + Windows update-local.ps1/.bat)
    let update_sh = std::fs::read_to_string("update.sh")?;
    assert!(
        !update_sh.contains('\r'),
        "update.sh must use pure LF line endings (no CRLF)"
    );
    assert!(
        update_sh.contains("docker compose -f \"$COMPOSE_FILE\" pull")
            && update_sh.contains("COMPOSE_FILE=\"docker-compose.yml\"")
            && update_sh.contains("BUILD_OVERRIDE_FILE=\"docker/docker-compose.build.yml\"")
            && update_sh.contains("DOCKER_ENV_FILE=\".env\"")
            && update_sh.contains("read_docker_env_var")
            && update_sh.contains("resolve_deploy_mode")
            && update_sh.contains("has_source_repo")
            && update_sh.contains("classify_source_changes")
            && update_sh.contains("action_init_setup")
            && update_sh.contains("action_self_update")
            && update_sh.contains("is_cancel_input")
            && update_sh.contains("is_container_prefix_in_use")
            && update_sh.contains("suggest_free_container_prefix")
            && update_sh.contains("generate_app_key")
            && update_sh.contains("is_port_in_use")
            && update_sh.contains("action_pin_tag")
            && !update_sh.contains("require_git_repo")
            && !update_sh.contains("source \"$DOCKER_ENV_FILE\"")
            && !update_sh.contains("source .env"),
        "update.sh must support hybrid auto-detect (zero-clone GHCR and smart source build) without requiring git"
    );
    let update_ps1 = std::fs::read_to_string("update-local.ps1")?;
    assert!(
        update_ps1.contains("git pull --ff-only") && update_ps1.contains("Ensure-SpmbBinaryUnlocked"),
        "update-local.ps1 must safely check running spmb.exe and use ff-only pull"
    );
    assert!(std::path::Path::new("update-local.bat").exists());
    let gitattributes = std::fs::read_to_string(".gitattributes")?;
    assert!(
        gitattributes.contains("*.sh text eol=lf"),
        ".gitattributes must enforce LF line endings for shell scripts"
    );
    let gitignore = std::fs::read_to_string(".gitignore")?;
    assert!(
        gitignore.contains("/docs/*BLUEPRINT*.md") && gitignore.contains("/docs/01_PRD_SPMB.md"),
        ".gitignore must keep private blueprints and internal spec docs out of Git"
    );

    let dockerignore = std::fs::read_to_string(".dockerignore")?;
    assert!(
        dockerignore.lines().any(|l| l.trim() == ".env") && dockerignore.lines().any(|l| l.trim() == "**/.env"),
        ".dockerignore must exclude root .env and nested .env files from build context"
    );
    assert!(
        !dockerignore
            .lines()
            .any(|l| matches!(l.trim(), "CHANGELOG.md" | "lang" | "lang/")),
        ".dockerignore must not exclude CHANGELOG.md or lang/"
    );

    // 3. Verify lang/id.json parses cleanly as JSON object
    let lang_json: serde_json::Value = serde_json::from_str(&std::fs::read_to_string("lang/id.json")?)?;
    assert!(lang_json.is_object());

    // 4. Verify production TrustHosts resolution prevents 400 Bad Request on IP/multi-domain & /up healthcheck
    assert_eq!(
        app::resolve_trusted_hosts(None, Some("http://localhost")),
        vec!["*".to_owned()]
    );
    assert_eq!(app::resolve_trusted_hosts(None, Some("")), vec!["*".to_owned()]);
    assert_eq!(
        app::resolve_trusted_hosts(None, Some("https://spmb.sekolah.sch.id")),
        vec![
            "spmb.sekolah.sch.id".to_owned(),
            "*.spmb.sekolah.sch.id".to_owned(),
            "localhost".to_owned(),
            "127.0.0.1".to_owned(),
            "[::1]".to_owned(),
        ]
    );
    assert_eq!(
        app::resolve_trusted_hosts(Some("spmb-a.example, *.spmb-b.example"), Some("http://localhost")),
        vec!["spmb-a.example".to_owned(), "*.spmb-b.example".to_owned()]
    );

    Ok(())
}

#[laravel::test]
async fn comprehensive_lastview_sync_anti_overwrite_and_recent_views_deduplication(
    app: Application,
) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let admin = User::factory().super_admin().create().await?;

    // 1. Visit filtered registrations list (server GET)
    app.get("/admin/registrations?status=submitted&page=2")
        .acting_as(&admin)
        .await
        .assert_ok();

    // 2. Sync client-side tabs across Portal Manager & Settings via PUT /admin/preferences/last-view
    app.put("/admin/preferences/last-view")
        .acting_as(&admin)
        .json(serde_json::json!({ "url": "/admin/portal-manager?tab=seo" }))
        .await
        .assert_ok();

    // Switching tabs on the SAME base_path deduplicates instead of flooding recent_views
    let sync_loc = app
        .put("/admin/preferences/last-view")
        .acting_as(&admin)
        .json(serde_json::json!({ "url": "/admin/portal-manager?tab=location" }))
        .await;
    sync_loc.assert_ok();
    let loc_body: serde_json::Value = sync_loc.json();
    assert_eq!(loc_body["lastViewUrl"], "/admin/portal-manager?tab=location");
    assert_eq!(loc_body["lastWorkingView"]["label"], "Kelola Portal · Lokasi & Peta");
    let recent_after_loc = loc_body["recentViews"].as_array().expect("recentViews array");
    let portal_entries = recent_after_loc
        .iter()
        .filter(|item| item["base_path"] == "/admin/portal-manager")
        .count();
    assert_eq!(portal_entries, 1, "same base_path must be deduplicated in recent_views");

    app.put("/admin/preferences/last-view")
        .acting_as(&admin)
        .json(serde_json::json!({ "url": "/admin/settings?tab=openwa" }))
        .await
        .assert_ok();

    // 3. Opening bare /admin Dashboard must NOT overwrite last_working_url
    let dashboard = app.get("/admin").acting_as(&admin).await;
    dashboard.assert_ok();
    dashboard
        .assert_inertia()
        .component("Admin/Dashboard")
        .equals("lastWorkingView.url", "/admin/settings?tab=openwa")
        .equals("lastWorkingView.label", "Pengaturan · WhatsApp (OpenWA)");

    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(admin.id))
        .first_or_fail()
        .await?;
    assert_eq!(pref.last_visited_url.as_deref(), Some("/admin"));
    assert_eq!(pref.last_working_url.as_deref(), Some("/admin/settings?tab=openwa"));

    // 4. Sync Portal Manager SEO tab and verify fresh login lands right back on ?tab=seo
    app.put("/admin/preferences/last-view")
        .acting_as(&admin)
        .json(serde_json::json!({ "url": "/admin/portal-manager?tab=seo" }))
        .await
        .assert_ok();

    app.post("/panitia/auth")
        .form([("email", admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin/portal-manager?tab=seo");

    // 5. Clearing history via DELETE wipes recentViews & lastWorkingView cleanly
    let cleared = app.delete("/admin/preferences/last-view").acting_as(&admin).await;
    cleared.assert_ok();
    let cleared_body: serde_json::Value = cleared.json();
    assert!(cleared_body["lastWorkingView"].is_null());
    assert_eq!(cleared_body["recentViews"].as_array().map(Vec::len), Some(0));

    let pref_after_clear = UserPreference::query()
        .filter(UserPreference::user_id.eq(admin.id))
        .first_or_fail()
        .await?;
    assert_eq!(pref_after_clear.last_working_url, None);

    Ok(())
}

#[laravel::test]
async fn lastview_four_layer_guard_prevents_403_and_404_on_revoked_permissions_disabled_modules_and_deleted_entities(
    app: Application,
) -> laravel::Result<()> {
    use app::models::{AdmissionWorkflowConfig, RecentViewItem, RecentViewList, SchoolSetting};

    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    // Layer 2 (RBAC permission check): admin with NO roles/permissions cannot be bounced into /admin/backups (403)
    let limited_admin = User::factory().admin().create().await?;
    create!(UserPreference {
        user_id: limited_admin.id,
        last_visited_url: Some("/admin/backups?source=upload".to_owned()),
        last_working_url: Some("/admin/backups?source=upload".to_owned()),
        recent_views_json: Some(RecentViewList(vec![RecentViewItem {
            url: "/admin/backups?source=upload".to_owned(),
            base_path: "/admin/backups".to_owned(),
            label: "Backup & Restore · Unggahan".to_owned(),
            section: "Pengaturan & Akses".to_owned(),
            visited_at: 1_700_000_000,
        }])),
    })
    .await?;

    // Syncing forbidden URL via PUT is ignored cleanly
    app.put("/admin/preferences/last-view")
        .acting_as(&limited_admin)
        .json(serde_json::json!({ "url": "/admin/settings?tab=openwa" }))
        .await
        .assert_ok();

    // Without dashboard.view, login safely lands on /admin/profile (zero 403!)
    app.post("/panitia/auth")
        .form([("email", limited_admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin/profile");

    // Layer 3 (Active module guard): disabling payment & selection modules skips /admin/payments
    let mut school = SchoolSetting::current().await?;
    let wf = AdmissionWorkflowConfig {
        selection_module_enabled: false,
        ..Default::default()
    };
    update!(school {
        payment_module_enabled: false,
        admission_config_json: Some(wf),
    })
    .await?;

    let super_admin = User::factory().super_admin().create().await?;
    let mut sa_pref = create!(UserPreference {
        user_id: super_admin.id,
        last_visited_url: Some("/admin/payments?status=pending".to_owned()),
        last_working_url: Some("/admin/payments?status=pending".to_owned()),
    })
    .await?;

    app.post("/panitia/auth")
        .form([("email", super_admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin");

    // Layer 4 (Entity existence guard): deleted / nonexistent /admin/registrations/{id} falls back to /admin/registrations
    update!(sa_pref {
        last_visited_url: Some("/admin/registrations/999999".to_owned()),
        last_working_url: Some("/admin/registrations/999999".to_owned()),
    })
    .await?;

    app.post("/panitia/auth")
        .form([("email", super_admin.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/admin/registrations");

    Ok(())
}

#[laravel::test]
async fn applicant_lastview_step_sync_redirect_and_cross_role_isolation(app: Application) -> laravel::Result<()> {
    app.seed(seeders::rbac).await;
    app.seed(seeders::spmb_master).await;

    let applicant = User::factory().create().await?;

    // Sync wizard step via PUT /preferences/last-view
    let res = app
        .put("/preferences/last-view")
        .acting_as(&applicant)
        .json(serde_json::json!({ "url": "/portal?step=3" }))
        .await;
    res.assert_ok();
    let body: serde_json::Value = res.json();
    assert_eq!(body["lastViewUrl"], "/portal?step=3");
    assert_eq!(body["lastWorkingView"]["label"], "Portal Pendaftar · Unggah Berkas");

    // Cross-role injection (/admin/*) and open-redirect attempts must be ignored
    app.put("/preferences/last-view")
        .acting_as(&applicant)
        .json(serde_json::json!({ "url": "/admin/settings?tab=openwa" }))
        .await
        .assert_ok();
    app.put("/preferences/last-view")
        .acting_as(&applicant)
        .json(serde_json::json!({ "url": "https://evil.example/portal" }))
        .await
        .assert_ok();

    let pref = UserPreference::query()
        .filter(UserPreference::user_id.eq(applicant.id))
        .first_or_fail()
        .await?;
    assert_eq!(pref.last_visited_url.as_deref(), Some("/portal?step=3"));

    // Fresh applicant login redirects directly to /portal?step=3
    app.post("/login")
        .form([("identifier", applicant.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/portal?step=3");

    // Already-authenticated applicant hitting /login also redirects to /portal?step=3
    app.get("/login")
        .acting_as(&applicant)
        .await
        .assert_redirect_to("/portal?step=3");

    // Profile tab sync persists across applicant login too
    app.put("/preferences/last-view")
        .acting_as(&applicant)
        .json(serde_json::json!({ "url": "/portal/profile?tab=password" }))
        .await
        .assert_ok();

    app.post("/login")
        .form([("identifier", applicant.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/portal/profile?tab=password");

    Ok(())
}
