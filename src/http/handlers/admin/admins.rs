use laravel::auth::Authenticated;
use laravel::hash::{self, Password};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::rbac::{self, RoleSummary};
use crate::models::{Role, User};
use crate::support::digits;

pub const DEFAULT_ADMIN_PASSWORD: &str = "12345678";

#[derive(Serialize)]
struct AdminRow {
    id: u64,
    name: String,
    email: String,
    nip: Option<String>,
    phone: Option<String>,
    is_super_admin: bool,
    is_active: bool,
    must_change_password: bool,
    last_login_at: Option<String>,
    created_at: String,
    roles: Vec<RoleSummary>,
}

#[derive(Serialize)]
struct RoleOption {
    id: u64,
    slug: String,
    name: String,
    is_system: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreAdminInput {
    #[validate(required, max_length(150))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(190), unique(User::email))]
    pub email: String,
    #[validate(max_length(32))]
    pub nip: Option<String>,
    #[validate(max_length(32))]
    pub phone: Option<String>,
    #[validate(password)]
    pub password: Option<Password>,
    #[serde(default)]
    pub is_super_admin: bool,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default = "default_true")]
    pub must_change_password: bool,
    #[serde(default)]
    pub role_ids: Vec<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateAdminInput {
    #[validate(required, max_length(150))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(190))]
    pub email: String,
    #[validate(max_length(32))]
    pub nip: Option<String>,
    #[validate(max_length(32))]
    pub phone: Option<String>,
    #[validate(password)]
    pub password: Option<Password>,
    #[serde(default)]
    pub is_super_admin: bool,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default)]
    pub must_change_password: Option<bool>,
    #[serde(default)]
    pub role_ids: Vec<u64>,
}

fn default_true() -> bool {
    true
}

/// Prevents non-super-admin actors with `admins.manage` from escalating privileges by assigning
/// the `super_admin` role or any role that grants permissions the actor does not hold.
async fn ensure_actor_can_assign_roles(actor: &User, role_ids: &[u64]) -> laravel::Result<Result<(), String>> {
    if actor.is_super_admin || role_ids.is_empty() {
        return Ok(Ok(()));
    }

    let target_roles = Role::query().filter(Role::id.is_in(role_ids)).get().await?;
    if target_roles.iter().any(|r| r.slug == "super_admin") {
        return Ok(Err(
            "Hanya Super Admin yang dapat menetapkan role Super Admin.".to_owned()
        ));
    }

    let actor_perms: std::collections::HashSet<String> = rbac::user_permissions(actor).await?.into_iter().collect();
    let target_role_ids: Vec<i64> = target_roles.iter().map(|r| r.id as i64).collect();
    if !target_role_ids.is_empty() {
        let granted_keys: Vec<String> = laravel::db::table("permissions as p")
            .join(
                "role_permissions as rp",
                laravel::db::col("rp.permission_id").eq(laravel::db::col("p.id")),
            )
            .filter(laravel::db::col("rp.role_id").is_in(&target_role_ids))
            .select(["p.key"])
            .distinct()
            .pluck("key")
            .await?;

        if granted_keys.iter().any(|k| !actor_perms.contains(k)) {
            return Ok(Err(
                "Anda tidak dapat menetapkan role yang memiliki hak akses di atas kewenangan akun Anda.".to_owned(),
            ));
        }
    }

    Ok(Ok(()))
}

