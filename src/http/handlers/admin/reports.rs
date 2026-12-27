use std::collections::HashMap;

use laravel::auth::Authenticated;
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

struct CompiledReportDataset {
    school_name: String,
    school_logo_jpeg: Option<Vec<u8>>,
    dt_cfg: RegionalDateTimeConfig,
    academic_year_name: String,
    wave_label: String,
    summary: ReportSummaryProp,
    major_rows: Vec<CommitteeRecapMajorRow>,
    major_props: Vec<MajorRecapProp>,
    excel_applicants: Vec<ExcelApplicantRow>,
    excel_selections: Vec<ExcelSelectionRow>,
}

async fn compile_report_dataset(wave_id: Option<u64>) -> laravel::Result<CompiledReportDataset> {
    let school = SchoolSetting::current().await?;
    let dt_cfg = RegionalDateTimeConfig::from_school(&school);
    let school_logo_jpeg = match school.school_logo_pdf_path.as_deref() {
        Some(path) => match storage::disk("local") {
            Ok(disk) => disk.get(path).await.ok().map(|b| b.to_vec()),
            Err(_) => None,
        },
        None => None,
    };
    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;
    let academic_year_name = active_year
        .as_ref()
        .map(|y| y.name.clone())
        .unwrap_or_else(|| "Aktif".to_owned());

    let waves = AdmissionWave::query().order_by(AdmissionWave::id.desc()).get().await?;
    let wave_map: HashMap<u64, String> = waves.iter().map(|w| (w.id, w.name.clone())).collect();
    let wave_label = wave_id
        .and_then(|wid| wave_map.get(&wid).cloned())
        .unwrap_or_else(|| "Semua Gelombang".to_owned());

    let tracks = AdmissionTrack::query().get().await?;
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?;
    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();

    let mut regs = Registration::query()
        .filter(Registration::status.ne("draft"))
        .order_by(Registration::id.asc())
        .get()
        .await?;
    if let Some(wid) = wave_id {
        regs.retain(|r| r.wave_id == wid);
    }

    let reg_ids: Vec<u64> = regs.iter().map(|r| r.id).collect();
    let mut choices_by_reg: HashMap<u64, Vec<RegistrationMajorChoice>> = HashMap::new();
    let mut rereg_by_reg: HashMap<u64, Reregistration> = HashMap::new();

    if !reg_ids.is_empty() {
        for ch in RegistrationMajorChoice::query()
            .filter(RegistrationMajorChoice::registration_id.is_in(&reg_ids))
            .order_by(RegistrationMajorChoice::priority.asc())
            .get()
            .await?
        {
            choices_by_reg.entry(ch.registration_id).or_default().push(ch);
        }

        for rr in Reregistration::query()
            .filter(Reregistration::registration_id.is_in(&reg_ids))
            .get()
            .await?
        {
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
    let mut reg_lookup: HashMap<u64, (String, String)> = HashMap::new();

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
        let accepted_major_label = if let Some(rereg) = rr {
            *accepted_per_major.entry(rereg.accepted_major_id).or_insert(0) += 1;
            if reg.status == "reregistered" {
                *rereg_per_major.entry(rereg.accepted_major_id).or_insert(0) += 1;
            }
            major_map
                .get(&rereg.accepted_major_id)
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

    let mut major_rows = Vec::with_capacity(majors.len());
    let mut major_props = Vec::with_capacity(majors.len());
    let mut total_quota = 0_i64;

    for m in &majors {
        total_quota += m.total_quota.max(0) as i64;
        let app_cnt = applicants_per_major.get(&m.id).copied().unwrap_or(0);
        let ver_cnt = verified_per_major.get(&m.id).copied().unwrap_or(0);
        let acc_cnt = accepted_per_major.get(&m.id).copied().unwrap_or(0);
        let rr_cnt = rereg_per_major.get(&m.id).copied().unwrap_or(0);

        major_rows.push(CommitteeRecapMajorRow {
            code: m.code.clone(),
            name: m.name.clone(),
            quota: m.total_quota,
            total_applicants: app_cnt,
            verified: ver_cnt,
            accepted: acc_cnt,
            reregistered: rr_cnt,
        });

        major_props.push(MajorRecapProp {
            id: m.id,
            code: m.code.clone(),
            name: m.name.clone(),
            quota: m.total_quota,
            total_applicants: app_cnt,
            verified: ver_cnt,
            accepted: acc_cnt,
            reregistered: rr_cnt,
        });
    }

    // Latest selection run rows for Sheet 3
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
        let sel_results = SelectionResult::query()
            .filter(SelectionResult::selection_run_id.eq(run.id))
            .order_by(SelectionResult::track_id.asc())
            .order_by(SelectionResult::rank_position.asc())
            .get()
            .await?;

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
        major_props,
        excel_applicants,
        excel_selections,
    })
}

pub async fn index(Query(filter): Query<ReportFilterQuery>) -> laravel::Result<Page> {
    let waves = AdmissionWave::query().order_by(AdmissionWave::id.desc()).get().await?;
    let dataset = compile_report_dataset(filter.wave_id).await?;

    Ok(inertia::render(
        "Admin/Reports/Index",
        props! {
            waves => waves,
            selectedWaveId => filter.wave_id,
            academicYearName => dataset.academic_year_name,
            summary => dataset.summary,
            majors => dataset.major_props,
        },
    ))
}

pub async fn export_xlsx(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<ReportFilterQuery>,
    request: Request,
) -> laravel::Result<Response> {
    let dataset = compile_report_dataset(filter.wave_id).await?;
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
    let dataset = compile_report_dataset(filter.wave_id).await?;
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
