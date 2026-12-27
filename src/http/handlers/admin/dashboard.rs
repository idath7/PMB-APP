use std::collections::{HashMap, HashSet};

use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::actions::rbac;
use crate::models::{AcademicYear, AdmissionTrack, AdmissionWave, Major, SchoolSetting, User};

#[laravel::query]
pub struct DashboardQuery {
    /// Flexible view scope: `active_year` (default — seluruh gelombang pada tahun ajaran aktif),
    /// `all` (semua tahun ajaran), atau `wave` (filter gelombang tertentu via `wave_id`).
    pub scope: Option<String>,
    pub wave_id: Option<u64>,
}

#[derive(Serialize)]
struct DashboardStats {
    total_applicants: u64,
    pending_verifications: u64,
    verified_applicants: u64,
    accepted_applicants: u64,
    reregistered_applicants: u64,
    total_quota: u64,
    remaining_quota: u64,
    total_majors: u64,
    total_tracks: u64,
}

#[derive(Serialize)]
struct MajorBreakdownItem {
    id: u64,
    code: String,
    name: String,
    total_quota: i32,
    applicants_count: u64,
    verified_count: u64,
    accepted_count: u64,
    reregistered_count: u64,
}

#[derive(Serialize)]
struct TrackBreakdownItem {
    id: u64,
    code: String,
    name: String,
    applicants_count: u64,
}

#[derive(Serialize)]
struct RecentRegistrationItem {
    id: u64,
    registration_number: String,
    full_name: String,
    previous_school_name: Option<String>,
    track_name: String,
    primary_major: String,
    status: String,
    submitted_at: Option<String>,
}

#[derive(Serialize)]
struct WaveFilterOption {
    id: u64,
    name: String,
    academic_year_name: String,
    status: String,
}

#[derive(Debug, Default, db::FromRow)]
struct KpiAggRow {
    total_applicants: i64,
    pending_verifications: i64,
    verified_applicants: i64,
    accepted_applicants: i64,
    reregistered_applicants: i64,
}

#[derive(Debug, db::FromRow)]
struct TrackAggRow {
    track_id: i64,
    applicants_count: i64,
}

#[derive(Debug, db::FromRow)]
struct MajorApplicantAggRow {
    major_id: i64,
    applicants_count: i64,
    verified_count: i64,
}

#[derive(Debug, db::FromRow)]
struct MajorReregAggRow {
    major_id: i64,
    accepted_count: i64,
    reregistered_count: i64,
}

#[derive(Debug, db::FromRow)]
struct RecentRegRow {
    id: i64,
    registration_number: Option<String>,
    full_name: String,
    previous_school_name: Option<String>,
    track_id: i64,
    primary_major_id: Option<i64>,
    status: String,
    submitted_at: Option<Timestamp>,
}

