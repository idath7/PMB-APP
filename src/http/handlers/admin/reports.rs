use std::collections::{HashMap, HashSet};

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::storage;
use serde::Serialize;

use crate::actions::documents::{
    CommitteeRecapMajorRow, ExcelApplicantRow, ExcelSelectionRow, generate_committee_recap_pdf,
    generate_spmb_workbook_xlsx,
};
use crate::actions::rbac;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, Registration, RegistrationMajorChoice, Reregistration,
    SchoolSetting, SelectionResult, SelectionRun, User,
};
use crate::support::datetime::{self, RegionalDateTimeConfig};

#[laravel::query]
pub struct ReportFilterQuery {
    pub wave_id: Option<u64>,
}

#[derive(Serialize)]
struct MajorRecapProp {
    id: u64,
    code: String,
    name: String,
    quota: i32,
    total_applicants: u64,
    verified: u64,
    accepted: u64,
    reregistered: u64,
}

#[derive(Serialize)]
struct ReportSummaryProp {
    total_applicants: u64,
    verified: u64,
    accepted: u64,
    reregistered: u64,
    total_quota: i64,
}

#[derive(Debug, Default, db::FromRow)]
struct ReportKpiRow {
    total_applicants: i64,
    verified: i64,
    accepted: i64,
    reregistered: i64,
}

#[derive(Debug, db::FromRow)]
struct MajorAppAggRow {
    major_id: i64,
    total_applicants: i64,
    verified: i64,
}

#[derive(Debug, db::FromRow)]
struct MajorReregAggRow {
    major_id: i64,
    accepted: i64,
    reregistered: i64,
}

struct CompiledReportSummary {
    academic_year_name: String,
    summary: ReportSummaryProp,
    major_props: Vec<MajorRecapProp>,
}

struct CompiledReportDataset {
    school_name: String,
    school_logo_jpeg: Option<Vec<u8>>,
    dt_cfg: RegionalDateTimeConfig,
    academic_year_name: String,
    wave_label: String,
    summary: ReportSummaryProp,
    major_rows: Vec<CommitteeRecapMajorRow>,
    excel_applicants: Vec<ExcelApplicantRow>,
    excel_selections: Vec<ExcelSelectionRow>,
}

