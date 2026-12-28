use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, TrackDocumentRequirement, TrackMajorQuota,
    TrackScoringComponent, User, WaveTrack,
};

#[laravel::input]
#[validate(authenticated)]
pub struct TrackDocumentInput {
    #[transform(uppercase)]
    #[validate(required, max_length(48))]
    pub code: String,
    #[validate(required, max_length(150))]
    pub label: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[serde(default = "default_true")]
    pub is_required: bool,
    #[validate(required, max_length(120))]
    pub allowed_mimes: String,
    #[validate(min_value(100), max_value(20480))]
    pub max_size_kb: i32,
    #[serde(default)]
    pub sort_order: i32,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TrackScoringInput {
    #[transform(uppercase)]
    #[validate(required, max_length(48))]
    pub code: String,
    #[validate(required, max_length(150))]
    pub label: String,
    #[validate(required, max_length(32))]
    pub input_source: String,
    pub weight_percent: Decimal,
    pub min_value: Decimal,
    pub max_value: Decimal,
    #[validate(min_value(1), max_value(20))]
    pub tie_breaker_priority: i16,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

#[laravel::input]
pub struct QuotaEntryInput {
    pub track_id: u64,
    pub major_id: u64,
    #[validate(min_value(0), max_value(10000))]
    pub quota: i32,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SyncQuotasInput {
    pub wave_id: u64,
    #[serde(default)]
    pub entries: Vec<QuotaEntryInput>,
}

#[laravel::query]
pub struct QuotaFilter {
    pub wave_id: Option<u64>,
}

fn default_true() -> bool {
    true
}

pub async fn store_document(
    Authenticated(actor): Authenticated<User>,
    admission_track: AdmissionTrack,
    input: ValidRequest<TrackDocumentInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let exists = TrackDocumentRequirement::query()
        .filter(
            TrackDocumentRequirement::track_id.eq(admission_track.id) & TrackDocumentRequirement::code.eq(&form.code),
        )
        .exists()
        .await?;
    if exists {
        invalid!(code => "Kode syarat dokumen sudah ada pada jalur ini.");
    }

    let doc = create!(TrackDocumentRequirement {
        track_id: admission_track.id,
        code: form.code.clone(),
        label: form.label.clone(),
        description: form.description.clone(),
        is_required: form.is_required,
        allowed_mimes: form.allowed_mimes.clone(),
        max_size_kb: form.max_size_kb,
        sort_order: form.sort_order,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "track_documents.create",
        "TrackDocumentRequirement",
        Some(doc.id.to_string()),
        format!(
            "Menambahkan syarat berkas {} pada jalur {}",
            doc.label, admission_track.name
        ),
        None,
        Some(json!({ "code": doc.code, "is_required": doc.is_required })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Syarat berkas berhasil ditambahkan.")?;

    Ok(Redirect::back())
}

pub async fn update_document(
    Authenticated(actor): Authenticated<User>,
    mut track_document_requirement: TrackDocumentRequirement,
    input: ValidRequest<TrackDocumentInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let duplicate = TrackDocumentRequirement::query()
        .filter(
            TrackDocumentRequirement::track_id.eq(track_document_requirement.track_id)
                & TrackDocumentRequirement::code.eq(&form.code)
                & TrackDocumentRequirement::id.ne(track_document_requirement.id),
        )
        .exists()
        .await?;
    if duplicate {
        invalid!(code => "Kode syarat dokumen sudah digunakan pada jalur ini.");
    }

    update!(track_document_requirement {
        code: form.code.clone(),
        label: form.label.clone(),
        description: form.description.clone(),
        is_required: form.is_required,
        allowed_mimes: form.allowed_mimes.clone(),
        max_size_kb: form.max_size_kb,
        sort_order: form.sort_order,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "track_documents.update",
        "TrackDocumentRequirement",
        Some(track_document_requirement.id.to_string()),
        format!("Memperbarui syarat berkas {}", track_document_requirement.label),
        None,
        Some(json!({ "code": track_document_requirement.code })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Syarat berkas berhasil diperbarui.")?;

    Ok(Redirect::back())
}

pub async fn destroy_document(
    Authenticated(actor): Authenticated<User>,
    track_document_requirement: TrackDocumentRequirement,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = track_document_requirement.id;
    let label = track_document_requirement.label.clone();
    track_document_requirement.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "track_documents.delete",
        "TrackDocumentRequirement",
        Some(id.to_string()),
        format!("Menghapus syarat berkas {}", label),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Syarat berkas berhasil dihapus.")?;

    Ok(Redirect::back())
}

pub async fn store_scoring(
    Authenticated(actor): Authenticated<User>,
    admission_track: AdmissionTrack,
    input: ValidRequest<TrackScoringInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if form.max_value < form.min_value {
        invalid!(max_value => "Nilai maksimum tidak boleh lebih kecil dari nilai minimum.");
    }

    let exists = TrackScoringComponent::query()
        .filter(TrackScoringComponent::track_id.eq(admission_track.id) & TrackScoringComponent::code.eq(&form.code))
        .exists()
        .await?;
    if exists {
        invalid!(code => "Kode komponen penilaian sudah ada pada jalur ini.");
    }

    let source = normalize_source(&form.input_source);

    let comp = create!(TrackScoringComponent {
        track_id: admission_track.id,
        code: form.code.clone(),
        label: form.label.clone(),
        input_source: source,
        weight_percent: form.weight_percent,
        min_value: form.min_value,
        max_value: form.max_value,
        tie_breaker_priority: form.tie_breaker_priority,
        is_active: form.is_active,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "track_scoring.create",
        "TrackScoringComponent",
        Some(comp.id.to_string()),
        format!(
            "Menambahkan komponen nilai {} pada jalur {}",
            comp.label, admission_track.name
        ),
        None,
        Some(json!({ "code": comp.code, "weight_percent": comp.weight_percent.to_string() })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Komponen penilaian berhasil ditambahkan.")?;

    Ok(Redirect::back())
}

pub async fn update_scoring(
    Authenticated(actor): Authenticated<User>,
    mut track_scoring_component: TrackScoringComponent,
    input: ValidRequest<TrackScoringInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if form.max_value < form.min_value {
        invalid!(max_value => "Nilai maksimum tidak boleh lebih kecil dari nilai minimum.");
    }

    let source = normalize_source(&form.input_source);

    update!(track_scoring_component {
        code: form.code.clone(),
        label: form.label.clone(),
        input_source: source,
        weight_percent: form.weight_percent,
        min_value: form.min_value,
        max_value: form.max_value,
        tie_breaker_priority: form.tie_breaker_priority,
        is_active: form.is_active,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "track_scoring.update",
        "TrackScoringComponent",
        Some(track_scoring_component.id.to_string()),
        format!("Memperbarui komponen nilai {}", track_scoring_component.label),
        None,
        Some(json!({ "weight_percent": track_scoring_component.weight_percent.to_string() })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Komponen penilaian berhasil diperbarui.")?;

    Ok(Redirect::back())
}

pub async fn destroy_scoring(
    Authenticated(actor): Authenticated<User>,
    track_scoring_component: TrackScoringComponent,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = track_scoring_component.id;
    let label = track_scoring_component.label.clone();
    track_scoring_component.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "track_scoring.delete",
        "TrackScoringComponent",
        Some(id.to_string()),
        format!("Menghapus komponen nilai {}", label),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Komponen penilaian berhasil dihapus.")?;

    Ok(Redirect::back())
}

pub async fn quotas_index(Query(filters): Query<QuotaFilter>) -> laravel::Result<Page> {
    let academic_years = AcademicYear::query()
        .order_by(AcademicYear::is_active.desc())
        .order_by(AcademicYear::id.desc())
        .get()
        .await?;

    let waves = AdmissionWave::query()
        .order_by(AdmissionWave::academic_year_id.desc())
        .order_by(AdmissionWave::registration_start_date.asc())
        .get()
        .await?;

    let selected_wave = filters
        .wave_id
        .and_then(|id| waves.iter().find(|w| w.id == id))
        .or_else(|| waves.iter().find(|w| w.status == "open"))
        .or_else(|| waves.first());

    let selected_wave_id = selected_wave.map(|w| w.id);

    let tracks = if let Some(wave) = selected_wave {
        let year_tracks = AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(wave.academic_year_id))
            .order_by(AdmissionTrack::sort_order.asc())
            .order_by(AdmissionTrack::id.asc())
            .get()
            .await?;
        let track_ids: Vec<u64> = year_tracks.iter().map(|t| t.id).collect();
        let wave_links = WaveTrack::wave_ids_by_track(&track_ids).await?;
        year_tracks
            .into_iter()
            .filter(|t| match wave_links.get(&t.id) {
                None => true,
                Some(allowed) => allowed.is_empty() || allowed.contains(&wave.id),
            })
            .collect()
    } else {
        Vec::new()
    };

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .order_by(Major::id.asc())
        .get()
        .await?;

    let quotas = if let Some(wave_id) = selected_wave_id {
        TrackMajorQuota::query()
            .filter(TrackMajorQuota::wave_id.eq(wave_id))
            .get()
            .await?
    } else {
        Vec::new()
    };

    Ok(inertia::render(
        "Admin/Quotas/Index",
        props! {
            academicYears => academic_years,
            waves => waves,
            selectedWaveId => selected_wave_id,
            tracks => tracks,
            majors => majors,
            quotas => quotas,
        },
    ))
}

pub async fn sync_quotas(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<SyncQuotasInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let wave = AdmissionWave::find_or_fail(form.wave_id).await?;

    for entry in &form.entries {
        let safe_quota = entry.quota.max(0);
        if let Some(mut existing) = TrackMajorQuota::query()
            .filter(
                TrackMajorQuota::wave_id.eq(wave.id)
                    & TrackMajorQuota::track_id.eq(entry.track_id)
                    & TrackMajorQuota::major_id.eq(entry.major_id),
            )
            .first()
            .await?
        {
            update!(existing { quota: safe_quota }).await?;
        } else {
            create!(TrackMajorQuota {
                wave_id: wave.id,
                track_id: entry.track_id,
                major_id: entry.major_id,
                quota: safe_quota,
            })
            .await?;
        }
    }

    rbac::record_audit(
        Some(actor.id),
        "quotas.sync",
        "AdmissionWave",
        Some(wave.id.to_string()),
        format!(
            "Memperbarui matriks kuota gelombang {} ({} sel)",
            wave.name,
            form.entries.len()
        ),
        None,
        Some(json!({ "wave_id": wave.id, "updated_cells": form.entries.len() })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Matriks kuota berhasil disimpan.")?;

    Ok(Redirect::back())
}

fn normalize_source(source: &str) -> String {
    match source {
        "applicant_self" => "applicant_self",
        "system_computed" => "system_computed",
        _ => "committee_input",
    }
    .to_owned()
}
