use laravel::crypt;
use laravel::http::client;
use laravel::model::update;
use laravel::time::ToSpan;
use serde_json::json;

use crate::actions::in_app_notifications;
use crate::models::{NotificationLog, SchoolSetting};

pub struct WhatsAppDeliveryOutcome {
    pub status: String,
    pub endpoint_url: Option<String>,
    pub http_status: Option<i32>,
    pub response_body: Option<String>,
    pub error_message: Option<String>,
}

#[allow(async_fn_in_trait)]
pub trait WhatsAppProvider {
    async fn send_text(&self, phone: &str, message: &str) -> WhatsAppDeliveryOutcome;
}

pub struct OpenWaProvider {
    pub enabled: bool,
    pub base_url: Option<String>,
    pub endpoint_send_text: String,
    pub api_key: Option<String>,
    pub auth_mode: String,
    pub session_name: Option<String>,
    pub timeout_seconds: i32,
}

impl OpenWaProvider {
    pub fn from_settings(school: &SchoolSetting) -> Self {
        let base_url = school
            .openwa_base_url
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| std::env::var("OPENWA_BASE_URL").ok().filter(|s| !s.trim().is_empty()));

        let db_key = school
            .openwa_api_key_encrypted
            .as_deref()
            .and_then(|enc| crypt::decrypt_string(enc).ok())
            .filter(|s| !s.trim().is_empty());

        let api_key = db_key.or_else(|| std::env::var("OPENWA_API_KEY").ok().filter(|s| !s.trim().is_empty()));

        Self {
            enabled: school.openwa_enabled,
            base_url,
            endpoint_send_text: school.openwa_endpoint_send_text.clone(),
            api_key,
            auth_mode: school.openwa_auth_mode.clone(),
            session_name: school.openwa_session_name.clone().filter(|s| !s.trim().is_empty()),
            timeout_seconds: school.openwa_timeout_seconds.clamp(3, 60),
        }
    }
}

/// Normalizes Indonesian local phone numbers (`0812...`, `+62812...`) into OpenWA `chatId` (`62812...@c.us`).
pub fn normalize_openwa_chat_id(phone: &str) -> String {
    let trimmed = phone.trim();
    if trimmed.ends_with("@c.us") || trimmed.ends_with("@g.us") {
        return trimmed.to_owned();
    }

    let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
    let normalized = if let Some(rest) = digits.strip_prefix('0') {
        format!("62{rest}")
    } else if digits.starts_with("62") {
        digits
    } else if !digits.is_empty() {
        format!("62{digits}")
    } else {
        String::new()
    };

    format!("{normalized}@c.us")
}

pub fn render_template(body: &str, vars: &[(&str, &str)]) -> String {
    let mut rendered = body.to_owned();
    for &(key, value) in vars {
        rendered = rendered.replace(&format!("{{{{{key}}}}}"), value);
    }
    rendered
}

impl WhatsAppProvider for OpenWaProvider {
    async fn send_text(&self, phone: &str, message: &str) -> WhatsAppDeliveryOutcome {
        if !self.enabled {
            return WhatsAppDeliveryOutcome {
                status: "skipped".to_owned(),
                endpoint_url: None,
                http_status: None,
                response_body: None,
                error_message: Some("Integrasi OpenWA sedang dinonaktifkan.".to_owned()),
            };
        }

        let Some(ref base) = self.base_url else {
            return WhatsAppDeliveryOutcome {
                status: "failed".to_owned(),
                endpoint_url: None,
                http_status: None,
                response_body: None,
                error_message: Some("OPENWA_BASE_URL belum dikonfigurasi.".to_owned()),
            };
        };

        let endpoint_path = if self.endpoint_send_text.starts_with('/') {
            self.endpoint_send_text.clone()
        } else {
            format!("/{}", self.endpoint_send_text)
        };
        let url = format!("{}{}", base.trim_end_matches('/'), endpoint_path);
        let chat_id = normalize_openwa_chat_id(phone);

        // Compatible with both standard @open-wa/wa-automate Easy API (`args: { to, content }`)
        // and custom OpenWA gateway wrappers (`to` / `chatId` / `message` / optional `session`).
        let mut payload = json!({
            "args": {
                "to": chat_id,
                "content": message,
            },
            "to": chat_id,
            "chatId": chat_id,
            "message": message,
        });
        if let (Some(session), Some(obj)) = (self.session_name.as_deref(), payload.as_object_mut()) {
            obj.insert("session".to_owned(), json!(session));
        }

        let mut req = client::post(&url)
            .timeout((self.timeout_seconds as i64).seconds())
            .accept_json()
            .json(payload);

        if let Some(ref key) = self.api_key {
            match self.auth_mode.as_str() {
                "api_key" => {
                    req = req.header("api_key", key);
                }
                "bearer" => {
                    req = req.token(key);
                }
                "x_api_key" => {
                    req = req.header("x-api-key", key);
                }
                "none" => {}
                _ => {
                    req = req.header("api_key", key).token(key);
                }
            }
        }

        match req.await {
            Ok(response) => {
                let status_code = response.status().as_u16() as i32;
                let body_snippet: String = response.text().chars().take(1000).collect();

                if response.successful() {
                    WhatsAppDeliveryOutcome {
                        status: "sent".to_owned(),
                        endpoint_url: Some(url),
                        http_status: Some(status_code),
                        response_body: Some(body_snippet),
                        error_message: None,
                    }
                } else {
                    WhatsAppDeliveryOutcome {
                        status: "failed".to_owned(),
                        endpoint_url: Some(url),
                        http_status: Some(status_code),
                        response_body: Some(body_snippet.clone()),
                        error_message: Some(format!("HTTP {status_code}: {body_snippet}")),
                    }
                }
            }
            Err(err) => WhatsAppDeliveryOutcome {
                status: "failed".to_owned(),
                endpoint_url: Some(url),
                http_status: None,
                response_body: None,
                error_message: Some(err.to_string()),
            },
        }
    }
}

pub async fn deliver_logged_message(log_id: u64) -> laravel::Result<()> {
    let mut log = NotificationLog::find_or_fail(log_id).await?;
    let school = SchoolSetting::current().await?;
    let provider = OpenWaProvider::from_settings(&school);

    let outcome = provider.send_text(&log.recipient_phone, &log.message_body).await;

    let sent_at = if outcome.status == "sent" {
        Some(laravel::now().timestamp())
    } else {
        None
    };

    let failed_msg = if outcome.status == "failed" {
        Some(outcome.error_message.clone())
    } else {
        None
    };

    update!(log {
        status: outcome.status,
        endpoint_url: outcome.endpoint_url,
        http_status: outcome.http_status,
        response_body: outcome.response_body,
        error_message: outcome.error_message,
        sent_at: sent_at,
    })
    .await?;

    if let Some(err_opt) = failed_msg {
        let _ = in_app_notifications::notify_openwa_failure_throttled(&log.recipient_phone, err_opt.as_deref()).await;
    }

    Ok(())
}
