use std::collections::{BTreeSet, HashMap};

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::{Timestamp, ToSpan, civil};
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::rbac;
use crate::models::{AuditLog, SchoolSetting, User};

pub const DEFAULT_PER_PAGE: u64 = 25;
pub const MIN_PER_PAGE: u64 = 1;
pub const MAX_PER_PAGE: u64 = 500;
const MAX_BULK_DELETE_IDS: usize = 500;

#[laravel::query]
#[derive(Clone, Default, Serialize)]
pub struct AuditFilter {
    pub search: Option<String>,
    pub entity: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub per_page: Option<u64>,
    pub page: Option<u64>,
}

#[derive(Serialize)]
struct AuditFilterAppend {
    #[serde(skip_serializing_if = "Option::is_none")]
    search: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    entity: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    date_from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    date_to: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    per_page: Option<u64>,
}

#[derive(Serialize)]
struct EntityOption {
    value: &'static str,
    label: &'static str,
}

const ENTITY_OPTIONS: &[EntityOption] = &[
    EntityOption {
        value: "User",
        label: "Akun & Autentikasi",
    },
    EntityOption {
        value: "Role",
        label: "Role & Hak Akses",
    },
    EntityOption {
        value: "SchoolSetting",
        label: "Pengaturan & Formulir",
    },
    EntityOption {
        value: "AcademicYear",
        label: "Tahun Ajaran",
    },
    EntityOption {
        value: "AdmissionWave",
        label: "Gelombang & Kuota",
    },
    EntityOption {
        value: "AdmissionTrack",
        label: "Jalur Pendaftaran",
    },
    EntityOption {
        value: "TrackDocumentRequirement",
        label: "Syarat Dokumen Jalur",
    },
    EntityOption {
        value: "TrackScoringComponent",
        label: "Komponen Penilaian",
    },
    EntityOption {
        value: "Major",
        label: "Jurusan / Peminatan",
    },
    EntityOption {
        value: "FormField",
        label: "Field Formulir",
    },
    EntityOption {
        value: "Registration",
        label: "Pendaftaran Siswa",
    },
    EntityOption {
        value: "RegistrationDocument",
        label: "Berkas Pendaftar",
    },
    EntityOption {
        value: "Payment",
        label: "Pembayaran",
    },
    EntityOption {
        value: "SelectionRun",
        label: "Seleksi & Perangkingan",
    },
    EntityOption {
        value: "Reregistration",
        label: "Daftar Ulang",
    },
    EntityOption {
        value: "Report",
        label: "Laporan Excel & PDF",
    },
    EntityOption {
        value: "PortalContent",
        label: "Konten Portal Publik",
    },
    EntityOption {
        value: "PortalSlide",
        label: "Slide Hero Portal",
    },
    EntityOption {
        value: "PortalBanner",
        label: "Banner Portal",
    },
    EntityOption {
        value: "NotificationTemplate",
        label: "Template WhatsApp",
    },
    EntityOption {
        value: "NotificationLog",
        label: "Log Notifikasi WhatsApp",
    },
    EntityOption {
        value: "AuditLog",
        label: "Riwayat Aktivitas (Audit)",
    },
];

