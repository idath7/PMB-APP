use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde::Serialize;
use serde_json::json;

use crate::actions::rbac;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, TrackDocumentRequirement, TrackScoringComponent, User, WaveTrack,
};

#[laravel::query]
pub struct TrackFilter {
    pub academic_year_id: Option<u64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct AdmissionTrackInput {
    pub academic_year_id: u64,
    #[transform(uppercase)]
    #[validate(required, max_length(32))]
    pub code: String,
    #[validate(required, max_length(120))]
    pub name: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[validate(min_value(1), max_value(3))]
    pub max_major_choices: i16,
    #[serde(default = "default_true")]
    pub allow_second_choice_spillover: bool,
    #[serde(default)]
    pub is_free_override: bool,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default)]
    pub sort_order: i32,
    #[serde(default)]
    pub wave_ids: Vec<u64>,
}

fn default_true() -> bool {
    true
}

#[derive(Serialize)]
struct WaveOption {
    id: u64,
    code: String,
    name: String,
    status: String,
}

#[derive(Serialize)]
struct TrackWithConfig {
    id: u64,
    academic_year_id: u64,
    code: String,
    name: String,
    description: Option<String>,
    max_major_choices: i16,
    allow_second_choice_spillover: bool,
    is_free_override: bool,
    is_active: bool,
    sort_order: i32,
    wave_ids: Vec<u64>,
    documents: Vec<TrackDocumentRequirement>,
    scoring_components: Vec<TrackScoringComponent>,
}