pub async fn index() -> laravel::Result<Page> {
    let users = User::query()
        .filter(User::user_type.eq("admin") | User::is_super_admin.eq(true))
        .order_by(User::is_super_admin.desc())
        .order_by(User::id.asc())
        .get()
        .await?;

    let user_ids: Vec<u64> = users.iter().map(|u| u.id).collect();
    let mut roles_map = rbac::roles_for_users(&user_ids).await?;

    let admins: Vec<AdminRow> = users
        .into_iter()
        .map(|u| {
            let roles = roles_map.remove(&u.id).unwrap_or_default();
            AdminRow {
                id: u.id,
                name: u.name,
                email: u.email,
                nip: u.nip,
                phone: u.phone,
                is_super_admin: u.is_super_admin,
                is_active: u.is_active,
                must_change_password: u.must_change_password,
                last_login_at: u.last_login_at.map(|ts| ts.to_string()),
                created_at: u.created_at.to_string(),
                roles,
            }
        })
        .collect();

    let roles: Vec<RoleOption> = Role::query()
        .order_by(Role::id.asc())
        .get()
        .await?
        .into_iter()
        .map(|r| RoleOption {
            id: r.id,
            slug: r.slug,
            name: r.name,
            is_system: r.is_system,
        })
        .collect();

    Ok(inertia::render(
        "Admin/Admins/Index",
        props! {
            admins,
            roles,
            defaultAdminPassword => DEFAULT_ADMIN_PASSWORD,
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<StoreAdminInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if form.is_super_admin && !actor.is_super_admin {
        invalid!(is_super_admin => "Hanya Super Admin yang dapat menetapkan status Super Admin.");
    }
    if let Err(msg) = ensure_actor_can_assign_roles(&actor, &form.role_ids).await? {
        invalid!(role_ids => msg);
    }

    let clean_nip = match digits::validate_optional_digits(form.nip.as_deref(), "NIP", 5, 30) {
        Ok(n) => n,
        Err(msg) => invalid!(nip => msg),
    };
    if let Some(ref nip) = clean_nip {
        let duplicate_nip = User::query().filter(User::nip.eq(nip)).exists().await?;
        if duplicate_nip {
            invalid!(nip => "NIP sudah digunakan oleh akun lain.");
        }
    }

    let clean_phone = match digits::normalize_optional_wa_phone(form.phone.as_deref(), "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };

    if let Some(ref phone) = clean_phone {
        let variants = digits::phone_lookup_variants(phone);
        let duplicate_phone = User::query()
            .filter(User::phone.is_in(&variants) & (User::user_type.eq("admin") | User::is_super_admin.eq(true)))
            .exists()
            .await?;
        if duplicate_phone {
            invalid!(phone => "Nomor WhatsApp / telepon sudah digunakan akun panitia lain.");
        }
    }

    let used_default_password = form.password.is_none();
    let password_hash = match &form.password {
        Some(custom) => hash::make(custom).await?,
        None => hash::make(DEFAULT_ADMIN_PASSWORD).await?,
    };
    let force_change = used_default_password || form.must_change_password;

    let created = create!(User {
        name: form.name.clone(),
        email: form.email.clone(),
        nip: clean_nip.clone(),
        phone: clean_phone,
        user_type: "admin".to_owned(),
        is_super_admin: form.is_super_admin,
        is_active: form.is_active,
        must_change_password: force_change,
        email_verified_at: Some(laravel::now()),
        password: password_hash,
    })
    .await?;

    rbac::sync_user_roles(created.id, &form.role_ids, None).await?;

    rbac::record_audit(
        Some(actor.id),
        "admins.create",
        "User",
        Some(created.id.to_string()),
        format!("Menambahkan akun admin baru {} ({})", created.name, created.email),
        None,
        Some(json!({
            "email": created.email,
            "nip": clean_nip,
            "is_super_admin": created.is_super_admin,
            "is_active": created.is_active,
            "must_change_password": force_change,
            "used_default_password": used_default_password,
            "role_ids": form.role_ids,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash(
        "toast",
        if used_default_password {
            format!(
                "Akun admin baru berhasil dibuat dengan kata sandi default {DEFAULT_ADMIN_PASSWORD}. Wajib diganti saat login pertama."
            )
        } else {
            "Akun admin baru berhasil ditambahkan.".to_owned()
        },
    )?;

    Ok(redirect!(index))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut target: User,
    input: ValidRequest<UpdateAdminInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if !target.is_super_admin && target.user_type != "admin" {
        laravel::abort!(404);
    }

    if target.is_super_admin && !actor.is_super_admin {
        laravel::abort!(403);
    }

    if form.is_super_admin && !actor.is_super_admin {
        invalid!(is_super_admin => "Hanya Super Admin yang dapat memberikan hak Super Admin.");
    }
    if let Err(msg) = ensure_actor_can_assign_roles(&actor, &form.role_ids).await? {
        invalid!(role_ids => msg);
    }

    if target.id == actor.id && !form.is_active {
        invalid!(is_active => "Anda tidak dapat menonaktifkan akun Anda sendiri.");
    }

    if target.is_super_admin && (!form.is_super_admin || !form.is_active) {
        let other_super_admins = User::query()
            .filter(User::is_super_admin.eq(true) & User::is_active.eq(true) & User::id.ne(target.id))
            .count()
            .await?;

        if other_super_admins == 0 {
            invalid!(is_super_admin => "Minimal harus ada satu Super Admin aktif di sistem.");
        }
    }

    let duplicate_email = User::query()
        .filter(User::email.eq(&form.email) & User::id.ne(target.id))
        .exists()
        .await?;
    if duplicate_email {
        invalid!(email => "Email sudah digunakan oleh akun lain.");
    }

    let clean_nip = match digits::validate_optional_digits(form.nip.as_deref(), "NIP", 5, 30) {
        Ok(n) => n,
        Err(msg) => invalid!(nip => msg),
    };
    if let Some(ref nip) = clean_nip {
        let duplicate_nip = User::query()
            .filter(User::nip.eq(nip) & User::id.ne(target.id))
            .exists()
            .await?;
        if duplicate_nip {
            invalid!(nip => "NIP sudah digunakan oleh akun lain.");
        }
    }

    let clean_phone = match digits::normalize_optional_wa_phone(form.phone.as_deref(), "Nomor WhatsApp") {
        Ok(p) => p,
        Err(msg) => invalid!(phone => msg),
    };

    if let Some(ref phone) = clean_phone {
        let variants = digits::phone_lookup_variants(phone);
        let duplicate_phone = User::query()
            .filter(
                User::phone.is_in(&variants)
                    & (User::user_type.eq("admin") | User::is_super_admin.eq(true))
                    & User::id.ne(target.id),
            )
            .exists()
            .await?;
        if duplicate_phone {
            invalid!(phone => "Nomor WhatsApp / telepon sudah digunakan akun panitia lain.");
        }
    }

    let before = json!({
        "name": target.name,
        "email": target.email,
        "nip": target.nip,
        "is_super_admin": target.is_super_admin,
        "is_active": target.is_active,
        "must_change_password": target.must_change_password,
    });

    let next_must_change = form.must_change_password.unwrap_or(target.must_change_password);
    // Avoid accidentally locking the acting admin out when editing their own profile
    let safe_must_change = if target.id == actor.id && form.password.is_none() {
        target.must_change_password
    } else {
        next_must_change
    };

    if let Some(password) = &form.password {
        update!(target {
            name: form.name.clone(),
            email: form.email.clone(),
            nip: clean_nip.clone(),
            phone: clean_phone,
            is_super_admin: form.is_super_admin,
            is_active: form.is_active,
            must_change_password: safe_must_change,
            password: password,
        })
        .await?;
    } else {
        update!(target {
            name: form.name.clone(),
            email: form.email.clone(),
            nip: clean_nip.clone(),
            phone: clean_phone,
            is_super_admin: form.is_super_admin,
            is_active: form.is_active,
            must_change_password: safe_must_change,
        })
        .await?;
    }

    rbac::sync_user_roles(target.id, &form.role_ids, None).await?;

    rbac::record_audit(
        Some(actor.id),
        "admins.update",
        "User",
        Some(target.id.to_string()),
        format!("Memperbarui akun admin {} ({})", target.name, target.email),
        Some(before),
        Some(json!({
            "name": target.name,
            "email": target.email,
            "nip": clean_nip,
            "is_super_admin": target.is_super_admin,
            "is_active": target.is_active,
            "must_change_password": safe_must_change,
            "role_ids": form.role_ids,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Data akun admin berhasil diperbarui.")?;

    Ok(redirect!(index))
}

pub async fn reset_password_default(
    Authenticated(actor): Authenticated<User>,
    mut target: User,
    request: Request,
) -> laravel::Result<Redirect> {
    if target.id == actor.id {
        invalid!(email => "Tidak dapat mereset kata sandi akun Anda sendiri ke default dari tabel.");
    }
    if target.is_super_admin && !actor.is_super_admin {
        laravel::abort!(403);
    }
    if !target.is_super_admin && target.user_type != "admin" {
        laravel::abort!(404);
    }

    let default_hash = hash::make(DEFAULT_ADMIN_PASSWORD).await?;
    update!(target {
        password: default_hash,
        must_change_password: true,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "admins.reset_password_default",
        "User",
        Some(target.id.to_string()),
        format!(
            "Mereset kata sandi panitia {} ({}) ke password default (wajib ganti saat login berikutnya)",
            target.name, target.email
        ),
        None,
        Some(json!({ "must_change_password": true, "sessions_revoked": true })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Kata sandi {} berhasil direset ke {DEFAULT_ADMIN_PASSWORD}. Akun wajib mengganti kata sandi saat masuk berikutnya.",
            target.name
        ),
    )?;

    Ok(redirect!(index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    target: User,
    request: Request,
) -> laravel::Result<Redirect> {
    if target.id == actor.id {
        invalid!(email => "Anda tidak dapat menghapus akun Anda sendiri.");
    }

    if !target.is_super_admin && target.user_type != "admin" {
        laravel::abort!(404);
    }

    if target.is_super_admin && !actor.is_super_admin {
        laravel::abort!(403);
    }

    if target.is_super_admin {
        let other_super_admins = User::query()
            .filter(User::is_super_admin.eq(true) & User::is_active.eq(true) & User::id.ne(target.id))
            .count()
            .await?;

        if other_super_admins == 0 {
            invalid!(email => "Tidak dapat menghapus Super Admin aktif terakhir.");
        }
    }

    let snapshot = json!({
        "name": target.name,
        "email": target.email,
        "nip": target.nip,
        "is_super_admin": target.is_super_admin,
    });
    let target_id = target.id;
    let target_email = target.email.clone();

    target.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "admins.delete",
        "User",
        Some(target_id.to_string()),
        format!("Menghapus akun admin {}", target_email),
        Some(snapshot),
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Akun admin berhasil dihapus.")?;

    Ok(redirect!(index))
}
