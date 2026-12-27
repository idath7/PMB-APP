use std::collections::{BTreeSet, HashMap};

use laravel::db::{self, col, values};
use laravel::model::create;
use serde::Serialize;
use serde_json::Value;

use crate::models::{AuditLog, Permission, Role, User};

#[derive(Clone, Debug, Serialize)]
pub struct RoleSummary {
    pub id: u64,
    pub slug: String,
    pub name: String,
    pub is_system: bool,
    pub scoped_major_id: Option<i64>,
}

#[derive(Clone, Debug, db::FromRow)]
struct UserRoleJoined {
    user_id: i64,
    role_id: i64,
    slug: String,
    name: String,
    is_system: bool,
    scoped_major_id: Option<i64>,
}

pub async fn user_permissions(user: &User) -> laravel::Result<Vec<String>> {
    if !user.is_active {
        return Ok(Vec::new());
    }

    if user.is_super_admin {
        let mut keys: Vec<String> = Permission::query()
            .order_by(Permission::key.asc())
            .get()
            .await?
            .into_iter()
            .map(|p| p.key)
            .collect();
        if keys.is_empty() {
            keys.push("*".to_owned());
        }
        return Ok(keys);
    }

    let keys: Vec<String> = db::table("permissions as p")
        .join("role_permissions as rp", col("rp.permission_id").eq(col("p.id")))
        .join("user_roles as ur", col("ur.role_id").eq(col("rp.role_id")))
        .filter(col("ur.user_id").eq(user.id as i64))
        .select(["p.key"])
        .distinct()
        .order_by("p.key")
        .pluck("key")
        .await?;

    Ok(keys)
}

/// Fetches a user's roles and distinct permission keys without querying `user_roles` twice.
pub async fn user_roles_and_permissions(user: &User) -> laravel::Result<(Vec<RoleSummary>, Vec<String>)> {
    let roles = user_roles(user.id).await?;
    if !user.is_active {
        return Ok((roles, Vec::new()));
    }

    if user.is_super_admin {
        let mut keys: Vec<String> = Permission::query()
            .order_by(Permission::key.asc())
            .get()
            .await?
            .into_iter()
            .map(|p| p.key)
            .collect();
        if keys.is_empty() {
            keys.push("*".to_owned());
        }
        return Ok((roles, keys));
    }

    if roles.is_empty() {
        return Ok((roles, Vec::new()));
    }

    let role_ids: Vec<i64> = roles.iter().map(|r| r.id as i64).collect();
    let keys: Vec<String> = db::table("permissions as p")
        .join("role_permissions as rp", col("rp.permission_id").eq(col("p.id")))
        .filter(col("rp.role_id").is_in(&role_ids))
        .select(["p.key"])
        .distinct()
        .order_by("p.key")
        .pluck("key")
        .await?;

    Ok((roles, keys))
}

pub async fn user_has_permission(user: &User, key: &str) -> laravel::Result<bool> {
    if !user.is_active {
        return Ok(false);
    }

    if user.is_super_admin {
        return Ok(true);
    }

    db::table("permissions as p")
        .join("role_permissions as rp", col("rp.permission_id").eq(col("p.id")))
        .join("user_roles as ur", col("ur.role_id").eq(col("rp.role_id")))
        .filter(col("ur.user_id").eq(user.id as i64) & col("p.key").eq(key))
        .exists()
        .await
}

pub async fn user_roles(user_id: u64) -> laravel::Result<Vec<RoleSummary>> {
    let rows: Vec<UserRoleJoined> = db::table("user_roles as ur")
        .join("roles as r", col("r.id").eq(col("ur.role_id")))
        .filter(col("ur.user_id").eq(user_id as i64))
        .select([
            "ur.user_id",
            "r.id as role_id",
            "r.slug",
            "r.name",
            "r.is_system",
            "ur.scoped_major_id",
        ])
        .order_by("r.id")
        .get()
        .await?;

    Ok(rows
        .into_iter()
        .map(|row| RoleSummary {
            id: row.role_id as u64,
            slug: row.slug,
            name: row.name,
            is_system: row.is_system,
            scoped_major_id: row.scoped_major_id,
        })
        .collect())
}

