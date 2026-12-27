use std::time::Duration;

use laravel::auth::Authenticated;
use laravel::http::sse::{Event, EventStream};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::ToSpan;
use laravel::validation::ValidRequest;
use serde::Serialize;
use serde_json::json;
use tokio::sync::broadcast::error::RecvError;

use crate::actions::in_app_notifications::{self, AUDIENCE_ADMIN, AUDIENCE_APPLICANT, AppNotificationView};
use crate::models::{AppNotification, User};

pub const DEFAULT_PER_PAGE: u64 = 20;
pub const MIN_PER_PAGE: u64 = 1;
pub const MAX_PER_PAGE: u64 = 500;

#[laravel::query]
#[derive(Clone, Default, Serialize)]
pub struct FeedQuery {
    pub limit: Option<u64>,
    pub unread_only: Option<bool>,
}

#[laravel::query]
#[derive(Clone, Default, Serialize)]
pub struct NotificationFilterQuery {
    pub status: Option<String>,
    pub category: Option<String>,
    pub search: Option<String>,
    pub per_page: Option<u64>,
    pub page: Option<u64>,
}

#[derive(Serialize)]
struct NotificationFilterAppend {
    #[serde(skip_serializing_if = "Option::is_none")]
    status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    category: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    search: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    per_page: Option<u64>,
}

#[derive(Serialize)]
struct CategoryOption {
    value: &'static str,
    label: &'static str,
}

const ADMIN_CATEGORY_OPTIONS: &[CategoryOption] = &[
    CategoryOption {
        value: "applicant_registered",
        label: "Pendaftar Baru",
    },
    CategoryOption {
        value: "applicant_submitted",
        label: "Formulir Masuk",
    },
    CategoryOption {
        value: "applicant_resubmitted",
        label: "Revisi Dikirim Ulang",
    },
    CategoryOption {
        value: "applicant_manual_created",
        label: "Input Manual Panitia",
    },
    CategoryOption {
        value: "payment_uploaded",
        label: "Bukti Pembayaran",
    },
    CategoryOption {
        value: "reregistration_confirmed",
        label: "Konfirmasi Daftar Ulang",
    },
    CategoryOption {
        value: "openwa_failed",
        label: "Peringatan WhatsApp",
    },
];

#[laravel::input]
#[validate(authenticated)]
pub struct BulkIdsInput {
    #[serde(default)]
    pub ids: Vec<u64>,
    #[serde(default)]
    pub read_only: bool,
}

fn clamp_per_page(raw: Option<u64>) -> u64 {
    raw.unwrap_or(DEFAULT_PER_PAGE).clamp(MIN_PER_PAGE, MAX_PER_PAGE)
}

fn normalize_optional(raw: Option<String>) -> Option<String> {
    raw.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty())
}

fn effective_stream_mode() -> &'static str {
    match in_app_notifications::realtime_driver().as_str() {
        "poll" => "poll",
        "redis" => "redis",
        "memory" => "memory",
        _ => {
            if in_app_notifications::should_use_redis() {
                "redis"
            } else {
                "hybrid"
            }
        }
    }
}

async fn feed_for(user_id: u64, audience: &str, query: FeedQuery) -> laravel::Result<Json<serde_json::Value>> {
    let limit = query.limit.unwrap_or(12).clamp(1, 30);
    let unread_only = query.unread_only.unwrap_or(false);
    let unread = in_app_notifications::unread_count(user_id, audience).await?;
    let latest = in_app_notifications::latest_id(user_id, audience).await?;
    let items = in_app_notifications::recent_items(user_id, audience, limit, unread_only).await?;

    Ok(Json(json!({
        "unread_count": unread,
        "latest_id": latest,
        "mode": effective_stream_mode(),
        "poll_interval_secs": in_app_notifications::poll_interval_secs(),
        "items": items,
    })))
}

