use std::cmp::Ordering;
use std::collections::HashMap;

use laravel::model::{create, update};
use laravel::numeric::Decimal;
use serde_json::json;

use crate::actions::in_app_notifications::{self, ApplicantNotificationDraft};
use crate::models::{
    AdmissionTrack, AdmissionWave, Registration, RegistrationMajorChoice, RegistrationScore, Reregistration,
    SelectionResult, SelectionRun, TrackMajorQuota, TrackScoringComponent,
};

fn decimal_to_f64(value: &Decimal) -> f64 {
    value.to_string().parse::<f64>().unwrap_or(0.0)
}

fn f64_to_decimal_4(value: f64) -> Decimal {
    format!("{value:.4}").parse().unwrap_or_default()
}

pub fn compute_weighted_value(raw_value: &Decimal, weight_percent: &Decimal) -> Decimal {
    let weighted = decimal_to_f64(raw_value) * (decimal_to_f64(weight_percent) / 100.0);
    f64_to_decimal_4(weighted)
}

pub async fn recompute_registration_score(registration_id: u64) -> laravel::Result<Decimal> {
    let mut registration = Registration::find_or_fail(registration_id).await?;
    let active_components = TrackScoringComponent::query()
        .filter(TrackScoringComponent::track_id.eq(registration.track_id) & TrackScoringComponent::is_active.eq(true))
        .get()
        .await?;

    let weight_by_comp: HashMap<u64, Decimal> = active_components
        .iter()
        .map(|c| (c.id, c.weight_percent.clone()))
        .collect();

    let scores = RegistrationScore::query()
        .filter(RegistrationScore::registration_id.eq(registration.id))
        .get()
        .await?;

    let mut total = 0.0_f64;
    for mut score in scores {
        if let Some(weight) = weight_by_comp.get(&score.scoring_component_id) {
            let weighted = compute_weighted_value(&score.raw_value, weight);
            total += decimal_to_f64(&weighted);
            if score.weighted_value != weighted {
                update!(score {
                    weighted_value: weighted,
                })
                .await?;
            }
        }
    }

    let final_score = f64_to_decimal_4(total);
    update!(registration {
        final_score: Some(final_score.clone()),
    })
    .await?;

    Ok(final_score)
}

struct RankedCandidate {
    registration: Registration,
    final_score_f64: f64,
    final_score_dec: Decimal,
    tie_breakers: Vec<f64>,
    choices: Vec<RegistrationMajorChoice>,
}

