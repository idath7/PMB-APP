use laravel::model::create;
use laravel::queue::{Queueable, job};

use crate::actions::whatsapp;
use crate::models::{NotificationLog, NotificationTemplate, SchoolSetting};
use crate::support::datetime::{RegionalDateTimeConfig, format_now};

pub const ADMIN_NEW_APPLICANT_TEMPLATE_CODE: &str = "admin_new_applicant_alert";
pub const DEFAULT_ADMIN_NEW_APPLICANT_TEMPLATE: &str = "*Notifikasi SPMB — {{event_label}}*\n\nNama: *{{name}}*\nAsal Sekolah: {{previous_school}}\nNo. WA: {{phone_wa}}\nNo. Daftar: {{registration_number}}\nJalur / Jurusan: {{track_name}} / {{major_name}}\nStatus: {{status_label}}\nWaktu: {{submitted_at}}\n\nSilakan periksa detail pendaftar di Panel Panitia {{school_name}}.";

pub struct NewApplicantAlertPayload<'a> {
    pub event_kind: &'a str, // "register" | "submit" | "manual_create"
    pub registration_id: Option<u64>,
    pub full_name: &'a str,
    pub previous_school: Option<&'a str>,
    pub phone_wa: Option<&'a str>,
    pub registration_number: Option<&'a str>,
    pub track_name: Option<&'a str>,
    pub major_name: Option<&'a str>,
    pub status_label: &'a str,
}

#[derive(Queueable)]
pub struct SendWhatsAppJob {
    pub log_id: u64,
}

#[job]
impl SendWhatsAppJob {
    pub async fn handle(self) -> laravel::Result<()> {
        whatsapp::deliver_logged_message(self.log_id).await
    }
}

pub async fn queue_whatsapp_message(
    template_code: Option<&str>,
    recipient_phone: &str,
    recipient_name: Option<&str>,
    registration_id: Option<u64>,
    message_body: String,
) -> laravel::Result<NotificationLog> {
    let log = create!(NotificationLog {
        channel: "whatsapp".to_owned(),
        template_code: template_code.map(str::to_owned),
        recipient_phone: recipient_phone.to_owned(),
        recipient_name: recipient_name.map(str::to_owned),
        registration_id,
        message_body,
        provider: "openwa".to_owned(),
        status: "queued".to_owned(),
    })
    .await?;

    SendWhatsAppJob { log_id: log.id }.dispatch().await?;

    Ok(log)
}

pub async fn queue_template_if_enabled(
    template_code: &str,
    recipient_phone: &str,
    recipient_name: &str,
    registration_id: Option<u64>,
    vars: &[(&str, &str)],
    fallback_message: &str,
) -> laravel::Result<Option<NotificationLog>> {
    let school = SchoolSetting::current().await?;
    if !school.openwa_enabled || recipient_phone.trim().is_empty() {
        return Ok(None);
    }

    let body = if let Some(tpl) = NotificationTemplate::query()
        .filter(NotificationTemplate::code.eq(template_code) & NotificationTemplate::is_active.eq(true))
        .first()
        .await?
    {
        whatsapp::render_template(&tpl.body_template, vars)
    } else {
        whatsapp::render_template(fallback_message, vars)
    };

    let log = queue_whatsapp_message(
        Some(template_code),
        recipient_phone,
        Some(recipient_name),
        registration_id,
        body,
    )
    .await?;

    Ok(Some(log))
}

/// Dispatches asynchronous WhatsApp alerts to configured committee phone numbers and/or OpenWA groups
/// whenever a new applicant registers, submits a complete form, or is added manually by staff.
pub async fn notify_committee_new_applicant(
    school: &SchoolSetting,
    payload: NewApplicantAlertPayload<'_>,
) -> laravel::Result<usize> {
    if !school.openwa_enabled {
        return Ok(0);
    }

    let cfg = school.effective_new_applicant_wa_config();
    if !cfg.enabled {
        return Ok(0);
    }

    let (should_send, event_label) = match payload.event_kind {
        "register" => (cfg.notify_on_register, "Pendaftar Baru (Akun Awal)"),
        "submit" => (cfg.notify_on_submit, "Formulir Baru Terkirim"),
        "manual_create" => (cfg.notify_on_manual_create, "Pendaftar Baru (Input Panitia)"),
        _ => (false, ""),
    };
    if !should_send {
        return Ok(0);
    }

    // Deduplicate using normalized chat ID so `0812...` and `62812...` never queue duplicates
    let mut targets: Vec<(String, &'static str)> = Vec::new();
    let mut seen_chat_ids: Vec<String> = Vec::new();

    for phone in &cfg.recipient_phones {
        let trimmed = phone.trim();
        if trimmed.is_empty() {
            continue;
        }
        let chat_id = whatsapp::normalize_openwa_chat_id(trimmed);
        if !chat_id.is_empty() && !seen_chat_ids.contains(&chat_id) {
            seen_chat_ids.push(chat_id);
            targets.push((trimmed.to_owned(), "Panitia SPMB"));
        }
    }

    if cfg.send_to_group {
        for gid in &cfg.group_ids {
            let trimmed = gid.trim();
            if trimmed.is_empty() {
                continue;
            }
            let chat_id = if trimmed.ends_with("@g.us") {
                trimmed.to_owned()
            } else {
                format!("{trimmed}@g.us")
            };
            if !seen_chat_ids.contains(&chat_id) {
                seen_chat_ids.push(chat_id.clone());
                targets.push((chat_id, "Grup WA Panitia"));
            }
        }
    }

    if targets.is_empty() {
        return Ok(0);
    }

    let template_body = match NotificationTemplate::query()
        .filter(NotificationTemplate::code.eq(ADMIN_NEW_APPLICANT_TEMPLATE_CODE))
        .first()
        .await?
    {
        Some(tpl) if !tpl.is_active => return Ok(0),
        Some(tpl) => tpl.body_template,
        None => DEFAULT_ADMIN_NEW_APPLICANT_TEMPLATE.to_owned(),
    };

    let regional = RegionalDateTimeConfig::from_school(school);
    let submitted_at = format_now(&regional);
    let previous_school = payload
        .previous_school
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("-");
    let phone_wa = payload.phone_wa.map(str::trim).filter(|s| !s.is_empty()).unwrap_or("-");
    let reg_number = payload
        .registration_number
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Belum Terbit (Draft)");
    let track_name = payload
        .track_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("-");
    let major_name = payload
        .major_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("-");

    let message = whatsapp::render_template(
        &template_body,
        &[
            ("event_label", event_label),
            ("name", payload.full_name),
            ("school_name", &school.school_name),
            ("previous_school", previous_school),
            ("phone_wa", phone_wa),
            ("registration_number", reg_number),
            ("track_name", track_name),
            ("major_name", major_name),
            ("status_label", payload.status_label),
            ("submitted_at", &submitted_at),
        ],
    );

    let mut queued = 0usize;
    for (target, label) in targets {
        if queue_whatsapp_message(
            Some(ADMIN_NEW_APPLICANT_TEMPLATE_CODE),
            &target,
            Some(label),
            payload.registration_id,
            message.clone(),
        )
        .await
        .is_ok()
        {
            queued += 1;
        }
    }

    Ok(queued)
}
