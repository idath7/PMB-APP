use std::collections::BTreeSet;
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::time::Duration;

use laravel::cache;
use laravel::db::{self, col, values};
use laravel::redis;
use laravel::stream::StreamExt;
use laravel::time::{Dates, ToSpan};
use serde::{Deserialize, Serialize};
use tokio::sync::broadcast;

use crate::models::AppNotification;

pub const AUDIENCE_ADMIN: &str = "admin";
pub const AUDIENCE_APPLICANT: &str = "applicant";
pub const REDIS_CHANNEL: &str = "spmb:notifications";
const INSERT_CHUNK_SIZE: usize = 200;
const REDIS_RETRY_COOLDOWN_SECS: i64 = 15;
const OPENWA_ALERT_COOLDOWN_MINUTES: i64 = 5;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RealtimeSignal {
    pub user_id: u64,
    pub audience: String,
    pub notification_id: Option<u64>,
}

#[derive(Clone, Debug, Serialize)]
pub struct AppNotificationView {
    pub id: u64,
    pub audience: String,
    pub category: String,
    pub severity: String,
    pub title: String,
    pub body: String,
    pub action_url: Option<String>,
    pub entity_type: Option<String>,
    pub entity_id: Option<u64>,
    pub read_at: Option<String>,
    pub is_read: bool,
    pub created_at: String,
}

impl From<AppNotification> for AppNotificationView {
    fn from(row: AppNotification) -> Self {
        let is_read = row.read_at.is_some();
        Self {
            id: row.id,
            audience: row.audience,
            category: row.category,
            severity: row.severity,
            title: row.title,
            body: row.body,
            action_url: row.action_url,
            entity_type: row.entity_type,
            entity_id: row.entity_id,
            read_at: row.read_at.map(|ts| ts.to_string()),
            is_read,
            created_at: row.created_at.to_string(),
        }
    }
}

pub struct AdminNotificationInput<'a> {
    pub permission_key: Option<&'a str>,
    pub major_ids: &'a [u64],
    pub exclude_user_id: Option<u64>,
    pub category: &'a str,
    pub severity: &'a str,
    pub title: String,
    pub body: String,
    pub action_url: Option<String>,
    pub entity_type: Option<&'a str>,
    pub entity_id: Option<u64>,
}

pub struct ApplicantNotificationInput<'a> {
    pub user_id: u64,
    pub category: &'a str,
    pub severity: &'a str,
    pub title: String,
    pub body: String,
    pub action_url: Option<String>,
    pub entity_type: Option<&'a str>,
    pub entity_id: Option<u64>,
}

pub struct ApplicantNotificationDraft {
    pub user_id: u64,
    pub category: String,
    pub severity: &'static str,
    pub title: String,
    pub body: String,
    pub action_url: Option<String>,
    pub entity_type: Option<String>,
    pub entity_id: Option<u64>,
}

#[derive(Debug, db::FromRow)]
struct UserIdRow {
    id: i64,
}

#[derive(Debug, db::FromRow)]
struct ScopedAdminRow {
    id: i64,
    scoped_major_id: Option<i64>,
}

#[derive(Debug, db::FromRow)]
struct MajorIdRow {
    major_id: i64,
}

static HUB: OnceLock<broadcast::Sender<RealtimeSignal>> = OnceLock::new();
static REDIS_SUB_STARTED: AtomicBool = AtomicBool::new(false);
static REDIS_SUB_ACTIVE: AtomicBool = AtomicBool::new(false);
static REDIS_PUBLISH_BACKOFF_UNTIL: AtomicI64 = AtomicI64::new(0);

fn hub() -> &'static broadcast::Sender<RealtimeSignal> {
    HUB.get_or_init(|| {
        let (tx, _) = broadcast::channel(256);
        tx
    })
}

pub fn subscribe_local() -> broadcast::Receiver<RealtimeSignal> {
    hub().subscribe()
}

pub fn realtime_driver() -> String {
    std::env::var("NOTIFICATION_REALTIME_DRIVER")
        .unwrap_or_else(|_| "auto".to_owned())
        .trim()
        .to_ascii_lowercase()
}

