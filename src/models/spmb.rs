use std::collections::{BTreeSet, HashMap};

use laravel::db::{self, col};
use laravel::model::{create, model};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;
use laravel::time::civil::Date;

#[model(table = "academic_years")]
pub struct AcademicYear {
    pub id: u64,
    pub name: String,
    #[default]
    pub is_active: bool,
    pub description: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "admission_waves")]
pub struct AdmissionWave {
    pub id: u64,
    pub academic_year_id: u64,
    pub code: String,
    pub name: String,
    pub registration_start_date: Date,
    pub registration_end_date: Date,
    pub announcement_date: Option<Date>,
    pub reregistration_start_date: Option<Date>,
    pub reregistration_end_date: Option<Date>,
    #[default]
    pub is_paid_registration: bool,
    #[default]
    pub registration_fee: Decimal,
    #[default]
    pub is_paid_reregistration: bool,
    #[default]
    pub reregistration_fee: Decimal,
    #[default]
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "majors")]
pub struct Major {
    pub id: u64,
    pub code: String,
    pub name: String,
    pub description: Option<String>,
    #[default]
    pub total_quota: i32,
    #[default]
    pub is_active: bool,
    #[default]
    pub sort_order: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "admission_tracks")]
pub struct AdmissionTrack {
    pub id: u64,
    pub academic_year_id: u64,
    pub code: String,
    pub name: String,
    pub description: Option<String>,
    #[default]
    pub max_major_choices: i16,
    #[default]
    pub allow_second_choice_spillover: bool,
    #[default]
    pub is_free_override: bool,
    #[default]
    pub is_active: bool,
    #[default]
    pub sort_order: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "wave_tracks")]
pub struct WaveTrack {
    pub id: u64,
    pub wave_id: u64,
    pub track_id: u64,
}

impl WaveTrack {
    /// Batch-load restricted wave IDs per track. An absent/empty list means the track applies to all waves.
    pub async fn wave_ids_by_track(track_ids: &[u64]) -> laravel::Result<HashMap<u64, Vec<u64>>> {
        let mut map: HashMap<u64, Vec<u64>> = HashMap::new();
        if track_ids.is_empty() {
            return Ok(map);
        }

        let rows = Self::query()
            .filter(Self::track_id.is_in(track_ids))
            .order_by(Self::wave_id.asc())
            .get()
            .await?;

        for row in rows {
            map.entry(row.track_id).or_default().push(row.wave_id);
        }
        Ok(map)
    }

    /// Replace wave restrictions for a track, silently dropping IDs outside the track's academic year.
    /// Empty `wave_ids` clears restrictions so the track applies to all waves in its academic year.
    pub async fn sync_for_track(track_id: u64, academic_year_id: u64, wave_ids: &[u64]) -> laravel::Result<Vec<u64>> {
        let mut valid_ids: Vec<u64> = Vec::new();
        if !wave_ids.is_empty() {
            let unique_requested: Vec<u64> = wave_ids.iter().copied().collect::<BTreeSet<_>>().into_iter().collect();
            let valid_waves = AdmissionWave::query()
                .filter(
                    AdmissionWave::academic_year_id.eq(academic_year_id) & AdmissionWave::id.is_in(&unique_requested),
                )
                .order_by(AdmissionWave::id.asc())
                .get()
                .await?;
            valid_ids = valid_waves.into_iter().map(|w| w.id).collect();
        }

        db::table("wave_tracks")
            .filter(col("track_id").eq(track_id as i64))
            .delete()
            .await?;

        for wave_id in &valid_ids {
            create!(WaveTrack {
                wave_id: *wave_id,
                track_id,
            })
            .await?;
        }

        Ok(valid_ids)
    }

    /// Returns true if the track has no wave restriction (applies to all waves) or is linked to `wave_id`.
    pub async fn is_track_allowed_for_wave(wave_id: u64, track_id: u64) -> laravel::Result<bool> {
        let links = Self::query().filter(Self::track_id.eq(track_id)).get().await?;
        if links.is_empty() {
            return Ok(true);
        }
        Ok(links.iter().any(|row| row.wave_id == wave_id))
    }
}

#[model(table = "track_major_quotas")]
pub struct TrackMajorQuota {
    pub id: u64,
    pub wave_id: u64,
    pub track_id: u64,
    pub major_id: u64,
    #[default]
    pub quota: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "track_document_requirements")]
pub struct TrackDocumentRequirement {
    pub id: u64,
    pub track_id: u64,
    pub code: String,
    pub label: String,
    pub description: Option<String>,
    #[default]
    pub is_required: bool,
    #[default]
    pub allowed_mimes: String,
    #[default]
    pub max_size_kb: i32,
    #[default]
    pub sort_order: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "track_scoring_components")]
pub struct TrackScoringComponent {
    pub id: u64,
    pub track_id: u64,
    pub code: String,
    pub label: String,
    #[default]
    pub input_source: String,
    #[default]
    pub weight_percent: Decimal,
    #[default]
    pub min_value: Decimal,
    #[default]
    pub max_value: Decimal,
    #[default]
    pub tie_breaker_priority: i16,
    #[default]
    pub is_active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
