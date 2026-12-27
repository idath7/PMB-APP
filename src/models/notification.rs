use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "notification_templates")]
pub struct NotificationTemplate {
    pub id: u64,
    pub code: String,
    pub name: String,
    #[default]
    pub channel: String,
    pub body_template: String,
    #[default]
    pub is_active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "notification_logs")]
pub struct NotificationLog {
    pub id: u64,
    #[default]
    pub channel: String,
    pub template_code: Option<String>,
    pub recipient_phone: String,
    pub recipient_name: Option<String>,
    pub registration_id: Option<u64>,
    pub message_body: String,
    #[default]
    pub provider: String,
    pub endpoint_url: Option<String>,
    #[default]
    pub status: String,
    pub http_status: Option<i32>,
    pub response_body: Option<String>,
    pub error_message: Option<String>,
    pub sent_at: Option<Timestamp>,
    pub created_at: Timestamp,
}

#[model(table = "app_notifications")]
pub struct AppNotification {
    pub id: u64,
    pub user_id: u64,
    #[default]
    pub audience: String,
    #[default]
    pub category: String,
    #[default]
    pub severity: String,
    pub title: String,
    pub body: String,
    pub action_url: Option<String>,
    pub entity_type: Option<String>,
    pub entity_id: Option<u64>,
    pub read_at: Option<Timestamp>,
    pub created_at: Timestamp,
}