pub fn poll_interval_secs() -> u64 {
    std::env::var("NOTIFICATION_POLL_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(5)
        .clamp(2, 60)
}

pub fn default_retention_days() -> i64 {
    std::env::var("NOTIFICATION_RETENTION_DAYS")
        .ok()
        .and_then(|v| v.trim().parse::<i64>().ok())
        .unwrap_or(90)
        .clamp(7, 3650)
}

fn has_explicit_redis_url() -> bool {
    std::env::var("REDIS_URL").ok().is_some_and(|v| !v.trim().is_empty())
}

pub fn should_use_redis() -> bool {
    match realtime_driver().as_str() {
        "redis" => true,
        "memory" | "poll" => false,
        _ => has_explicit_redis_url(),
    }
}

pub fn is_redis_subscriber_active() -> bool {
    REDIS_SUB_ACTIVE.load(Ordering::Relaxed)
}

/// Starts a single shared Redis Pub/Sub subscriber per process when Redis is configured.
/// All SSE connections subscribe to the local broadcast hub, so Redis stays at 1 socket per container.
pub fn ensure_redis_subscriber_started() {
    if !should_use_redis() {
        return;
    }

    if REDIS_SUB_STARTED
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }

    tokio::spawn(async move {
        loop {
            if !should_use_redis() {
                REDIS_SUB_ACTIVE.store(false, Ordering::Relaxed);
                tokio::time::sleep(Duration::from_secs(30)).await;
                continue;
            }

            let conn = match redis::default_connection() {
                Ok(c) => c,
                Err(_) => {
                    REDIS_SUB_ACTIVE.store(false, Ordering::Relaxed);
                    tokio::time::sleep(Duration::from_secs(REDIS_RETRY_COOLDOWN_SECS as u64)).await;
                    continue;
                }
            };

            let sub_result = tokio::time::timeout(Duration::from_secs(3), conn.subscribe(REDIS_CHANNEL)).await;

            match sub_result {
                Ok(Ok(mut messages)) => {
                    REDIS_SUB_ACTIVE.store(true, Ordering::Relaxed);
                    while let Some(message) = messages.next().await {
                        if let Ok(signal) = message.json::<RealtimeSignal>() {
                            let _ = hub().send(signal);
                        }
                    }
                    REDIS_SUB_ACTIVE.store(false, Ordering::Relaxed);
                }
                _ => {
                    REDIS_SUB_ACTIVE.store(false, Ordering::Relaxed);
                }
            }

            tokio::time::sleep(Duration::from_secs(5)).await;
        }
    });
}

pub async fn publish_signal(user_id: u64, audience: &str, notification_id: Option<u64>) {
    let signal = RealtimeSignal {
        user_id,
        audience: audience.to_owned(),
        notification_id,
    };

    let _ = hub().send(signal.clone());

    if !should_use_redis() {
        return;
    }

    let now_ts = laravel::now().timestamp().as_second();
    if REDIS_PUBLISH_BACKOFF_UNTIL.load(Ordering::Relaxed) > now_ts {
        return;
    }

    let Ok(conn) = redis::default_connection() else {
        REDIS_PUBLISH_BACKOFF_UNTIL.store(now_ts + REDIS_RETRY_COOLDOWN_SECS, Ordering::Relaxed);
        return;
    };

    let published = tokio::time::timeout(Duration::from_millis(400), conn.publish(REDIS_CHANNEL, signal)).await;

    if !matches!(published, Ok(Ok(_))) {
        REDIS_PUBLISH_BACKOFF_UNTIL.store(now_ts + REDIS_RETRY_COOLDOWN_SECS, Ordering::Relaxed);
    }
}

pub fn sanitize_action_url(raw: Option<&str>, audience: &str) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty()
        || trimmed.len() > 255
        || trimmed.chars().any(char::is_control)
        || !trimmed.starts_with('/')
        || trimmed.starts_with("//")
        || trimmed.contains("://")
        || trimmed.contains('\\')
    {
        return None;
    }

    let path = trimmed.split('?').next().unwrap_or(trimmed);
    let allowed = match audience {
        AUDIENCE_ADMIN => path == "/admin" || path.starts_with("/admin/"),
        AUDIENCE_APPLICANT => path == "/portal" || path.starts_with("/portal/"),
        _ => false,
    };

    if allowed { Some(trimmed.to_owned()) } else { None }
}

