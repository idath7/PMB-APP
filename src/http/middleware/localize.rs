use laravel::http::{Next, Request, Response, middleware};
use laravel::lang;

/// Forces Indonesian validation and application locale on every web request so
/// built-in validation rules always render clear Bahasa Indonesia messages.
#[middleware]
pub async fn localize_app(request: Request, next: Next) -> Response {
    lang::set_locale("id");

    next.run(request).await
}
