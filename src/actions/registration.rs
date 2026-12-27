use laravel::db::{self, col, values};
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::str as lstr;
use laravel::time::{Dates, ToSpan};

use crate::models::{AdmissionTrack, AdmissionWave, Invoice, Registration, SchoolSetting};

pub fn requires_registration_payment(school: &SchoolSetting, wave: &AdmissionWave, track: &AdmissionTrack) -> bool {
    if !school.payment_module_enabled || !wave.is_paid_registration || track.is_free_override {
        return false;
    }

    let zero: Decimal = "0.00".parse().unwrap_or_default();
    wave.registration_fee > zero
}

pub fn generate_registration_number(year_name: &str, registration_id: u64) -> String {
    let year_prefix: String = year_name.chars().filter(|c| c.is_ascii_digit()).take(4).collect();
    let yr = if year_prefix.len() == 4 {
        year_prefix
    } else {
        laravel::now().year().to_string()
    };

    format!("SPMB-{yr}-{registration_id:05}")
}

pub fn generate_qr_token() -> String {
    let raw = format!("{}{}", lstr::ulid(), lstr::uuid()).replace('-', "");
    raw.chars().take(40).collect::<String>().to_lowercase()
}

pub async fn sync_major_choices(registration_id: u64, major_ids: &[u64]) -> laravel::Result<()> {
    db::table("registration_major_choices")
        .filter(col("registration_id").eq(registration_id as i64))
        .delete()
        .await?;

    if !major_ids.is_empty() {
        let now = laravel::now();
        let rows: Vec<_> = major_ids
            .iter()
            .enumerate()
            .map(|(idx, &major_id)| {
                values! {
                    registration_id: registration_id as i64,
                    major_id: major_id as i64,
                    priority: (idx + 1) as i16,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                }
            })
            .collect();

        db::table("registration_major_choices").insert(rows).await?;
    }

    Ok(())
}

pub async fn ensure_registration_invoice(
    registration: &Registration,
    wave: &AdmissionWave,
) -> laravel::Result<Invoice> {
    if let Some(existing) = Invoice::query()
        .filter(Invoice::registration_id.eq(registration.id) & Invoice::purpose.eq("registration_fee"))
        .order_by(Invoice::id.desc())
        .first()
        .await?
    {
        return Ok(existing);
    }

    let inv_num = format!("INV-SPMB-{:05}-{}", registration.id, laravel::now().year());
    let expires_at = laravel::now().plus(72.hours()).timestamp();

    create!(Invoice {
        invoice_number: inv_num,
        registration_id: registration.id,
        purpose: "registration_fee".to_owned(),
        amount: wave.registration_fee.clone(),
        status: "unpaid".to_owned(),
        payment_method: "manual_transfer".to_owned(),
        expires_at: Some(expires_at),
    })
    .await
}
