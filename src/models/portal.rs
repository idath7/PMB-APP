use laravel::db;
use laravel::model::{create, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::SchoolSetting;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct FormFieldOption {
    pub value: String,
    pub label: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct FormFieldOptionList(pub Vec<FormFieldOption>);

#[model(table = "form_fields")]
pub struct FormField {
    pub id: u64,
    #[default]
    pub section: String,
    pub field_key: String,
    pub label: String,
    #[default]
    pub field_type: String,
    #[default]
    pub column_width: String,
    pub input_mask: Option<String>,
    pub min_length: Option<i32>,
    pub max_length: Option<i32>,
    pub default_value: Option<String>,
    pub placeholder: Option<String>,
    pub help_text: Option<String>,
    pub options_json: Option<FormFieldOptionList>,
    #[default]
    pub is_system: bool,
    #[default]
    pub is_locked: bool,
    #[default]
    pub is_required: bool,
    #[default]
    pub is_visible: bool,
    #[default]
    pub sort_order: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

struct DefaultSystemField {
    section: &'static str,
    field_key: &'static str,
    label: &'static str,
    field_type: &'static str,
    column_width: &'static str,
    input_mask: Option<&'static str>,
    min_length: Option<i32>,
    max_length: Option<i32>,
    placeholder: Option<&'static str>,
    help_text: Option<&'static str>,
    is_locked: bool,
    is_required: bool,
    sort_order: i32,
}

const DEFAULT_SYSTEM_FIELDS: &[DefaultSystemField] = &[
    DefaultSystemField {
        section: "biodata",
        field_key: "full_name",
        label: "Nama Lengkap Calon Murid",
        field_type: "text",
        column_width: "half",
        input_mask: None,
        min_length: Some(3),
        max_length: Some(150),
        placeholder: Some("Sesuai Ijazah / Kartu Keluarga"),
        help_text: None,
        is_locked: true,
        is_required: true,
        sort_order: 5,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "nisn",
        label: "NISN",
        field_type: "digits",
        column_width: "third",
        input_mask: Some("nisn"),
        min_length: Some(10),
        max_length: Some(10),
        placeholder: Some("10 digit angka NISN"),
        help_text: Some("Masukkan tepat 10 digit angka NISN tanpa spasi."),
        is_locked: false,
        is_required: true,
        sort_order: 8,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "nik",
        label: "NIK (Nomor Induk Kependudukan)",
        field_type: "digits",
        column_width: "third",
        input_mask: Some("nik"),
        min_length: Some(16),
        max_length: Some(16),
        placeholder: Some("16 digit angka NIK"),
        help_text: Some("Sesuai Kartu Keluarga (16 digit angka)."),
        is_locked: false,
        is_required: false,
        sort_order: 10,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "gender",
        label: "Jenis Kelamin",
        field_type: "select",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: None,
        placeholder: Some("Pilih jenis kelamin"),
        help_text: None,
        is_locked: true,
        is_required: true,
        sort_order: 15,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "religion",
        label: "Agama",
        field_type: "select",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: None,
        placeholder: Some("Pilih agama"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 20,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "birth_place",
        label: "Tempat Lahir",
        field_type: "text",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: Some(100),
        placeholder: Some("Kota / Kabupaten lahir"),
        help_text: None,
        is_locked: true,
        is_required: true,
        sort_order: 25,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "birth_date",
        label: "Tanggal Lahir",
        field_type: "date",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: None,
        placeholder: Some("Pilih tanggal lahir"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 30,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "phone_wa",
        label: "Nomor WhatsApp Aktif",
        field_type: "phone",
        column_width: "third",
        input_mask: Some("phone_wa"),
        min_length: Some(9),
        max_length: Some(15),
        placeholder: Some("08xxxxxxxxxx"),
        help_text: Some("Hanya angka, digunakan untuk notifikasi & login."),
        is_locked: true,
        is_required: true,
        sort_order: 35,
    },
    DefaultSystemField {
        section: "biodata",
        field_key: "address_full",
        label: "Alamat Lengkap (Sesuai KK / Domisili)",
        field_type: "textarea",
        column_width: "full",
        input_mask: None,
        min_length: None,
        max_length: Some(1000),
        placeholder: Some("Jalan, RT/RW, Desa/Kelurahan, Kecamatan"),
        help_text: None,
        is_locked: true,
        is_required: true,
        sort_order: 40,
    },
    DefaultSystemField {
        section: "asal_sekolah",
        field_key: "previous_school_name",
        label: "Asal Sekolah (SMP/MTs)",
        field_type: "text",
        column_width: "half",
        input_mask: None,
        min_length: Some(3),
        max_length: Some(150),
        placeholder: Some("Contoh: SMP Negeri 1 Nusantara"),
        help_text: None,
        is_locked: true,
        is_required: true,
        sort_order: 5,
    },
    DefaultSystemField {
        section: "asal_sekolah",
        field_key: "previous_school_npsn",
        label: "NPSN Sekolah Asal",
        field_type: "digits",
        column_width: "third",
        input_mask: Some("npsn"),
        min_length: Some(8),
        max_length: Some(8),
        placeholder: Some("8 digit angka NPSN"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 10,
    },
    DefaultSystemField {
        section: "asal_sekolah",
        field_key: "graduation_year",
        label: "Tahun Lulus",
        field_type: "digits",
        column_width: "third",
        input_mask: Some("year"),
        min_length: Some(4),
        max_length: Some(4),
        placeholder: Some("Contoh: 2026"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 20,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "father_name",
        label: "Nama Ayah Kandung",
        field_type: "text",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: Some(150),
        placeholder: Some("Nama lengkap ayah"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 10,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "father_phone",
        label: "Nomor HP / WhatsApp Ayah",
        field_type: "phone",
        column_width: "third",
        input_mask: Some("phone_wa"),
        min_length: Some(9),
        max_length: Some(15),
        placeholder: Some("08xxxxxxxxxx"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 20,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "father_job",
        label: "Pekerjaan Ayah",
        field_type: "text",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: Some(100),
        placeholder: Some("Contoh: Karyawan Swasta / Petani"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 30,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "mother_name",
        label: "Nama Ibu Kandung",
        field_type: "text",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: Some(150),
        placeholder: Some("Nama lengkap ibu"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 40,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "mother_phone",
        label: "Nomor HP / WhatsApp Ibu",
        field_type: "phone",
        column_width: "third",
        input_mask: Some("phone_wa"),
        min_length: Some(9),
        max_length: Some(15),
        placeholder: Some("08xxxxxxxxxx"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 50,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "mother_job",
        label: "Pekerjaan Ibu",
        field_type: "text",
        column_width: "third",
        input_mask: None,
        min_length: None,
        max_length: Some(100),
        placeholder: Some("Contoh: Ibu Rumah Tangga / PNS"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 60,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "guardian_name",
        label: "Nama Wali (Opsional)",
        field_type: "text",
        column_width: "half",
        input_mask: None,
        min_length: None,
        max_length: Some(150),
        placeholder: Some("Isi bila tinggal bersama wali"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 70,
    },
    DefaultSystemField {
        section: "orang_tua",
        field_key: "guardian_phone",
        label: "Nomor HP Wali (Opsional)",
        field_type: "phone",
        column_width: "half",
        input_mask: Some("phone_wa"),
        min_length: Some(9),
        max_length: Some(15),
        placeholder: Some("08xxxxxxxxxx"),
        help_text: None,
        is_locked: false,
        is_required: false,
        sort_order: 80,
    },
];

impl FormField {
    pub async fn ensure_defaults() -> laravel::Result<Vec<Self>> {
        let existing = Self::query()
            .order_by(Self::section.asc())
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .get()
            .await?;

        let existing_keys: std::collections::HashSet<String> = existing.iter().map(|f| f.field_key.clone()).collect();

        let mut inserted_any = false;
        for def in DEFAULT_SYSTEM_FIELDS {
            if existing_keys.contains(def.field_key) {
                continue;
            }
            inserted_any = true;
            create!(FormField {
                section: def.section.to_owned(),
                field_key: def.field_key.to_owned(),
                label: def.label.to_owned(),
                field_type: def.field_type.to_owned(),
                column_width: def.column_width.to_owned(),
                input_mask: def.input_mask.map(ToOwned::to_owned),
                min_length: def.min_length,
                max_length: def.max_length,
                placeholder: def.placeholder.map(ToOwned::to_owned),
                help_text: def.help_text.map(ToOwned::to_owned),
                is_system: true,
                is_locked: def.is_locked,
                is_required: def.is_required,
                is_visible: true,
                sort_order: def.sort_order,
            })
            .await?;
        }

        if !inserted_any {
            return Ok(existing);
        }

        Self::query()
            .order_by(Self::section.asc())
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .get()
            .await
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalFlowStep {
    pub title: String,
    pub description: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalHighlight {
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub icon: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalFaqItem {
    pub question: String,
    pub answer: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalFlowStepList(pub Vec<PortalFlowStep>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalHighlightList(pub Vec<PortalHighlight>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalFaqItemList(pub Vec<PortalFaqItem>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalSocialLink {
    pub platform: String,
    #[serde(default)]
    pub label: Option<String>,
    pub url: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalSocialLinkList(pub Vec<PortalSocialLink>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalTimelineItem {
    pub date_label: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub icon: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalTimelineItemList(pub Vec<PortalTimelineItem>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalStringList(pub Vec<String>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalSpotlightPeriod {
    pub title: String,
    pub date_range: String,
    #[serde(default)]
    pub badge_text: Option<String>,
    #[serde(default)]
    pub badge_tone: Option<String>,
    #[serde(default)]
    pub marker_color: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalSpotlightPeriodList(pub Vec<PortalSpotlightPeriod>);

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct PortalFeaturedProgram {
    pub title: String,
    #[serde(default)]
    pub description: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct PortalFeaturedProgramList(pub Vec<PortalFeaturedProgram>);

#[derive(Clone, Debug, Serialize)]
pub struct PortalSpotlightView {
    pub enabled: bool,
    pub flow_title: String,
    pub flow_steps: Vec<String>,
    pub notes_title: String,
    pub notes_items: Vec<String>,
    pub periods_title: String,
    pub periods: Vec<PortalSpotlightPeriod>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PortalFeaturedProgramsView {
    pub enabled: bool,
    pub title: String,
    pub subtitle: Option<String>,
    pub items: Vec<PortalFeaturedProgram>,
}

/// Validates external social links (http/https only, rejects control chars, scripts, and /admin*).
pub fn sanitize_social_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 300 {
        return None;
    }
    if trimmed
        .chars()
        .any(|c| c.is_control() || c.is_whitespace() || c == '\\')
    {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("/admin")
        || lower.starts_with("javascript:")
        || lower.starts_with("data:")
        || lower.starts_with("vbscript:")
    {
        return None;
    }
    let rest = if let Some(r) = lower.strip_prefix("https://") {
        r
    } else {
        lower.strip_prefix("http://")?
    };
    let host = rest.split('/').next().unwrap_or("");
    if host.is_empty() || !host.contains('.') && !host.starts_with("localhost") {
        return None;
    }
    Some(trimmed.to_owned())
}

#[derive(Clone, Debug, Serialize)]
pub struct PortalHeroAltCardView {
    pub title: String,
    pub subtitle: Option<String>,
    pub points: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct PortalTypographyConfig {
    #[serde(default = "default_font_family")]
    pub body_font_family: String,
    #[serde(default = "default_heading_font_family")]
    pub heading_font_family: String,
    #[serde(default = "default_body_font_size_px")]
    pub body_font_size_px: i32,
    #[serde(default = "default_heading_scale_percent")]
    pub heading_scale_percent: i32,
    #[serde(default = "default_heading_weight")]
    pub heading_weight: i32,
    #[serde(default = "default_line_height")]
    pub line_height: String,
    #[serde(default = "default_heading_letter_spacing")]
    pub heading_letter_spacing: String,
    #[serde(default = "default_true_flag")]
    pub apply_to_auth_pages: bool,
    #[serde(default)]
    pub custom_body_font_path: Option<String>,
    #[serde(default)]
    pub custom_body_font_name: Option<String>,
    #[serde(default)]
    pub custom_heading_font_path: Option<String>,
    #[serde(default)]
    pub custom_heading_font_name: Option<String>,
}

fn default_font_family() -> String {
    "open-sans".to_owned()
}
fn default_heading_font_family() -> String {
    "same".to_owned()
}
fn default_body_font_size_px() -> i32 {
    14
}
fn default_heading_scale_percent() -> i32 {
    100
}
fn default_heading_weight() -> i32 {
    800
}
fn default_line_height() -> String {
    "normal".to_owned()
}
fn default_heading_letter_spacing() -> String {
    "tight".to_owned()
}
fn default_true_flag() -> bool {
    true
}

fn default_twitter_card() -> String {
    "summary_large_image".to_owned()
}

pub fn sanitize_seo_origin(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim().trim_end_matches('/');
    if trimmed.is_empty() || trimmed.len() > 200 || trimmed.chars().any(char::is_control) {
        return None;
    }
    let (scheme, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        ("https://", r)
    } else {
        let r = trimmed.strip_prefix("http://")?;
        ("http://", r)
    };
    if rest.is_empty()
        || rest.contains('/')
        || rest.contains('?')
        || rest.contains('#')
        || rest.contains('@')
        || rest.contains('\\')
        || rest.contains(' ')
    {
        return None;
    }
    let valid_host = rest
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':' | '[' | ']'));
    if !valid_host {
        return None;
    }
    Some(format!("{scheme}{rest}"))
}

pub fn sanitize_verification_token(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() || trimmed.len() > 128 {
        return None;
    }
    if trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    {
        Some(trimmed.to_owned())
    } else {
        None
    }
}

pub fn sanitize_twitter_handle(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim().trim_start_matches('@');
    if trimmed.is_empty() || trimmed.len() > 30 {
        return None;
    }
    if trimmed.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        Some(format!("@{trimmed}"))
    } else {
        None
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct PortalSeoConfig {
    #[serde(default)]
    pub meta_title: Option<String>,
    #[serde(default)]
    pub meta_description: Option<String>,
    #[serde(default)]
    pub meta_keywords: Option<String>,
    #[serde(default)]
    pub og_title: Option<String>,
    #[serde(default)]
    pub og_description: Option<String>,
    #[serde(default)]
    pub og_image_alt: Option<String>,
    #[serde(default)]
    pub og_image_path: Option<String>,
    #[serde(default = "default_twitter_card")]
    pub twitter_card: String,
    #[serde(default)]
    pub twitter_site: Option<String>,
    #[serde(default)]
    pub site_url_override: Option<String>,
    #[serde(default = "default_true_flag")]
    pub allow_indexing: bool,
    #[serde(default = "default_true_flag")]
    pub enable_faq_schema: bool,
    #[serde(default)]
    pub google_site_verification: Option<String>,
    #[serde(default)]
    pub bing_site_verification: Option<String>,
}

impl Default for PortalSeoConfig {
    fn default() -> Self {
        Self {
            meta_title: None,
            meta_description: None,
            meta_keywords: None,
            og_title: None,
            og_description: None,
            og_image_alt: None,
            og_image_path: None,
            twitter_card: default_twitter_card(),
            twitter_site: None,
            site_url_override: None,
            allow_indexing: true,
            enable_faq_schema: true,
            google_site_verification: None,
            bing_site_verification: None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PortalSeoView {
    pub meta_title: Option<String>,
    pub meta_description: Option<String>,
    pub meta_keywords: Option<String>,
    pub og_title: Option<String>,
    pub og_description: Option<String>,
    pub og_image_alt: Option<String>,
    pub og_image_url: Option<String>,
    pub has_custom_og_image: bool,
    pub twitter_card: String,
    pub twitter_site: Option<String>,
    pub site_url_override: Option<String>,
    pub allow_indexing: bool,
    pub enable_faq_schema: bool,
    pub google_site_verification: Option<String>,
    pub bing_site_verification: Option<String>,
}

fn split_https_host_path(url: &str) -> Option<(&str, &str, &str)> {
    let rest = url.strip_prefix("https://")?;
    let path_idx = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let host = &rest[..path_idx];
    if host.is_empty()
        || host.contains('@')
        || host.contains('\\')
        || !host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-'))
    {
        return None;
    }
    let after_host = &rest[path_idx..];
    let (before_frag, _) = after_host.split_once('#').unwrap_or((after_host, ""));
    let (path, query) = before_frag.split_once('?').unwrap_or((before_frag, ""));
    Some((host, path, query))
}

fn is_google_maps_host(host: &str) -> bool {
    matches!(
        host.to_ascii_lowercase().as_str(),
        "www.google.com" | "google.com" | "maps.google.com" | "www.google.co.id" | "google.co.id"
    )
}

fn extract_iframe_src(raw: &str) -> Option<&str> {
    let lower = raw.to_ascii_lowercase();
    let Some(iframe_pos) = lower.find("<iframe") else {
        return Some(raw);
    };
    let after_iframe = &raw[iframe_pos..];
    let after_lower = &lower[iframe_pos..];
    let src_pos = after_lower.find("src=")?;
    let val = after_iframe[src_pos + 4..].trim_start();
    let (quote, rest) = if let Some(r) = val.strip_prefix('"') {
        ('"', r)
    } else {
        let r = val.strip_prefix('\'')?;
        ('\'', r)
    };
    let end = rest.find(quote)?;
    Some(rest[..end].trim())
}

fn encode_query_component(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else if byte == b' ' {
            out.push_str("%20");
        } else {
            use std::fmt::Write;
            let _ = write!(out, "%{byte:02X}");
        }
    }
    out
}

pub fn sanitize_gmaps_embed_url(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() || trimmed.len() > 2500 {
        return None;
    }
    let extracted = extract_iframe_src(trimmed)?.trim();
    let cleaned = extracted.replace("&amp;", "&");
    if cleaned.is_empty()
        || cleaned.len() > 1500
        || cleaned.chars().any(char::is_control)
        || cleaned.contains([' ', '\\', '<', '>', '"', '\''])
    {
        return None;
    }
    let (host, path, query) = split_https_host_path(&cleaned)?;
    if !is_google_maps_host(host) {
        return None;
    }
    let path_lower = path.to_ascii_lowercase();
    let query_lower = query.to_ascii_lowercase();
    let is_embed_path = path_lower.starts_with("/maps/embed")
        || path_lower.starts_with("/maps/d/embed")
        || (path_lower.starts_with("/maps")
            && (query_lower.starts_with("output=embed") || query_lower.contains("&output=embed")));
    if !is_embed_path {
        return None;
    }
    let base = cleaned.split('#').next().unwrap_or(&cleaned);
    Some(base.to_owned())
}

pub fn sanitize_gmaps_link_url(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty()
        || trimmed.len() > 1000
        || trimmed.chars().any(char::is_control)
        || trimmed.contains([' ', '\\', '<', '>', '"', '\''])
    {
        return None;
    }
    let (host, path, _) = split_https_host_path(trimmed)?;
    let host_lower = host.to_ascii_lowercase();
    let path_lower = path.to_ascii_lowercase();
    let allowed = (host_lower == "maps.app.goo.gl" && path_lower.len() > 1 && path_lower.starts_with('/'))
        || (host_lower == "goo.gl" && path_lower.starts_with("/maps"))
        || (is_google_maps_host(&host_lower) && path_lower.starts_with("/maps"));
    if !allowed {
        return None;
    }
    Some(trimmed.to_owned())
}

fn default_map_title() -> String {
    "Lokasi Sekolah".to_owned()
}

fn default_map_subtitle() -> String {
    "Kunjungi kampus kami atau buka petunjuk arah langsung melalui Google Maps.".to_owned()
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json, Default)]
pub struct PortalMapConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub subtitle: Option<String>,
    #[serde(default)]
    pub address_override: Option<String>,
    #[serde(default)]
    pub landmark_note: Option<String>,
    #[serde(default)]
    pub embed_url: Option<String>,
    #[serde(default)]
    pub directions_url: Option<String>,
    #[serde(default)]
    pub latitude: Option<f64>,
    #[serde(default)]
    pub longitude: Option<f64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PortalMapView {
    pub enabled: bool,
    pub visible: bool,
    pub title: String,
    pub subtitle: String,
    pub address_override: Option<String>,
    pub display_address: Option<String>,
    pub landmark_note: Option<String>,
    pub embed_url: Option<String>,
    pub resolved_embed_url: Option<String>,
    pub directions_url: Option<String>,
    pub resolved_directions_url: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
}

impl Default for PortalTypographyConfig {
    fn default() -> Self {
        Self {
            body_font_family: default_font_family(),
            heading_font_family: default_heading_font_family(),
            body_font_size_px: default_body_font_size_px(),
            heading_scale_percent: default_heading_scale_percent(),
            heading_weight: default_heading_weight(),
            line_height: default_line_height(),
            heading_letter_spacing: default_heading_letter_spacing(),
            apply_to_auth_pages: true,
            custom_body_font_path: None,
            custom_body_font_name: None,
            custom_heading_font_path: None,
            custom_heading_font_name: None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PortalTypographyView {
    pub body_font_family: String,
    pub heading_font_family: String,
    pub body_font_size_px: i32,
    pub heading_scale_percent: i32,
    pub heading_weight: i32,
    pub line_height: String,
    pub heading_letter_spacing: String,
    pub apply_to_auth_pages: bool,
    pub custom_body_font_url: Option<String>,
    pub custom_body_font_name: Option<String>,
    pub custom_heading_font_url: Option<String>,
    pub custom_heading_font_name: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PortalChromeView {
    pub portal_font_family: String,
    pub portal_font_scale: String,
    pub typography: PortalTypographyView,
    pub topbar_enabled: bool,
    pub topbar_whatsapp: Option<String>,
    pub topbar_email: Option<String>,
    pub social_links: Vec<PortalSocialLink>,
    pub navbar_autohide: bool,
    pub helpdesk_enabled: bool,
    pub helpdesk_title: String,
    pub helpdesk_subtitle: Option<String>,
    pub helpdesk_whatsapp: Option<String>,
    pub helpdesk_prefill_message: Option<String>,
    pub contact_hours: Option<String>,
    pub announcement_feature_enabled: bool,
}

#[model(table = "portal_contents")]
pub struct PortalContent {
    pub id: u64,
    #[default]
    pub hero_badge: String,
    #[default]
    pub hero_title: String,
    pub hero_subtitle: Option<String>,
    #[default]
    pub hero_cta_primary_label: String,
    #[default]
    pub hero_cta_secondary_label: String,
    pub hero_banner_path: Option<String>,
    #[default]
    pub announcement_banner_enabled: bool,
    pub announcement_banner_text: Option<String>,
    #[default]
    pub announcement_banner_type: String,
    #[default]
    pub show_stats_strip: bool,
    #[default]
    pub show_waves_section: bool,
    #[default]
    pub show_quotas_section: bool,
    #[default]
    pub show_tracks_section: bool,
    #[default]
    pub show_flow_section: bool,
    #[default]
    pub show_faq_section: bool,
    #[default]
    pub slider_autoplay: bool,
    #[default]
    pub slider_interval_ms: i32,
    #[default]
    pub show_banners_section: bool,
    #[default]
    pub banners_section_title: String,
    #[default]
    pub show_highlights_section: bool,
    #[default]
    pub show_quick_check_widget: bool,
    #[default]
    pub portal_font_family: String,
    #[default]
    pub portal_font_scale: String,
    #[serde(skip)]
    pub portal_typography_json: Option<PortalTypographyConfig>,
    #[serde(skip)]
    pub seo_config_json: Option<PortalSeoConfig>,
    #[serde(skip)]
    pub map_config_json: Option<PortalMapConfig>,
    #[default]
    pub stats_card_style: String,
    #[default]
    pub show_quota_capacity: bool,
    #[default]
    pub topbar_enabled: bool,
    pub topbar_whatsapp: Option<String>,
    pub topbar_email: Option<String>,
    pub social_links_json: Option<PortalSocialLinkList>,
    #[default]
    pub navbar_autohide: bool,
    #[default]
    pub show_timeline_section: bool,
    #[default]
    pub timeline_section_title: String,
    pub timeline_items_json: Option<PortalTimelineItemList>,
    #[default]
    pub helpdesk_enabled: bool,
    #[default]
    pub helpdesk_title: String,
    pub helpdesk_subtitle: Option<String>,
    pub helpdesk_whatsapp: Option<String>,
    pub helpdesk_prefill_message: Option<String>,
    #[default]
    pub show_spotlight_info_section: bool,
    #[default]
    pub spotlight_flow_title: String,
    pub spotlight_flow_steps_json: Option<PortalStringList>,
    #[default]
    pub spotlight_notes_title: String,
    pub spotlight_notes_items_json: Option<PortalStringList>,
    #[default]
    pub spotlight_periods_title: String,
    pub spotlight_periods_json: Option<PortalSpotlightPeriodList>,
    #[default]
    pub show_featured_programs_section: bool,
    #[default]
    pub featured_programs_title: String,
    pub featured_programs_subtitle: Option<String>,
    pub featured_programs_json: Option<PortalFeaturedProgramList>,
    #[default]
    pub announcement_feature_enabled: bool,
    #[default]
    pub hero_alt_card_title: String,
    pub hero_alt_card_subtitle: Option<String>,
    pub hero_alt_card_points_json: Option<PortalStringList>,
    pub flow_steps_json: Option<PortalFlowStepList>,
    pub highlights_json: Option<PortalHighlightList>,
    pub faq_items_json: Option<PortalFaqItemList>,
    pub contact_hours: Option<String>,
    pub contact_whatsapp: Option<String>,
    pub footer_note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl PortalContent {
    pub fn default_timeline_items() -> Vec<PortalTimelineItem> {
        vec![
            PortalTimelineItem {
                date_label: "Tahap 1".to_owned(),
                title: "Sosialisasi & Informasi".to_owned(),
                description:
                    "Calon murid mempelajari panduan jalur, persyaratan berkas, serta pilihan jurusan yang tersedia."
                        .to_owned(),
                status: "completed".to_owned(),
                icon: Some("calendar".to_owned()),
            },
            PortalTimelineItem {
                date_label: "Tahap 2".to_owned(),
                title: "Pendaftaran & Unggah Berkas".to_owned(),
                description:
                    "Membuat akun calon murid, mengisi formulir biodata, dan mengunggah seluruh dokumen persyaratan."
                        .to_owned(),
                status: "active".to_owned(),
                icon: Some("user-plus".to_owned()),
            },
            PortalTimelineItem {
                date_label: "Tahap 3".to_owned(),
                title: "Verifikasi & Penilaian Panitia".to_owned(),
                description:
                    "Panitia memeriksa keaslian berkas dan mengolah nilai seleksi sesuai bobot jalur masing-masing."
                        .to_owned(),
                status: "upcoming".to_owned(),
                icon: Some("clipboard-check".to_owned()),
            },
            PortalTimelineItem {
                date_label: "Tahap 4".to_owned(),
                title: "Pengumuman Hasil Seleksi".to_owned(),
                description: "Hasil kelulusan dapat dicek melalui menu Cek Pengumuman atau akun Portal Calon Murid."
                    .to_owned(),
                status: "upcoming".to_owned(),
                icon: Some("award".to_owned()),
            },
            PortalTimelineItem {
                date_label: "Tahap 5".to_owned(),
                title: "Daftar Ulang Murid Baru".to_owned(),
                description:
                    "Calon murid yang diterima melakukan konfirmasi daftar ulang dan melengkapi administrasi sekolah."
                        .to_owned(),
                status: "upcoming".to_owned(),
                icon: Some("check-circle".to_owned()),
            },
        ]
    }

    pub fn default_spotlight_flow_steps() -> Vec<String> {
        vec![
            "Pendaftaran Online/Offline".to_owned(),
            "Observasi Siswa".to_owned(),
            "Daftar Ulang".to_owned(),
        ]
    }

    pub fn default_spotlight_notes_items() -> Vec<String> {
        vec![
            "Kemampuan Bacaan & Hafalan Qur'an".to_owned(),
            "Tes Tertulis (Pengetahuan Umum)".to_owned(),
            "Wawancara Orang Tua dan Anak".to_owned(),
        ]
    }

    pub fn default_spotlight_periods() -> Vec<PortalSpotlightPeriod> {
        vec![
            PortalSpotlightPeriod {
                title: "Gelombang 1".to_owned(),
                date_range: "15 Desember – 31 Maret 2026".to_owned(),
                badge_text: Some("Beasiswa & Prioritas Awal".to_owned()),
                badge_tone: Some("pink".to_owned()),
                marker_color: Some("emerald".to_owned()),
            },
            PortalSpotlightPeriod {
                title: "Gelombang 2".to_owned(),
                date_range: "12 April – 15 Mei 2026".to_owned(),
                badge_text: Some("Kuota Terbatas".to_owned()),
                badge_tone: Some("orange".to_owned()),
                marker_color: Some("amber".to_owned()),
            },
            PortalSpotlightPeriod {
                title: "Gelombang 3".to_owned(),
                date_range: "2 Juni – 1 Juli 2026".to_owned(),
                badge_text: None,
                badge_tone: Some("slate".to_owned()),
                marker_color: Some("slate".to_owned()),
            },
        ]
    }

    pub fn default_featured_programs() -> Vec<PortalFeaturedProgram> {
        vec![
            PortalFeaturedProgram {
                title: "Tahfidzul Qur'an".to_owned(),
                description: None,
            },
            PortalFeaturedProgram {
                title: "Bahasa Internasional (Arab & Inggris)".to_owned(),
                description: None,
            },
            PortalFeaturedProgram {
                title: "Pendidikan Kepemimpinan (Leadership)".to_owned(),
                description: None,
            },
            PortalFeaturedProgram {
                title: "Kokurikuler & Ekstrakurikuler".to_owned(),
                description: None,
            },
        ]
    }

    pub fn spotlight_view(&self) -> PortalSpotlightView {
        PortalSpotlightView {
            enabled: self.show_spotlight_info_section,
            flow_title: if self.spotlight_flow_title.trim().is_empty() {
                "Alur Pendaftaran".to_owned()
            } else {
                self.spotlight_flow_title.clone()
            },
            flow_steps: match &self.spotlight_flow_steps_json {
                Some(list) => list.0.clone(),
                None => Self::default_spotlight_flow_steps(),
            },
            notes_title: if self.spotlight_notes_title.trim().is_empty() {
                "Materi Observasi:".to_owned()
            } else {
                self.spotlight_notes_title.clone()
            },
            notes_items: match &self.spotlight_notes_items_json {
                Some(list) => list.0.clone(),
                None => Self::default_spotlight_notes_items(),
            },
            periods_title: if self.spotlight_periods_title.trim().is_empty() {
                "Periode Pendaftaran".to_owned()
            } else {
                self.spotlight_periods_title.clone()
            },
            periods: match &self.spotlight_periods_json {
                Some(list) => list.0.clone(),
                None => Self::default_spotlight_periods(),
            },
        }
    }

    pub fn featured_programs_view(&self) -> PortalFeaturedProgramsView {
        PortalFeaturedProgramsView {
            enabled: self.show_featured_programs_section,
            title: if self.featured_programs_title.trim().is_empty() {
                "Program Unggulan".to_owned()
            } else {
                self.featured_programs_title.clone()
            },
            subtitle: self.featured_programs_subtitle.clone(),
            items: match &self.featured_programs_json {
                Some(list) => list.0.clone(),
                None => Self::default_featured_programs(),
            },
        }
    }

    pub fn effective_timeline_items(&self) -> Vec<PortalTimelineItem> {
        match &self.timeline_items_json {
            Some(list) => list.0.clone(),
            None => Self::default_timeline_items(),
        }
    }

    pub fn effective_typography(&self) -> PortalTypographyConfig {
        if let Some(mut cfg) = self.portal_typography_json.clone() {
            cfg.body_font_size_px = cfg.body_font_size_px.clamp(13, 18);
            cfg.heading_scale_percent = cfg.heading_scale_percent.clamp(85, 125);
            cfg.heading_weight = match cfg.heading_weight {
                600 | 700 | 800 => cfg.heading_weight,
                _ => 800,
            };
            return cfg;
        }
        let body_size = match self.portal_font_scale.as_str() {
            "compact" => 13,
            "comfortable" => 15,
            "large" => 16,
            _ => 14,
        };
        let heading_scale = match self.portal_font_scale.as_str() {
            "compact" => 93,
            "comfortable" => 106,
            "large" => 112,
            _ => 100,
        };
        PortalTypographyConfig {
            body_font_family: if self.portal_font_family.trim().is_empty() {
                "open-sans".to_owned()
            } else {
                self.portal_font_family.clone()
            },
            heading_font_family: "same".to_owned(),
            body_font_size_px: body_size,
            heading_scale_percent: heading_scale,
            heading_weight: 800,
            line_height: "normal".to_owned(),
            heading_letter_spacing: "tight".to_owned(),
            apply_to_auth_pages: true,
            custom_body_font_path: None,
            custom_body_font_name: None,
            custom_heading_font_path: None,
            custom_heading_font_name: None,
        }
    }

    pub fn typography_view(&self) -> PortalTypographyView {
        let cfg = self.effective_typography();
        let ver = self.updated_at.as_second();
        PortalTypographyView {
            body_font_family: cfg.body_font_family,
            heading_font_family: cfg.heading_font_family,
            body_font_size_px: cfg.body_font_size_px,
            heading_scale_percent: cfg.heading_scale_percent,
            heading_weight: cfg.heading_weight,
            line_height: cfg.line_height,
            heading_letter_spacing: cfg.heading_letter_spacing,
            apply_to_auth_pages: cfg.apply_to_auth_pages,
            custom_body_font_url: cfg
                .custom_body_font_path
                .as_deref()
                .filter(|p| !p.trim().is_empty())
                .map(|_| format!("/branding/portal-font/body?v={ver}")),
            custom_body_font_name: cfg.custom_body_font_name,
            custom_heading_font_url: cfg
                .custom_heading_font_path
                .as_deref()
                .filter(|p| !p.trim().is_empty())
                .map(|_| format!("/branding/portal-font/heading?v={ver}")),
            custom_heading_font_name: cfg.custom_heading_font_name,
        }
    }

    pub fn chrome_view(&self, school: &SchoolSetting) -> PortalChromeView {
        let social_links = self
            .social_links_json
            .as_ref()
            .map(|l| {
                l.0.iter()
                    .filter_map(|item| {
                        sanitize_social_url(&item.url).map(|url| PortalSocialLink {
                            platform: item.platform.clone(),
                            label: item.label.clone(),
                            url,
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();

        let topbar_whatsapp = self
            .topbar_whatsapp
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| self.contact_whatsapp.clone().filter(|s| !s.trim().is_empty()))
            .or_else(|| school.phone.clone().filter(|s| !s.trim().is_empty()));

        let topbar_email = self
            .topbar_email
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| school.email.clone().filter(|s| !s.trim().is_empty()));

        let helpdesk_whatsapp = self
            .helpdesk_whatsapp
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| self.topbar_whatsapp.clone().filter(|s| !s.trim().is_empty()))
            .or_else(|| self.contact_whatsapp.clone().filter(|s| !s.trim().is_empty()))
            .or_else(|| school.phone.clone().filter(|s| !s.trim().is_empty()));

        let typography = self.typography_view();
        PortalChromeView {
            portal_font_family: self.portal_font_family.clone(),
            portal_font_scale: self.portal_font_scale.clone(),
            typography,
            topbar_enabled: self.topbar_enabled,
            topbar_whatsapp,
            topbar_email,
            social_links,
            navbar_autohide: self.navbar_autohide,
            helpdesk_enabled: self.helpdesk_enabled,
            helpdesk_title: self.helpdesk_title.clone(),
            helpdesk_subtitle: self.helpdesk_subtitle.clone(),
            helpdesk_whatsapp,
            helpdesk_prefill_message: self.helpdesk_prefill_message.clone(),
            contact_hours: self.contact_hours.clone(),
            announcement_feature_enabled: self.announcement_feature_enabled,
        }
    }

    pub fn default_hero_alt_card_points() -> Vec<String> {
        vec![
            "Pendaftaran dapat dilakukan secara online maupun datang langsung ke loket sekolah.".to_owned(),
            "Siapkan berkas utama: Kartu Keluarga (KK), Akta Lahir, dan Rapor / Ijazah.".to_owned(),
            "Butuh bantuan pengisian? Hubungi Panitia SPMB melalui WhatsApp resmi sekolah.".to_owned(),
        ]
    }

    pub fn hero_alt_card_view(&self) -> PortalHeroAltCardView {
        let points = self
            .hero_alt_card_points_json
            .as_ref()
            .filter(|l| !l.0.is_empty())
            .map(|l| l.0.clone())
            .unwrap_or_else(Self::default_hero_alt_card_points);

        PortalHeroAltCardView {
            title: if self.hero_alt_card_title.trim().is_empty() {
                "Info Pendaftaran & Bantuan Cepat".to_owned()
            } else {
                self.hero_alt_card_title.clone()
            },
            subtitle: self.hero_alt_card_subtitle.clone(),
            points,
        }
    }

    pub fn banner_url(&self) -> Option<String> {
        self.hero_banner_path
            .as_deref()
            .filter(|p| !p.trim().is_empty())
            .map(|_| format!("/branding/portal-banner?v={}", self.updated_at.as_second()))
    }

    pub fn effective_seo_config(&self) -> PortalSeoConfig {
        let mut cfg = self.seo_config_json.clone().unwrap_or_default();
        if cfg.twitter_card != "summary" {
            cfg.twitter_card = "summary_large_image".to_owned();
        }
        cfg
    }

    pub fn og_image_url(&self) -> Option<String> {
        let cfg = self.effective_seo_config();
        cfg.og_image_path
            .as_deref()
            .filter(|p| !p.trim().is_empty())
            .map(|_| format!("/branding/og-image?v={}", self.updated_at.as_second()))
    }

    pub fn seo_view(&self) -> PortalSeoView {
        let cfg = self.effective_seo_config();
        let has_custom_og_image = cfg.og_image_path.as_deref().is_some_and(|p| !p.trim().is_empty());
        let og_image_url = has_custom_og_image.then(|| format!("/branding/og-image?v={}", self.updated_at.as_second()));
        PortalSeoView {
            meta_title: cfg.meta_title,
            meta_description: cfg.meta_description,
            meta_keywords: cfg.meta_keywords,
            og_title: cfg.og_title,
            og_description: cfg.og_description,
            og_image_alt: cfg.og_image_alt,
            og_image_url,
            has_custom_og_image,
            twitter_card: cfg.twitter_card,
            twitter_site: cfg.twitter_site,
            site_url_override: cfg.site_url_override,
            allow_indexing: cfg.allow_indexing,
            enable_faq_schema: cfg.enable_faq_schema,
            google_site_verification: cfg.google_site_verification,
            bing_site_verification: cfg.bing_site_verification,
        }
    }

    pub fn effective_map_config(&self) -> PortalMapConfig {
        self.map_config_json.clone().unwrap_or_default()
    }

    pub fn map_view(&self, school: &SchoolSetting) -> PortalMapView {
        let cfg = self.effective_map_config();
        let title = cfg
            .title
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .unwrap_or_else(default_map_title);
        let subtitle = cfg
            .subtitle
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .unwrap_or_else(default_map_subtitle);
        let address_override = cfg
            .address_override
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);
        let display_address = address_override.clone().or_else(|| {
            school
                .address
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToOwned::to_owned)
        });
        let landmark_note = cfg
            .landmark_note
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);

        let coords = match (cfg.latitude, cfg.longitude) {
            (Some(lat), Some(lng))
                if lat.is_finite()
                    && lng.is_finite()
                    && (-90.0..=90.0).contains(&lat)
                    && (-180.0..=180.0).contains(&lng) =>
            {
                Some((lat, lng))
            }
            _ => None,
        };
        let embed_url = sanitize_gmaps_embed_url(cfg.embed_url.as_deref());
        let resolved_embed_url = embed_url.clone().or_else(|| {
            coords.map(|(lat, lng)| format!("https://www.google.com/maps?q={lat:.6},{lng:.6}&z=16&output=embed"))
        });
        let directions_url = sanitize_gmaps_link_url(cfg.directions_url.as_deref());
        let resolved_directions_url = directions_url.clone().or_else(|| {
            if let Some((lat, lng)) = coords {
                Some(format!(
                    "https://www.google.com/maps/dir/?api=1&destination={lat:.6},{lng:.6}"
                ))
            } else {
                display_address.as_deref().map(|addr| {
                    format!(
                        "https://www.google.com/maps/search/?api=1&query={}",
                        encode_query_component(addr)
                    )
                })
            }
        });
        let visible = cfg.enabled
            && (display_address.is_some() || resolved_embed_url.is_some() || resolved_directions_url.is_some());

        PortalMapView {
            enabled: cfg.enabled,
            visible,
            title,
            subtitle,
            address_override,
            display_address,
            landmark_note,
            embed_url,
            resolved_embed_url,
            directions_url,
            resolved_directions_url,
            latitude: coords.map(|(lat, _)| lat),
            longitude: coords.map(|(_, lng)| lng),
        }
    }

    pub async fn current() -> laravel::Result<Self> {
        Self::current_for_env(laravel::config().app.env.is_production()).await
    }

    pub async fn current_for_env(clean_production: bool) -> laravel::Result<Self> {
        if let Some(content) = Self::query().order_by(Self::id.asc()).first().await? {
            return Ok(content);
        }

        let school = SchoolSetting::current().await?;

        if clean_production {
            return create!(PortalContent {
                hero_badge: format!("Portal {}", school.app_name),
                hero_title: format!("Penerimaan Murid Baru {}", school.school_name),
                hero_subtitle: Some("Informasi jadwal, persyaratan, dan pendaftaran murid baru.".to_owned(),),
                hero_cta_primary_label: "Daftar Sekarang".to_owned(),
                hero_cta_secondary_label: "Lihat Jadwal & Alur".to_owned(),
                announcement_feature_enabled: false,
                announcement_banner_enabled: false,
                announcement_banner_type: "info".to_owned(),
                show_stats_strip: true,
                show_waves_section: true,
                show_quotas_section: true,
                show_tracks_section: true,
                show_banners_section: false,
                show_highlights_section: false,
                show_flow_section: false,
                show_faq_section: false,
                portal_font_family: "open-sans".to_owned(),
                portal_font_scale: "normal".to_owned(),
                stats_card_style: "colorful".to_owned(),
                show_quota_capacity: true,
                topbar_enabled: true,
                topbar_whatsapp: school.phone.clone(),
                topbar_email: school.email.clone(),
                navbar_autohide: true,
                show_timeline_section: false,
                timeline_section_title: "Linimasa Pelaksanaan SPMB".to_owned(),
                timeline_items_json: Some(PortalTimelineItemList(Vec::new())),
                helpdesk_enabled: false,
                helpdesk_title: "Helpdesk Panitia SPMB".to_owned(),
                helpdesk_subtitle: None,
                helpdesk_whatsapp: school.phone.clone(),
                helpdesk_prefill_message: Some(
                    "Halo Panitia SPMB, saya ingin menanyakan informasi pendaftaran murid baru.".to_owned(),
                ),
                show_spotlight_info_section: false,
                spotlight_flow_title: "Alur Pendaftaran".to_owned(),
                spotlight_flow_steps_json: Some(PortalStringList(Vec::new())),
                spotlight_notes_title: "Catatan Pendaftaran:".to_owned(),
                spotlight_notes_items_json: Some(PortalStringList(Vec::new())),
                spotlight_periods_title: "Periode Pendaftaran".to_owned(),
                spotlight_periods_json: Some(PortalSpotlightPeriodList(Vec::new())),
                show_featured_programs_section: false,
                featured_programs_title: "Program Unggulan".to_owned(),
                featured_programs_json: Some(PortalFeaturedProgramList(Vec::new())),
                flow_steps_json: Some(PortalFlowStepList(Vec::new())),
                highlights_json: Some(PortalHighlightList(Vec::new())),
                faq_items_json: Some(PortalFaqItemList(Vec::new())),
                contact_hours: None,
                contact_whatsapp: school.phone.clone(),
                footer_note: Some("Portal Sistem Pendaftaran Murid Baru".to_owned()),
            })
            .await;
        }

        let default_steps = vec![
            PortalFlowStep {
                title: "Buat Akun & Pilih Jalur".to_owned(),
                description:
                    "Daftarkan akun calon murid, pilih gelombang aktif, jalur seleksi, serta jurusan pilihan Anda."
                        .to_owned(),
            },
            PortalFlowStep {
                title: "Lengkapi Biodata & Berkas".to_owned(),
                description: "Isi formulir biodata, data orang tua/wali, dan unggah dokumen persyaratan sesuai jalur."
                    .to_owned(),
            },
            PortalFlowStep {
                title: "Verifikasi Panitia & Seleksi".to_owned(),
                description:
                    "Panitia memverifikasi kelengkapan berkas dan memproses penilaian seleksi secara objektif."
                        .to_owned(),
            },
            PortalFlowStep {
                title: "Pengumuman & Daftar Ulang".to_owned(),
                description:
                    "Pantau hasil kelulusan melalui portal, unduh Surat Keterangan Lulus, dan konfirmasi daftar ulang."
                        .to_owned(),
            },
        ];

        let default_highlights = vec![
            PortalHighlight {
                title: "Proses Transparan & Terukur".to_owned(),
                description: "Informasi kuota jurusan, syarat berkas, dan komponen penilaian tersedia terbuka bagi seluruh pendaftar.".to_owned(),
                icon: Some("shield".to_owned()),
            },
            PortalHighlight {
                title: "Pendaftaran Mudah & Cepat".to_owned(),
                description: "Formulir terpadu dapat diisi dari ponsel maupun komputer, atau dibantu langsung oleh panitia di sekolah.".to_owned(),
                icon: Some("sparkles".to_owned()),
            },
            PortalHighlight {
                title: "Kartu & Bukti Terverifikasi QR".to_owned(),
                description: "Kartu Pendaftaran dan Surat Keterangan Lulus dilengkapi kode QR verifikasi keaslian resmi sekolah.".to_owned(),
                icon: Some("award".to_owned()),
            },
        ];

        let default_faqs = vec![
            PortalFaqItem {
                question: "Apakah pendaftaran SPMB dikenakan biaya?".to_owned(),
                answer: "Secara umum pendaftaran bersifat gratis, kecuali apabila sekolah menetapkan biaya pendaftaran pada gelombang tertentu yang tercantum pada bagian Jadwal Gelombang.".to_owned(),
            },
            PortalFaqItem {
                question: "Apakah calon murid wajib memiliki alamat email untuk mendaftar?".to_owned(),
                answer: "Tidak wajib. Calon murid dapat mendaftar cukup menggunakan Nama Lengkap, Asal Sekolah (SMP/MTs), Nomor WhatsApp aktif, dan Kata Sandi. Kolom email bersifat opsional sesuai pengaturan sekolah.".to_owned(),
            },
            PortalFaqItem {
                question: "Bagaimana cara masuk kembali ke akun Portal Calon Murid?".to_owned(),
                answer: "Anda dapat masuk melalui halaman Masuk menggunakan Nomor WhatsApp aktif, 10 digit NISN, maupun email yang terdaftar, atau memakai kode OTP WhatsApp apabila fitur tersebut diaktifkan sekolah.".to_owned(),
            },
            PortalFaqItem {
                question: "Bagaimana jika lupa kata sandi akun pendaftaran?".to_owned(),
                answer: "Klik tautan Lupa Kata Sandi pada halaman Masuk untuk meminta kode OTP ke Nomor WhatsApp terdaftar, atau hubungi panitia melalui tombol Helpdesk WhatsApp agar dibantu pengaturan ulang kata sandi.".to_owned(),
            },
            PortalFaqItem {
                question: "Berkas apa saja yang perlu disiapkan sebelum mengisi formulir?".to_owned(),
                answer: "Siapkan foto atau pindaian jelas Kartu Keluarga (KK), Akta Kelahiran, rapor/ijazah atau Surat Keterangan Lulus, serta berkas pendukung sesuai jalur pilihan. Rincian lengkap tersedia pada bagian Panduan Jalur.".to_owned(),
            },
            PortalFaqItem {
                question: "Format dan ukuran berkas apa yang didukung saat mengunggah dokumen?".to_owned(),
                answer: "Sistem mendukung berkas gambar (JPG/PNG) maupun PDF sesuai batas ukuran yang tertera pada masing-masing syarat berkas. Pastikan dokumen tidak buram, tidak terpotong, dan mudah terbaca.".to_owned(),
            },
            PortalFaqItem {
                question: "Apakah data formulir dan pilihan jurusan masih bisa diubah?".to_owned(),
                answer: "Selama status pendaftaran masih Draft atau berstatus Perlu Revisi, Anda dapat memperbarui biodata, pilihan jurusan, dan berkas unggahan di Portal Calon Murid. Setelah diverifikasi penuh, perubahan dilakukan melalui panitia.".to_owned(),
            },
            PortalFaqItem {
                question: "Bagaimana jika mengalami kendala saat mendaftar online?".to_owned(),
                answer: "Calon murid atau orang tua dapat menghubungi panitia melalui tombol Helpdesk WhatsApp atau datang langsung ke loket Panitia SPMB sekolah pada jam layanan dengan membawa berkas persyaratan untuk dibantu pendaftaran oleh panitia.".to_owned(),
            },
            PortalFaqItem {
                question: "Apakah saya perlu menyimpan Kartu Pendaftaran setelah mengirim formulir?".to_owned(),
                answer: "Ya. Setelah formulir terkirim, unduh dan simpan Kartu Pendaftaran PDF dari Portal Calon Murid. Kartu dilengkapi kode QR resmi untuk memudahkan verifikasi keaslian data oleh panitia.".to_owned(),
            },
            PortalFaqItem {
                question: "Bagaimana cara memeriksa status verifikasi dan kelulusan?".to_owned(),
                answer: "Klik tombol Cek Status & Pengumuman lalu masukkan Nomor Pendaftaran atau NISN untuk melihat perkembangan berkas dan hasil seleksi secara langsung.".to_owned(),
            },
        ];

        create!(PortalContent {
            hero_badge: format!("SPMB {} Tahun Ajaran Aktif", school.school_level),
            hero_title: format!("Penerimaan Murid Baru {}", school.school_name),
            hero_subtitle: Some(
                "Pantau informasi jadwal gelombang, daya tampung jurusan, persyaratan berkas, dan alur seleksi penerimaan murid baru secara resmi dan transparan.".to_owned(),
            ),
            hero_cta_primary_label: "Daftar Sekarang".to_owned(),
            hero_cta_secondary_label: "Cek Status & Pengumuman".to_owned(),
            announcement_banner_enabled: false,
            announcement_banner_type: "info".to_owned(),
            show_stats_strip: true,
            show_waves_section: true,
            show_quotas_section: true,
            show_tracks_section: true,
            show_flow_section: true,
            show_faq_section: true,
            portal_font_family: "open-sans".to_owned(),
            portal_font_scale: "normal".to_owned(),
            stats_card_style: "colorful".to_owned(),
            show_quota_capacity: true,
            topbar_enabled: true,
            topbar_whatsapp: school.phone.clone(),
            topbar_email: school.email.clone(),
            navbar_autohide: true,
            show_timeline_section: true,
            timeline_section_title: "Linimasa Pelaksanaan SPMB".to_owned(),
            timeline_items_json: Some(PortalTimelineItemList(Self::default_timeline_items())),
            helpdesk_enabled: true,
            helpdesk_title: "Helpdesk Panitia SPMB".to_owned(),
            helpdesk_subtitle: Some("Tanyakan informasi jadwal, jalur seleksi, atau kendala pendaftaran Anda.".to_owned()),
            helpdesk_whatsapp: school.phone.clone(),
            helpdesk_prefill_message: Some("Halo Panitia SPMB, saya ingin menanyakan informasi pendaftaran murid baru.".to_owned()),
            show_spotlight_info_section: true,
            spotlight_flow_title: "Alur Pendaftaran".to_owned(),
            spotlight_flow_steps_json: Some(PortalStringList(Self::default_spotlight_flow_steps())),
            spotlight_notes_title: "Materi Observasi:".to_owned(),
            spotlight_notes_items_json: Some(PortalStringList(Self::default_spotlight_notes_items())),
            spotlight_periods_title: "Periode Pendaftaran".to_owned(),
            spotlight_periods_json: Some(PortalSpotlightPeriodList(Self::default_spotlight_periods())),
            show_featured_programs_section: true,
            featured_programs_title: "Program Unggulan".to_owned(),
            featured_programs_json: Some(PortalFeaturedProgramList(Self::default_featured_programs())),
            flow_steps_json: Some(PortalFlowStepList(default_steps)),
            highlights_json: Some(PortalHighlightList(default_highlights)),
            faq_items_json: Some(PortalFaqItemList(default_faqs)),
            contact_hours: Some("Senin – Jumat, 08:00 – 15:00 WIB".to_owned()),
            contact_whatsapp: school.phone.clone(),
            footer_note: Some("Portal Sistem Pendaftaran Murid Baru".to_owned()),
        })
        .await
    }
}

#[model(table = "portal_slides")]
pub struct PortalSlide {
    pub id: u64,
    #[default]
    pub badge: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub cta_primary_label: Option<String>,
    pub cta_primary_url: Option<String>,
    pub cta_secondary_label: Option<String>,
    pub cta_secondary_url: Option<String>,
    pub image_path: Option<String>,
    #[default]
    pub theme_preset: String,
    #[default]
    pub is_active: bool,
    #[default]
    pub sort_order: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl PortalSlide {
    pub fn image_url(&self) -> Option<String> {
        self.image_path
            .as_deref()
            .filter(|p| !p.trim().is_empty())
            .map(|_| format!("/branding/slide/{}?v={}", self.id, self.updated_at.as_second()))
    }

    pub async fn ensure_defaults() -> laravel::Result<Vec<Self>> {
        let existing = Self::query()
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .get()
            .await?;

        if !existing.is_empty() || laravel::config().app.env.is_production() {
            return Ok(existing);
        }

        let content = PortalContent::current().await?;
        let school = SchoolSetting::current().await?;

        create!(PortalSlide {
            badge: if content.hero_badge.trim().is_empty() {
                format!("SPMB {}", school.school_level)
            } else {
                content.hero_badge.clone()
            },
            title: if content.hero_title.trim().is_empty() {
                format!("Penerimaan Murid Baru {}", school.school_name)
            } else {
                content.hero_title.clone()
            },
            subtitle: content.hero_subtitle.clone().or_else(|| {
                Some(
                    "Daftar mudah secara daring, pantau jadwal gelombang, daya tampung jurusan, serta pengumuman seleksi secara transparan.".to_owned(),
                )
            }),
            cta_primary_label: Some(content.hero_cta_primary_label.clone()),
            cta_primary_url: Some("/daftar".to_owned()),
            cta_secondary_label: Some(content.hero_cta_secondary_label.clone()),
            cta_secondary_url: Some("/cek-status".to_owned()),
            image_path: content.hero_banner_path.clone(),
            theme_preset: "teal".to_owned(),
            is_active: true,
            sort_order: 10,
        })
        .await?;

        create!(PortalSlide {
            badge: "Pilihan Jurusan & Jalur Seleksi".to_owned(),
            title: format!("Wujudkan Prestasi Bersama {}", school.school_name),
            subtitle: Some(
                "Tersedia beragam peminatan dan jalur seleksi dengan kuota terbuka, komponen penilaian objektif, dan informasi persyaratan yang jelas.".to_owned(),
            ),
            cta_primary_label: Some("Lihat Daya Tampung".to_owned()),
            cta_primary_url: Some("#jurusan".to_owned()),
            cta_secondary_label: Some("Panduan Jalur".to_owned()),
            cta_secondary_url: Some("#jalur".to_owned()),
            theme_preset: "navy".to_owned(),
            is_active: true,
            sort_order: 20,
        })
        .await?;

        create!(PortalSlide {
            badge: "Transparan & Terverifikasi QR".to_owned(),
            title: "Pantau Status Verifikasi & Pengumuman Secara Langsung".to_owned(),
            subtitle: Some(
                "Setiap pendaftar memperoleh nomor registrasi, Kartu Pendaftaran PDF, dan Surat Keterangan Diterima dengan kode QR verifikasi sekolah.".to_owned(),
            ),
            cta_primary_label: Some("Cek Pengumuman".to_owned()),
            cta_primary_url: Some("/cek-status".to_owned()),
            cta_secondary_label: Some("Pelajari Alur".to_owned()),
            cta_secondary_url: Some("#alur".to_owned()),
            theme_preset: "emerald".to_owned(),
            is_active: true,
            sort_order: 30,
        })
        .await?;

        Self::query()
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .get()
            .await
    }

    pub async fn active_list() -> laravel::Result<Vec<Self>> {
        if !laravel::config().app.env.is_production() && !Self::query().exists().await? {
            let _ = Self::ensure_defaults().await?;
        }

        Self::query()
            .filter(Self::is_active.eq(true))
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .limit(8)
            .get()
            .await
    }
}

#[model(table = "portal_banners")]
pub struct PortalBanner {
    pub id: u64,
    pub badge: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub cta_label: Option<String>,
    pub cta_url: Option<String>,
    pub image_path: Option<String>,
    #[default]
    pub accent_theme: String,
    #[default]
    pub is_active: bool,
    #[default]
    pub sort_order: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl PortalBanner {
    pub fn image_url(&self) -> Option<String> {
        self.image_path
            .as_deref()
            .filter(|p| !p.trim().is_empty())
            .map(|_| format!("/branding/banner/{}?v={}", self.id, self.updated_at.as_second()))
    }

    pub async fn ensure_defaults() -> laravel::Result<Vec<Self>> {
        let existing = Self::query()
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .get()
            .await?;

        if !existing.is_empty() || laravel::config().app.env.is_production() {
            return Ok(existing);
        }

        create!(PortalBanner {
            badge: Some("Info Biaya Pendaftaran".to_owned()),
            title: "Pendaftaran Mudah, Transparan & Bebas Biaya Formulir".to_owned(),
            description: Some(
                "Seluruh tahapan pendaftaran gelombang reguler tidak dipungut biaya formulir (Rp 0) dan dapat diakses dari ponsel maupun komputer.".to_owned(),
            ),
            cta_label: Some("Daftar Sekarang".to_owned()),
            cta_url: Some("/daftar".to_owned()),
            accent_theme: "emerald".to_owned(),
            is_active: true,
            sort_order: 10,
        })
        .await?;

        create!(PortalBanner {
            badge: Some("Layanan Bantuan Panitia".to_owned()),
            title: "Butuh Pendampingan Pengisian Formulir?".to_owned(),
            description: Some(
                "Calon murid dan orang tua dapat datang langsung ke loket Panitia SPMB sekolah pada jam layanan dengan membawa berkas persyaratan.".to_owned(),
            ),
            cta_label: Some("Lihat FAQ & Jadwal".to_owned()),
            cta_url: Some("#faq".to_owned()),
            accent_theme: "teal".to_owned(),
            is_active: true,
            sort_order: 20,
        })
        .await?;

        Self::query()
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .get()
            .await
    }

    pub async fn active_list() -> laravel::Result<Vec<Self>> {
        if !laravel::config().app.env.is_production() && !Self::query().exists().await? {
            let _ = Self::ensure_defaults().await?;
        }

        Self::query()
            .filter(Self::is_active.eq(true))
            .order_by(Self::sort_order.asc())
            .order_by(Self::id.asc())
            .limit(6)
            .get()
            .await
    }
}

/// Sanitizes portal CTA URLs so public buttons can only point to safe portal routes,
/// in-page section anchors, or official WhatsApp links — never `/admin*` or script schemes.
pub fn sanitize_portal_cta_url(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() || trimmed.len() > 255 {
        return None;
    }
    if trimmed.chars().any(|c| c.is_control() || c == '\\') {
        return None;
    }

    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("/admin")
        || lower.starts_with("//")
        || lower.starts_with("javascript:")
        || lower.starts_with("data:")
        || lower.starts_with("vbscript:")
    {
        return None;
    }

    if matches!(trimmed, "/" | "/daftar" | "/login" | "/cek-status" | "/portal")
        || (trimmed.starts_with("/cek-status?") && !trimmed.contains(char::is_whitespace))
    {
        return Some(trimmed.to_owned());
    }

    if let Some(anchor) = trimmed.strip_prefix('#') {
        if !anchor.is_empty()
            && anchor.len() <= 48
            && anchor
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Some(trimmed.to_owned());
        }
        return None;
    }

    if let Some(rest) = trimmed.strip_prefix("https://wa.me/")
        && rest.chars().next().is_some_and(|c| c.is_ascii_digit())
        && !trimmed.contains(char::is_whitespace)
    {
        return Some(trimmed.to_owned());
    }

    None
}

fn contains_announcement_copy(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    lower.contains("pengumuman") || lower.contains("hasil seleksi") || lower.contains("/cek-status")
}

fn is_generic_stage_label(label: &str) -> bool {
    let trimmed = label.trim();
    if trimmed.len() < 7 {
        return false;
    }
    let Some(rest) = trimmed
        .get(..6)
        .filter(|prefix| prefix.eq_ignore_ascii_case("tahap "))
        .and_then(|_| trimmed.get(6..))
    else {
        return false;
    };
    !rest.trim().is_empty() && rest.trim().chars().all(|c| c.is_ascii_digit())
}

fn strip_announcement_phrase(text: &str) -> String {
    text.replace("serta pengumuman seleksi", "serta informasi pendaftaran")
        .replace("dan pengumuman seleksi", "dan alur pendaftaran")
        .replace("Serta pengumuman seleksi", "Serta informasi pendaftaran")
        .replace("Dan pengumuman seleksi", "Dan alur pendaftaran")
}

pub fn filter_timeline_for_public(
    items: Vec<PortalTimelineItem>,
    announcement_enabled: bool,
) -> Vec<PortalTimelineItem> {
    if announcement_enabled {
        return items;
    }
    let mut filtered: Vec<PortalTimelineItem> = items
        .into_iter()
        .filter(|item| {
            let desc_lower = item.description.to_ascii_lowercase();
            !contains_announcement_copy(&item.title)
                && !desc_lower.contains("cek pengumuman")
                && !desc_lower.contains("/cek-status")
        })
        .collect();

    if filtered.iter().any(|i| is_generic_stage_label(&i.date_label)) {
        let mut stage_num = 1usize;
        for item in &mut filtered {
            if is_generic_stage_label(&item.date_label) {
                item.date_label = format!("Tahap {stage_num}");
                stage_num += 1;
            }
        }
    }
    filtered
}

pub fn filter_flow_steps_for_public(steps: Vec<PortalFlowStep>, announcement_enabled: bool) -> Vec<PortalFlowStep> {
    if announcement_enabled {
        return steps;
    }
    steps
        .into_iter()
        .filter_map(|step| {
            let title_lower = step.title.to_ascii_lowercase();
            if title_lower.contains("pengumuman") {
                if title_lower.contains("daftar ulang") {
                    Some(PortalFlowStep {
                        title: "Daftar Ulang Murid Baru".to_owned(),
                        description:
                            "Lakukan konfirmasi daftar ulang dan lengkapi administrasi sekolah sesuai jadwal gelombang."
                                .to_owned(),
                    })
                } else {
                    None
                }
            } else {
                Some(step)
            }
        })
        .collect()
}

pub fn filter_faq_for_public(items: Vec<PortalFaqItem>, announcement_enabled: bool) -> Vec<PortalFaqItem> {
    if announcement_enabled {
        return items;
    }
    items
        .into_iter()
        .filter(|faq| {
            let combined = format!("{} {}", faq.question, faq.answer).to_ascii_lowercase();
            !combined.contains("cek status & pengumuman")
                && !combined.contains("cek pengumuman")
                && !combined.contains("/cek-status")
                && !combined.contains("pengumuman hasil")
                && !combined.contains("pengumuman seleksi")
                && !combined.contains("hasil seleksi")
        })
        .collect()
}

pub fn filter_slides_for_public(slides: Vec<PortalSlideView>, announcement_enabled: bool) -> Vec<PortalSlideView> {
    if announcement_enabled {
        return slides;
    }
    let filtered: Vec<PortalSlideView> = slides
        .iter()
        .filter(|slide| {
            let primary_is_status = slide
                .cta_primary_url
                .as_deref()
                .is_some_and(|u| u.trim().to_ascii_lowercase().starts_with("/cek-status"));
            !primary_is_status && !contains_announcement_copy(&slide.title)
        })
        .cloned()
        .collect();

    let source = if filtered.is_empty() { slides } else { filtered };

    source
        .into_iter()
        .map(|mut slide| {
            if let Some(sub) = slide.subtitle.take() {
                slide.subtitle = Some(strip_announcement_phrase(&sub));
            }
            if slide
                .cta_primary_url
                .as_deref()
                .is_some_and(|u| u.trim().to_ascii_lowercase().starts_with("/cek-status"))
            {
                slide.cta_primary_url = Some("#jadwal".to_owned());
                if slide
                    .cta_primary_label
                    .as_deref()
                    .is_some_and(contains_announcement_copy)
                {
                    slide.cta_primary_label = Some("Lihat Jadwal & Alur".to_owned());
                }
            }
            if slide
                .cta_secondary_url
                .as_deref()
                .is_some_and(|u| u.trim().to_ascii_lowercase().starts_with("/cek-status"))
            {
                slide.cta_secondary_url = Some("#jadwal".to_owned());
                if slide
                    .cta_secondary_label
                    .as_deref()
                    .is_some_and(contains_announcement_copy)
                {
                    slide.cta_secondary_label = Some("Lihat Jadwal & Alur".to_owned());
                }
            }
            slide
        })
        .collect()
}

#[derive(Clone, Debug, Serialize)]
pub struct PortalSlideView {
    pub id: u64,
    pub badge: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub cta_primary_label: Option<String>,
    pub cta_primary_url: Option<String>,
    pub cta_secondary_label: Option<String>,
    pub cta_secondary_url: Option<String>,
    pub image_url: Option<String>,
    pub theme_preset: String,
    pub is_active: bool,
    pub sort_order: i32,
}

impl From<&PortalSlide> for PortalSlideView {
    fn from(slide: &PortalSlide) -> Self {
        Self {
            id: slide.id,
            badge: slide.badge.clone(),
            title: slide.title.clone(),
            subtitle: slide.subtitle.clone(),
            cta_primary_label: slide.cta_primary_label.clone(),
            cta_primary_url: sanitize_portal_cta_url(slide.cta_primary_url.as_deref()),
            cta_secondary_label: slide.cta_secondary_label.clone(),
            cta_secondary_url: sanitize_portal_cta_url(slide.cta_secondary_url.as_deref()),
            image_url: slide.image_url(),
            theme_preset: slide.theme_preset.clone(),
            is_active: slide.is_active,
            sort_order: slide.sort_order,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct PortalBannerView {
    pub id: u64,
    pub badge: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub cta_label: Option<String>,
    pub cta_url: Option<String>,
    pub image_url: Option<String>,
    pub accent_theme: String,
    pub is_active: bool,
    pub sort_order: i32,
}

impl From<&PortalBanner> for PortalBannerView {
    fn from(banner: &PortalBanner) -> Self {
        Self {
            id: banner.id,
            badge: banner.badge.clone(),
            title: banner.title.clone(),
            description: banner.description.clone(),
            cta_label: banner.cta_label.clone(),
            cta_url: sanitize_portal_cta_url(banner.cta_url.as_deref()),
            image_url: banner.image_url(),
            accent_theme: banner.accent_theme.clone(),
            is_active: banner.is_active,
            sort_order: banner.sort_order,
        }
    }
}
