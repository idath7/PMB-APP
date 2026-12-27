use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::{in_app_notifications, rbac, selection as sel_actions};
use crate::jobs;
use crate::models::{
    AdmissionTrack, AdmissionWave, Major, Registration, Reregistration, SchoolSetting, SelectionResult, SelectionRun,
    TrackMajorQuota, User,
};

#[laravel::query]
pub struct SelectionQuery {
    pub wave_id: Option<u64>,
    pub run_id: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RunSelectionInput {
    pub wave_id: u64,
    #[serde(default)]
    pub reserve_slots_per_track: i32,
}

#[laravel::input]
#[validate(authenticated)]
pub struct VerifyReregistrationInput {
    #[validate(required, max_length(24))]
    pub action: String,
    #[validate(max_length(500))]
    pub admin_note: Option<String>,
}

#[derive(Serialize)]
struct ResultRow {
    id: u64,
    registration_id: u64,
    registration_number: Option<String>,
    full_name: String,
    nisn: Option<String>,
    track_name: String,
    rank_position: i32,
    final_score: Decimal,
    assigned_major_code: Option<String>,
    assigned_major_name: Option<String>,
    assigned_choice_priority: Option<i16>,
    decision: String,
    notes: Option<String>,
}

#[derive(Serialize)]
struct ReregistrationRow {
    id: u64,
    registration_id: u64,
    registration_number: Option<String>,
    full_name: String,
    nisn: Option<String>,
    phone_wa: Option<String>,
    wave_name: String,
    track_name: String,
    accepted_major_id: Option<u64>,
    accepted_major_code: String,
    accepted_major_name: String,
    status: String,
    applicant_note: Option<String>,
    confirmed_at: Option<String>,
    verified_at: Option<String>,
    admin_note: Option<String>,
}

pub async fn index(Query(query): Query<SelectionQuery>) -> laravel::Result<Page> {
    let waves = AdmissionWave::query().order_by(AdmissionWave::id.desc()).get().await?;

    let selected_wave_id = query
        .wave_id
        .or_else(|| waves.iter().find(|w| w.status == "open").map(|w| w.id))
        .or_else(|| waves.first().map(|w| w.id));

    let runs = if let Some(wid) = selected_wave_id {
        SelectionRun::query()
            .filter(SelectionRun::wave_id.eq(wid))
            .order_by(SelectionRun::id.desc())
            .limit(15)
            .get()
            .await?
    } else {
        Vec::new()
    };

    let selected_run = query
        .run_id
        .and_then(|rid| runs.iter().find(|r| r.id == rid).cloned())
        .or_else(|| runs.first().cloned());

    let (verified_count, total_wave_quota) = if let Some(wid) = selected_wave_id {
        let verified = Registration::query()
            .filter(
                Registration::wave_id.eq(wid)
                    & (Registration::status.eq("verified")
                        | Registration::status.eq("accepted")
                        | Registration::status.eq("reregistered")),
            )
            .count()
            .await?;

        let quotas = TrackMajorQuota::query()
            .filter(TrackMajorQuota::wave_id.eq(wid))
            .get()
            .await?;
        let quota_sum: i64 = quotas.iter().map(|q| q.quota.max(0) as i64).sum();
        (verified, quota_sum)
    } else {
        (0, 0)
    };

    let mut result_rows = Vec::new();
    if let Some(ref run) = selected_run {
        let results = SelectionResult::query()
            .filter(SelectionResult::selection_run_id.eq(run.id))
            .order_by(SelectionResult::track_id.asc())
            .order_by(SelectionResult::rank_position.asc())
            .get()
            .await?;

        let reg_ids: Vec<u64> = results.iter().map(|r| r.registration_id).collect();
        let regs: HashMap<u64, Registration> = if reg_ids.is_empty() {
            HashMap::new()
        } else {
            Registration::query()
                .filter(Registration::id.is_in(&reg_ids))
                .get()
                .await?
                .into_iter()
                .map(|r| (r.id, r))
                .collect()
        };

        let tracks: HashMap<u64, String> = AdmissionTrack::query()
            .get()
            .await?
            .into_iter()
            .map(|t| (t.id, t.name))
            .collect();

        let majors: HashMap<u64, (String, String)> = Major::query()
            .get()
            .await?
            .into_iter()
            .map(|m| (m.id, (m.code, m.name)))
            .collect();

        for res in results {
            let reg = regs.get(&res.registration_id);
            let major_info = res.assigned_major_id.and_then(|mid| majors.get(&mid));
            result_rows.push(ResultRow {
                id: res.id,
                registration_id: res.registration_id,
                registration_number: reg.and_then(|r| r.registration_number.clone()),
                full_name: reg.map(|r| r.full_name.clone()).unwrap_or_else(|| "—".to_owned()),
                nisn: reg.and_then(|r| r.nisn.clone()),
                track_name: tracks.get(&res.track_id).cloned().unwrap_or_else(|| "—".to_owned()),
                rank_position: res.rank_position,
                final_score: res.final_score,
                assigned_major_code: major_info.map(|(c, _)| c.clone()),
                assigned_major_name: major_info.map(|(_, n)| n.clone()),
                assigned_choice_priority: res.assigned_choice_priority,
                decision: res.decision,
                notes: res.notes,
            });
        }
    }

    Ok(inertia::render(
        "Admin/Selection/Index",
        props! {
            waves => waves,
            selectedWaveId => selected_wave_id,
            verifiedCount => verified_count,
            totalWaveQuota => total_wave_quota,
            runs => runs,
            selectedRun => selected_run,
            results => result_rows,
        },
    ))
}

pub async fn simulate(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<RunSelectionInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let run = sel_actions::run_wave_selection(
        form.wave_id,
        "simulation",
        form.reserve_slots_per_track.clamp(0, 50),
        user.id,
    )
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "selection.simulate",
        "SelectionRun",
        Some(run.id.to_string()),
        format!("Simulasi perangkingan gelombang #{} dijalankan", form.wave_id),
        None,
        run.summary_json.clone(),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        "Simulasi perangkingan selesai! Tinjau hasil di bawah sebelum finalisasi resmi.",
    )?;