fn stream_for(user_id: u64, audience: &'static str) -> EventStream {
    in_app_notifications::ensure_redis_subscriber_started();
    let mode = effective_stream_mode();
    let base_poll_secs = in_app_notifications::poll_interval_secs();

    EventStream::channel(async move |sender| {
        let mut rx = in_app_notifications::subscribe_local();
        let mut last_seen_id = in_app_notifications::latest_id(user_id, audience).await?;
        let mut last_unread = in_app_notifications::unread_count(user_id, audience).await?;

        sender
            .send(Event::new(
                "sync",
                Json(json!({
                    "unread_count": last_unread,
                    "latest_id": last_seen_id,
                    "mode": mode,
                    "redis_active": in_app_notifications::is_redis_subscriber_active(),
                })),
            ))
            .await?;

        // When Redis Pub/Sub is actively connected, relax DB safety-net checks to 20s to minimize PG load.
        let mut interval = tokio::time::interval(Duration::from_secs(base_poll_secs));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        // Consume the immediate first tick so we don't re-query right after the initial sync event.
        interval.tick().await;

        loop {
            let should_check = tokio::select! {
                msg = rx.recv() => match msg {
                    Ok(signal) => signal.user_id == user_id && signal.audience == audience,
                    Err(RecvError::Lagged(_)) => true,
                    Err(RecvError::Closed) => break,
                },
                _ = interval.tick() => true,
            };

            if !should_check {
                continue;
            }

            let current_latest = in_app_notifications::latest_id(user_id, audience).await?;
            let current_unread = in_app_notifications::unread_count(user_id, audience).await?;

            if current_latest > last_seen_id {
                let new_items = AppNotification::query()
                    .filter(
                        AppNotification::user_id.eq(user_id)
                            & AppNotification::audience.eq(audience)
                            & AppNotification::id.gt(last_seen_id.max(0) as u64),
                    )
                    .order_by(AppNotification::id.asc())
                    .limit(10)
                    .get()
                    .await?
                    .into_iter()
                    .map(AppNotificationView::from)
                    .collect::<Vec<_>>();

                last_seen_id = current_latest;
                last_unread = current_unread;

                sender
                    .send(Event::new(
                        "notification",
                        Json(json!({
                            "unread_count": current_unread,
                            "latest_id": current_latest,
                            "items": new_items,
                        })),
                    ))
                    .await?;
            } else if current_unread != last_unread || current_latest != last_seen_id {
                last_seen_id = current_latest;
                last_unread = current_unread;

                sender
                    .send(Event::new(
                        "sync",
                        Json(json!({
                            "unread_count": current_unread,
                            "latest_id": current_latest,
                            "mode": mode,
                            "redis_active": in_app_notifications::is_redis_subscriber_active(),
                        })),
                    ))
                    .await?;
            }
        }

        Ok(())
    })
    .keep_alive(15.seconds())
    .without_end_event()
    .with_headers([("x-accel-buffering", "no"), ("cache-control", "no-cache, no-transform")])
}

async fn mark_read_for(user_id: u64, audience: &str, id: u64) -> laravel::Result<Json<serde_json::Value>> {
    let found = in_app_notifications::mark_read(user_id, audience, id).await?;
    if !found {
        laravel::abort!(404);
    }
    let unread = in_app_notifications::unread_count(user_id, audience).await?;
    Ok(Json(json!({ "ok": true, "unread_count": unread })))
}

async fn mark_all_read_for(user_id: u64, audience: &str) -> laravel::Result<Json<serde_json::Value>> {
    let affected = in_app_notifications::mark_all_read(user_id, audience).await?;
    Ok(Json(json!({ "ok": true, "affected": affected, "unread_count": 0 })))
}

async fn delete_one_for(user_id: u64, audience: &str, id: u64) -> laravel::Result<Json<serde_json::Value>> {
    let deleted = in_app_notifications::delete_one(user_id, audience, id).await?;
    if !deleted {
        laravel::abort!(404);
    }
    let unread = in_app_notifications::unread_count(user_id, audience).await?;
    Ok(Json(json!({ "ok": true, "unread_count": unread })))
}

// ============================================================================
// Admin / Committee Zone (audience = "admin")
// ============================================================================

