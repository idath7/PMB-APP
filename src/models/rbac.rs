use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Role {
    pub id: u64,
    pub slug: String,
    pub name: String,
    pub description: Option<String>,
    #[default]
    pub is_system: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct Permission {
    pub id: u64,
    pub key: String,
    pub group_name: String,
    pub label: String,
    pub description: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "role_permissions")]
pub struct RolePermission {
    pub id: u64,
    pub role_id: u64,
    pub permission_id: u64,
}

#[model(table = "user_roles")]
pub struct UserRole {
    pub id: u64,
    pub user_id: u64,
    pub role_id: u64,
    pub scoped_major_id: Option<i64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
