use laravel::auth::Authenticated;
use laravel::inertia;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::http::handlers::admin::academic_years;
use crate::models::{AdmissionWave, SchoolSetting, User};

#[laravel::input]
#[validate(authenticated)]
pub struct AdmissionWaveInput {
    pub academic_year_id: u64,
    #[transform(uppercase)]
    #[validate(required, max_length(32))]
    pub code: String,
    #[validate(required, max_length(120))]
    pub name: String,
    pub registration_start_date: Date,
    pub registration_end_date: Date,
    pub announcement_date: Option<Date>,
    pub reregistration_start_date: Option<Date>,
    pub reregistration_end_date: Option<Date>,
    #[serde(default)]
    pub is_paid_registration: bool,
    pub registration_fee: Option<Decimal>,
    #[serde(default)]
    pub is_paid_reregistration: bool,
    pub reregistration_fee: Option<Decimal>,
    #[validate(required, max_length(24))]
    pub status: String,
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<AdmissionWaveInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if form.registration_end_date < form.registration_start_date {
        invalid!(registration_end_date => "Tanggal tutup pendaftaran tidak boleh sebelum tanggal buka.");
    }
    if let (Some(start), Some(end)) = (form.reregistration_start_date, form.reregistration_end_date)
        && end < start
    {
        invalid!(reregistration_end_date => "Tanggal selesai daftar ulang tidak boleh sebelum tanggal mulai.");
    }

    let duplicate = AdmissionWave::query()
        .filter(AdmissionWave::academic_year_id.eq(form.academic_year_id) & AdmissionWave::code.eq(&form.code))
        .exists()
        .await?;
    if duplicate {
        invalid!(code => "Kode gelombang sudah ada pada tahun ajaran ini.");
    }

    let school = SchoolSetting::current().await?;
    let zero: Decimal = "0.00".parse()?;
    let is_paid_reg = school.payment_module_enabled && form.is_paid_registration;
    let is_paid_rereg = school.payment_module_enabled && form.is_paid_reregistration;
    let reg_fee = if is_paid_reg {
        let fee = form.registration_fee.unwrap_or_else(|| zero.clone());
        if fee < zero {
            invalid!(registration_fee => "Biaya pendaftaran tidak boleh negatif.");
        }
        fee
    } else {
        zero.clone()
    };
    let rereg_fee = if is_paid_rereg {
        let fee = form.reregistration_fee.unwrap_or_else(|| zero.clone());
        if fee < zero {
            invalid!(reregistration_fee => "Biaya daftar ulang tidak boleh negatif.");
        }
        fee
    } else {
        zero
    };

    let status = normalize_status(&form.status);

    let wave = create!(AdmissionWave {
        academic_year_id: form.academic_year_id,
        code: form.code.clone(),
        name: form.name.clone(),
        registration_start_date: form.registration_start_date,
        registration_end_date: form.registration_end_date,
        announcement_date: form.announcement_date,
        reregistration_start_date: form.reregistration_start_date,
        reregistration_end_date: form.reregistration_end_date,
        is_paid_registration: is_paid_reg,
        registration_fee: reg_fee,
        is_paid_reregistration: is_paid_rereg,
        reregistration_fee: rereg_fee,
        status,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "admission_waves.create",
        "AdmissionWave",
        Some(wave.id.to_string()),
        format!("Menambahkan gelombang {} ({})", wave.name, wave.code),
        None,
        Some(json!({
            "code": wave.code,
            "status": wave.status,
            "is_paid_registration": wave.is_paid_registration,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Gelombang pendaftaran berhasil ditambahkan.")?;

    Ok(redirect!(academic_years::index))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut admission_wave: AdmissionWave,
    input: ValidRequest<AdmissionWaveInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    if form.registration_end_date < form.registration_start_date {
        invalid!(registration_end_date => "Tanggal tutup pendaftaran tidak boleh sebelum tanggal buka.");
    }
    if let (Some(start), Some(end)) = (form.reregistration_start_date, form.reregistration_end_date)
        && end < start
    {
        invalid!(reregistration_end_date => "Tanggal selesai daftar ulang tidak boleh sebelum tanggal mulai.");
    }

    let duplicate = AdmissionWave::query()
        .filter(
            AdmissionWave::academic_year_id.eq(form.academic_year_id)
                & AdmissionWave::code.eq(&form.code)
                & AdmissionWave::id.ne(admission_wave.id),
        )
        .exists()
        .await?;
    if duplicate {
        invalid!(code => "Kode gelombang sudah digunakan pada tahun ajaran ini.");
    }

    let school = SchoolSetting::current().await?;
    let zero: Decimal = "0.00".parse()?;
    let is_paid_reg = school.payment_module_enabled && form.is_paid_registration;
    let is_paid_rereg = school.payment_module_enabled && form.is_paid_reregistration;
    let reg_fee = if is_paid_reg {
        let fee = form.registration_fee.unwrap_or_else(|| zero.clone());
        if fee < zero {
            invalid!(registration_fee => "Biaya pendaftaran tidak boleh negatif.");
        }
        fee
    } else {
        zero.clone()
    };
    let rereg_fee = if is_paid_rereg {
        let fee = form.reregistration_fee.unwrap_or_else(|| zero.clone());
        if fee < zero {
            invalid!(reregistration_fee => "Biaya daftar ulang tidak boleh negatif.");
        }
        fee
    } else {
        zero
    };

    let status = normalize_status(&form.status);
    let before = json!({
        "name": admission_wave.name,
        "status": admission_wave.status,
        "is_paid_registration": admission_wave.is_paid_registration,
    });

    update!(admission_wave {
        academic_year_id: form.academic_year_id,
        code: form.code.clone(),
        name: form.name.clone(),
        registration_start_date: form.registration_start_date,
        registration_end_date: form.registration_end_date,
        announcement_date: form.announcement_date,
        reregistration_start_date: form.reregistration_start_date,
        reregistration_end_date: form.reregistration_end_date,
        is_paid_registration: is_paid_reg,
        registration_fee: reg_fee,
        is_paid_reregistration: is_paid_rereg,
        reregistration_fee: rereg_fee,
        status,
    })
    .await?;

    rbac::record_audit(
        Some(actor.id),
        "admission_waves.update",
        "AdmissionWave",
        Some(admission_wave.id.to_string()),
        format!(
            "Memperbarui gelombang {} ({})",
            admission_wave.name, admission_wave.code
        ),
        Some(before),
        Some(json!({
            "name": admission_wave.name,
            "status": admission_wave.status,
            "is_paid_registration": admission_wave.is_paid_registration,
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Gelombang pendaftaran berhasil diperbarui.")?;

    Ok(redirect!(academic_years::index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    admission_wave: AdmissionWave,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = admission_wave.id;
    let code = admission_wave.code.clone();
    let name = admission_wave.name.clone();
    admission_wave.delete().await?;

    rbac::record_audit(
        Some(actor.id),
        "admission_waves.delete",
        "AdmissionWave",
        Some(id.to_string()),
        format!("Menghapus gelombang {} ({})", name, code),
        Some(json!({ "code": code, "name": name })),
        None,
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Gelombang pendaftaran berhasil dihapus.")?;

    Ok(redirect!(academic_years::index))
}

fn normalize_status(status: &str) -> String {
    match status {
        "open" => "open",
        "closed" => "closed",
        "announced" => "announced",
        _ => "draft",
    }
    .to_owned()
}
