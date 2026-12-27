use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

use crate::http::middleware::restrict_api_access;

pub fn routes(route: &mut Router) {
    route
        .middleware(restrict_api_access)
        .middleware(Throttle::per_minute(120))
        .group(|route| {
            route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
        });
}
