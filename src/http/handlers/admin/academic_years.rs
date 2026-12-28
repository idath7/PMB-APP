use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::db::{self, col, values};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::models::{AcademicYear, AdmissionTrack, AdmissionWave, PortalContent, SchoolSetting, User, WaveTrack};

#[laravel::input]
#[validate(authenticated)]
pub struct AcademicYearInput {
    #[validate(required, max_length(32))]
    pub name: String,
    #[serde(default)]
    pub is_active: bool,
    #[validate(max_length(500))]
    pub description: Option<String>,
}

pub async fn index() -> laravel::Result<Page> {
    let (academic_years, waves, tracks, school, portal_content) = tokio::try_join!(
        AcademicYear::query()
            .order_by(AcademicYear::is_active.desc())
            .order_by(AcademicYear::id.desc())
            .get(),
        AdmissionWave::query()
            .order_by(AdmissionWave::academic_year_id.desc())
            .order_by(AdmissionWave::registration_start_date.asc())
            .get(),
        AdmissionTrack::query()
            .filter(AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .order_by(AdmissionTrack::id.asc())
            .get(),
        SchoolSetting::current(),
        PortalContent::current(),
    )?;

    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let wave_links = WaveTrack::wave_ids_by_track(&track_ids).await?;

    let mut wave_tracks_map: HashMap<String, Vec<String>> = HashMap::new();
    for wave in &waves {
        let names: Vec<String> = tracks
            .iter()
            .filter(|t| {
                t.academic_year_id == wave.academic_year_id
                    && match wave_links.get(&t.id) {
                        None => true,
                        Some(allowed) => allowed.is_empty() || allowed.contains(&wave.id),
                    }
            })
            .map(|t| t.name.clone())
            .collect();
        wave_tracks_map.insert(wave.id.to_string(), names);
    }

    Ok(inertia::render(
        "Admin/Academic/Index",
        props! {
            academicYears => academic_years,
            waves => waves,
            waveTracks => wave_tracks_map,
            paymentModuleEnabled => school.payment_module_enabled,
            announcementFeatureEnabled => portal_content.announcement_feature_enabled,
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<AcademicYearInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let exists = AcademicYear::query()
        .filter(AcademicYear::name.eq(&form.name))
        .exists()
        .await?;
    if exists {
        invalid!(name => "Nama tahun ajaran sudah terdaftar.");
    }

    if form.is_active {
        deactivate_all_years().await?;
    }

    let created = create!(AcademicYear {
        name: form.name.clone(),
        is_active: form.is_active,
        description: form.description.clone(),
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "academic_years.create",
        "AcademicYear",
        Some(created.id.to_string()),
        format!("Menambahkan Tahun Ajaran {}", created.name),
        None,
        Some(json!({ "name": created.name, "is_active": created.is_active })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Tahun ajaran berhasil ditambahkan.")?;

    Ok(redirect!(index))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut academic_year: AcademicYear,
    input: ValidRequest<AcademicYearInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let duplicate = AcademicYear::query()
        .filter(AcademicYear::name.eq(&form.name) & AcademicYear::id.ne(academic_year.id))
        .exists()
        .await?;
    if duplicate {
        invalid!(name => "Nama tahun ajaran sudah digunakan.");
    }

    if form.is_active && !academic_year.is_active {
        deactivate_all_years().await?;
    }

    let before = json!({ "name": academic_year.name, "is_active": academic_year.is_active });

    update!(academic_year {
        name: form.name.clone(),
        is_active: form.is_active,
        description: form.description.clone(),
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "academic_years.update",
        "AcademicYear",
        Some(academic_year.id.to_string()),
        format!("Memperbarui Tahun Ajaran {}", academic_year.name),
        Some(before),
        Some(json!({ "name": academic_year.name, "is_active": academic_year.is_active })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Tahun ajaran berhasil diperbarui.")?;

    Ok(redirect!(index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    academic_year: AcademicYear,
    request: Request,
) -> laravel::Result<Redirect> {
    if academic_year.is_active {
        invalid!(name => "Tidak dapat menghapus tahun ajaran yang sedang aktif.");
    }

    let id = academic_year.id;
    let name = academic_year.name.clone();
    academic_year.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "academic_years.delete",
        "AcademicYear",
        Some(id.to_string()),
        format!("Menghapus Tahun Ajaran {}", name),
        Some(json!({ "name": name })),
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Tahun ajaran berhasil dihapus.")?;

    Ok(redirect!(index))
}

async fn deactivate_all_years() -> laravel::Result<()> {
    db::table("academic_years")
        .filter(col("is_active").eq(true))
        .update(values! {
            is_active: false,
            updated_at: laravel::now(),
        })
        .await?;
    Ok(())
}