    Ok(Redirect::to(format!(
        "/admin/selection?wave_id={}&run_id={}",
        form.wave_id, run.id
    )))
}

pub async fn finalize(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<RunSelectionInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let run = sel_actions::run_wave_selection(
        form.wave_id,
        "final",
        form.reserve_slots_per_track.clamp(0, 50),
        user.id,
    )
    .await?;

    let _ = rbac::record_audit(
        Some(user.id),
        "selection.finalize",
        "SelectionRun",
        Some(run.id.to_string()),
        format!(
            "Finalisasi & publikasi kelulusan gelombang #{} ditetapkan",
            form.wave_id
        ),
        None,
        run.summary_json.clone(),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        "Hasil seleksi berhasil difinalisasi & dipublikasikan! Calon murid yang diterima kini dapat melakukan Daftar Ulang.",
    )?;

    Ok(Redirect::to(format!(
        "/admin/selection?wave_id={}&run_id={}",
        form.wave_id, run.id
    )))
}

pub async fn reregistrations_index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let scoped_majors = rbac::user_scoped_major_ids(&user).await?;

    let reregs = if let Some(ref allowed) = scoped_majors {
        if allowed.is_empty() {
            Vec::new()
        } else {
            Reregistration::query()
                .filter(Reregistration::accepted_major_id.is_in(allowed))
                .order_by(Reregistration::id.desc())
                .get()
                .await?
        }
    } else {
        Reregistration::query()
            .order_by(Reregistration::id.desc())
            .get()
            .await?
    };

    let reg_ids: Vec<u64> = reregs.iter().map(|r| r.registration_id).collect();
    let regs_fut = async {
        if reg_ids.is_empty() {
            Ok(Vec::new())
        } else {
            Registration::query()
                .filter(Registration::id.is_in(&reg_ids))
                .get()
                .await
        }
    };

    let (reg_list, wave_list, track_list, major_list) = tokio::try_join!(
        regs_fut,
        AdmissionWave::query().get(),
        AdmissionTrack::query().get(),
        Major::query().get(),
    )?;

    let regs: HashMap<u64, Registration> = reg_list.into_iter().map(|r| (r.id, r)).collect();
    let waves: HashMap<u64, String> = wave_list.into_iter().map(|w| (w.id, w.name)).collect();
    let tracks: HashMap<u64, String> = track_list.into_iter().map(|t| (t.id, t.name)).collect();
    let majors: HashMap<u64, (String, String)> = major_list.into_iter().map(|m| (m.id, (m.code, m.name))).collect();

    let rows: Vec<ReregistrationRow> = reregs
        .into_iter()
        .map(|rr| {
            let reg = regs.get(&rr.registration_id);
            let (m_code, m_name) = rr
                .accepted_major_id
                .and_then(|mid| majors.get(&mid).cloned())
                .unwrap_or_else(|| ("—".to_owned(), "Umum".to_owned()));
            ReregistrationRow {
                id: rr.id,
                registration_id: rr.registration_id,
                registration_number: reg.and_then(|r| r.registration_number.clone()),
                full_name: reg.map(|r| r.full_name.clone()).unwrap_or_else(|| "—".to_owned()),
                nisn: reg.and_then(|r| r.nisn.clone()),
                phone_wa: reg.and_then(|r| r.phone_wa.clone()),
                wave_name: reg
                    .and_then(|r| waves.get(&r.wave_id).cloned())
                    .unwrap_or_else(|| "—".to_owned()),
                track_name: reg
                    .and_then(|r| tracks.get(&r.track_id).cloned())
                    .unwrap_or_else(|| "—".to_owned()),
                accepted_major_id: rr.accepted_major_id,
                accepted_major_code: m_code,
                accepted_major_name: m_name,
                status: rr.status,
                applicant_note: rr.applicant_note,
                confirmed_at: rr.confirmed_at.map(|t| t.to_string()),
                verified_at: rr.verified_at.map(|t| t.to_string()),
                admin_note: rr.admin_note,
            }
        })
        .collect();

    Ok(inertia::render(
        "Admin/Reregistrations/Index",
        props! {
            reregistrations => rows,
            scopedMajorIds => scoped_majors,
        },
    ))
}

