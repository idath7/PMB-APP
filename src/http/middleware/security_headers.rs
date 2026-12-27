use laravel::http::{Next, Request, Response, middleware};

/// Enforces baseline security headers, strict anti-framing / anti-embedding protections
/// (blocking external iframes, objects, and cross-origin wrappers), and a local-only CSP
/// with outbound Google Maps allowed solely for Click-to-Load map embeds.
#[middleware]
pub async fn app_security_headers(request: Request, next: Next) -> Response {
    let is_public_og_image = request.path() == "/branding/og-image";
    let response = next.run(request).await;

    let is_local = std::env::var("APP_ENV").map(|v| v == "local").unwrap_or(false);

    let csp = if is_local {
        "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' http://localhost:5173 http://127.0.0.1:5173; style-src 'self' 'unsafe-inline' http://localhost:5173 http://127.0.0.1:5173; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws://localhost:5173 ws://127.0.0.1:5173 http://localhost:5173 http://127.0.0.1:5173; frame-src 'self' https://www.google.com https://maps.google.com https://www.google.co.id; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    } else {
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' https://www.google.com https://maps.google.com https://www.google.co.id; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    };

    let corp = if is_public_og_image {
        "cross-origin"
    } else {
        "same-origin"
    };

    response.with_headers([
        ("x-frame-options", "DENY"),
        ("cross-origin-opener-policy", "same-origin"),
        ("cross-origin-resource-policy", corp),
        ("referrer-policy", "strict-origin-when-cross-origin"),
        ("permissions-policy", "camera=(), microphone=(), geolocation=()"),
        ("content-security-policy", csp),
    ])
}
