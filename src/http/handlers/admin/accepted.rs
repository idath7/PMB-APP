use std::collections::{HashMap, HashSet};

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::storage;
use serde::Serialize;
use serde_json::json;

use crate::actions::documents::{
    AcceptedMajorSummaryRow, AcceptedPdfHeader, AcceptedStudentExportRow, generate_accepted_students_pdf,
    generate_accepted_students_xlsx,
};
use crate::actions::rbac;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, Registration, RegistrationMajorChoice, Reregistration,
    SchoolSetting, User,
};
use crate::support::datetime::{self, RegionalDateTimeConfig};

#[laravel::query]
pub struct AcceptedFilterQuery {
    pub wave_id: Option<u64>,
    pub major_id: Option<u64>,
    pub track_id: Option<u64>,
    pub rereg_status: Option<String>,
    pub q: Option<String>,
    pub page: Option<u64>,
    pub per_page: Option<u64>,
}

#[derive(Serialize)]
struct AcceptedFilterAppend {
    #[serde(skip_serializing_if = "Option::is_none")]
    wave_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    major_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    track_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    rereg_status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    q: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    per_page: Option<u64>,
}

#[derive(Serialize)]
struct AcceptedStatsProp {
    total_accepted: u64,
    rereg_verified: u64,
    rereg_confirmed: u64,
    rereg_pending: u64,
}

#[derive(Serialize)]
struct AcceptedStudentRow {
    id: u64,
    reregistration_id: Option<u64>,
    registration_number: Option<String>,
    full_name: String,
    nisn: Option<String>,
    gender: Option<String>,
    phone_wa: Option<String>,
    previous_school_name: Option<String>,
    wave_name: String,
    track_name: String,
    accepted_major_id: Option<u64>,
    accepted_major_code: String,
    accepted_major_name: String,
    final_score: Option<String>,
    registration_status: String,
    reregistration_status: String,
    confirmed_at: Option<String>,
    verified_at: Option<String>,
}

#[derive(Serialize)]
struct SimpleOption {
    id: u64,
    name: String,
}

#[derive(Serialize)]
struct MajorFilterOption {
    id: u64,
    code: String,
    name: String,
}

#[derive(Debug, Default, db::FromRow)]
struct AcceptedKpiRow {
    total_accepted: i64,
    rereg_verified: i64,
    rereg_confirmed: i64,
    rereg_pending: i64,
}

#[derive(Debug, db::FromRow)]
struct AcceptedMajorCountRow {
    major_id: i64,
    accepted_count: i64,
}

fn rereg_status_label(reg_status: &str, rereg_status: &str) -> &'static str {
    if reg_status == "reregistered" || rereg_status == "verified" {
        "Daftar Ulang Sah"
    } else if rereg_status == "confirmed" {
        "Menunggu Pengesahan"
    } else if rereg_status == "withdrawn" {
        "Mengundurkan Diri"
    } else {
        "Belum Daftar Ulang"
    }
}