pub async fn index(Query(filters): Query<TrackFilter>) -> laravel::Result<Page> {
    let academic_years = AcademicYear::query()
        .order_by(AcademicYear::is_active.desc())
        .order_by(AcademicYear::id.desc())
        .get()
        .await?;

    let selected_year_id = filters
        .academic_year_id
        .or_else(|| academic_years.iter().find(|y| y.is_active).map(|y| y.id))
        .or_else(|| academic_years.first().map(|y| y.id));

    let (tracks, waves) = if let Some(year_id) = selected_year_id {
        tokio::try_join!(
            AdmissionTrack::query()
                .filter(AdmissionTrack::academic_year_id.eq(year_id))
                .order_by(AdmissionTrack::sort_order.asc())
                .order_by(AdmissionTrack::id.asc())
                .get(),
            AdmissionWave::query()
                .filter(AdmissionWave::academic_year_id.eq(year_id))
                .order_by(AdmissionWave::registration_start_date.asc())
                .order_by(AdmissionWave::id.asc())
                .get(),
        )?
    } else {
        (Vec::new(), Vec::new())
    };

    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let mut docs_map: HashMap<u64, Vec<TrackDocumentRequirement>> = HashMap::new();
    let mut scores_map: HashMap<u64, Vec<TrackScoringComponent>> = HashMap::new();
    let mut wave_links_map: HashMap<u64, Vec<u64>> = HashMap::new();

    if !track_ids.is_empty() {
        let (docs, scores, wave_links) = tokio::try_join!(
            TrackDocumentRequirement::query()
                .filter(TrackDocumentRequirement::track_id.is_in(&track_ids))
                .order_by(TrackDocumentRequirement::sort_order.asc())
                .order_by(TrackDocumentRequirement::id.asc())
                .get(),
            TrackScoringComponent::query()
                .filter(TrackScoringComponent::track_id.is_in(&track_ids))
                .order_by(TrackScoringComponent::tie_breaker_priority.asc())
                .order_by(TrackScoringComponent::id.asc())
                .get(),
            WaveTrack::wave_ids_by_track(&track_ids),
        )?;

        for doc in docs {
            docs_map.entry(doc.track_id).or_default().push(doc);
        }
        for comp in scores {
            scores_map.entry(comp.track_id).or_default().push(comp);
        }
        wave_links_map = wave_links;
    }

    let items: Vec<TrackWithConfig> = tracks
        .into_iter()
        .map(|track| {
            let documents = docs_map.remove(&track.id).unwrap_or_default();
            let scoring_components = scores_map.remove(&track.id).unwrap_or_default();
            let wave_ids = wave_links_map.remove(&track.id).unwrap_or_default();
            TrackWithConfig {
                id: track.id,
                academic_year_id: track.academic_year_id,
                code: track.code,
                name: track.name,
                description: track.description,
                max_major_choices: track.max_major_choices,
                allow_second_choice_spillover: track.allow_second_choice_spillover,
                is_free_override: track.is_free_override,
                is_active: track.is_active,
                sort_order: track.sort_order,
                wave_ids,
                documents,
                scoring_components,
            }
        })
        .collect();

    let wave_options: Vec<WaveOption> = waves
        .into_iter()
        .map(|w| WaveOption {
            id: w.id,
            code: w.code,
            name: w.name,
            status: w.status,
        })
        .collect();

    Ok(inertia::render(
        "Admin/Tracks/Index",
        props! {
            academicYears => academic_years,
            selectedYearId => selected_year_id,
            waves => wave_options,
            tracks => items,
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<AdmissionTrackInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let exists = AdmissionTrack::query()
        .filter(AdmissionTrack::academic_year_id.eq(form.academic_year_id) & AdmissionTrack::code.eq(&form.code))
        .exists()
        .await?;
    if exists {
        invalid!(code => "Kode jalur sudah ada pada tahun ajaran ini.");
    }

    let track = create!(AdmissionTrack {
        academic_year_id: form.academic_year_id,
        code: form.code.clone(),
        name: form.name.clone(),
        description: form.description.clone(),
        max_major_choices: form.max_major_choices,
        allow_second_choice_spillover: form.allow_second_choice_spillover,
        is_free_override: form.is_free_override,
        is_active: form.is_active,
        sort_order: form.sort_order,
    })
    .await?;

    let synced_waves = WaveTrack::sync_for_track(track.id, form.academic_year_id, &form.wave_ids).await?;

    rbac::record_audit(
        Some(actor.id),
        "tracks.create",
        "AdmissionTrack",
        Some(track.id.to_string()),
        format!("Menambahkan jalur pendaftaran {} ({})", track.name, track.code),
        None,
        Some(json!({ "code": track.code, "name": track.name, "wave_ids": synced_waves })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Jalur pendaftaran berhasil ditambahkan.")?;

    Ok(Redirect::back())
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut admission_track: AdmissionTrack,
    input: ValidRequest<AdmissionTrackInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let duplicate = AdmissionTrack::query()
        .filter(
            AdmissionTrack::academic_year_id.eq(form.academic_year_id)
                & AdmissionTrack::code.eq(&form.code)
                & AdmissionTrack::id.ne(admission_track.id),
        )
        .exists()
        .await?;
    if duplicate {
        invalid!(code => "Kode jalur sudah digunakan di tahun ajaran ini.");
    }

    let before = json!({ "code": admission_track.code, "name": admission_track.name });

    update!(admission_track {
        academic_year_id: form.academic_year_id,
        code: form.code.clone(),
        name: form.name.clone(),
        description: form.description.clone(),
        max_major_choices: form.max_major_choices,
        allow_second_choice_spillover: form.allow_second_choice_spillover,
        is_free_override: form.is_free_override,
        is_active: form.is_active,
        sort_order: form.sort_order,
    })
    .await?;

    let synced_waves = WaveTrack::sync_for_track(admission_track.id, form.academic_year_id, &form.wave_ids).await?;

    rbac::record_audit(
        Some(actor.id),
        "tracks.update",
        "AdmissionTrack",
        Some(admission_track.id.to_string()),
        format!("Memperbarui jalur {} ({})", admission_track.name, admission_track.code),
        Some(before),
        Some(json!({
            "code": admission_track.code,
            "name": admission_track.name,
            "wave_ids": synced_waves,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Jalur pendaftaran berhasil diperbarui.")?;

    Ok(Redirect::back())
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    admission_track: AdmissionTrack,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = admission_track.id;
    let code = admission_track.code.clone();
    let name = admission_track.name.clone();
    admission_track.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "tracks.delete",
        "AdmissionTrack",
        Some(id.to_string()),
        format!("Menghapus jalur {} ({})", name, code),
        Some(json!({ "code": code, "name": name })),
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Jalur pendaftaran berhasil dihapus.")?;

    Ok(Redirect::back())
}