#[derive(Serialize)]
struct AuditLogRow {
    id: u64,
    actor_name: String,
    actor_email: Option<String>,
    action: String,
    entity_type: String,
    entity_id: Option<String>,
    description: Option<String>,
    ip_address: Option<String>,
    created_at: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct BulkDeleteAuditInput {
    #[serde(default)]
    pub ids: Vec<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct PurgeAuditInput {
    #[validate(required, max_length(32))]
    pub mode: String,
    pub days: Option<u32>,
    #[validate(max_length(16))]
    pub before_date: Option<String>,
    #[validate(max_length(120))]
    pub search: Option<String>,
    #[validate(max_length(80))]
    pub entity: Option<String>,
    #[validate(max_length(16))]
    pub date_from: Option<String>,
    #[validate(max_length(16))]
    pub date_to: Option<String>,
    #[validate(max_length(32))]
    pub confirm_text: Option<String>,
}

fn clamp_per_page(raw: Option<u64>) -> u64 {
    raw.unwrap_or(DEFAULT_PER_PAGE).clamp(MIN_PER_PAGE, MAX_PER_PAGE)
}

fn clean_opt(value: &Option<String>, max_len: usize) -> Option<String> {
    value
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(max_len).collect())
}

fn parse_local_day_start_utc(iso: &str, tz_name: &str) -> Option<Timestamp> {
    let date: civil::Date = iso.trim().parse().ok()?;
    let tz = if tz_name.trim().is_empty() {
        "UTC"
    } else {
        tz_name.trim()
    };
    let zoned = date
        .at(0, 0, 0, 0)
        .in_tz(tz)
        .ok()
        .or_else(|| date.at(0, 0, 0, 0).in_tz("UTC").ok())?;
    Some(zoned.timestamp())
}

fn parse_local_day_end_exclusive_utc(iso: &str, tz_name: &str) -> Option<Timestamp> {
    let date: civil::Date = iso.trim().parse().ok()?;
    let next = date.tomorrow().ok()?;
    let tz = if tz_name.trim().is_empty() {
        "UTC"
    } else {
        tz_name.trim()
    };
    let zoned = next
        .at(0, 0, 0, 0)
        .in_tz(tz)
        .ok()
        .or_else(|| next.at(0, 0, 0, 0).in_tz("UTC").ok())?;
    Some(zoned.timestamp())
}

fn apply_audit_filters(
    mut query: db::Builder<AuditLog>,
    entity: Option<&str>,
    search: Option<&str>,
    date_from: Option<&str>,
    date_to: Option<&str>,
    tz_name: &str,
) -> db::Builder<AuditLog> {
    if let Some(ent) = entity {
        query = query.filter(AuditLog::entity_type.eq(ent));
    }

    if let Some(q) = search {
        let user_subquery = db::table("users")
            .select(["id"])
            .filter(col("name").contains(q) | col("email").contains(q));
        query = query.filter(
            AuditLog::action.contains(q)
                | AuditLog::description.contains(q)
                | AuditLog::entity_type.contains(q)
                | AuditLog::entity_id.contains(q)
                | AuditLog::ip_address.contains(q)
                | AuditLog::actor_user_id.is_in(user_subquery),
        );
    }

    if let Some(from) = date_from
        && let Some(start_ts) = parse_local_day_start_utc(from, tz_name)
    {
        query = query.filter(AuditLog::created_at.ge(start_ts));
    }

    if let Some(to) = date_to
        && let Some(end_excl_ts) = parse_local_day_end_exclusive_utc(to, tz_name)
    {
        query = query.filter(AuditLog::created_at.lt(end_excl_ts));
    }

    query
}

pub async fn index(Query(filters): Query<AuditFilter>) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let per_page = clamp_per_page(filters.per_page);
    let search = clean_opt(&filters.search, 120);
    let entity = clean_opt(&filters.entity, 80);
    let date_from = clean_opt(&filters.date_from, 16);
    let date_to = clean_opt(&filters.date_to, 16);
    let requested_page = filters.page.map(|p| p.max(1));

    let base_query = apply_audit_filters(
        AuditLog::query(),
        entity.as_deref(),
        search.as_deref(),
        date_from.as_deref(),
        date_to.as_deref(),
        &school.timezone,
    );

    let mut paginator = base_query
        .clone()
        .order_by(AuditLog::created_at.desc())
        .order_by(AuditLog::id.desc())
        .paginate(per_page)
        .page(requested_page)
        .await?;

    if paginator.items().is_empty() && paginator.total() > 0 {
        let last = paginator.last_page().max(1);
        paginator = base_query
            .order_by(AuditLog::created_at.desc())
            .order_by(AuditLog::id.desc())
            .paginate(per_page)
            .page(Some(last))
            .await?;
    }