fn accepted_filter_condition(filter: &AcceptedFilterQuery, scoped_majors: Option<&[u64]>) -> laravel::db::Condition {
    let mut cond = Registration::status.eq("accepted") | Registration::status.eq("reregistered");

    if let Some(allowed) = scoped_majors {
        let allowed_i64: Vec<i64> = allowed.iter().map(|&id| id as i64).collect();
        let rereg_scoped = db::table("reregistrations")
            .select(["registration_id"])
            .filter(col("accepted_major_id").is_in(&allowed_i64));
        let choice_scoped = db::table("registration_major_choices")
            .select(["registration_id"])
            .filter(col("major_id").is_in(&allowed_i64));
        cond &= Registration::id.is_in(rereg_scoped) | Registration::id.is_in(choice_scoped);
    }

    if let Some(wid) = filter.wave_id {
        cond &= Registration::wave_id.eq(wid);
    }
    if let Some(tid) = filter.track_id {
        cond &= Registration::track_id.eq(tid);
    }
    if let Some(mid) = filter.major_id {
        let rereg_major = db::table("reregistrations")
            .select(["registration_id"])
            .filter(col("accepted_major_id").eq(mid as i64));
        cond &= Registration::id.is_in(rereg_major);
    }

    let rereg_clean = filter
        .rereg_status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all");
    if let Some(st) = rereg_clean {
        match st {
            "verified" => {
                let rr = db::table("reregistrations")
                    .select(["registration_id"])
                    .filter(col("status").eq("verified"));
                cond &= Registration::status.eq("reregistered") | Registration::id.is_in(rr);
            }
            "confirmed" => {
                let rr = db::table("reregistrations")
                    .select(["registration_id"])
                    .filter(col("status").eq("confirmed"));
                cond &= Registration::status.eq("accepted") & Registration::id.is_in(rr);
            }
            "pending" => {
                let non_pending = db::table("reregistrations")
                    .select(["registration_id"])
                    .filter(col("status").is_in(["confirmed", "verified", "withdrawn"]));
                cond &= Registration::status.eq("accepted") & Registration::id.is_not_in(non_pending);
            }
            _ => {}
        }
    }

    if let Some(needle) = filter
        .q
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(120).collect::<String>())
    {
        cond &= Registration::full_name.contains(&needle)
            | Registration::registration_number.contains(&needle)
            | Registration::nisn.contains(&needle)
            | Registration::previous_school_name.contains(&needle)
            | Registration::phone_wa.contains(&needle);
    }

    cond
}

