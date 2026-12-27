use std::collections::{HashMap, HashSet};

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use serde::Serialize;

use crate::actions::rbac;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, Registration, RegistrationMajorChoice, Reregistration,
    SchoolSetting, User,
};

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

#[laravel::auth::page(home)]
pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let scoped_majors = rbac::user_scoped_major_ids(&user).await?;
    let scoped_set: Option<HashSet<u64>> = scoped_majors.as_ref().map(|ids| ids.iter().copied().collect());

    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;

    let waves = if let Some(ref year) = active_year {
        AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(year.id))
            .order_by(AdmissionWave::registration_start_date.asc())
            .get()
            .await?
    } else {
        AdmissionWave::query()
            .order_by(AdmissionWave::id.desc())
            .limit(4)
            .get()
            .await?
    };

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?;

    let tracks = if let Some(ref year) = active_year {
        AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .get()
            .await?
    } else {
        AdmissionTrack::query()
            .filter(AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .get()
            .await?
    };

    let major_map: HashMap<u64, (String, String)> = majors
        .iter()
        .map(|m| (m.id, (m.code.clone(), m.name.clone())))
        .collect();
    let track_map: HashMap<u64, String> = tracks.iter().map(|t| (t.id, t.name.clone())).collect();

    let all_regs = Registration::query()
        .filter(Registration::status.ne("draft"))
        .order_by(Registration::submitted_at.desc())
        .order_by(Registration::id.desc())
        .get()
        .await?;

    let reg_ids: Vec<u64> = all_regs.iter().map(|r| r.id).collect();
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
    let mut applicants_per_track: HashMap<u64, u64> = HashMap::new();

    let mut total_applicants = 0_u64;
    let mut pending_verifications = 0_u64;
    let mut verified_applicants = 0_u64;
    let mut accepted_applicants = 0_u64;
    let mut reregistered_applicants = 0_u64;
    let mut recent_registrations = Vec::new();

    for reg in &all_regs {
        let choices = choices_by_reg.get(&reg.id);
        if let Some(ref allowed) = scoped_set {
            let in_scope = choices
                .map(|list| list.iter().any(|c| allowed.contains(&c.major_id)))
                .unwrap_or(false);
            if !in_scope {
                continue;
            }
        }

        total_applicants += 1;
        *applicants_per_track.entry(reg.track_id).or_insert(0) += 1;

        match reg.status.as_str() {
            "submitted" | "under_review" | "revision_required" | "pending_payment" => {
                pending_verifications += 1;
            }
            "verified" => {
                verified_applicants += 1;
            }
            "accepted" => {
                verified_applicants += 1;
                accepted_applicants += 1;
            }
            "reregistered" => {
                verified_applicants += 1;
                accepted_applicants += 1;
                reregistered_applicants += 1;
            }
            _ => {}
        }

        let primary_major_id = choices.and_then(|list| list.first()).map(|c| c.major_id);
        if let Some(mid) = primary_major_id {
            *applicants_per_major.entry(mid).or_insert(0) += 1;
            if matches!(reg.status.as_str(), "verified" | "accepted" | "reregistered") {
                *verified_per_major.entry(mid).or_insert(0) += 1;
            }
        }

        if let Some(rr) = rereg_by_reg.get(&reg.id) {
            if matches!(reg.status.as_str(), "accepted" | "reregistered") {
                *accepted_per_major.entry(rr.accepted_major_id).or_insert(0) += 1;
            }
            if reg.status == "reregistered" {
                *rereg_per_major.entry(rr.accepted_major_id).or_insert(0) += 1;
            }
        }

        if recent_registrations.len() < 8 {
            let primary_major = primary_major_id
                .and_then(|mid| major_map.get(&mid))
                .map(|(code, name)| format!("{code} — {name}"))
                .unwrap_or_else(|| "—".to_owned());

            recent_registrations.push(RecentRegistrationItem {
                id: reg.id,
                registration_number: reg
                    .registration_number
                    .clone()
                    .unwrap_or_else(|| format!("#{}", reg.id)),
                full_name: reg.full_name.clone(),
                previous_school_name: reg.previous_school_name.clone(),
                track_name: track_map.get(&reg.track_id).cloned().unwrap_or_else(|| "—".to_owned()),
                primary_major,
                status: reg.status.clone(),
                submitted_at: reg.submitted_at.map(|t| t.to_string()),
            });
        }
    }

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
        total_applicants,
        pending_verifications,
        verified_applicants,
        accepted_applicants,
        reregistered_applicants,
        total_quota,
        remaining_quota: total_quota.saturating_sub(accepted_applicants),
        total_majors: visible_majors.len() as u64,
        total_tracks: tracks.len() as u64,
    };

    Ok(inertia::render(
        "Admin/Dashboard",
        props! {
            stats => stats,
            activeYear => active_year,
            waves => waves,
            majorBreakdown => major_breakdown,
            trackBreakdown => track_breakdown,
            recentRegistrations => recent_registrations,
            schoolDetail => school,
            updatedAt => laravel::now().to_string(),
        },
    ))
}