    let actor_ids: Vec<u64> = paginator
        .items()
        .iter()
        .filter_map(|l| l.actor_user_id)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();

    let actors: HashMap<u64, (String, String)> = if actor_ids.is_empty() {
        HashMap::new()
    } else {
        User::query()
            .filter(User::id.is_in(&actor_ids))
            .get()
            .await?
            .into_iter()
            .map(|u| (u.id, (u.name, u.email)))
            .collect()
    };

    let append_params = AuditFilterAppend {
        search: search.clone(),
        entity: entity.clone(),
        date_from: date_from.clone(),
        date_to: date_to.clone(),
        per_page: (per_page != DEFAULT_PER_PAGE).then_some(per_page),
    };

    let logs = paginator
        .map(|log| {
            let actor = log.actor_user_id.and_then(|id| actors.get(&id));
            AuditLogRow {
                id: log.id,
                actor_name: actor.map(|(n, _)| n.clone()).unwrap_or_else(|| "Sistem".to_owned()),
                actor_email: actor.map(|(_, e)| e.clone()),
                action: log.action,
                entity_type: log.entity_type,
                entity_id: log.entity_id,
                description: log.description,
                ip_address: log.ip_address,
                created_at: log.created_at.to_string(),
            }
        })
        .appends(&append_params);

    Ok(inertia::render(
        "Admin/AuditLogs/Index",
        props! {
            logs => logs,
            entityOptions => ENTITY_OPTIONS,
            filters => json!({
                "search": search.unwrap_or_default(),
                "entity": entity.unwrap_or_default(),
                "date_from": date_from.unwrap_or_default(),
                "date_to": date_to.unwrap_or_default(),
                "per_page": per_page,
            }),
        },
    ))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    audit_log: AuditLog,
    request: Request,
) -> laravel::Result<Redirect> {
    let deleted_id = audit_log.id;
    let deleted_action = audit_log.action.clone();
    let deleted_entity = audit_log.entity_type.clone();
    let deleted_entity_id = audit_log.entity_id.clone();

    audit_log.delete().await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "audit_logs.delete",
        "AuditLog",
        Some(deleted_id.to_string()),
        format!("Menghapus 1 catatan log audit ({deleted_action})"),
        Some(json!({
            "deleted_id": deleted_id,
            "deleted_action": deleted_action,
            "deleted_entity_type": deleted_entity,
            "deleted_entity_id": deleted_entity_id,
        })),
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Catatan riwayat aktivitas berhasil dihapus.")?;

    Ok(Redirect::back())
}

pub async fn bulk_destroy(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<BulkDeleteAuditInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let unique_ids: Vec<u64> = form.ids.into_iter().collect::<BTreeSet<_>>().into_iter().collect();

    if unique_ids.is_empty() {
        invalid!(ids => "Pilih minimal satu catatan riwayat untuk dihapus.");
    }
    if unique_ids.len() > MAX_BULK_DELETE_IDS {
        invalid!(ids => format!("Maksimal {MAX_BULK_DELETE_IDS} catatan dapat dihapus sekaligus."));
    }

    let deleted_count = AuditLog::query()
        .filter(AuditLog::id.is_in(&unique_ids))
        .delete()
        .await?;

    if deleted_count > 0 {
        let _ = rbac::record_audit(
            Some(actor.id),
            "audit_logs.bulk_delete",
            "AuditLog",
            None,
            format!("Menghapus {deleted_count} catatan log audit terpilih"),
            Some(json!({
                "requested_count": unique_ids.len(),
                "deleted_count": deleted_count,
            })),
            None,
            Some(request.ip().to_string()),
        )
        .await;

        inertia::flash(
            "toast",
            format!("Berhasil menghapus {deleted_count} catatan riwayat aktivitas."),
        )?;
    } else {
        inertia::flash("toast", "Tidak ada catatan yang dihapus.")?;
    }

    Ok(Redirect::back())
}