async fn query_accepted_kpis(
    filter: &AcceptedFilterQuery,
    scoped_majors: Option<&[u64]>,
) -> laravel::Result<AcceptedStatsProp> {
    if scoped_majors.is_some_and(<[u64]>::is_empty) {
        return Ok(AcceptedStatsProp {
            total_accepted: 0,
            rereg_verified: 0,
            rereg_confirmed: 0,
            rereg_pending: 0,
        });
    }

    let no_wave_filter = filter.wave_id.is_none();
    let target_wave = filter.wave_id.unwrap_or(0) as i64;
    let no_track_filter = filter.track_id.is_none();
    let target_track = filter.track_id.unwrap_or(0) as i64;
    let no_major_filter = filter.major_id.is_none();
    let target_major = filter.major_id.unwrap_or(0) as i64;
    let no_scope_filter = scoped_majors.is_none();
    let scope_ids: Vec<i64> = scoped_majors
        .map(|ids| ids.iter().map(|&id| id as i64).collect())
        .unwrap_or_else(|| vec![-1_i64]);

    let row = db::query!(
        "SELECT
            COUNT(*)::bigint AS total_accepted,
            COUNT(*) FILTER (WHERE r.status = 'reregistered' OR rr.status = 'verified')::bigint AS rereg_verified,
            COUNT(*) FILTER (WHERE r.status = 'accepted' AND rr.status = 'confirmed')::bigint AS rereg_confirmed,
            COUNT(*) FILTER (WHERE r.status = 'accepted' AND (rr.status IS NULL OR rr.status = 'pending'))::bigint AS rereg_pending
        FROM registrations r
        LEFT JOIN reregistrations rr ON rr.registration_id = r.id
        WHERE r.status IN ('accepted', 'reregistered')
          AND ({no_wave_filter} OR r.wave_id = {target_wave})
          AND ({no_track_filter} OR r.track_id = {target_track})
          AND ({no_major_filter} OR rr.accepted_major_id = {target_major})
          AND ({no_scope_filter} OR rr.accepted_major_id IN ({...scope_ids}) OR EXISTS (
              SELECT 1 FROM registration_major_choices sc
              WHERE sc.registration_id = r.id AND sc.major_id IN ({...scope_ids})
          ))"
    )
    .select_one_as::<AcceptedKpiRow>()
    .await?
    .unwrap_or_default();

    Ok(AcceptedStatsProp {
        total_accepted: row.total_accepted.max(0) as u64,
        rereg_verified: row.rereg_verified.max(0) as u64,
        rereg_confirmed: row.rereg_confirmed.max(0) as u64,
        rereg_pending: row.rereg_pending.max(0) as u64,
    })
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<AcceptedFilterQuery>,
) -> laravel::Result<Page> {
    let per_page = filter.per_page.unwrap_or(25).clamp(1, 500);
    let requested_page = filter.page.map(|p| p.max(1));

    let (scoped_majors, waves, tracks, majors) = tokio::try_join!(
        rbac::user_scoped_major_ids(&user),
        AdmissionWave::query().order_by(AdmissionWave::id.desc()).get(),
        AdmissionTrack::query().order_by(AdmissionTrack::sort_order.asc()).get(),
        Major::query()
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .get(),
    )?;

    let scoped_set: Option<HashSet<u64>> = scoped_majors.as_ref().map(|ids| ids.iter().copied().collect());
    let wave_map: HashMap<u64, String> = waves.iter().map(|w| (w.id, w.name.clone())).collect();
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();
    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();

    let stats_fut = query_accepted_kpis(&filter, scoped_majors.as_deref());

    let empty_scope = scoped_majors.as_ref().is_some_and(Vec::is_empty);
    let base_query = Registration::query().filter(accepted_filter_condition(&filter, scoped_majors.as_deref()));

    let paginator_fut = async {
        if empty_scope {
            Registration::query()
                .filter(Registration::id.eq(0_u64))
                .paginate(per_page)
                .page(Some(1))
                .await
        } else {
            let mut p = base_query
                .clone()
                .order_by(Registration::id.desc())
                .paginate(per_page)
                .page(requested_page)
                .await?;
            if p.items().is_empty() && p.total() > 0 {
                let last = p.last_page().max(1);
                p = base_query
                    .order_by(Registration::id.desc())
                    .paginate(per_page)
                    .page(Some(last))
                    .await?;
            }
            Ok(p)
        }
    };

    let (stats, paginator) = tokio::try_join!(stats_fut, paginator_fut)?;

    let reg_ids: Vec<u64> = paginator.items().iter().map(|r| r.id).collect();
    let mut rereg_by_reg: HashMap<u64, Reregistration> = HashMap::new();
    let mut primary_choice_by_reg: HashMap<u64, u64> = HashMap::new();

    if !reg_ids.is_empty() {
        let (reregs, choices) = tokio::try_join!(
            Reregistration::query()
                .filter(Reregistration::registration_id.is_in(&reg_ids))
                .get(),
            RegistrationMajorChoice::query()
                .filter(
                    RegistrationMajorChoice::registration_id.is_in(&reg_ids)
                        & RegistrationMajorChoice::priority.eq(1_i16),
                )
                .get(),
        )?;
        for rr in reregs {
            rereg_by_reg.insert(rr.registration_id, rr);
        }
        for ch in choices {
            primary_choice_by_reg.insert(ch.registration_id, ch.major_id);
        }
    }

    let rereg_clean = filter
        .rereg_status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(ToOwned::to_owned);
    let q_clean = filter
        .q
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(120).collect::<String>());

    let append = AcceptedFilterAppend {
        wave_id: filter.wave_id,
        major_id: filter.major_id,
        track_id: filter.track_id,
        rereg_status: rereg_clean.clone(),
        q: q_clean.clone(),
        per_page: (per_page != 25).then_some(per_page),
    };

    let rows = paginator
        .map(|reg| {
            let rr = rereg_by_reg.get(&reg.id);
            let accepted_major_id = rr
                .and_then(|r| r.accepted_major_id)
                .or_else(|| primary_choice_by_reg.get(&reg.id).copied());
            let (m_code, m_name) = accepted_major_id
                .and_then(|mid| major_map.get(&mid).cloned())
                .unwrap_or_else(|| ("—".to_owned(), "Umum".to_owned()));
            let rr_status = if reg.status == "reregistered" {
                "verified".to_owned()
            } else {
                rr.map(|r| r.status.clone()).unwrap_or_else(|| "pending".to_owned())
            };

            AcceptedStudentRow {
                id: reg.id,
                reregistration_id: rr.map(|r| r.id),
                registration_number: reg.registration_number,
                full_name: reg.full_name,
                nisn: reg.nisn,
                gender: reg.gender,
                phone_wa: reg.phone_wa,
                previous_school_name: reg.previous_school_name,
                wave_name: wave_map.get(&reg.wave_id).cloned().unwrap_or_else(|| "—".to_owned()),
                track_name: track_map.get(&reg.track_id).cloned().unwrap_or_else(|| "—".to_owned()),
                accepted_major_id,
                accepted_major_code: m_code,
                accepted_major_name: m_name,
                final_score: reg.final_score.map(|s| s.to_string()),
                registration_status: reg.status,
                reregistration_status: rr_status,
                confirmed_at: rr.and_then(|r| r.confirmed_at.map(|t| t.to_string())),
                verified_at: rr.and_then(|r| r.verified_at.map(|t| t.to_string())),
            }
        })
        .appends(&append);

    let wave_options: Vec<SimpleOption> = waves
        .into_iter()
        .map(|w| SimpleOption { id: w.id, name: w.name })
        .collect();
    let track_options: Vec<SimpleOption> = tracks
        .into_iter()
        .map(|t| SimpleOption { id: t.id, name: t.name })
        .collect();
    let major_options: Vec<MajorFilterOption> = majors
        .into_iter()
        .filter(|m| {
            scoped_set
                .as_ref()
                .map(|allowed| allowed.contains(&m.id))
                .unwrap_or(true)
        })
        .map(|m| MajorFilterOption {
            id: m.id,
            code: m.code,
            name: m.name,
        })
        .collect();

    Ok(inertia::render(
        "Admin/Accepted/Index",
        props! {
            students => rows,
            stats => stats,
            waves => wave_options,
            tracks => track_options,
            majors => major_options,
            scopedMajorIds => scoped_majors,
            filters => json!({
                "wave_id": filter.wave_id,
                "major_id": filter.major_id,
                "track_id": filter.track_id,
                "rereg_status": rereg_clean.unwrap_or_else(|| "all".to_owned()),
                "q": q_clean.unwrap_or_default(),
                "per_page": per_page,
            }),
        },
    ))
}

