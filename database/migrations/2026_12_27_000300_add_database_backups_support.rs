use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(
        r#"
        ALTER TABLE school_settings
        ADD COLUMN IF NOT EXISTS backup_config_json JSONB NULL
        "#,
    )
    .statement()
    .await?;

    tx.query(
        "INSERT INTO permissions (key, group_name, label, description, created_at, updated_at) \
         VALUES ('backups.manage', 'Sistem & RBAC', 'Kelola Backup & Pemulihan Database', \
         'Membuat, mengunduh, menghapus, dan mengatur jadwal backup database (pemulihan/restore khusus Super Admin).', NOW(), NOW()) \
         ON CONFLICT (key) DO NOTHING",
    )
    .statement()
    .await?;

    tx.query(
        "INSERT INTO role_permissions (role_id, permission_id) \
         SELECT r.id, p.id FROM roles r \
         JOIN permissions p ON p.key = 'backups.manage' \
         WHERE r.slug = 'super_admin' \
         ON CONFLICT (role_id, permission_id) DO NOTHING",
    )
    .statement()
    .await?;

    Ok(())
}