pub async fn run_wave_selection(
    wave_id: u64,
    run_type: &str,
    reserve_slots_per_track: i32,
    triggered_by: u64,
) -> laravel::Result<SelectionRun> {
    let mut wave = AdmissionWave::find_or_fail(wave_id).await?;
    let is_final = run_type == "final";

    let tracks = AdmissionTrack::query()
        .filter(AdmissionTrack::academic_year_id.eq(wave.academic_year_id) & AdmissionTrack::is_active.eq(true))
        .order_by(AdmissionTrack::sort_order.asc())
        .order_by(AdmissionTrack::id.asc())
        .get()
        .await?;

    let eligible_regs = Registration::query()
        .filter(
            Registration::wave_id.eq(wave.id)
                & (Registration::status.eq("verified")
                    | Registration::status.eq("accepted")
                    | Registration::status.eq("reregistered")),
        )
        .order_by(Registration::id.asc())
        .get()
        .await?;

    let reg_ids: Vec<u64> = eligible_regs.iter().map(|r| r.id).collect();

    let mut choices_by_reg: HashMap<u64, Vec<RegistrationMajorChoice>> = HashMap::new();
    let mut scores_by_reg: HashMap<u64, HashMap<u64, Decimal>> = HashMap::new();

    if !reg_ids.is_empty() {
        for choice in RegistrationMajorChoice::query()
            .filter(RegistrationMajorChoice::registration_id.is_in(&reg_ids))
            .order_by(RegistrationMajorChoice::priority.asc())
            .get()
            .await?
        {
            choices_by_reg.entry(choice.registration_id).or_default().push(choice);
        }

        for score in RegistrationScore::query()
            .filter(RegistrationScore::registration_id.is_in(&reg_ids))
            .get()
            .await?
        {
            scores_by_reg
                .entry(score.registration_id)
                .or_default()
                .insert(score.scoring_component_id, score.raw_value);
        }
    }

    let mut remaining_quota: HashMap<(u64, u64), i32> = TrackMajorQuota::query()
        .filter(TrackMajorQuota::wave_id.eq(wave.id))
        .get()
        .await?
        .into_iter()
        .map(|q| ((q.track_id, q.major_id), q.quota.max(0)))
        .collect();

    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let mut comps_by_track: HashMap<u64, Vec<TrackScoringComponent>> = HashMap::new();
    if !track_ids.is_empty() {
        for comp in TrackScoringComponent::query()
            .filter(TrackScoringComponent::track_id.is_in(&track_ids) & TrackScoringComponent::is_active.eq(true))
            .order_by(TrackScoringComponent::tie_breaker_priority.asc())
            .order_by(TrackScoringComponent::id.asc())
            .get()
            .await?
        {
            comps_by_track.entry(comp.track_id).or_default().push(comp);
        }
    }

    let now = laravel::now();
    let mut run = create!(SelectionRun {
        wave_id: wave.id,
        run_type: if is_final {
            "final".to_owned()
        } else {
            "simulation".to_owned()
        },
        status: if is_final {
            "published".to_owned()
        } else {
            "completed".to_owned()
        },
        triggered_by: Some(triggered_by),
        published_at: if is_final { Some(now.clone()) } else { None },
    })
    .await?;

    let mut total_evaluated = 0_u64;
    let mut total_accepted = 0_u64;
    let mut total_reserve = 0_u64;
    let mut total_not_accepted = 0_u64;
    let mut applicant_notifications: Vec<ApplicantNotificationDraft> = Vec::new();

    let mut regs_by_track: HashMap<u64, Vec<Registration>> = HashMap::new();
    for reg in eligible_regs {
        regs_by_track.entry(reg.track_id).or_default().push(reg);
    }

    for track in &tracks {
        let track_regs = regs_by_track.remove(&track.id).unwrap_or_default();
        if track_regs.is_empty() {
            continue;
        }

        let track_comps = comps_by_track.get(&track.id);

        let mut candidates: Vec<RankedCandidate> = track_regs
            .into_iter()
            .map(|reg| {
                let comp_scores = scores_by_reg.get(&reg.id);
                let final_score_dec = if let Some(existing) = reg.final_score.clone() {
                    existing
                } else if let Some(comps) = track_comps {
                    let sum: f64 = comps
                        .iter()
                        .map(|c| {
                            let raw = comp_scores
                                .and_then(|m| m.get(&c.id))
                                .map(decimal_to_f64)
                                .unwrap_or(0.0);
                            raw * (decimal_to_f64(&c.weight_percent) / 100.0)
                        })
                        .sum();
                    f64_to_decimal_4(sum)
                } else {
                    Decimal::default()
                };

                let tie_breakers: Vec<f64> = track_comps
                    .map(|comps| {
                        comps
                            .iter()
                            .map(|c| {
                                comp_scores
                                    .and_then(|m| m.get(&c.id))
                                    .map(decimal_to_f64)
                                    .unwrap_or(0.0)
                            })
                            .collect()
                    })
                    .unwrap_or_default();

                let choices = choices_by_reg.remove(&reg.id).unwrap_or_default();
                let final_score_f64 = decimal_to_f64(&final_score_dec);

                RankedCandidate {
                    registration: reg,
                    final_score_f64,
                    final_score_dec,
                    tie_breakers,
                    choices,
                }
            })
            .collect();

        // Deterministic sort: final_score DESC -> tie_breakers DESC -> submitted_at ASC -> id ASC
        candidates.sort_by(|a, b| {
            b.final_score_f64
                .total_cmp(&a.final_score_f64)
                .then_with(|| {
                    for (ta, tb) in a.tie_breakers.iter().zip(b.tie_breakers.iter()) {
                        let cmp = tb.total_cmp(ta);
                        if cmp != Ordering::Equal {
                            return cmp;
                        }
                    }
                    Ordering::Equal
                })
                .then_with(|| {
                    let sa = a.registration.submitted_at.map(|t| t.as_second()).unwrap_or(i64::MAX);
                    let sb = b.registration.submitted_at.map(|t| t.as_second()).unwrap_or(i64::MAX);
                    sa.cmp(&sb)
                })
                .then_with(|| a.registration.id.cmp(&b.registration.id))
        });

        let mut assigned: Vec<Option<(u64, i16)>> = vec![None; candidates.len()];

        // Pass 1: First-choice priority allocation
        for (idx, cand) in candidates.iter().enumerate() {
            if let Some(first) = cand.choices.first() {
                let key = (track.id, first.major_id);
                if let Some(rem) = remaining_quota.get_mut(&key) {
                    if *rem > 0 {
                        *rem -= 1;
                        assigned[idx] = Some((first.major_id, first.priority));
                    }
                }
            }
        }

        // Pass 2: Spillover to Choice #2+ when allowed on track
        if track.allow_second_choice_spillover {
            for (idx, cand) in candidates.iter().enumerate() {
                if assigned[idx].is_some() {
                    continue;
                }
                for choice in cand.choices.iter().skip(1) {
                    let key = (track.id, choice.major_id);
                    if let Some(rem) = remaining_quota.get_mut(&key) {
                        if *rem > 0 {
                            *rem -= 1;
                            assigned[idx] = Some((choice.major_id, choice.priority));
                            break;
                        }
                    }
                }
            }
        }

        // Persist SelectionResult rows & update registrations when finalizing
        let mut reserves_used = 0_i32;
        for (idx, cand) in candidates.into_iter().enumerate() {
            total_evaluated += 1;
            let rank_position = (idx + 1) as i32;

            let (decision, assigned_major_id, assigned_choice_priority, notes) =
                if let Some((major_id, priority)) = assigned[idx] {
                    total_accepted += 1;
                    (
                        "accepted".to_owned(),
                        Some(major_id),
                        Some(priority),
                        Some(format!("Diterima pada Pilihan #{priority}")),
                    )
                } else if reserves_used < reserve_slots_per_track.max(0) {
                    reserves_used += 1;
                    total_reserve += 1;
                    (
                        "reserve".to_owned(),
                        None,
                        None,
                        Some(format!("Cadangan #{reserves_used} jalur {}", track.name)),
                    )
                } else {
                    total_not_accepted += 1;
                    (
                        "not_accepted".to_owned(),
                        None,
                        None,
                        Some("Kuota jurusan pilihan pada jalur ini telah terpenuhi".to_owned()),
                    )
                };

            create!(SelectionResult {
                selection_run_id: run.id,
                registration_id: cand.registration.id,
                track_id: track.id,
                assigned_major_id,
                assigned_choice_priority,
                rank_position,
                final_score: cand.final_score_dec.clone(),
                decision: decision.clone(),
                notes,
            })
            .await?;

            if is_final {
                let mut reg = cand.registration;
                let reg_num = reg.registration_number.clone().unwrap_or_else(|| "SPMB".to_owned());
                if decision == "accepted" {
                    applicant_notifications.push(ApplicantNotificationDraft {
                        user_id: reg.user_id,
                        category: "selection_announced".to_owned(),
                        severity: "success",
                        title: "Selamat! Anda Dinyatakan Diterima".to_owned(),
                        body: format!(
                            "Hasil seleksi {reg_num} telah diumumkan. Silakan lakukan konfirmasi daftar ulang melalui Portal Calon Murid."
                        ),
                        action_url: Some("/portal".to_owned()),
                        entity_type: Some("SelectionRun".to_owned()),
                        entity_id: Some(run.id),
                    });
                    if let Some(major_id) = assigned_major_id {
                        if reg.status != "reregistered" {
                            update!(reg {
                                status: "accepted".to_owned(),
                                final_score: Some(cand.final_score_dec.clone()),
                            })
                            .await?;
                        }

                        if let Some(mut existing_rereg) = Reregistration::query()
                            .filter(Reregistration::registration_id.eq(reg.id))
                            .first()
                            .await?
                        {
                            update!(existing_rereg {
                                accepted_major_id: major_id,
                            })
                            .await?;
                        } else {
                            create!(Reregistration {
                                registration_id: reg.id,
                                accepted_major_id: major_id,
                                status: "pending".to_owned(),
                            })
                            .await?;
                        }
                    }
                } else if decision == "reserve" {
                    applicant_notifications.push(ApplicantNotificationDraft {
                        user_id: reg.user_id,
                        category: "selection_announced".to_owned(),
                        severity: "warning",
                        title: "Hasil Seleksi: Daftar Cadangan".to_owned(),
                        body: format!(
                            "Hasil seleksi {reg_num} menempatkan Anda sebagai peserta cadangan. Pantau pengumuman lanjutan di Portal Calon Murid."
                        ),
                        action_url: Some("/portal".to_owned()),
                        entity_type: Some("SelectionRun".to_owned()),
                        entity_id: Some(run.id),
                    });
                } else if decision == "not_accepted" && reg.status != "reregistered" {
                    applicant_notifications.push(ApplicantNotificationDraft {
                        user_id: reg.user_id,
                        category: "selection_announced".to_owned(),
                        severity: "danger",
                        title: "Hasil Seleksi Telah Diumumkan".to_owned(),
                        body: format!(
                            "Mohon maaf, pendaftaran {reg_num} belum diterima pada gelombang ini. Terima kasih telah berpartisipasi."
                        ),
                        action_url: Some("/portal".to_owned()),
                        entity_type: Some("SelectionRun".to_owned()),
                        entity_id: Some(run.id),
                    });
                    update!(reg {
                        status: "rejected".to_owned(),
                        final_score: Some(cand.final_score_dec.clone()),
                    })
                    .await?;
                }
            }
        }
    }

    let summary = json!({
        "total_evaluated": total_evaluated,
        "total_accepted": total_accepted,
        "total_reserve": total_reserve,
        "total_not_accepted": total_not_accepted,
        "reserve_slots_per_track": reserve_slots_per_track.max(0),
    });

    update!(run {
        summary_json: Some(summary),
    })
    .await?;

    if is_final {
        update!(wave {
            status: "announced".to_owned(),
        })
        .await?;
        let _ = in_app_notifications::notify_applicants_batch(applicant_notifications).await;
    }

    Ok(run)
}
