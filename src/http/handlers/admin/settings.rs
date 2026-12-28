use laravel::auth::Authenticated;
use laravel::crypt;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::jobs;
use crate::models::{
    AdmissionWorkflowConfig, NewApplicantWaConfig, NotificationLog, NotificationTemplate, PortalContent, SchoolSetting,
    User,
};
use crate::support::{datetime, digits};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateSchoolSettingsInput {
    #[validate(max_length(120))]
    pub app_name: Option<String>,
    #[validate(required, max_length(200))]
    pub school_name: String,
    #[validate(max_length(32))]
    pub npsn: Option<String>,
    #[validate(required, max_length(16))]
    pub school_level: String,
    #[validate(max_length(1000))]
    pub address: Option<String>,
    #[validate(max_length(32))]
    pub phone: Option<String>,
    #[validate(email, max_length(150))]
    pub email: Option<String>,
    #[validate(max_length(150))]
    pub website: Option<String>,
    #[validate(max_length(16))]
    pub regional_locale: Option<String>,
    #[validate(max_length(64))]
    pub timezone: Option<String>,
    #[validate(max_length(32))]
    pub date_format: Option<String>,
    pub use_24_hour_clock: Option<bool>,
    #[validate(required, max_length(16))]
    pub default_theme_mode: String,
    #[serde(default)]
    pub enforce_global_theme: bool,
    #[serde(default)]
    pub payment_module_enabled: bool,
    #[serde(default)]
    pub openwa_enabled: bool,
    #[serde(default)]
    pub admin_wa_otp_enabled: bool,
    #[serde(default)]
    pub admin_wa_password_reset_enabled: bool,
    #[validate(max_length(255))]
    pub openwa_base_url: Option<String>,
    #[validate(required, max_length(120))]
    pub openwa_endpoint_send_text: String,
    #[validate(max_length(500))]
    pub openwa_api_key: Option<String>,
    #[serde(default)]
    pub clear_openwa_api_key: bool,
    #[validate(max_length(32))]
    pub openwa_auth_mode: Option<String>,
    #[validate(max_length(64))]
    pub openwa_session_name: Option<String>,
    pub openwa_timeout_seconds: Option<i32>,
    #[serde(default)]
    pub notify_new_applicant_enabled: bool,
    pub notify_on_register: Option<bool>,
    pub notify_on_submit: Option<bool>,
    pub notify_on_manual_create: Option<bool>,
    #[validate(max_length(1500))]
    pub notify_recipient_phones_text: Option<String>,
    #[serde(default)]
    pub notify_send_to_group: bool,
    #[validate(max_length(1500))]
    pub notify_group_ids_text: Option<String>,
    #[validate(max_length(32))]
    pub admission_flow_mode: Option<String>,
    pub selection_module_enabled: Option<bool>,
    pub announcement_feature_enabled: Option<bool>,
    pub reregistration_module_enabled: Option<bool>,
    pub strict_quota_enforcement: Option<bool>,
    pub major_selection_enabled: Option<bool>,
    pub allow_accept_from_draft: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateNotificationTemplateInput {
    #[validate(required, max_length(2000))]
    pub body_template: String,
    #[serde(default)]
    pub is_active: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TestOpenWaInput {
    #[validate(required, max_length(40))]
    pub phone: String,
    #[validate(required, max_length(500))]
    pub message: String,
}

pub async fn edit() -> laravel::Result<Page> {
    let settings = SchoolSetting::current().await?;
    let has_db_key = settings
        .openwa_api_key_encrypted
        .as_deref()
        .is_some_and(|s| !s.trim().is_empty());
    let has_env_key = std::env::var("OPENWA_API_KEY")
        .ok()
        .is_some_and(|s| !s.trim().is_empty());
    let key_source = if has_db_key {
        "database"
    } else if has_env_key {
        "env"
    } else {
        "none"
    };

    let (notification_logs, notification_templates, portal_content) = tokio::try_join!(
        NotificationLog::query()
            .order_by(NotificationLog::id.desc())
            .limit(20)
            .get(),
        NotificationTemplate::query()
            .order_by(NotificationTemplate::id.asc())
            .get(),
        PortalContent::current(),
    )?;

    let school_logo_url = settings.school_logo_url();
    let app_logo_url = settings.app_logo_url();

    Ok(inertia::render(
        "Admin/Settings/Edit",
        props! {
            settings => settings,
            announcementFeatureEnabled => portal_content.announcement_feature_enabled,
            schoolLogoUrl => school_logo_url,
            appLogoUrl => app_logo_url,
            openwaKeyStatus => json!({
                "configured": has_db_key || has_env_key,
                "hasDbKey": has_db_key,
                "source": key_source,
            }),
            notificationLogs => notification_logs,
            notificationTemplates => notification_templates,
        },
    ))
}

pub async fn update_template(
    Authenticated(actor): Authenticated<User>,
    mut notification_template: NotificationTemplate,
    input: ValidRequest<UpdateNotificationTemplateInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    update!(notification_template {
        body_template: form.body_template,
        is_active: form.is_active,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "settings.openwa_template_update",
        "NotificationTemplate",
        Some(notification_template.id.to_string()),
        format!("Memperbarui template WhatsApp '{}'", notification_template.code),
        None,
        Some(json!({ "code": notification_template.code, "is_active": notification_template.is_active })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Template pesan '{}' berhasil disimpan.", notification_template.name),
    )?;

    Ok(redirect!(edit))
}

pub async fn test_openwa(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<TestOpenWaInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let (target, is_group) = match digits::normalize_wa_target(&form.phone) {
        Ok(res) => res,
        Err(msg) => invalid!(phone => msg),
    };
    let recipient_label = if is_group {
        "Uji Grup WA Panitia"
    } else {
        actor.name.as_str()
    };

    let log = jobs::queue_whatsapp_message(
        Some("manual_test"),
        &target,
        Some(recipient_label),
        None,
        form.message.clone(),
    )
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "settings.openwa_test",
        "NotificationLog",
        Some(log.id.to_string()),
        format!(
            "Uji kirim OpenWA ke {} ({})",
            target,
            if is_group { "grup" } else { "nomor pribadi" }
        ),
        None,
        Some(json!({ "target": target, "is_group": is_group, "log_id": log.id })),
        Some(request.ip().to_string()),
    )
    .await;

    let kind_text = if is_group { "grup WA" } else { "nomor" };
    inertia::flash(
        "toast",
        format!(
            "Pesan uji OpenWA ke {kind_text} {target} telah dimasukkan ke antrean (Log #{}). Periksa status pengiriman pada tabel Log Notifikasi.",
            log.id
        ),
    )?;

    Ok(redirect!(edit))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UpdateSchoolSettingsInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let mut settings = SchoolSetting::current().await?;

    let prev_notify = settings.effective_new_applicant_wa_config();
    let prev_admission = settings.effective_admission_config();
    let before = json!({
        "school_name": settings.school_name,
        "default_theme_mode": settings.default_theme_mode,
        "enforce_global_theme": settings.enforce_global_theme,
        "payment_module_enabled": settings.payment_module_enabled,
        "admission_config": prev_admission,
        "openwa_enabled": settings.openwa_enabled,
        "admin_wa_otp_enabled": settings.admin_wa_otp_enabled,
        "admin_wa_password_reset_enabled": settings.admin_wa_password_reset_enabled,
        "notify_new_applicant_enabled": prev_notify.enabled,
        "notify_recipient_count": prev_notify.recipient_phones.len(),
        "notify_send_to_group": prev_notify.send_to_group,
        "notify_group_count": prev_notify.group_ids.len(),
    });

    let school_level = match form.school_level.trim() {
        "SD" => "SD",
        "MI" => "MI",
        "SMP" => "SMP",
        "MTs" => "MTs",
        "SMA" => "SMA",
        "MA" => "MA",
        "SMK" => "SMK",
        "Pesantren" => "Pesantren",
        "PKBM" => "PKBM",
        _ => "Umum",
    }
    .to_owned();

    let default_theme_mode = match form.default_theme_mode.as_str() {
        "dark" => "dark",
        "system" => "system",
        _ => "light",
    }
    .to_owned();

    let openwa_auth_mode = match form.openwa_auth_mode.as_deref().unwrap_or("both") {
        "api_key" => "api_key",
        "bearer" => "bearer",
        "x_api_key" => "x_api_key",
        "none" => "none",
        _ => "both",
    }
    .to_owned();

    let openwa_timeout_seconds = form.openwa_timeout_seconds.unwrap_or(15).clamp(3, 60);

    let next_encrypted_key = if form.clear_openwa_api_key {
        None
    } else if let Some(raw_key) = form.openwa_api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
        Some(crypt::encrypt_string(raw_key)?)
    } else {
        settings.openwa_api_key_encrypted.clone()
    };

    let openwa_session_name = form
        .openwa_session_name
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty());

    let app_name = form
        .app_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&settings.app_name)
        .to_owned();
    let regional_locale =
        datetime::normalize_locale(form.regional_locale.as_deref().unwrap_or(&settings.regional_locale));
    let timezone = datetime::normalize_timezone(form.timezone.as_deref().unwrap_or(&settings.timezone));
    let date_format = datetime::normalize_date_format(
        form.date_format.as_deref().unwrap_or(&settings.date_format),
        &regional_locale,
    );
    let use_24_hour_clock = form.use_24_hour_clock.unwrap_or(settings.use_24_hour_clock);

    let clean_npsn = match digits::validate_optional_digits(form.npsn.as_deref(), "NPSN", 8, 8) {
        Ok(v) => v,
        Err(msg) => invalid!(npsn => msg),
    };
    let clean_school_phone =
        match digits::validate_optional_digits(form.phone.as_deref(), "Nomor Telepon Sekolah", 7, 15) {
            Ok(v) => v,
            Err(msg) => invalid!(phone => msg),
        };

    let recipient_phones = match digits::parse_notify_phones_list(form.notify_recipient_phones_text.as_deref()) {
        Ok(list) => list,
        Err(msg) => invalid!(notify_recipient_phones_text => msg),
    };
    let group_ids = match digits::parse_notify_group_ids_list(form.notify_group_ids_text.as_deref()) {
        Ok(list) => list,
        Err(msg) => invalid!(notify_group_ids_text => msg),
    };

    if form.notify_new_applicant_enabled {
        let has_group_target = form.notify_send_to_group && !group_ids.is_empty();
        if recipient_phones.is_empty() && !has_group_target {
            if form.notify_send_to_group {
                invalid!(notify_group_ids_text => "Masukkan minimal 1 nomor WA penerima atau 1 ID grup WhatsApp saat notifikasi pendaftar baru diaktifkan.");
            }
            invalid!(notify_recipient_phones_text => "Masukkan minimal 1 nomor WA penerima (atau aktifkan opsi kirim ke grup dan isi ID grup).");
        }
    }

    let next_notify_cfg = NewApplicantWaConfig {
        enabled: form.notify_new_applicant_enabled,
        notify_on_register: form.notify_on_register.unwrap_or(prev_notify.notify_on_register),
        notify_on_submit: form.notify_on_submit.unwrap_or(prev_notify.notify_on_submit),
        notify_on_manual_create: form
            .notify_on_manual_create
            .unwrap_or(prev_notify.notify_on_manual_create),
        recipient_phones,
        send_to_group: form.notify_send_to_group,
        group_ids,
    };

    let next_admission_cfg = AdmissionWorkflowConfig {
        flow_mode: form
            .admission_flow_mode
            .as_deref()
            .unwrap_or(&prev_admission.flow_mode)
            .to_owned(),
        selection_module_enabled: form
            .selection_module_enabled
            .unwrap_or(prev_admission.selection_module_enabled),
        reregistration_module_enabled: form
            .reregistration_module_enabled
            .unwrap_or(prev_admission.reregistration_module_enabled),
        strict_quota_enforcement: form
            .strict_quota_enforcement
            .unwrap_or(prev_admission.strict_quota_enforcement),
        major_selection_enabled: form
            .major_selection_enabled
            .unwrap_or(prev_admission.major_selection_enabled),
        allow_accept_from_draft: form
            .allow_accept_from_draft
            .unwrap_or(prev_admission.allow_accept_from_draft),
    }
    .normalized();

    update!(settings {
        app_name: app_name,
        school_name: form.school_name,
        npsn: clean_npsn,
        school_level,
        address: form.address,
        phone: clean_school_phone,
        email: form.email,
        website: form.website,
        regional_locale: regional_locale,
        timezone: timezone,
        date_format: date_format,
        use_24_hour_clock: use_24_hour_clock,
        default_theme_mode,
        enforce_global_theme: form.enforce_global_theme,
        payment_module_enabled: form.payment_module_enabled,
        openwa_enabled: form.openwa_enabled,
        admin_wa_otp_enabled: form.admin_wa_otp_enabled,
        admin_wa_password_reset_enabled: form.admin_wa_password_reset_enabled,
        openwa_base_url: form.openwa_base_url,
        openwa_endpoint_send_text: form.openwa_endpoint_send_text,
        openwa_api_key_encrypted: next_encrypted_key,
        openwa_auth_mode: openwa_auth_mode,
        openwa_session_name: openwa_session_name,
        openwa_timeout_seconds: openwa_timeout_seconds,
        new_applicant_wa_config_json: Some(next_notify_cfg.clone()),
        admission_config_json: Some(next_admission_cfg.clone()),
    })
    .await?;

    if let Some(announcement_enabled) = form.announcement_feature_enabled {
        let mut portal = PortalContent::current().await?;
        if portal.announcement_feature_enabled != announcement_enabled {
            update!(portal {
                announcement_feature_enabled: announcement_enabled,
            })
            .await?;
        }
    }

    rbac::record_audit(
        Some(actor.id),
        "settings.update",
        "SchoolSetting",
        Some(settings.id.to_string()),
        "Memperbarui pengaturan sekolah, alur penerimaan, tema, biaya pendaftaran, dan OpenWA",
        Some(before),
        Some(json!({
            "school_name": settings.school_name,
            "default_theme_mode": settings.default_theme_mode,
            "enforce_global_theme": settings.enforce_global_theme,
            "payment_module_enabled": settings.payment_module_enabled,
            "admission_config": next_admission_cfg,
            "openwa_enabled": settings.openwa_enabled,
            "admin_wa_otp_enabled": settings.admin_wa_otp_enabled,
            "admin_wa_password_reset_enabled": settings.admin_wa_password_reset_enabled,
            "notify_new_applicant_enabled": next_notify_cfg.enabled,
            "notify_on_register": next_notify_cfg.notify_on_register,
            "notify_on_submit": next_notify_cfg.notify_on_submit,
            "notify_on_manual_create": next_notify_cfg.notify_on_manual_create,
            "notify_recipient_count": next_notify_cfg.recipient_phones.len(),
            "notify_send_to_group": next_notify_cfg.send_to_group,
            "notify_group_count": next_notify_cfg.group_ids.len(),
        })),
        Some(request.ip().to_string()),
    )
    .await?;

    inertia::flash("toast", "Pengaturan sistem berhasil disimpan.")?;

    Ok(redirect!(edit))
}
