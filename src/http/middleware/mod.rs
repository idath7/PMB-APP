pub mod api_access;
mod handle_inertia_requests;
pub mod initial_setup;
pub mod last_view;
mod localize;
mod rbac;
pub mod security_headers;

pub use api_access::restrict_api_access;
pub use handle_inertia_requests::{HandleInertiaRequests, adaptive_inertia_history_encryption};
pub use initial_setup::{ensure_initial_setup, require_setup_pending};
pub use last_view::track_last_view;
pub use localize::localize_app;
pub use rbac::{
    redirect_if_admin_authenticated, redirect_if_applicant_authenticated, require_admin_auth, require_any_permission,
    require_applicant_auth, require_permission, scope_admin_zone_auth,
};
pub use security_headers::app_security_headers;