/// Returns `None` when the user has unrestricted access across all majors,
/// or `Some(major_ids)` when every assigned role is scoped to specific majors.
pub async fn user_scoped_major_ids(user: &User) -> laravel::Result<Option<Vec<u64>>> {
    if user.is_super_admin {
        return Ok(None);
    }

    let roles = user_roles(user.id).await?;
    if roles.is_empty() || roles.iter().any(|r| r.scoped_major_id.is_none()) {
        return Ok(None);
    }

    let scoped: Vec<u64> = roles
        .into_iter()
        .filter_map(|r| r.scoped_major_id)
        .filter(|&id| id > 0)
        .map(|id| id as u64)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();

    if scoped.is_empty() { Ok(None) } else { Ok(Some(scoped)) }
}

pub async fn roles_for_users(user_ids: &[u64]) -> laravel::Result<HashMap<u64, Vec<RoleSummary>>> {
    let mut map: HashMap<u64, Vec<RoleSummary>> = HashMap::new();
    if user_ids.is_empty() {
        return Ok(map);
    }

    let ids: Vec<i64> = user_ids.iter().map(|&id| id as i64).collect();
    let rows: Vec<UserRoleJoined> = db::table("user_roles as ur")
        .join("roles as r", col("r.id").eq(col("ur.role_id")))
        .filter(col("ur.user_id").is_in(&ids))
        .select([
            "ur.user_id",
            "r.id as role_id",
            "r.slug",
            "r.name",
            "r.is_system",
            "ur.scoped_major_id",
        ])
        .order_by("r.id")
        .get()
        .await?;

    for row in rows {
        map.entry(row.user_id as u64).or_default().push(RoleSummary {
            id: row.role_id as u64,
            slug: row.slug,
            name: row.name,
            is_system: row.is_system,
            scoped_major_id: row.scoped_major_id,
        });
    }

    Ok(map)
}

pub async fn sync_role_permissions(role_id: u64, permission_ids: &[u64]) -> laravel::Result<()> {
    let unique_ids: Vec<u64> = permission_ids
        .iter()
        .copied()
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();

    db::table("role_permissions")
        .filter(col("role_id").eq(role_id as i64))
        .delete()
        .await?;

    if !unique_ids.is_empty() {
        let rows: Vec<_> = unique_ids
            .iter()
            .map(|&permission_id| {
                values! {
                    role_id: role_id as i64,
                    permission_id: permission_id as i64,
                }
            })
            .collect();

        db::table("role_permissions").insert(rows).await?;
    }

    Ok(())
}

pub async fn sync_user_roles(user_id: u64, role_ids: &[u64], scoped_major_id: Option<i64>) -> laravel::Result<()> {
    let unique_ids: Vec<u64> = role_ids.iter().copied().collect::<BTreeSet<_>>().into_iter().collect();

    db::table("user_roles")
        .filter(col("user_id").eq(user_id as i64))
        .delete()
        .await?;

    if !unique_ids.is_empty() {
        let now = laravel::now();
        let rows: Vec<_> = unique_ids
            .iter()
            .map(|&role_id| {
                values! {
                    user_id: user_id as i64,
                    role_id: role_id as i64,
                    scoped_major_id: scoped_major_id,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                }
            })
            .collect();

        db::table("user_roles").insert(rows).await?;
    }

    Ok(())
}

pub async fn assign_role_by_slug(user_id: u64, slug: &str, scoped_major_id: Option<i64>) -> laravel::Result<()> {
    let Some(role) = Role::query().filter(Role::slug.eq(slug)).first().await? else {
        return Ok(());
    };

    let exists = db::table("user_roles")
        .filter(col("user_id").eq(user_id as i64) & col("role_id").eq(role.id as i64))
        .exists()
        .await?;

    if !exists {
        let now = laravel::now();
        db::table("user_roles")
            .insert(values! {
                user_id: user_id as i64,
                role_id: role.id as i64,
                scoped_major_id: scoped_major_id,
                created_at: now.clone(),
                updated_at: now,
            })
            .await?;
    }

    Ok(())
}

#[allow(clippy::too_many_arguments)]
pub async fn record_audit(
    actor_user_id: Option<u64>,
    action: &str,
    entity_type: &str,
    entity_id: Option<String>,
    description: impl Into<String>,
    before_json: Option<Value>,
    after_json: Option<Value>,
    ip_address: Option<String>,
) -> laravel::Result<AuditLog> {
    create!(AuditLog {
        actor_user_id,
        action: action.to_owned(),
        entity_type: entity_type.to_owned(),
        entity_id,
        description: Some(description.into()),
        before_json,
        after_json,
        ip_address,
        created_at: laravel::now(),
    })
    .await
}