/// Fast SQL-aggregated report summary for the web preview page (no PDF logo disk read, no Excel rows built).
async fn compile_report_summary(user: &User, wave_id: Option<u64>) -> laravel::Result<CompiledReportSummary> {
    let (scoped_majors, active_year, majors) = tokio::try_join!(
        rbac::user_scoped_major_ids(user),
        AcademicYear::query().filter(AcademicYear::is_active.eq(true)).first(),
        Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .get(),
    )?;

    let academic_year_name = active_year
        .as_ref()
        .map(|y| y.name.clone())
        .unwrap_or_else(|| "Aktif".to_owned());

    let scoped_set: Option<HashSet<u64>> = scoped_majors.as_ref().map(|ids| ids.iter().copied().collect());
    let visible_majors: Vec<&Major> = majors
        .iter()
        .filter(|m| {
            scoped_set
                .as_ref()
                .map(|allowed| allowed.contains(&m.id))
                .unwrap_or(true)
        })
        .collect();

    let empty_major_scope = scoped_majors.as_ref().is_some_and(Vec::is_empty);
    let (kpi, major_app_rows, major_rereg_rows) = if empty_major_scope {
        (ReportKpiRow::default(), Vec::new(), Vec::new())
    } else {
        let no_wave_filter = wave_id.is_none();
        let target_wave_id = wave_id.unwrap_or(0) as i64;
        let no_major_filter = scoped_majors.is_none();
        let major_ids: Vec<i64> = scoped_majors
            .as_ref()
            .map(|ids| ids.iter().map(|&id| id as i64).collect())
            .unwrap_or_else(|| vec![-1_i64]);

        let kpi_fut = db::query!(
            "SELECT
                COUNT(*)::bigint AS total_applicants,
                COUNT(*) FILTER (WHERE r.status IN ('verified', 'accepted', 'reregistered'))::bigint AS verified,
                COUNT(*) FILTER (WHERE r.status IN ('accepted', 'reregistered'))::bigint AS accepted,
                COUNT(*) FILTER (WHERE r.status = 'reregistered')::bigint AS reregistered
            FROM registrations r
            WHERE r.status <> 'draft'
              AND ({no_wave_filter} OR r.wave_id = {target_wave_id})
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))"
        )
        .select_one_as::<ReportKpiRow>();

        let app_fut = db::query!(
            "SELECT
                c.major_id::bigint AS major_id,
                COUNT(*)::bigint AS total_applicants,
                COUNT(*) FILTER (WHERE r.status IN ('verified', 'accepted', 'reregistered'))::bigint AS verified
            FROM registrations r
            JOIN registration_major_choices c ON c.registration_id = r.id AND c.priority = 1
            WHERE r.status <> 'draft'
              AND ({no_wave_filter} OR r.wave_id = {target_wave_id})
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))
            GROUP BY c.major_id"
        )
        .select_as::<MajorAppAggRow>();

        let rereg_fut = db::query!(
            "SELECT
                rr.accepted_major_id::bigint AS major_id,
                COUNT(*) FILTER (WHERE r.status IN ('accepted', 'reregistered'))::bigint AS accepted,
                COUNT(*) FILTER (WHERE r.status = 'reregistered')::bigint AS reregistered
            FROM registrations r
            JOIN reregistrations rr ON rr.registration_id = r.id
            WHERE r.status <> 'draft'
              AND rr.accepted_major_id IS NOT NULL
              AND ({no_wave_filter} OR r.wave_id = {target_wave_id})
              AND ({no_major_filter} OR EXISTS (
                  SELECT 1 FROM registration_major_choices sc
                  WHERE sc.registration_id = r.id AND sc.major_id IN ({...major_ids})
              ))
            GROUP BY rr.accepted_major_id"
        )
        .select_as::<MajorReregAggRow>();

        let (kpi_opt, app_rows, rr_rows) = tokio::try_join!(kpi_fut, app_fut, rereg_fut)?;
        (kpi_opt.unwrap_or_default(), app_rows, rr_rows)
    };

    let mut applicants_per_major: HashMap<u64, u64> = HashMap::new();
    let mut verified_per_major: HashMap<u64, u64> = HashMap::new();
    for row in major_app_rows {
        let mid = row.major_id as u64;
        applicants_per_major.insert(mid, row.total_applicants.max(0) as u64);
        verified_per_major.insert(mid, row.verified.max(0) as u64);
    }
    let mut accepted_per_major: HashMap<u64, u64> = HashMap::new();
    let mut rereg_per_major: HashMap<u64, u64> = HashMap::new();
    for row in major_rereg_rows {
        let mid = row.major_id as u64;
        accepted_per_major.insert(mid, row.accepted.max(0) as u64);
        rereg_per_major.insert(mid, row.reregistered.max(0) as u64);
    }

    let mut total_quota = 0_i64;
    let mut major_props = Vec::with_capacity(visible_majors.len());
    for m in &visible_majors {
        total_quota += m.total_quota.max(0) as i64;
        major_props.push(MajorRecapProp {
            id: m.id,
            code: m.code.clone(),
            name: m.name.clone(),
            quota: m.total_quota,
            total_applicants: applicants_per_major.get(&m.id).copied().unwrap_or(0),
            verified: verified_per_major.get(&m.id).copied().unwrap_or(0),
            accepted: accepted_per_major.get(&m.id).copied().unwrap_or(0),
            reregistered: rereg_per_major.get(&m.id).copied().unwrap_or(0),
        });
    }

    Ok(CompiledReportSummary {
        academic_year_name,
        summary: ReportSummaryProp {
            total_applicants: kpi.total_applicants.max(0) as u64,
            verified: kpi.verified.max(0) as u64,
            accepted: kpi.accepted.max(0) as u64,
            reregistered: kpi.reregistered.max(0) as u64,
            total_quota,
        },
        major_props,
    })
}