#[laravel::auth::page(home)]
pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<DashboardQuery>,
) -> laravel::Result<Page> {
    let (school, scoped_majors, active_year, all_years, all_waves, majors) = tokio::try_join!(
        SchoolSetting::current(),
        rbac::user_scoped_major_ids(&user),
        AcademicYear::query().filter(AcademicYear::is_active.eq(true)).first(),
        AcademicYear::query().order_by(AcademicYear::id.desc()).get(),
        AdmissionWave::query()
            .order_by(AdmissionWave::registration_start_date.desc())
            .order_by(AdmissionWave::id.desc())
            .get(),
        Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .get(),
    )?;

    let scoped_set: Option<HashSet<u64>> = scoped_majors.as_ref().map(|ids| ids.iter().copied().collect());
    let year_names: HashMap<u64, String> = all_years.iter().map(|y| (y.id, y.name.clone())).collect();

    let active_year_waves: Vec<AdmissionWave> = if let Some(ref year) = active_year {
        all_waves
            .iter()
            .filter(|w| w.academic_year_id == year.id)
            .cloned()
            .collect()
    } else {
        all_waves.iter().take(4).cloned().collect()
    };

    // Resolve flexible filter scope:
    // - wave_id=<id> -> specific wave
    // - scope=all -> seluruh tahun ajaran (tanpa pembatasan gelombang)
    // - default (active_year) -> seluruh gelombang di tahun ajaran aktif (jika ada)
    let matched_wave = query.wave_id.and_then(|wid| all_waves.iter().find(|w| w.id == wid));
    let requested_scope = query.scope.as_deref().map(str::trim).unwrap_or("active_year");

    let (active_scope, selected_wave_id, filter_wave_ids, scope_label): (
        String,
        Option<u64>,
        Option<Vec<i64>>,
        String,
    ) = if let Some(wave) = matched_wave {
        let yr = year_names.get(&wave.academic_year_id).cloned().unwrap_or_default();
        let label = if yr.is_empty() {
            wave.name.clone()
        } else {
            format!("{} ({yr})", wave.name)
        };
        ("wave".to_owned(), Some(wave.id), Some(vec![wave.id as i64]), label)
    } else if requested_scope == "all" {
        ("all".to_owned(), None, None, "Semua Tahun Ajaran".to_owned())
    } else if let Some(ref year) = active_year {
        let ids: Vec<i64> = active_year_waves.iter().map(|w| w.id as i64).collect();
        (
            "active_year".to_owned(),
            None,
            Some(ids),
            format!("Tahun Ajaran Aktif ({})", year.name),
        )
    } else {
        ("all".to_owned(), None, None, "Semua Tahun Ajaran".to_owned())
    };

    let tracks = if active_scope == "all" {
        AdmissionTrack::query()
            .filter(AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .order_by(AdmissionTrack::id.asc())
            .get()
            .await?
    } else if let Some(ref year) = active_year {
        AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .order_by(AdmissionTrack::id.asc())
            .get()
            .await?
    } else {
        AdmissionTrack::query()
            .filter(AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .order_by(AdmissionTrack::id.asc())
            .get()
            .await?
    };

    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();

    // Pure PostgreSQL 19 SQL Aggregation — O(1) Rust RAM even for 100k+ registrations across all years.
    let empty_wave_scope = filter_wave_ids.as_ref().is_some_and(Vec::is_empty);
    let empty_major_scope = scoped_majors.as_ref().is_some_and(Vec::is_empty);

    let (kpi, track_rows, major_app_rows, major_rereg_rows, recent_rows) = if empty_wave_scope || empty_major_scope {
        (KpiAggRow::default(), Vec::new(), Vec::new(), Vec::new(), Vec::new())
    } else {
        let no_wave_filter = filter_wave_ids.is_none();
        let wave_ids = filter_wave_ids.unwrap_or_else(|| vec![-1_i64]);
        let no_major_filter = scoped_majors.is_none();
        let major_ids: Vec<i64> = scoped_majors
            .as_ref()
            .map(|ids| ids.iter().map(|&id| id as i64).collect())
            .unwrap_or_else(|| vec![-1_i64]);

        let kpi_fut = db::query!(
            "SELECT
                COUNT(*)::bigint AS total_applicants,
                COUNT(*) FILTER (WHERE r.status IN ('submitted', 'under_review', 'revision_required', 'pending_payment'))::bigint AS pending_verifications,
                COUNT(*) FILTER (WHERE r.status IN ('verified', 'accepted', 'reregistered'))::bigint AS verified_applicants,
                COUNT(*) FILTER (WHERE r.status IN ('accepted', 'reregistered'))::bigint AS accepted_applicants,
                COUNT(*) FILTER (WHERE r.status = 'reregistered')::bigint AS reregistered_applicants
            FROM registrations r
            WHERE r.status <> 'draft'
              AND ({no_wave_filter} OR r.wave_id IN ({...wave_ids}))
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))"
        )
        .select_one_as::<KpiAggRow>();

        let track_fut = db::query!(
            "SELECT r.track_id::bigint AS track_id, COUNT(*)::bigint AS applicants_count
            FROM registrations r
            WHERE r.status <> 'draft'
              AND ({no_wave_filter} OR r.wave_id IN ({...wave_ids}))
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))
            GROUP BY r.track_id"
        )
        .select_as::<TrackAggRow>();

        let major_app_fut = db::query!(
            "SELECT
                c.major_id::bigint AS major_id,
                COUNT(*)::bigint AS applicants_count,
                COUNT(*) FILTER (WHERE r.status IN ('verified', 'accepted', 'reregistered'))::bigint AS verified_count
            FROM registrations r
            JOIN registration_major_choices c ON c.registration_id = r.id AND c.priority = 1
            WHERE r.status <> 'draft'
              AND ({no_wave_filter} OR r.wave_id IN ({...wave_ids}))
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))
            GROUP BY c.major_id"
        )
        .select_as::<MajorApplicantAggRow>();

        let major_rereg_fut = db::query!(
            "SELECT
                rr.accepted_major_id::bigint AS major_id,
                COUNT(*) FILTER (WHERE r.status IN ('accepted', 'reregistered'))::bigint AS accepted_count,
                COUNT(*) FILTER (WHERE r.status = 'reregistered')::bigint AS reregistered_count
            FROM registrations r
            JOIN reregistrations rr ON rr.registration_id = r.id
            WHERE r.status <> 'draft'
              AND rr.accepted_major_id IS NOT NULL
              AND ({no_wave_filter} OR r.wave_id IN ({...wave_ids}))
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))
            GROUP BY rr.accepted_major_id"
        )
        .select_as::<MajorReregAggRow>();

        let recent_fut = db::query!(
            "SELECT
                r.id::bigint AS id,
                r.registration_number,
                r.full_name,
                r.previous_school_name,
                r.track_id::bigint AS track_id,
                pm.major_id::bigint AS primary_major_id,
                r.status,
                r.submitted_at
            FROM registrations r
            LEFT JOIN registration_major_choices pm ON pm.registration_id = r.id AND pm.priority = 1
            WHERE r.status <> 'draft'
              AND ({no_wave_filter} OR r.wave_id IN ({...wave_ids}))
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))
            ORDER BY r.submitted_at DESC NULLS LAST, r.id DESC
            LIMIT 8"
        )
        .select_as::<RecentRegRow>();

        let (kpi_opt, tr, ma, mr, rec) =
            tokio::try_join!(kpi_fut, track_fut, major_app_fut, major_rereg_fut, recent_fut)?;
        (kpi_opt.unwrap_or_default(), tr, ma, mr, rec)
    };

    let applicants_per_track: HashMap<u64, u64> = track_rows
        .into_iter()
        .map(|row| (row.track_id as u64, row.applicants_count.max(0) as u64))
        .collect();
    let mut applicants_per_major: HashMap<u64, u64> = HashMap::new();
    let mut verified_per_major: HashMap<u64, u64> = HashMap::new();
    for row in major_app_rows {
        let mid = row.major_id as u64;
        applicants_per_major.insert(mid, row.applicants_count.max(0) as u64);
        verified_per_major.insert(mid, row.verified_count.max(0) as u64);
    }
    let mut accepted_per_major: HashMap<u64, u64> = HashMap::new();
    let mut rereg_per_major: HashMap<u64, u64> = HashMap::new();
    for row in major_rereg_rows {
        let mid = row.major_id as u64;
        accepted_per_major.insert(mid, row.accepted_count.max(0) as u64);
        rereg_per_major.insert(mid, row.reregistered_count.max(0) as u64);
    }

    let recent_registrations: Vec<RecentRegistrationItem> = recent_rows
        .into_iter()
        .map(|reg| {
            let primary_major = reg
                .primary_major_id
                .and_then(|mid| major_map.get(&(mid as u64)))
                .map(|(code, name)| format!("{code} — {name}"))
                .unwrap_or_else(|| "—".to_owned());
            RecentRegistrationItem {
                id: reg.id as u64,
                registration_number: reg.registration_number.unwrap_or_else(|| format!("#{}", reg.id)),
                full_name: reg.full_name,
                previous_school_name: reg.previous_school_name,
                track_name: track_map
                    .get(&(reg.track_id as u64))
                    .cloned()
                    .unwrap_or_else(|| "—".to_owned()),
                primary_major,
                status: reg.status,
                submitted_at: reg.submitted_at.map(|t| t.to_string()),
            }
        })
        .collect();

    let visible_majors: Vec<&Major> = majors
        .iter()
        .filter(|m| {
            scoped_set
                .as_ref()
                .map(|allowed| allowed.contains(&m.id))
                .unwrap_or(true)
        })
        .collect();

    let total_quota: u64 = visible_majors.iter().map(|m| m.total_quota.max(0) as u64).sum();
    let accepted_applicants = kpi.accepted_applicants.max(0) as u64;

    let major_breakdown: Vec<MajorBreakdownItem> = visible_majors
        .iter()
        .map(|m| MajorBreakdownItem {
            id: m.id,
            code: m.code.clone(),
            name: m.name.clone(),
            total_quota: m.total_quota,
            applicants_count: applicants_per_major.get(&m.id).copied().unwrap_or(0),
            verified_count: verified_per_major.get(&m.id).copied().unwrap_or(0),
            accepted_count: accepted_per_major.get(&m.id).copied().unwrap_or(0),
            reregistered_count: rereg_per_major.get(&m.id).copied().unwrap_or(0),
        })
        .collect();

    let track_breakdown: Vec<TrackBreakdownItem> = tracks
        .iter()
        .map(|t| TrackBreakdownItem {
            id: t.id,
            code: t.code.clone(),
            name: t.name.clone(),
            applicants_count: applicants_per_track.get(&t.id).copied().unwrap_or(0),
        })
        .collect();

    let stats = DashboardStats {
        total_applicants: kpi.total_applicants.max(0) as u64,
        pending_verifications: kpi.pending_verifications.max(0) as u64,
        verified_applicants: kpi.verified_applicants.max(0) as u64,
        accepted_applicants,
        reregistered_applicants: kpi.reregistered_applicants.max(0) as u64,
        total_quota,
        remaining_quota: total_quota.saturating_sub(accepted_applicants),
        total_majors: visible_majors.len() as u64,
        total_tracks: tracks.len() as u64,
    };

    let available_waves: Vec<WaveFilterOption> = all_waves
        .iter()
        .map(|w| WaveFilterOption {
            id: w.id,
            name: w.name.clone(),
            academic_year_name: year_names.get(&w.academic_year_id).cloned().unwrap_or_default(),
            status: w.status.clone(),
        })
        .collect();

    Ok(inertia::render(
        "Admin/Dashboard",
        props! {
            stats => stats,
            activeYear => active_year,
            waves => active_year_waves,
            availableWaves => available_waves,
            activeScope => active_scope,
            selectedWaveId => selected_wave_id,
            scopeLabel => scope_label,
            majorBreakdown => major_breakdown,
            trackBreakdown => track_breakdown,
            recentRegistrations => recent_registrations,
            schoolDetail => school.public_detail(),
            updatedAt => laravel::now().to_string(),
        },
    ))
}