struct CompiledAcceptedExport {
    school_name: String,
    school_logo_jpeg: Option<Vec<u8>>,
    dt_cfg: RegionalDateTimeConfig,
    academic_year_name: String,
    filter_label: String,
    total_accepted: u64,
    total_rereg_verified: u64,
    rows: Vec<AcceptedStudentExportRow>,
    major_summaries: Vec<AcceptedMajorSummaryRow>,
}

async fn compile_accepted_export(
    user: &User,
    filter: &AcceptedFilterQuery,
    load_pdf_logo: bool,
) -> laravel::Result<CompiledAcceptedExport> {
    let (school, scoped_majors, active_year, waves, tracks, majors) = tokio::try_join!(
        SchoolSetting::current(),
        rbac::user_scoped_major_ids(user),
        AcademicYear::query().filter(AcademicYear::is_active.eq(true)).first(),
        AdmissionWave::query().order_by(AdmissionWave::id.desc()).get(),
        AdmissionTrack::query().order_by(AdmissionTrack::sort_order.asc()).get(),
        Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .get(),
    )?;

    let dt_cfg = RegionalDateTimeConfig::from_school(&school);
    let school_logo_jpeg = if load_pdf_logo {
        match school.school_logo_pdf_path.as_deref() {
            Some(path) => match storage::disk("local") {
                Ok(disk) => disk.get(path).await.ok().map(|b| b.to_vec()),
                Err(_) => None,
            },
            None => None,
        }
    } else {
        None
    };

    let academic_year_name = active_year
        .as_ref()
        .map(|y| y.name.clone())
        .unwrap_or_else(|| "Aktif".to_owned());

    let scoped_set: Option<HashSet<u64>> = scoped_majors.as_ref().map(|ids| ids.iter().copied().collect());
    let wave_map: HashMap<u64, String> = waves.iter().map(|w| (w.id, w.name.clone())).collect();
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();
    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();

    let mut label_parts: Vec<String> = Vec::new();
    if let Some(wid) = filter.wave_id
        && let Some(wn) = wave_map.get(&wid)
    {
        label_parts.push(wn.clone());
    }
    if let Some(mid) = filter.major_id
        && let Some((mc, _)) = major_map.get(&mid)
    {
        label_parts.push(format!("Jurusan {mc}"));
    }
    if let Some(tid) = filter.track_id
        && let Some(tn) = track_map.get(&tid)
    {
        label_parts.push(tn.clone());
    }
    let filter_label = if label_parts.is_empty() {
        "Semua Gelombang & Jurusan".to_owned()
    } else {
        label_parts.join(" · ")
    };

    let regs = if scoped_majors.as_ref().is_some_and(Vec::is_empty) {
        Vec::new()
    } else {
        Registration::query()
            .filter(accepted_filter_condition(filter, scoped_majors.as_deref()))
            .order_by(Registration::id.asc())
            .get()
            .await?
    };

    let reg_ids: Vec<u64> = regs.iter().map(|r| r.id).collect();
    let mut rereg_by_reg: HashMap<u64, Reregistration> = HashMap::new();
    let mut primary_choice_by_reg: HashMap<u64, u64> = HashMap::new();

    if !reg_ids.is_empty() {
        let (reregs, choices) = tokio::try_join!(
            Reregistration::query()
                .filter(Reregistration::registration_id.is_in(&reg_ids))
                .get(),
            RegistrationMajorChoice::query()
                .filter(
                    RegistrationMajorChoice::registration_id.is_in(&reg_ids)
                        & RegistrationMajorChoice::priority.eq(1_i16),
                )
                .get(),
        )?;
        for rr in reregs {
            rereg_by_reg.insert(rr.registration_id, rr);
        }
        for ch in choices {
            primary_choice_by_reg.insert(ch.registration_id, ch.major_id);
        }
    }

    let mut total_rereg_verified = 0_u64;
    let mut rows = Vec::with_capacity(regs.len());
    let mut major_counts: HashMap<u64, (u64, u64)> = HashMap::new();

    for reg in &regs {
        let rr = rereg_by_reg.get(&reg.id);
        let accepted_major_id = rr
            .and_then(|r| r.accepted_major_id)
            .or_else(|| primary_choice_by_reg.get(&reg.id).copied());
        let (m_code, m_name) = accepted_major_id
            .and_then(|mid| major_map.get(&mid).cloned())
            .unwrap_or_else(|| ("—".to_owned(), "Umum".to_owned()));
        let rr_status = rr.map(|r| r.status.as_str()).unwrap_or("pending");
        let is_verified = reg.status == "reregistered" || rr_status == "verified";
        if is_verified {
            total_rereg_verified += 1;
        }
        if let Some(mid) = accepted_major_id {
            let entry = major_counts.entry(mid).or_insert((0, 0));
            entry.0 += 1;
            if is_verified {
                entry.1 += 1;
            }
        }

        rows.push(AcceptedStudentExportRow {
            registration_number: reg
                .registration_number
                .clone()
                .unwrap_or_else(|| format!("REG-{}", reg.id)),
            full_name: reg.full_name.clone(),
            nisn: reg.nisn.clone().unwrap_or_default(),
            gender: reg.gender.clone().unwrap_or_default(),
            phone_wa: reg.phone_wa.clone().unwrap_or_default(),
            previous_school: reg.previous_school_name.clone().unwrap_or_default(),
            wave_name: wave_map.get(&reg.wave_id).cloned().unwrap_or_default(),
            track_name: track_map.get(&reg.track_id).cloned().unwrap_or_default(),
            accepted_major_code: m_code,
            accepted_major_name: m_name,
            final_score: reg.final_score.as_ref().map(ToString::to_string).unwrap_or_default(),
            reregistration_status_label: rereg_status_label(&reg.status, rr_status).to_owned(),
            confirmed_at: rr
                .and_then(|r| r.confirmed_at)
                .map(|t| datetime::format_datetime(t, &dt_cfg))
                .unwrap_or_default(),
            verified_at: rr
                .and_then(|r| r.verified_at)
                .map(|t| datetime::format_datetime(t, &dt_cfg))
                .unwrap_or_default(),
        });
    }

    let major_summaries: Vec<AcceptedMajorSummaryRow> = majors
        .iter()
        .filter(|m| {
            scoped_set
                .as_ref()
                .map(|allowed| allowed.contains(&m.id))
                .unwrap_or(true)
        })
        .map(|m| {
            let (acc, ver) = major_counts.get(&m.id).copied().unwrap_or((0, 0));
            AcceptedMajorSummaryRow {
                code: m.code.clone(),
                name: m.name.clone(),
                quota: m.total_quota,
                accepted_count: acc,
                rereg_verified_count: ver,
            }
        })
        .collect();

    Ok(CompiledAcceptedExport {
        school_name: school.school_name,
        school_logo_jpeg,
        dt_cfg,
        academic_year_name,
        filter_label,
        total_accepted: rows.len() as u64,
        total_rereg_verified,
        rows,
        major_summaries,
    })
}

