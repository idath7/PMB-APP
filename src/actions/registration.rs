use std::collections::HashSet;

use laravel::db::{self, col, values};
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::str as lstr;
use laravel::time::{Dates, ToSpan};
use serde_json::json;

use crate::actions::{in_app_notifications, rbac};
use crate::jobs;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, FormField, Invoice, Major, Registration, RegistrationMajorChoice,
    Reregistration, SchoolSetting,
};

pub fn requires_registration_payment(school: &SchoolSetting, wave: &AdmissionWave, track: &AdmissionTrack) -> bool {
    if !school.payment_module_enabled || !wave.is_paid_registration || track.is_free_override {
        return false;
    }

    let zero: Decimal = "0.00".parse().unwrap_or_default();
    wave.registration_fee > zero
}

pub fn is_nisn_required(form_fields: &[FormField]) -> bool {
    form_fields
        .iter()
        .find(|f| f.field_key == "nisn")
        .is_some_and(|f| f.is_visible && f.is_required)
}

/// Resolves major choices flexibly:
/// - When `major_selection_enabled` is false or the school has 0 active majors, empty selection is allowed.
/// - When the school has exactly 1 active major and none was sent, auto-assigns that sole major.
/// - Validates max choices and active status whenever choices are provided.
pub async fn resolve_flexible_major_ids(
    raw_ids: &[u64],
    max_choices: i16,
    major_selection_enabled: bool,
) -> laravel::Result<Result<Vec<u64>, &'static str>> {
    let unique_majors: Vec<u64> = {
        let mut seen = HashSet::new();
        raw_ids.iter().copied().filter(|id| seen.insert(*id)).collect()
    };

    if !major_selection_enabled {
        if unique_majors.is_empty() {
            return Ok(Ok(Vec::new()));
        }
    } else if unique_majors.is_empty() {
        let active_majors = Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .limit(2)
            .get()
            .await?;
        if active_majors.is_empty() {
            return Ok(Ok(Vec::new()));
        }
        if active_majors.len() == 1 {
            return Ok(Ok(vec![active_majors[0].id]));
        }
        return Ok(Err("Pilih minimal 1 jurusan / peminatan."));
    }

    if unique_majors.len() > max_choices.max(1) as usize {
        return Ok(Err("Jumlah pilihan jurusan melebihi batas maksimal jalur ini."));
    }

    let valid_major_count = Major::query()
        .filter(Major::id.is_in(&unique_majors) & Major::is_active.eq(true))
        .count()
        .await?;
    if valid_major_count != unique_majors.len() as u64 {
        return Ok(Err("Salah satu jurusan yang dipilih tidak tersedia."));
    }

    Ok(Ok(unique_majors))
}

pub async fn resolve_accepted_major_id(
    explicit_major_id: Option<u64>,
    registration_id: u64,
    major_selection_enabled: bool,
) -> laravel::Result<Option<u64>> {
    if let Some(id) = explicit_major_id.filter(|&id| id > 0) {
        return Ok(Some(id));
    }

    if let Some(choice) = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(registration_id))
        .order_by(RegistrationMajorChoice::priority.asc())
        .first()
        .await?
    {
        return Ok(Some(choice.major_id));
    }

    if major_selection_enabled {
        let active_majors = Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .limit(2)
            .get()
            .await?;
        if active_majors.len() == 1 {
            return Ok(Some(active_majors[0].id));
        }
    }

    Ok(None)
}

pub struct AcceptRegistrationOptions<'a> {
    pub actor_user_id: Option<u64>,
    pub accepted_major_id: Option<u64>,
    pub admin_note: Option<String>,
    pub allow_over_quota: bool,
    pub ip_address: Option<String>,
    pub audit_action: &'a str,
    pub audit_summary: String,
    pub send_whatsapp: bool,
}