pub async fn purge(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<PurgeAuditInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let school = SchoolSetting::current().await?;
    let mode = form.mode.trim();

    let (deleted_count, meta_summary, criteria) = match mode {
        "older_than_days" => {
            let Some(days) = form.days else {
                invalid!(days => "Masukkan jumlah hari retensi (1–3650).");
            };
            if !(1..=3650).contains(&days) {
                invalid!(days => "Jumlah hari harus antara 1 sampai 3650 hari.");
            }
            let Some(cutoff_dt) = laravel::now().checked_sub(i64::from(days).days()).ok() else {
                invalid!(days => "Rentang hari tidak valid.");
            };
            let cutoff = cutoff_dt.timestamp();
            let count = AuditLog::query()
                .filter(AuditLog::created_at.lt(cutoff))
                .delete()
                .await?;
            (
                count,
                format!("Membersihkan {count} log audit lebih lama dari {days} hari"),
                json!({ "mode": "older_than_days", "days": days, "cutoff": cutoff.to_string(), "deleted_count": count }),
            )
        }
        "before_date" => {
            let Some(before_iso) = clean_opt(&form.before_date, 16) else {
                invalid!(before_date => "Pilih tanggal batas pembersihan.");
            };
            let Some(cutoff) = parse_local_day_start_utc(&before_iso, &school.timezone) else {
                invalid!(before_date => "Format tanggal batas tidak valid.");
            };
            let count = AuditLog::query()
                .filter(AuditLog::created_at.lt(cutoff))
                .delete()
                .await?;
            (
                count,
                format!("Membersihkan {count} log audit sebelum tanggal {before_iso}"),
                json!({ "mode": "before_date", "before_date": before_iso, "deleted_count": count }),
            )
        }
        "filtered" => {
            let search = clean_opt(&form.search, 120);
            let entity = clean_opt(&form.entity, 80);
            let date_from = clean_opt(&form.date_from, 16);
            let date_to = clean_opt(&form.date_to, 16);

            if search.is_none() && entity.is_none() && date_from.is_none() && date_to.is_none() {
                invalid!(mode => "Isi minimal satu filter sebelum membersihkan berdasarkan filter aktif.");
            }

            let count = apply_audit_filters(
                AuditLog::query(),
                entity.as_deref(),
                search.as_deref(),
                date_from.as_deref(),
                date_to.as_deref(),
                &school.timezone,
            )
            .delete()
            .await?;

            (
                count,
                format!("Membersihkan {count} log audit sesuai filter aktif"),
                json!({
                    "mode": "filtered",
                    "entity": entity,
                    "search": search,
                    "date_from": date_from,
                    "date_to": date_to,
                    "deleted_count": count,
                }),
            )
        }
        "all" => {
            if form.confirm_text.as_deref().map(str::trim) != Some("HAPUS") {
                invalid!(confirm_text => "Ketik kata HAPUS dengan huruf kapital untuk mengonfirmasi pengosongan.");
            }
            let count = db::table("audit_logs").delete().await?;
            (
                count,
                format!("Mengosongkan seluruh riwayat aktivitas ({count} catatan terhapus)"),
                json!({ "mode": "all", "deleted_count": count }),
            )
        }
        _ => invalid!(mode => "Mode pembersihan riwayat tidak valid."),
    };

    if deleted_count > 0 {
        let _ = rbac::record_audit(
            Some(actor.id),
            "audit_logs.purge",
            "AuditLog",
            None,
            meta_summary,
            Some(criteria),
            None,
            Some(request.ip().to_string()),
        )
        .await;

        inertia::flash(
            "toast",
            format!("Berhasil membersihkan {deleted_count} catatan riwayat aktivitas."),
        )?;
    } else {
        inertia::flash("toast", "Tidak ada catatan riwayat yang cocok untuk dibersihkan.")?;
    }

    Ok(Redirect::to("/admin/audit-logs"))
}