pub async fn export_xlsx(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<AcceptedFilterQuery>,
    request: Request,
) -> laravel::Result<Response> {
    let data = compile_accepted_export(&user, &filter, false).await?;
    let bytes = generate_accepted_students_xlsx(&data.rows, &data.major_summaries)?;

    let _ = rbac::record_audit(
        Some(user.id),
        "accepted.export_xlsx",
        "Report",
        filter.wave_id.map(|id| id.to_string()),
        format!("Ekspor Excel Murid Diterima ({})", data.filter_label),
        None,
        Some(json!({ "total": data.total_accepted })),
        Some(request.ip().to_string()),
    )
    .await;

    Ok(bytes.with_headers([
        (
            "content-type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ),
        (
            "content-disposition",
            "attachment; filename=\"daftar-murid-diterima.xlsx\"",
        ),
        ("cache-control", "no-store"),
    ]))
}

pub async fn export_pdf(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<AcceptedFilterQuery>,
    request: Request,
) -> laravel::Result<Response> {
    let data = compile_accepted_export(&user, &filter, true).await?;
    let generated_at = datetime::format_now_long(&data.dt_cfg);
    let bytes = generate_accepted_students_pdf(
        &AcceptedPdfHeader {
            school_name: &data.school_name,
            school_logo_jpeg: data.school_logo_jpeg.as_deref(),
            academic_year: &data.academic_year_name,
            filter_label: &data.filter_label,
            total_accepted: data.total_accepted,
            total_rereg_verified: data.total_rereg_verified,
            generated_at: &generated_at,
        },
        &data.rows,
    );

    let _ = rbac::record_audit(
        Some(user.id),
        "accepted.export_pdf",
        "Report",
        filter.wave_id.map(|id| id.to_string()),
        format!("Ekspor PDF Murid Diterima ({})", data.filter_label),
        None,
        Some(json!({ "total": data.total_accepted })),
        Some(request.ip().to_string()),
    )
    .await;

    Ok(bytes.with_headers([
        ("content-type", "application/pdf"),
        ("content-disposition", "inline; filename=\"daftar-murid-diterima.pdf\""),
        ("cache-control", "no-store"),
    ]))
}

/// Reusable SQL counter for accepted students per major (used by direct acceptance quota check).
pub async fn accepted_counts_by_major(wave_id: u64) -> laravel::Result<HashMap<u64, u64>> {
    let target_wave = wave_id as i64;
    let rows = db::query!(
        "SELECT
            rr.accepted_major_id::bigint AS major_id,
            COUNT(*)::bigint AS accepted_count
        FROM registrations r
        JOIN reregistrations rr ON rr.registration_id = r.id
        WHERE r.wave_id = {target_wave}
          AND rr.accepted_major_id IS NOT NULL
          AND r.status IN ('accepted', 'reregistered')
        GROUP BY rr.accepted_major_id"
    )
    .select_as::<AcceptedMajorCountRow>()
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| (row.major_id as u64, row.accepted_count.max(0) as u64))
        .collect())
}
