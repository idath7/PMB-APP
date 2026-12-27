use laravel::model::model;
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
