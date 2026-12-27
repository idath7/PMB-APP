use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;
use serde_json::Value;

#[model(table = "registration_scores")]
pub struct RegistrationScore {
    pub id: u64,
    pub registration_id: u64,
    pub scoring_component_id: u64,
    #[default]
    pub raw_value: Decimal,
    #[default]
    pub weighted_value: Decimal,
    pub notes: Option<String>,
    pub graded_by: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "selection_runs")]
pub struct SelectionRun {
    pub id: u64,
    pub wave_id: u64,
    #[default]
    pub run_type: String,
    #[default]
    pub status: String,
    pub triggered_by: Option<u64>,
    pub summary_json: Option<Value>,
    pub published_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "selection_results")]
pub struct SelectionResult {
    pub id: u64,
    pub selection_run_id: u64,
    pub registration_id: u64,
    pub track_id: u64,
    pub assigned_major_id: Option<u64>,
    pub assigned_choice_priority: Option<i16>,
    #[default]
    pub rank_position: i32,
    #[default]
    pub final_score: Decimal,
    #[default]
    pub decision: String,
    pub notes: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "reregistrations")]
pub struct Reregistration {
    pub id: u64,
    pub registration_id: u64,
    pub accepted_major_id: Option<u64>,
    #[default]
    pub status: String,
    pub applicant_note: Option<String>,
    pub confirmed_at: Option<Timestamp>,
    pub verified_by: Option<u64>,
    pub verified_at: Option<Timestamp>,
    pub admin_note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
