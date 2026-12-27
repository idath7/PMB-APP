use laravel::config::cors::{Allowed, Cors};
use laravel::config::{self, Env};
use laravel::time::ToSpan;

use crate::http::middleware::api_access;

#[config::section]
fn cors(env: &Env) -> Cors {
    let raw_origins = env.get::<String>("API_CORS_ALLOWED_ORIGINS").unwrap_or_default();
    let allowed_origins = api_access::parse_allowed_origins(&raw_origins);

    Cors {
        paths: vec!["api/*".to_owned()],
        methods: Allowed::only(["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]),
        origins: Allowed::only(allowed_origins),
        origin_patterns: Vec::new(),
        headers: Allowed::only(["Accept", "Authorization", "Content-Type", "X-Requested-With"]),
        exposed_headers: Vec::new(),
        max_age: Some(600.seconds().into()),
        credentials: false,
    }
}