pub async fn verify_reregistration(
    Authenticated(user): Authenticated<User>,
    mut reregistration: Reregistration,
    input: ValidRequest<VerifyReregistrationInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if let Some(scoped) = rbac::user_scoped_major_ids(&user).await? {
        let allowed = reregistration
            .accepted_major_id
            .is_some_and(|mid| scoped.contains(&mid));
        if !allowed {
            laravel::abort!(404);
        }
    }

    let mut registration = Registration::find_or_fail(reregistration.registration_id).await?;

    match form.action.as_str() {
        "verify" => {
            update!(reregistration {
                status: "verified".to_owned(),
                verified_by: Some(user.id),
                verified_at: Some(laravel::now()),
                admin_note: form.admin_note.clone(),
            })
            .await?;

            update!(registration {
                status: "reregistered".to_owned(),
            })
            .await?;

            let _ = rbac::record_audit(
                Some(user.id),
                "reregistration.verify",
                "Reregistration",
                Some(reregistration.id.to_string()),
                format!("Daftar ulang {} diverifikasi selesai", registration.full_name),
                None,
                Some(json!({ "status": "verified", "admin_note": form.admin_note })),
                Some(request.ip().to_string()),
            )
            .await;

            if let Some(ref phone) = registration.phone_wa {
                let school = SchoolSetting::current().await?;
                let reg_num = registration.registration_number.as_deref().unwrap_or("—");
                let _ = jobs::queue_template_if_enabled(
                    "reregistration_verified",
                    phone,
                    &registration.full_name,
                    Some(registration.id),
                    &[
                        ("name", &registration.full_name),
                        ("school_name", &school.school_name),
                        ("registration_number", reg_num),
                    ],
                    "Selamat {{name}}, proses Daftar Ulang Anda ({{registration_number}}) di {{school_name}} telah DISAHKAN.",
                )
                .await;
            }

            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "reregistration_verified",
                severity: "success",
                title: "Daftar Ulang Disahkan".to_owned(),
                body: format!(
                    "Selamat! Proses daftar ulang Anda ({}) telah disahkan oleh panitia.",
                    registration.registration_number.as_deref().unwrap_or("SPMB")
                ),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Reregistration"),
                entity_id: Some(reregistration.id),
            })
            .await;

            inertia::flash("toast", "Daftar ulang calon murid telah diverifikasi selesai.")?;
        }
        "withdraw" => {
            update!(reregistration {
                status: "withdrawn".to_owned(),
                verified_by: Some(user.id),
                verified_at: Some(laravel::now()),
                admin_note: form.admin_note.clone(),
            })
            .await?;

            update!(registration {
                status: "rejected".to_owned(),
            })
            .await?;

            let _ = rbac::record_audit(
                Some(user.id),
                "reregistration.withdraw",
                "Reregistration",
                Some(reregistration.id.to_string()),
                format!("Daftar ulang {} dicatat mengundurkan diri", registration.full_name),
                None,
                Some(json!({ "status": "withdrawn", "admin_note": form.admin_note })),
                Some(request.ip().to_string()),
            )
            .await;

            let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
                user_id: registration.user_id,
                category: "reregistration_withdrawn",
                severity: "warning",
                title: "Status Daftar Ulang Diperbarui".to_owned(),
                body: format!(
                    "Status daftar ulang Anda ({}) tercatat mengundurkan diri.",
                    registration.registration_number.as_deref().unwrap_or("SPMB")
                ),
                action_url: Some("/portal".to_owned()),
                entity_type: Some("Reregistration"),
                entity_id: Some(reregistration.id),
            })
            .await;

            inertia::flash("toast", "Status daftar ulang diperbarui menjadi Mengundurkan Diri.")?;
        }
        _ => invalid!(action => "Aksi daftar ulang tidak valid."),
    }

    Ok(redirect!(reregistrations_index))
}
