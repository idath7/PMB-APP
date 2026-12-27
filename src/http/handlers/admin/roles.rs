use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::rbac;
use crate::models::{Permission, Role, User};

#[derive(Serialize)]
struct RoleRow {
    id: u64,
    slug: String,
    name: String,
    description: Option<String>,
    is_system: bool,
    permission_ids: Vec<u64>,
    user_count: u64,
}

#[derive(db::FromRow)]
struct RolePermPair {
    role_id: i64,
    permission_id: i64,
}

#[derive(db::FromRow)]
struct RoleUserCount {
    role_id: i64,
    cnt: i64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreRoleInput {
    #[transform(lowercase)]
    #[validate(required, max_length(64), unique(Role::slug))]
    pub slug: String,
    #[validate(required, max_length(120))]
    pub name: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[serde(default)]
    pub permission_ids: Vec<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateRoleInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[serde(default)]
    pub permission_ids: Vec<u64>,
}

pub async fn index() -> laravel::Result<Page> {
    let roles = Role::query().order_by(Role::id.asc()).get().await?;
    let permissions = Permission::query()
        .order_by(Permission::group_name.asc())
        .order_by(Permission::id.asc())
        .get()
        .await?;

    let pairs: Vec<RolePermPair> = db::table("role_permissions")
        .select(["role_id", "permission_id"])
        .get()
        .await?;

    let mut perm_map: HashMap<u64, Vec<u64>> = HashMap::new();
    for pair in pairs {
        perm_map
            .entry(pair.role_id as u64)
            .or_default()
            .push(pair.permission_id as u64);
    }

    let user_counts: HashMap<u64, u64> = db::table("user_roles")
        .select(("role_id", col("*").count().alias("cnt")))
        .group_by(["role_id"])
        .get::<RoleUserCount>()
        .await?
        .into_iter()
        .map(|row| (row.role_id as u64, row.cnt as u64))
        .collect();

    let role_rows: Vec<RoleRow> = roles
        .into_iter()
        .map(|role| {
            let permission_ids = perm_map.remove(&role.id).unwrap_or_default();
            let user_count = user_counts.get(&role.id).copied().unwrap_or(0);
            RoleRow {
                id: role.id,
                slug: role.slug,
                name: role.name,
                description: role.description,
                is_system: role.is_system,
                permission_ids,
                user_count,
            }
        })
        .collect();

    Ok(inertia::render(
        "Admin/Roles/Index",
        props! {
            roles => role_rows,
            permissions => permissions,
        },
    ))
}

async fn ensure_actor_can_grant_permissions(
    actor: &User,
    permission_ids: &[u64],
) -> laravel::Result<Result<(), String>> {
    if actor.is_super_admin || permission_ids.is_empty() {
        return Ok(Ok(()));
    }

    let actor_perms: std::collections::HashSet<String> = rbac::user_permissions(actor).await?.into_iter().collect();
    let requested = Permission::query()
        .filter(Permission::id.is_in(permission_ids))
        .get()
        .await?;
    if requested.iter().any(|p| !actor_perms.contains(&p.key)) {
        return Ok(Err(
            "Anda tidak dapat memberikan hak akses yang tidak dimiliki akun Anda sendiri.".to_owned(),
        ));
    }

    Ok(Ok(()))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<StoreRoleInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if let Err(msg) = ensure_actor_can_grant_permissions(&actor, &form.permission_ids).await? {
        invalid!(permission_ids => msg);
    }

    let clean_slug = sanitize_slug(&form.slug);
    if clean_slug.is_empty() {
        invalid!(slug => "Slug role harus berisi huruf kecil, angka, atau garis bawah.");
    }

    let exists = Role::query().filter(Role::slug.eq(&clean_slug)).exists().await?;
    if exists {
        invalid!(slug => "Slug role sudah terdaftar.");
    }

    let role = create!(Role {
        slug: clean_slug,
        name: form.name.clone(),
        description: form.description.clone(),
        is_system: false,
    })
    .await?;

    rbac::sync_role_permissions(role.id, &form.permission_ids).await?;

    rbac::record_audit(
        Some(actor.id),
        "roles.create",
        "Role",
        Some(role.id.to_string()),
        format!("Membuat role baru {} ({})", role.name, role.slug),
        None,
        Some(json!({
            "slug": role.slug,
            "name": role.name,
            "permission_ids": form.permission_ids,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Role baru berhasil dibuat.")?;

    Ok(redirect!(index))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut role: Role,
    input: ValidRequest<UpdateRoleInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if role.slug == "super_admin" && !actor.is_super_admin {
        laravel::abort!(403);
    }

    if let Err(msg) = ensure_actor_can_grant_permissions(&actor, &form.permission_ids).await? {
        invalid!(permission_ids => msg);
    }

    let before = json!({
        "slug": role.slug,
        "name": role.name,
        "description": role.description,
    });

    update!(role {
        name: form.name.clone(),
        description: form.description.clone(),
    })
    .await?;

    let mut permission_ids = form.permission_ids.clone();
    if role.slug == "super_admin" {
        let all_ids: Vec<u64> = Permission::query().get().await?.into_iter().map(|p| p.id).collect();
        permission_ids = all_ids;
    }

    rbac::sync_role_permissions(role.id, &permission_ids).await?;

    rbac::record_audit(
        Some(actor.id),
        "roles.update",
        "Role",
        Some(role.id.to_string()),
        format!("Memperbarui matriks izin role {} ({})", role.name, role.slug),
        Some(before),
        Some(json!({
            "name": role.name,
            "permission_ids": permission_ids,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Role & matriks permission berhasil diperbarui.")?;

    Ok(redirect!(index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    role: Role,
    request: Request,
) -> laravel::Result<Redirect> {
    if role.is_system {
        invalid!(slug => "Role sistem bawaan tidak dapat dihapus.");
    }

    let role_id = role.id;
    let role_slug = role.slug.clone();
    let role_name = role.name.clone();

    role.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "roles.delete",
        "Role",
        Some(role_id.to_string()),
        format!("Menghapus role kustom {} ({})", role_name, role_slug),
        Some(json!({ "slug": role_slug, "name": role_name })),
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Role kustom berhasil dihapus.")?;

    Ok(redirect!(index))
}

fn sanitize_slug(input: &str) -> String {
    input
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' {
                c
            } else if c == '-' || c == ' ' {
                '_'
            } else {
                '\0'
            }
        })
        .filter(|&c| c != '\0')
        .collect()
}