/// Marks a registration as accepted, ensures `registration_number` & `reregistrations` row,
/// logs audit trail, sends in-app notification, and optionally queues WhatsApp acceptance alert.
pub async fn finalize_acceptance(
    school: &SchoolSetting,
    wave: &AdmissionWave,
    mut registration: Registration,
    opts: AcceptRegistrationOptions<'_>,
) -> laravel::Result<(Registration, Option<Major>)> {
    let admission_cfg = school.effective_admission_config();
    let before_status = registration.status.clone();

    let resolved_major = if let Some(mid) = opts.accepted_major_id {
        Major::find(mid).await?
    } else {
        None
    };

    let reg_number = if let Some(existing) = registration.registration_number.clone() {
        existing
    } else {
        let year = AcademicYear::find_or_fail(wave.academic_year_id).await?;
        generate_registration_number(&year.name, registration.id)
    };

    let next_status = if registration.status == "reregistered" {
        "reregistered".to_owned()
    } else {
        "accepted".to_owned()
    };
    let submitted_at = registration.submitted_at.or_else(|| Some(laravel::now().timestamp()));
    let verified_at = registration.verified_at.or_else(|| Some(laravel::now().timestamp()));
    let verified_by = registration.verified_by.or(opts.actor_user_id);

    update!(registration {
        registration_number: Some(reg_number.clone()),
        status: next_status.clone(),
        submitted_at: submitted_at,
        verified_at: verified_at,
        verified_by: verified_by,
        revision_note: None,
    })
    .await?;

    let clean_note = opts
        .admin_note
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let existing_rereg = Reregistration::query()
        .filter(Reregistration::registration_id.eq(registration.id))
        .first()
        .await?;

    if let Some(mut rr) = existing_rereg {
        let next_rr_status = if rr.status == "withdrawn" {
            "pending".to_owned()
        } else {
            rr.status.clone()
        };
        update!(rr {
            accepted_major_id: resolved_major.as_ref().map(|m| m.id),
            status: next_rr_status,
            admin_note: clean_note.clone().or(rr.admin_note.clone()),
        })
        .await?;
    } else {
        create!(Reregistration {
            registration_id: registration.id,
            accepted_major_id: resolved_major.as_ref().map(|m| m.id),
            status: "pending".to_owned(),
            admin_note: clean_note.clone(),
        })
        .await?;
    }

    let _ = rbac::record_audit(
        opts.actor_user_id,
        opts.audit_action,
        "Registration",
        Some(registration.id.to_string()),
        opts.audit_summary,
        Some(json!({ "status": before_status })),
        Some(json!({
            "status": next_status,
            "accepted_major_id": resolved_major.as_ref().map(|m| m.id),
            "accepted_major_code": resolved_major.as_ref().map(|m| m.code.as_str()),
            "allow_over_quota": opts.allow_over_quota,
            "admin_note": clean_note,
        })),
        opts.ip_address,
    )
    .await;

    let major_phrase = resolved_major
        .as_ref()
        .map(|m| format!(" di jurusan {} ({})", m.name, m.code))
        .unwrap_or_default();
    let rereg_hint = if admission_cfg.reregistration_module_enabled {
        " Silakan lakukan konfirmasi Daftar Ulang di Portal Calon Murid."
    } else {
        " Anda dapat mengunduh Surat Keterangan Lulus di Portal Calon Murid."
    };

    let _ = in_app_notifications::notify_applicant(in_app_notifications::ApplicantNotificationInput {
        user_id: registration.user_id,
        category: "selection_accepted",
        severity: "success",
        title: "Selamat! Pendaftaran Anda Diterima".to_owned(),
        body: format!("Pendaftaran {reg_number} dinyatakan DITERIMA{major_phrase}.{rereg_hint}"),
        action_url: Some("/portal".to_owned()),
        entity_type: Some("Registration"),
        entity_id: Some(registration.id),
    })
    .await;

    if opts.send_whatsapp
        && let Some(ref phone) = registration.phone_wa
    {
        let major_display = resolved_major
            .as_ref()
            .map(|m| format!("{} ({})", m.name, m.code))
            .unwrap_or_else(|| "Program Umum".to_owned());
        let fallback_tpl = if admission_cfg.reregistration_module_enabled {
            "Selamat {{name}}! Anda dinyatakan DITERIMA di {{school_name}} ({{major_name}}, No. {{registration_number}}). Silakan lakukan konfirmasi Daftar Ulang di Portal SPMB."
        } else {
            "Selamat {{name}}! Anda dinyatakan DITERIMA di {{school_name}} ({{major_name}}, No. {{registration_number}}). Silakan unduh Surat Keterangan Lulus di Portal SPMB."
        };
        let _ = jobs::queue_template_if_enabled(
            "selection_accepted",
            phone,
            &registration.full_name,
            Some(registration.id),
            &[
                ("name", &registration.full_name),
                ("school_name", &school.school_name),
                ("major_name", &major_display),
                ("registration_number", &reg_number),
            ],
            fallback_tpl,
        )
        .await;
    }

    Ok((registration, resolved_major))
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
