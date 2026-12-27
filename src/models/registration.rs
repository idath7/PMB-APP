use laravel::db;
use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
pub struct ParentsInfo {
    pub father_name: Option<String>,
    pub father_phone: Option<String>,
    pub father_job: Option<String>,
    pub mother_name: Option<String>,
    pub mother_phone: Option<String>,
    pub mother_job: Option<String>,
    pub guardian_name: Option<String>,
    pub guardian_phone: Option<String>,
}

#[model(table = "registrations")]
pub struct Registration {
    pub id: u64,
    pub registration_number: Option<String>,
    pub qr_token: String,
    pub user_id: u64,
    pub wave_id: u64,
    pub track_id: u64,
    #[default]
    pub status: String,
    pub full_name: String,
    pub nisn: Option<String>,
    pub nik: Option<String>,
    pub gender: Option<String>,
    pub birth_place: Option<String>,
    pub birth_date: Option<Date>,
    pub religion: Option<String>,
    pub phone_wa: Option<String>,
    pub address_full: Option<String>,
    pub previous_school_name: Option<String>,
    pub previous_school_npsn: Option<String>,
    pub graduation_year: Option<i16>,
    pub parents_json: Option<ParentsInfo>,
    #[default]
    pub input_source: String,
    pub created_by_admin_id: Option<u64>,
    pub custom_fields_json: Option<Value>,
    pub submitted_at: Option<Timestamp>,
    pub verified_at: Option<Timestamp>,
    pub verified_by: Option<u64>,
    pub revision_note: Option<String>,
    pub final_score: Option<Decimal>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "registration_major_choices")]
pub struct RegistrationMajorChoice {
    pub id: u64,
    pub registration_id: u64,
    pub major_id: u64,
    pub priority: i16,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "registration_documents")]
pub struct RegistrationDocument {
    pub id: u64,
    pub registration_id: u64,
    pub requirement_id: u64,
    pub file_path: String,
    pub original_filename: String,
    pub mime_type: String,
    #[default]
    pub file_size_bytes: i64,
    #[default]
    pub status: String,
    pub reviewer_note: Option<String>,
    pub reviewed_by: Option<u64>,
    pub reviewed_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "invoices")]
pub struct Invoice {
    pub id: u64,
    pub invoice_number: String,
    pub registration_id: u64,
    #[default]
    pub purpose: String,
    #[default]
    pub amount: Decimal,
    #[default]
    pub status: String,
    #[default]
    pub payment_method: String,
    pub expires_at: Option<Timestamp>,
    pub paid_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "payments")]
pub struct Payment {
    pub id: u64,
    pub invoice_id: u64,
    #[default]
    pub provider: String,
    pub external_reference: Option<String>,
    #[default]
    pub amount_paid: Decimal,
    pub proof_file_path: Option<String>,
    pub verified_by: Option<u64>,
    pub verified_at: Option<Timestamp>,
    pub rejection_reason: Option<String>,
    pub raw_payload: Option<Value>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
