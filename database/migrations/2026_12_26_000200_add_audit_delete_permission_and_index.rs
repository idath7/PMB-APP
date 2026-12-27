use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("audit_logs", |table| {
            table.index(["created_at", "id"]);
        })
        .await?;

    tx.query(
        "INSERT INTO permissions (key, group_name, label, description, created_at, updated_at) \
         VALUES ('audit.delete', 'Sistem & RBAC', 'Hapus & Bersihkan Log Audit Aktivitas', \
         'Menghapus entri log audit satuan, terpilih, atau membersihkan riwayat lama.', NOW(), NOW()) \
         ON CONFLICT (key) DO NOTHING",
    )
    .statement()
    .await?;

    tx.query(
        "INSERT INTO role_permissions (role_id, permission_id) \
         SELECT r.id, p.id FROM roles r \
         JOIN permissions p ON p.key = 'audit.delete' \
         WHERE r.slug = 'super_admin' \
         ON CONFLICT (role_id, permission_id) DO NOTHING",
    )
    .statement()
    .await?;

    Ok(())
}