fn truncate_chars(value: &str, max_chars: usize) -> String {
    let trimmed = value.trim();
    if trimmed.chars().count() <= max_chars {
        return trimmed.to_owned();
    }
    let mut out: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
    out.push('…');
    out
}

pub async fn registration_major_ids(registration_id: u64) -> laravel::Result<Vec<u64>> {
    let rows: Vec<MajorIdRow> = db::table("registration_major_choices")
        .filter(col("registration_id").eq(registration_id as i64))
        .select(["major_id"])
        .order_by("priority")
        .get()
        .await?;

    Ok(rows
        .into_iter()
        .filter(|r| r.major_id > 0)
        .map(|r| r.major_id as u64)
        .collect())
}

/// Resolves active admin recipients matching an optional permission key and major scope
/// using at most 2 indexed batch queries (super admins + scoped role join).
pub async fn resolve_admin_recipients(
    permission_key: Option<&str>,
    major_ids: &[u64],
    exclude_user_id: Option<u64>,
) -> laravel::Result<Vec<u64>> {
    let mut recipients = BTreeSet::new();

    let super_rows: Vec<UserIdRow> = db::table("users")
        .filter(col("user_type").eq("admin") & col("is_active").eq(true) & col("is_super_admin").eq(true))
        .select(["id"])
        .get()
        .await?;

    for row in super_rows {
        if row.id > 0 {
            recipients.insert(row.id as u64);
        }
    }

    if let Some(perm) = permission_key {
        let rows: Vec<ScopedAdminRow> = db::table("users as u")
            .join("user_roles as ur", col("ur.user_id").eq(col("u.id")))
            .join("role_permissions as rp", col("rp.role_id").eq(col("ur.role_id")))
            .join("permissions as p", col("p.id").eq(col("rp.permission_id")))
            .filter(col("u.user_type").eq("admin") & col("u.is_active").eq(true) & col("p.key").eq(perm))
            .select(["u.id", "ur.scoped_major_id"])
            .get()
            .await?;

        for row in rows {
            if row.id <= 0 {
                continue;
            }
            let in_scope = match row.scoped_major_id {
                None => true,
                Some(scoped_id) if scoped_id > 0 => !major_ids.is_empty() && major_ids.contains(&(scoped_id as u64)),
                Some(_) => false,
            };
            if in_scope {
                recipients.insert(row.id as u64);
            }
        }
    }

    if let Some(excluded) = exclude_user_id {
        recipients.remove(&excluded);
    }

    Ok(recipients.into_iter().collect())
}

pub async fn notify_admins(input: AdminNotificationInput<'_>) -> laravel::Result<usize> {
    let recipients = resolve_admin_recipients(input.permission_key, input.major_ids, input.exclude_user_id).await?;

    if recipients.is_empty() {
        return Ok(0);
    }

    let safe_url = sanitize_action_url(input.action_url.as_deref(), AUDIENCE_ADMIN);
    let title = truncate_chars(&input.title, 158);
    let body = truncate_chars(&input.body, 1000);
    let category = truncate_chars(input.category, 32);
    let severity = match input.severity {
        "success" | "warning" | "danger" | "info" => input.severity,
        _ => "info",
    };
    let entity_type = input.entity_type.map(|s| truncate_chars(s, 48));
    let entity_id = input.entity_id.map(|id| id as i64);
    let now = laravel::now();

    let mut inserted = 0_usize;
    for chunk in recipients.chunks(INSERT_CHUNK_SIZE) {
        let rows: Vec<_> = chunk
            .iter()
            .map(|&uid| {
                values! {
                    user_id: uid as i64,
                    audience: AUDIENCE_ADMIN,
                    category: category.as_str(),
                    severity: severity,
                    title: title.as_str(),
                    body: body.as_str(),
                    action_url: safe_url.clone(),
                    entity_type: entity_type.clone(),
                    entity_id: entity_id,
                    created_at: now.clone(),
                }
            })
            .collect();

        inserted += db::table("app_notifications").insert(rows).await? as usize;
    }

    for uid in recipients {
        publish_signal(uid, AUDIENCE_ADMIN, None).await;
    }

    Ok(inserted)
}