pub async fn admin_index(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<NotificationFilterQuery>,
) -> laravel::Result<Page> {
    let status = normalize_optional(filter.status).unwrap_or_else(|| "all".to_owned());
    let category = normalize_optional(filter.category);
    let search = normalize_optional(filter.search);
    let per_page = clamp_per_page(filter.per_page);
    let requested_page = filter.page.unwrap_or(1).max(1);

    let build_query = || {
        let mut q = AppNotification::query()
            .filter(AppNotification::user_id.eq(user.id) & AppNotification::audience.eq(AUDIENCE_ADMIN));

        match status.as_str() {
            "unread" => q = q.filter(AppNotification::read_at.is_null()),
            "read" => q = q.filter(AppNotification::read_at.is_not_null()),
            _ => {}
        }
        if let Some(ref cat) = category {
            q = q.filter(AppNotification::category.eq(cat.as_str()));
        }
        if let Some(ref term) = search {
            q = q
                .filter(AppNotification::title.contains(term.as_str()) | AppNotification::body.contains(term.as_str()));
        }
        q
    };

    let mut paginator = build_query()
        .order_by(AppNotification::id.desc())
        .paginate(per_page)
        .page(Some(requested_page))
        .await?;

    if paginator.items().is_empty() && paginator.total() > 0 && paginator.current_page() > 1 {
        let last = paginator.last_page().max(1);
        paginator = build_query()
            .order_by(AppNotification::id.desc())
            .paginate(per_page)
            .page(Some(last))
            .await?;
    }

    let append_params = NotificationFilterAppend {
        status: (status != "all").then_some(status.clone()),
        category: category.clone(),
        search: search.clone(),
        per_page: (per_page != DEFAULT_PER_PAGE).then_some(per_page),
    };

    let notifications = paginator.map(AppNotificationView::from).appends(&append_params);
    let unread = in_app_notifications::unread_count(user.id, AUDIENCE_ADMIN).await?;

    Ok(inertia::render(
        "Admin/Notifications/Index",
        props! {
            notifications => notifications,
            unreadCount => unread,
            categoryOptions => ADMIN_CATEGORY_OPTIONS,
            filters => json!({
                "status": status,
                "category": category.unwrap_or_default(),
                "search": search.unwrap_or_default(),
                "per_page": per_page,
            }),
        },
    ))
}

pub async fn admin_feed(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<FeedQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    feed_for(user.id, AUDIENCE_ADMIN, query).await
}

pub async fn admin_stream(Authenticated(user): Authenticated<User>) -> EventStream {
    stream_for(user.id, AUDIENCE_ADMIN)
}

pub async fn admin_mark_read(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    mark_read_for(user.id, AUDIENCE_ADMIN, id).await
}

pub async fn admin_mark_all_read(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    mark_all_read_for(user.id, AUDIENCE_ADMIN).await
}

pub async fn admin_bulk_read(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<BulkIdsInput>,
) -> laravel::Result<Json<serde_json::Value>> {
    let (form, _) = input.into_parts();
    let affected = in_app_notifications::bulk_mark_read(user.id, AUDIENCE_ADMIN, &form.ids).await?;
    let unread = in_app_notifications::unread_count(user.id, AUDIENCE_ADMIN).await?;
    Ok(Json(
        json!({ "ok": true, "affected": affected, "unread_count": unread }),
    ))
}

pub async fn admin_destroy(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    delete_one_for(user.id, AUDIENCE_ADMIN, id).await
}

pub async fn admin_bulk_delete(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<BulkIdsInput>,
) -> laravel::Result<Json<serde_json::Value>> {
    let (form, _) = input.into_parts();
    let affected = in_app_notifications::bulk_delete(user.id, AUDIENCE_ADMIN, &form.ids, form.read_only).await?;
    let unread = in_app_notifications::unread_count(user.id, AUDIENCE_ADMIN).await?;
    Ok(Json(
        json!({ "ok": true, "affected": affected, "unread_count": unread }),
    ))
}

// ============================================================================
// Applicant Portal Zone (audience = "applicant")
// ============================================================================

pub async fn applicant_feed(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<FeedQuery>,
) -> laravel::Result<Json<serde_json::Value>> {
    feed_for(user.id, AUDIENCE_APPLICANT, query).await
}

pub async fn applicant_stream(Authenticated(user): Authenticated<User>) -> EventStream {
    stream_for(user.id, AUDIENCE_APPLICANT)
}

pub async fn applicant_mark_read(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    mark_read_for(user.id, AUDIENCE_APPLICANT, id).await
}

pub async fn applicant_mark_all_read(
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Json<serde_json::Value>> {
    mark_all_read_for(user.id, AUDIENCE_APPLICANT).await
}

pub async fn applicant_destroy(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Json<serde_json::Value>> {
    delete_one_for(user.id, AUDIENCE_APPLICANT, id).await
}