async fn compile_report_dataset(
    user: &User,
    wave_id: Option<u64>,
    load_pdf_logo: bool,
) -> laravel::Result<CompiledReportDataset> {
    let (school, scoped_majors, active_year, waves, tracks, majors) = tokio::try_join!(
        SchoolSetting::current(),
        rbac::user_scoped_major_ids(user),
        AcademicYear::query().filter(AcademicYear::is_active.eq(true)).first(),
        AdmissionWave::query().order_by(AdmissionWave::id.desc()).get(),
        AdmissionTrack::query().get(),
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

    let wave_map: HashMap<u64, String> = waves.iter().map(|w| (w.id, w.name.clone())).collect();
    let wave_label = wave_id
        .and_then(|wid| wave_map.get(&wid).cloned())
        .unwrap_or_else(|| "Semua Gelombang".to_owned());
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();
    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();

    let scoped_set: Option<HashSet<u64>> = scoped_majors.as_ref().map(|ids| ids.iter().copied().collect());
    let visible_majors: Vec<&Major> = majors
        .iter()
        .filter(|m| {
            scoped_set
                .as_ref()
                .map(|allowed| allowed.contains(&m.id))
                .unwrap_or(true)
        })
        .collect();

    // Filter wave_id and major scope directly in SQL using indexed columns.
    let regs = if scoped_majors.as_ref().is_some_and(Vec::is_empty) {
        Vec::new()
    } else {
        let mut reg_query = Registration::query().filter(Registration::status.ne("draft"));
        if let Some(wid) = wave_id {
            reg_query = reg_query.filter(Registration::wave_id.eq(wid));
        }
        if let Some(ref allowed_majors) = scoped_majors {
            let major_i64: Vec<i64> = allowed_majors.iter().map(|&id| id as i64).collect();
            let scoped_subquery = db::table("registration_major_choices")
                .select(["registration_id"])
                .filter(col("major_id").is_in(&major_i64));
            reg_query = reg_query.filter(Registration::id.is_in(scoped_subquery));
        }
        reg_query.order_by(Registration::id.asc()).get().await?
    };

    let reg_ids: Vec<u64> = regs.iter().map(|r| r.id).collect();
    let mut choices_by_reg: HashMap<u64, Vec<RegistrationMajorChoice>> = HashMap::new();
    let mut rereg_by_reg: HashMap<u64, Reregistration> = HashMap::new();

    if !reg_ids.is_empty() {
        let (all_choices, all_reregs) = tokio::try_join!(
            RegistrationMajorChoice::query()
                .filter(RegistrationMajorChoice::registration_id.is_in(&reg_ids))
                .order_by(RegistrationMajorChoice::priority.asc())
                .get(),
            Reregistration::query()
                .filter(Reregistration::registration_id.is_in(&reg_ids))
                .get(),
        )?;

        for ch in all_choices {
            choices_by_reg.entry(ch.registration_id).or_default().push(ch);
        }
        for rr in all_reregs {
            rereg_by_reg.insert(rr.registration_id, rr);
        }
    }

    let mut applicants_per_major: HashMap<u64, u64> = HashMap::new();
    let mut verified_per_major: HashMap<u64, u64> = HashMap::new();
    let mut accepted_per_major: HashMap<u64, u64> = HashMap::new();
    let mut rereg_per_major: HashMap<u64, u64> = HashMap::new();

    let mut total_verified = 0_u64;
    let mut total_accepted = 0_u64;
    let mut total_reregistered = 0_u64;

    let mut excel_applicants = Vec::with_capacity(regs.len());
    let mut reg_lookup: HashMap<u64, (String, String)> = HashMap::with_capacity(regs.len());

    for reg in &regs {
        let reg_num = reg
            .registration_number
            .clone()
            .unwrap_or_else(|| format!("REG-{}", reg.id));
        reg_lookup.insert(reg.id, (reg_num.clone(), reg.full_name.clone()));

        let choices = choices_by_reg.get(&reg.id);
        let first_major_id = choices.and_then(|c| c.first()).map(|c| c.major_id);
        let second_major_id = choices.and_then(|c| c.get(1)).map(|c| c.major_id);

        if let Some(mid) = first_major_id {
            *applicants_per_major.entry(mid).or_insert(0) += 1;
            if matches!(reg.status.as_str(), "verified" | "accepted" | "reregistered") {
                *verified_per_major.entry(mid).or_insert(0) += 1;
            }
        }

        if matches!(reg.status.as_str(), "verified" | "accepted" | "reregistered") {
            total_verified += 1;
        }
        if matches!(reg.status.as_str(), "accepted" | "reregistered") {
            total_accepted += 1;
        }
        if reg.status == "reregistered" {
            total_reregistered += 1;
        }

        let rr = rereg_by_reg.get(&reg.id);
        let accepted_major_label = if let Some(mid) = rr.and_then(|r| r.accepted_major_id) {
            *accepted_per_major.entry(mid).or_insert(0) += 1;
            if reg.status == "reregistered" {
                *rereg_per_major.entry(mid).or_insert(0) += 1;
            }
            major_map
                .get(&mid)
                .map(|(c, n)| format!("{c} - {n}"))
                .unwrap_or_default()
        } else {
            String::new()
        };

        let fmt_major = |mid: Option<u64>| -> String {
            mid.and_then(|id| major_map.get(&id))
                .map(|(c, n)| format!("{c} - {n}"))
                .unwrap_or_default()
        };

        excel_applicants.push(ExcelApplicantRow {
            registration_number: reg_num,
            full_name: reg.full_name.clone(),
            nisn: reg.nisn.clone().unwrap_or_default(),
            gender: reg.gender.clone().unwrap_or_default(),
            phone_wa: reg.phone_wa.clone().unwrap_or_default(),
            previous_school: reg.previous_school_name.clone().unwrap_or_default(),
            wave_name: wave_map.get(&reg.wave_id).cloned().unwrap_or_default(),
            track_name: track_map.get(&reg.track_id).cloned().unwrap_or_default(),
            choice_1: fmt_major(first_major_id),
            choice_2: fmt_major(second_major_id),
            status: reg.status.clone(),
            final_score: reg.final_score.as_ref().map(ToString::to_string).unwrap_or_default(),
            accepted_major: accepted_major_label,
            submitted_at: reg
                .submitted_at
                .map(|t| datetime::format_datetime(t, &dt_cfg))
                .unwrap_or_default(),
        });
    }

    let mut major_rows = Vec::with_capacity(visible_majors.len());
    let mut total_quota = 0_i64;
    for m in &visible_majors {
        total_quota += m.total_quota.max(0) as i64;
        major_rows.push(CommitteeRecapMajorRow {
            code: m.code.clone(),
            name: m.name.clone(),
            quota: m.total_quota,
            total_applicants: applicants_per_major.get(&m.id).copied().unwrap_or(0),
            verified: verified_per_major.get(&m.id).copied().unwrap_or(0),
            accepted: accepted_per_major.get(&m.id).copied().unwrap_or(0),
            reregistered: rereg_per_major.get(&m.id).copied().unwrap_or(0),
        });
    }

    let latest_run = if let Some(wid) = wave_id {
        SelectionRun::query()
            .filter(SelectionRun::wave_id.eq(wid))
            .order_by(SelectionRun::id.desc())
            .first()
            .await?
    } else {
        SelectionRun::query().order_by(SelectionRun::id.desc()).first().await?
    };

    let mut excel_selections = Vec::new();
    if let Some(run) = latest_run {
        let sel_results = if scoped_majors.is_some() {
            if reg_ids.is_empty() {
                Vec::new()
            } else {
                SelectionResult::query()
                    .filter(
                        SelectionResult::selection_run_id.eq(run.id) & SelectionResult::registration_id.is_in(&reg_ids),
                    )
                    .order_by(SelectionResult::track_id.asc())
                    .order_by(SelectionResult::rank_position.asc())
                    .get()
                    .await?
            }
        } else {
            SelectionResult::query()
                .filter(SelectionResult::selection_run_id.eq(run.id))
                .order_by(SelectionResult::track_id.asc())
                .order_by(SelectionResult::rank_position.asc())
                .get()
                .await?
        };

        for sr in sel_results {
            let (reg_num, full_name) = reg_lookup
                .get(&sr.registration_id)
                .cloned()
                .unwrap_or_else(|| (format!("REG-{}", sr.registration_id), "—".to_owned()));
            let assigned_major = sr
                .assigned_major_id
                .and_then(|mid| major_map.get(&mid))
                .map(|(c, n)| format!("{c} - {n}"))
                .unwrap_or_default();

            excel_selections.push(ExcelSelectionRow {
                rank: sr.rank_position,
                registration_number: reg_num,
                full_name,
                track_name: track_map.get(&sr.track_id).cloned().unwrap_or_default(),
                final_score: sr.final_score.to_string(),
                assigned_major,
                choice_priority: sr
                    .assigned_choice_priority
                    .map(|p| format!("Pilihan #{p}"))
                    .unwrap_or_default(),
                decision: sr.decision,
            });
        }
    }

    Ok(CompiledReportDataset {
        school_name: school.school_name,
        school_logo_jpeg,
        dt_cfg,
        academic_year_name,
        wave_label,
        summary: ReportSummaryProp {
            total_applicants: regs.len() as u64,
            verified: total_verified,
            accepted: total_accepted,
            reregistered: total_reregistered,
            total_quota,
        },
        major_rows,
        excel_applicants,
        excel_selections,
    })
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<ReportFilterQuery>,
) -> laravel::Result<Page> {
    let (waves, summary_data) = tokio::try_join!(
        AdmissionWave::query().order_by(AdmissionWave::id.desc()).get(),
        compile_report_summary(&user, filter.wave_id),
    )?;

    Ok(inertia::render(
        "Admin/Reports/Index",
        props! {
            waves => waves,
            selectedWaveId => filter.wave_id,
            academicYearName => summary_data.academic_year_name,
            summary => summary_data.summary,
            majors => summary_data.major_props,
        },
    ))
}

pub async fn export_xlsx(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<ReportFilterQuery>,
    request: Request,
) -> laravel::Result<Response> {
    let dataset = compile_report_dataset(&user, filter.wave_id, false).await?;
    let bytes = generate_spmb_workbook_xlsx(
        &dataset.excel_applicants,
        &dataset.major_rows,
        &dataset.excel_selections,
    )?;

    let _ = rbac::record_audit(
        Some(user.id),
        "reports.export_xlsx",
        "Report",
        filter.wave_id.map(|id| id.to_string()),
        format!("Ekspor Excel SPMB ({})", dataset.wave_label),
        None,
        None,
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
            "attachment; filename=\"laporan-spmb-lengkap.xlsx\"",
        ),
        ("cache-control", "no-store"),
    ]))
}

pub async fn export_recap_pdf(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<ReportFilterQuery>,
    request: Request,
) -> laravel::Result<Response> {
    let dataset = compile_report_dataset(&user, filter.wave_id, true).await?;
    let generated_at = datetime::format_now_long(&dataset.dt_cfg);
    let bytes = generate_committee_recap_pdf(
        &dataset.school_name,
        dataset.school_logo_jpeg.as_deref(),
        &dataset.academic_year_name,
        &dataset.wave_label,
        dataset.summary.total_applicants,
        dataset.summary.verified,
        dataset.summary.accepted,
        dataset.summary.reregistered,
        &dataset.major_rows,
        &generated_at,
    );

    let _ = rbac::record_audit(
        Some(user.id),
        "reports.export_pdf",
        "Report",
        filter.wave_id.map(|id| id.to_string()),
        format!("Ekspor Rekap Panitia PDF ({})", dataset.wave_label),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    Ok(bytes.with_headers([
        ("content-type", "application/pdf"),
        ("content-disposition", "inline; filename=\"rekap-panitia-spmb.pdf\""),
        ("cache-control", "no-store"),
    ]))
}