pub async fn notify_applicant(input: ApplicantNotificationInput<'_>) -> laravel::Result<usize> {
    let severity: &'static str = match input.severity {
        "success" => "success",
        "warning" => "warning",
        "danger" => "danger",
        _ => "info",
    };
    notify_applicants_batch(vec![ApplicantNotificationDraft {
        user_id: input.user_id,
        category: input.category.to_owned(),
        severity,
        title: input.title,
        body: input.body,
        action_url: input.action_url,
        entity_type: input.entity_type.map(str::to_owned),
        entity_id: input.entity_id,
    }])
    .await
}

pub async fn notify_applicants_batch(drafts: Vec<ApplicantNotificationDraft>) -> laravel::Result<usize> {
    if drafts.is_empty() {
        return Ok(0);
    }

    let now = laravel::now();
    let mut user_ids = BTreeSet::new();
    let mut inserted = 0_usize;

    for chunk in drafts.chunks(INSERT_CHUNK_SIZE) {
        let rows: Vec<_> = chunk
            .iter()
            .map(|item| {
                user_ids.insert(item.user_id);
                let safe_url = sanitize_action_url(item.action_url.as_deref(), AUDIENCE_APPLICANT);
                let title = truncate_chars(&item.title, 158);
                let body = truncate_chars(&item.body, 1000);
                let severity = match item.severity {
                    "success" | "warning" | "danger" | "info" => item.severity,
                    _ => "info",
                };
                values! {
                    user_id: item.user_id as i64,
                    audience: AUDIENCE_APPLICANT,
                    category: item.category.as_str(),
                    severity: severity,
                    title: title,
                    body: body,
                    action_url: safe_url,
                    entity_type: item.entity_type.clone(),
                    entity_id: item.entity_id.map(|id| id as i64),
                    created_at: now.clone(),
                }
            })
            .collect();

        inserted += db::table("app_notifications").insert(rows).await? as usize;
    }

    for uid in user_ids {
        publish_signal(uid, AUDIENCE_APPLICANT, None).await;
    }

    Ok(inserted)
}

pub async fn notify_openwa_failure_throttled(recipient: &str, error_message: Option<&str>) -> laravel::Result<bool> {
    let acquired = cache::add(
        "notif:openwa_fail_cooldown",
        true,
        OPENWA_ALERT_COOLDOWN_MINUTES.minutes(),
    )
    .await
    .unwrap_or(true);

    if !acquired {
        return Ok(false);
    }

    let snippet = error_message
        .map(|s| truncate_chars(s, 140))
        .unwrap_or_else(|| "Koneksi ke layanan gateway tidak merespons.".to_owned());

    let _ = notify_admins(AdminNotificationInput {
        permission_key: Some("settings.manage"),
        major_ids: &[],
        exclude_user_id: None,
        category: "openwa_failed",
        severity: "danger",
        title: "Pengiriman WhatsApp Gagal".to_owned(),
        body: format!(
            "Pesan ke {recipient} gagal terkirim ({snippet}). Notifikasi serupa dijeda {OPENWA_ALERT_COOLDOWN_MINUTES} menit agar tidak memenuhi lonceng."
        ),
        action_url: Some("/admin/settings".to_owned()),
        entity_type: Some("NotificationLog"),
        entity_id: None,
    })
    .await?;

    Ok(true)
}

pub async fn unread_count(user_id: u64, audience: &str) -> laravel::Result<i64> {
    let total = db::table("app_notifications")
        .filter(col("user_id").eq(user_id as i64) & col("audience").eq(audience) & col("read_at").is_null())
        .count()
        .await?;

    Ok(total as i64)
}

pub async fn latest_id(user_id: u64, audience: &str) -> laravel::Result<i64> {
    let row = AppNotification::query()
        .filter(AppNotification::user_id.eq(user_id) & AppNotification::audience.eq(audience))
        .order_by(AppNotification::id.desc())
        .first()
        .await?;

    Ok(row.map(|r| r.id as i64).unwrap_or(0))
}

