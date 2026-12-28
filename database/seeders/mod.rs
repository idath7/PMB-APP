mod rbac;
mod spmb_master;

use laravel::db::seeder;
use laravel::model::create;

use crate::actions::rbac as rbac_actions;
use crate::models::User;

pub use rbac::rbac;
pub use spmb_master::spmb_master;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    rbac().await?;

    // Production installs MUST remain 100% clean (no dummy accounts, no dummy master data).
    // The first Super Admin account is created through the first-run setup flow (`/setup` or `spmb admin:setup`).
    if laravel::config().app.env.is_production() {
        return Ok(());
    }

    spmb_master().await?;

    let super_admin =
        ensure_admin_user("Super Admin SPMB", "superadmin@spmb.local", Some("081200000001"), true).await?;
    rbac_actions::assign_role_by_slug(super_admin.id, "super_admin", None).await?;

    let admin_spmb = ensure_admin_user(
        "Admin Operasional SPMB",
        "admin@spmb.local",
        Some("081200000002"),
        false,
    )
    .await?;
    rbac_actions::assign_role_by_slug(admin_spmb.id, "admin_spmb", None).await?;

    let verifikator = ensure_admin_user(
        "Verifikator Berkas",
        "verifikator@spmb.local",
        Some("081200000003"),
        false,
    )
    .await?;
    rbac_actions::assign_role_by_slug(verifikator.id, "verifikator", None).await?;

    Ok(())
}

async fn ensure_admin_user(
    name: &str,
    email: &str,
    phone: Option<&str>,
    is_super_admin: bool,
) -> laravel::Result<User> {
    if let Some(existing) = User::query().filter(User::email.eq(email)).first().await? {
        return Ok(existing);
    }

    create!(User {
        name: name.to_owned(),
        email: email.to_owned(),
        phone: phone.map(str::to_owned),
        user_type: "admin".to_owned(),
        is_super_admin,
        is_active: true,
        email_verified_at: Some(laravel::now()),
        password: "password",
    })
    .await
}