pub async fn recent_items(
    user_id: u64,
    audience: &str,
    limit: u64,
    unread_only: bool,
) -> laravel::Result<Vec<AppNotificationView>> {
    let mut query =
        AppNotification::query().filter(AppNotification::user_id.eq(user_id) & AppNotification::audience.eq(audience));

    if unread_only {
        query = query.filter(AppNotification::read_at.is_null());
    }

    let rows = query
        .order_by(AppNotification::id.desc())
        .limit(limit.clamp(1, 50))
        .get()
        .await?;

    Ok(rows.into_iter().map(AppNotificationView::from).collect())
}

pub async fn mark_read(user_id: u64, audience: &str, notification_id: u64) -> laravel::Result<bool> {
    let exists = AppNotification::query()
        .filter(
            AppNotification::id.eq(notification_id)
                & AppNotification::user_id.eq(user_id)
                & AppNotification::audience.eq(audience),
        )
        .exists()
        .await?;

    if !exists {
        return Ok(false);
    }

    let now = laravel::now();
    db::table("app_notifications")
        .filter(
            col("id").eq(notification_id as i64)
                & col("user_id").eq(user_id as i64)
                & col("audience").eq(audience)
                & col("read_at").is_null(),
        )
        .update(values! { read_at: now })
        .await?;

    publish_signal(user_id, audience, Some(notification_id)).await;
    Ok(true)
}

pub async fn mark_all_read(user_id: u64, audience: &str) -> laravel::Result<u64> {
    let now = laravel::now();
    let updated = db::table("app_notifications")
        .filter(col("user_id").eq(user_id as i64) & col("audience").eq(audience) & col("read_at").is_null())
        .update(values! { read_at: now })
        .await?;

    if updated > 0 {
        publish_signal(user_id, audience, None).await;
    }

    Ok(updated)
}

pub async fn bulk_mark_read(user_id: u64, audience: &str, ids: &[u64]) -> laravel::Result<u64> {
    if ids.is_empty() {
        return Ok(0);
    }
    let clean_ids: Vec<i64> = ids
        .iter()
        .copied()
        .filter(|&id| id > 0)
        .take(500)
        .map(|id| id as i64)
        .collect();
    if clean_ids.is_empty() {
        return Ok(0);
    }

    let now = laravel::now();
    let updated = db::table("app_notifications")
        .filter(
            col("user_id").eq(user_id as i64)
                & col("audience").eq(audience)
                & col("id").is_in(&clean_ids)
                & col("read_at").is_null(),
        )
        .update(values! { read_at: now })
        .await?;

    if updated > 0 {
        publish_signal(user_id, audience, None).await;
    }

    Ok(updated)
}

pub async fn delete_one(user_id: u64, audience: &str, notification_id: u64) -> laravel::Result<bool> {
    let deleted = db::table("app_notifications")
        .filter(col("id").eq(notification_id as i64) & col("user_id").eq(user_id as i64) & col("audience").eq(audience))
        .delete()
        .await?;

    if deleted > 0 {
        publish_signal(user_id, audience, Some(notification_id)).await;
    }

    Ok(deleted > 0)
}

pub async fn bulk_delete(user_id: u64, audience: &str, ids: &[u64], read_only: bool) -> laravel::Result<u64> {
    let deleted = if read_only {
        db::table("app_notifications")
            .filter(col("user_id").eq(user_id as i64) & col("audience").eq(audience) & col("read_at").is_not_null())
            .delete()
            .await?
    } else {
        let clean_ids: Vec<i64> = ids
            .iter()
            .copied()
            .filter(|&id| id > 0)
            .take(500)
            .map(|id| id as i64)
            .collect();
        if clean_ids.is_empty() {
            return Ok(0);
        }
        db::table("app_notifications")
            .filter(col("user_id").eq(user_id as i64) & col("audience").eq(audience) & col("id").is_in(&clean_ids))
            .delete()
            .await?
    };

    if deleted > 0 {
        publish_signal(user_id, audience, None).await;
    }

    Ok(deleted)
}

pub async fn prune_read_notifications(days: i64) -> laravel::Result<u64> {
    let safe_days = days.clamp(7, 3650);
    let cutoff = laravel::now().minus(safe_days.days());
    db::table("app_notifications")
        .filter(col("read_at").is_not_null() & col("read_at").lt(cutoff))
        .delete()
        .await
}
