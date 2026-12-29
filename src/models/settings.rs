use laravel::db;
use laravel::model::{create, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct FormConfig {
    #[serde(default = "default_form_title")]
    pub form_title: String,
    #[serde(default = "default_form_subtitle")]
    pub form_subtitle: String,
    #[serde(default)]
    pub form_intro_notice: Option<String>,
    #[serde(default = "default_sec_biodata")]
    pub section_biodata_title: String,
    #[serde(default = "default_sec_school")]
    pub section_asal_sekolah_title: String,
    #[serde(default = "default_sec_parents")]
    pub section_orang_tua_title: String,
    #[serde(default = "default_sec_extra")]
    pub section_tambahan_title: String,
    #[serde(default = "default_declaration")]
    pub declaration_text: String,
    #[serde(default = "default_true")]
    pub register_show_email: bool,
    #[serde(default)]
    pub register_require_email: bool,
    #[serde(default = "default_true")]
    pub register_show_nisn: bool,
    #[serde(default)]
    pub register_require_nisn: bool,
    #[serde(default = "default_true")]
    pub register_show_birth_date: bool,
    #[serde(default = "default_true")]
    pub register_require_birth_date: bool,
    #[serde(default = "default_true")]
    pub allow_shared_wa_registration: bool,
    #[serde(default = "default_max_accounts_per_phone")]
    pub max_accounts_per_phone: u16,
    #[serde(default)]
    pub unlimited_wa_phones: Vec<String>,
    #[serde(default = "default_true")]
    pub allow_wa_otp_login: bool,
    #[serde(default = "default_true")]
    pub allow_wa_password_reset: bool,
    #[serde(default = "default_register_title")]
    pub register_title: String,
    #[serde(default = "default_register_subtitle")]
    pub register_subtitle: String,
    #[serde(default = "default_register_email_label")]
    pub register_email_label: String,
    #[serde(default = "default_register_email_placeholder")]
    pub register_email_placeholder: String,
    #[serde(default = "default_register_phone_help")]
    pub register_phone_help: String,
    #[serde(default = "default_register_nisn_help")]
    pub register_nisn_help: String,
    #[serde(default = "default_register_birth_date_help")]
    pub register_birth_date_help: String,
    #[serde(default = "default_login_title")]
    pub login_title: String,
    #[serde(default = "default_login_subtitle")]
    pub login_subtitle: String,
    #[serde(default = "default_login_identifier_placeholder")]
    pub login_identifier_placeholder: String,
}

fn default_true() -> bool {
    true
}

fn default_max_accounts_per_phone() -> u16 {
    10
}

fn default_form_title() -> String {
    "Formulir Biodata Calon Murid & Data Orang Tua/Wali".to_owned()
}

fn default_form_subtitle() -> String {
    "Isi data dengan teliti sesuai Kartu Keluarga (KK) dan Ijazah/Rapor jenjang sebelumnya.".to_owned()
}

fn default_sec_biodata() -> String {
    "Biodata Calon Murid".to_owned()
}

fn default_sec_school() -> String {
    "Data Asal Sekolah".to_owned()
}

fn default_sec_parents() -> String {
    "Data Orang Tua / Wali".to_owned()
}

fn default_sec_extra() -> String {
    "Data Tambahan".to_owned()
}

fn default_declaration() -> String {
    "Saya menyatakan bahwa seluruh data dan dokumen yang diisikan adalah benar dan dapat dipertanggungjawabkan."
        .to_owned()
}

fn default_register_title() -> String {
    "Formulir Pembuatan Akun Calon Murid".to_owned()
}

fn default_register_subtitle() -> String {
    "Data yang Anda isikan akan langsung terhubung ke formulir pendaftaran SPMB.".to_owned()
}

fn default_register_email_label() -> String {
    "Alamat Email".to_owned()
}

fn default_register_email_placeholder() -> String {
    "Contoh: nama@email.com (kosongkan jika tidak punya)".to_owned()
}

fn default_register_phone_help() -> String {
    "Hanya angka tanpa spasi. Boleh menggunakan nomor WA orang tua / wali.".to_owned()
}

fn default_register_nisn_help() -> String {
    "Jika diisi, NISN dapat langsung dipakai untuk login.".to_owned()
}

fn default_register_birth_date_help() -> String {
    "Sesuai Akta Kelahiran / KK. NISN diisi pada formulir lanjutan.".to_owned()
}

fn default_login_title() -> String {
    "Masuk Akun Calon Murid".to_owned()
}

fn default_login_subtitle() -> String {
    "Pilih metode masuk yang paling nyaman untuk Anda.".to_owned()
}

fn default_login_identifier_placeholder() -> String {
    "Contoh: 081234567890 atau 10 digit NISN".to_owned()
}

impl FormConfig {
    /// Returns a sanitized copy safe to share with non-admin applicants (hides internal WA whitelists).
    pub fn public_sanitized(&self) -> Self {
        let mut copy = self.clone();
        copy.unlimited_wa_phones.clear();
        copy
    }
}

impl Default for FormConfig {
    fn default() -> Self {
        Self {
            form_title: default_form_title(),
            form_subtitle: default_form_subtitle(),
            form_intro_notice: None,
            section_biodata_title: default_sec_biodata(),
            section_asal_sekolah_title: default_sec_school(),
            section_orang_tua_title: default_sec_parents(),
            section_tambahan_title: default_sec_extra(),
            declaration_text: default_declaration(),
            register_show_email: true,
            register_require_email: false,
            register_show_nisn: true,
            register_require_nisn: false,
            register_show_birth_date: true,
            register_require_birth_date: true,
            allow_shared_wa_registration: true,
            max_accounts_per_phone: default_max_accounts_per_phone(),
            unlimited_wa_phones: Vec::new(),
            allow_wa_otp_login: true,
            allow_wa_password_reset: true,
            register_title: default_register_title(),
            register_subtitle: default_register_subtitle(),
            register_email_label: default_register_email_label(),
            register_email_placeholder: default_register_email_placeholder(),
            register_phone_help: default_register_phone_help(),
            register_nisn_help: default_register_nisn_help(),
            register_birth_date_help: default_register_birth_date_help(),
            login_title: default_login_title(),
            login_subtitle: default_login_subtitle(),
            login_identifier_placeholder: default_login_identifier_placeholder(),
        }
    }
}

impl FormConfig {
    /// Checks whether a canonicalized WhatsApp number (`08...`) is exempt from the per-phone account cap
    /// (for teachers, boarding-school wardens, or collective coordinators).
    pub fn is_unlimited_wa_phone(&self, canonical_phone: &str) -> bool {
        let variants = crate::support::digits::phone_lookup_variants(canonical_phone);
        self.unlimited_wa_phones.iter().any(|entry| {
            let entry_variants = crate::support::digits::phone_lookup_variants(entry);
            entry_variants.iter().any(|v| variants.contains(v))
        })
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct PrintFormConfig {
    #[serde(default = "default_kop_mode")]
    pub kop_mode: String,
    #[serde(default = "default_kop_align")]
    pub kop_align: String,
    #[serde(default = "default_kop_divider")]
    pub kop_divider_style: String,
    #[serde(default)]
    pub kop_line_1: Option<String>,
    #[serde(default)]
    pub kop_line_2: Option<String>,
    #[serde(default)]
    pub kop_line_3: Option<String>,
    #[serde(default)]
    pub kop_line_4: Option<String>,
    #[serde(default = "default_kop_left_logo_source")]
    pub kop_left_logo_source: String,
    #[serde(default = "default_kop_right_logo_source")]
    pub kop_right_logo_source: String,
    #[serde(default = "default_kop_logo_size")]
    pub kop_logo_size_px: i32,
    #[serde(default = "default_kop_banner_height")]
    pub kop_banner_height_px: i32,
    #[serde(default = "default_paper_size")]
    pub paper_size: String,
    #[serde(default = "default_layout_density")]
    pub layout_density: String,
    #[serde(default = "default_print_form_title")]
    pub print_form_title: String,
    #[serde(default)]
    pub print_form_subtitle: Option<String>,
    #[serde(default = "default_true")]
    pub show_photo_box: bool,
    #[serde(default = "default_true")]
    pub show_qr_code: bool,
    #[serde(default = "default_true")]
    pub show_document_checklist: bool,
    #[serde(default = "default_true")]
    pub show_declaration: bool,
    #[serde(default = "default_true")]
    pub show_signature_block: bool,
    #[serde(default = "default_signature_columns")]
    pub signature_columns: i32,
    #[serde(default)]
    pub signature_city: Option<String>,
    #[serde(default = "default_sig_left")]
    pub signature_left_label: String,
    #[serde(default = "default_sig_center")]
    pub signature_center_label: String,
    #[serde(default = "default_sig_right")]
    pub signature_right_label: String,
    #[serde(default)]
    pub footer_note: Option<String>,
    #[serde(default)]
    pub allow_public_blank_form: bool,
    #[serde(default)]
    pub kop_left_custom_path: Option<String>,
    #[serde(default)]
    pub kop_left_custom_pdf_path: Option<String>,
    #[serde(default)]
    pub kop_right_custom_path: Option<String>,
    #[serde(default)]
    pub kop_right_custom_pdf_path: Option<String>,
    #[serde(default)]
    pub kop_banner_path: Option<String>,
    #[serde(default)]
    pub kop_banner_pdf_path: Option<String>,
}

fn default_kop_mode() -> String {
    "standard".to_owned()
}
fn default_kop_align() -> String {
    "center".to_owned()
}
fn default_kop_divider() -> String {
    "double".to_owned()
}
fn default_kop_left_logo_source() -> String {
    "school".to_owned()
}
fn default_kop_right_logo_source() -> String {
    "none".to_owned()
}
fn default_kop_logo_size() -> i32 {
    54
}
fn default_kop_banner_height() -> i32 {
    88
}
fn default_paper_size() -> String {
    "a4".to_owned()
}
fn default_layout_density() -> String {
    "compact".to_owned()
}
fn default_print_form_title() -> String {
    "FORMULIR PENDAFTARAN MURID BARU (SPMB)".to_owned()
}
fn default_signature_columns() -> i32 {
    3
}
fn default_sig_left() -> String {
    "Orang Tua / Wali".to_owned()
}
fn default_sig_center() -> String {
    "Calon Murid".to_owned()
}
fn default_sig_right() -> String {
    "Panitia Penerima".to_owned()
}

impl Default for PrintFormConfig {
    fn default() -> Self {
        Self {
            kop_mode: default_kop_mode(),
            kop_align: default_kop_align(),
            kop_divider_style: default_kop_divider(),
            kop_line_1: None,
            kop_line_2: None,
            kop_line_3: None,
            kop_line_4: None,
            kop_left_logo_source: default_kop_left_logo_source(),
            kop_right_logo_source: default_kop_right_logo_source(),
            kop_logo_size_px: default_kop_logo_size(),
            kop_banner_height_px: default_kop_banner_height(),
            paper_size: default_paper_size(),
            layout_density: default_layout_density(),
            print_form_title: default_print_form_title(),
            print_form_subtitle: None,
            show_photo_box: true,
            show_qr_code: true,
            show_document_checklist: true,
            show_declaration: true,
            show_signature_block: true,
            signature_columns: default_signature_columns(),
            signature_city: None,
            signature_left_label: default_sig_left(),
            signature_center_label: default_sig_center(),
            signature_right_label: default_sig_right(),
            footer_note: None,
            allow_public_blank_form: false,
            kop_left_custom_path: None,
            kop_left_custom_pdf_path: None,
            kop_right_custom_path: None,
            kop_right_custom_pdf_path: None,
            kop_banner_path: None,
            kop_banner_pdf_path: None,
        }
    }
}

/// Safe public/UI projection of `PrintFormConfig` (never leaks internal storage paths).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PrintFormConfigView {
    pub kop_mode: String,
    pub kop_align: String,
    pub kop_divider_style: String,
    pub kop_line_1: Option<String>,
    pub kop_line_2: Option<String>,
    pub kop_line_3: Option<String>,
    pub kop_line_4: Option<String>,
    pub kop_left_logo_source: String,
    pub kop_right_logo_source: String,
    pub kop_logo_size_px: i32,
    pub kop_banner_height_px: i32,
    pub paper_size: String,
    pub layout_density: String,
    pub print_form_title: String,
    pub print_form_subtitle: Option<String>,
    pub show_photo_box: bool,
    pub show_qr_code: bool,
    pub show_document_checklist: bool,
    pub show_declaration: bool,
    pub show_signature_block: bool,
    pub signature_columns: i32,
    pub signature_city: Option<String>,
    pub signature_left_label: String,
    pub signature_center_label: String,
    pub signature_right_label: String,
    pub footer_note: Option<String>,
    pub allow_public_blank_form: bool,
    pub kop_left_custom_url: Option<String>,
    pub kop_right_custom_url: Option<String>,
    pub kop_banner_url: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecentViewItem {
    pub url: String,
    pub base_path: String,
    pub label: String,
    pub section: String,
    pub visited_at: i64,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, db::Json)]
#[serde(transparent)]
pub struct RecentViewList(pub Vec<RecentViewItem>);

#[model(table = "user_preferences")]
pub struct UserPreference {
    pub id: u64,
    pub user_id: u64,
    #[default]
    pub theme_mode: String,
    #[default]
    pub force_theme: bool,
    #[default]
    pub sidebar_theme: String,
    #[default]
    pub header_theme: String,
    #[default]
    pub active_accent: String,
    #[default]
    pub sidebar_collapsed: bool,
    pub last_visited_url: Option<String>,
    pub last_visited_at: Option<Timestamp>,
    pub last_working_url: Option<String>,
    pub recent_views_json: Option<RecentViewList>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct NewApplicantWaConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_true")]
    pub notify_on_register: bool,
    #[serde(default = "default_true")]
    pub notify_on_submit: bool,
    #[serde(default)]
    pub notify_on_manual_create: bool,
    #[serde(default)]
    pub recipient_phones: Vec<String>,
    #[serde(default)]
    pub send_to_group: bool,
    #[serde(default)]
    pub group_ids: Vec<String>,
}

impl Default for NewApplicantWaConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            notify_on_register: true,
            notify_on_submit: true,
            notify_on_manual_create: false,
            recipient_phones: Vec::new(),
            send_to_group: false,
            group_ids: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct AdmissionWorkflowConfig {
    /// `"direct_accept"` (default: panitia verifikasi / terima langsung tanpa seleksi & perangkingan),
    /// `"auto_accept"` (otomatis diterima saat pendaftar mengirim formulir),
    /// `"selection_ranking"` (seleksi & perangkingan penuh)
    #[serde(default = "default_admission_flow_mode")]
    pub flow_mode: String,
    #[serde(default)]
    pub selection_module_enabled: bool,
    #[serde(default = "default_true")]
    pub reregistration_module_enabled: bool,
    #[serde(default)]
    pub strict_quota_enforcement: bool,
    #[serde(default = "default_true")]
    pub major_selection_enabled: bool,
    #[serde(default = "default_true")]
    pub allow_accept_from_draft: bool,
}

fn default_admission_flow_mode() -> String {
    "direct_accept".to_owned()
}

impl Default for AdmissionWorkflowConfig {
    fn default() -> Self {
        Self {
            flow_mode: default_admission_flow_mode(),
            selection_module_enabled: false,
            reregistration_module_enabled: true,
            strict_quota_enforcement: false,
            major_selection_enabled: true,
            allow_accept_from_draft: true,
        }
    }
}

impl AdmissionWorkflowConfig {
    pub fn normalized(mut self) -> Self {
        self.flow_mode = match self.flow_mode.trim() {
            "auto_accept" => "auto_accept".to_owned(),
            "selection_ranking" => "selection_ranking".to_owned(),
            _ => "direct_accept".to_owned(),
        };
        self
    }

    pub fn is_auto_accept(&self) -> bool {
        self.flow_mode == "auto_accept"
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct DatabaseBackupConfig {
    #[serde(default)]
    pub auto_backup_enabled: bool,
    #[serde(default = "default_backup_schedule_hour")]
    pub schedule_hour: u8,
    #[serde(default = "default_backup_retention_count")]
    pub retention_count: u16,
    #[serde(default = "default_backup_engine")]
    pub preferred_engine: String,
    #[serde(default)]
    pub last_auto_backup_at: Option<String>,
    #[serde(default)]
    pub last_auto_backup_file: Option<String>,
}

fn default_backup_schedule_hour() -> u8 {
    2
}

fn default_backup_retention_count() -> u16 {
    14
}

fn default_backup_engine() -> String {
    "native".to_owned()
}

impl Default for DatabaseBackupConfig {
    fn default() -> Self {
        Self {
            auto_backup_enabled: false,
            schedule_hour: default_backup_schedule_hour(),
            retention_count: default_backup_retention_count(),
            preferred_engine: default_backup_engine(),
            last_auto_backup_at: None,
            last_auto_backup_file: None,
        }
    }
}

#[model(table = "school_settings")]
pub struct SchoolSetting {
    pub id: u64,
    #[default]
    pub app_name: String,
    #[default]
    pub school_name: String,
    pub npsn: Option<String>,
    #[default]
    pub school_level: String,
    pub address: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub website: Option<String>,
    pub school_logo_path: Option<String>,
    #[serde(skip)]
    pub school_logo_pdf_path: Option<String>,
    pub app_logo_path: Option<String>,
    #[default]
    pub regional_locale: String,
    #[default]
    pub timezone: String,
    #[default]
    pub date_format: String,
    #[default]
    pub use_24_hour_clock: bool,
    #[default]
    pub default_theme_mode: String,
    #[default]
    pub enforce_global_theme: bool,
    #[default]
    pub payment_module_enabled: bool,
    #[default]
    pub openwa_enabled: bool,
    #[default]
    pub admin_wa_otp_enabled: bool,
    #[default]
    pub admin_wa_password_reset_enabled: bool,
    pub openwa_base_url: Option<String>,
    #[default]
    pub openwa_endpoint_send_text: String,
    #[serde(skip)]
    pub openwa_api_key_encrypted: Option<String>,
    #[default]
    pub openwa_auth_mode: String,
    pub openwa_session_name: Option<String>,
    #[default]
    pub openwa_timeout_seconds: i32,
    pub form_config_json: Option<FormConfig>,
    #[serde(skip)]
    pub print_form_config_json: Option<PrintFormConfig>,
    pub new_applicant_wa_config_json: Option<NewApplicantWaConfig>,
    pub admission_config_json: Option<AdmissionWorkflowConfig>,
    #[serde(skip)]
    pub backup_config_json: Option<DatabaseBackupConfig>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

/// Safe subset of `SchoolSetting` intended for public pages, applicant portal, and non-settings admin views.
/// Explicitly excludes internal gateway URLs (`openwa_base_url`), committee alert phone/group configs,
/// private WA whitelists, and admin auth feature flags.
#[derive(Clone, Debug, Serialize)]
pub struct PublicSchoolDetail {
    pub app_name: String,
    pub school_name: String,
    pub school_level: String,
    pub npsn: Option<String>,
    pub address: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub website: Option<String>,
    pub payment_module_enabled: bool,
    pub admission_config: AdmissionWorkflowConfig,
    pub school_logo_url: Option<String>,
    pub app_logo_url: Option<String>,
}

impl SchoolSetting {
    pub fn public_detail(&self) -> PublicSchoolDetail {
        PublicSchoolDetail {
            app_name: self.app_name.clone(),
            school_name: self.school_name.clone(),
            school_level: self.school_level.clone(),
            npsn: self.npsn.clone(),
            address: self.address.clone(),
            phone: self.phone.clone(),
            email: self.email.clone(),
            website: self.website.clone(),
            payment_module_enabled: self.payment_module_enabled,
            admission_config: self.effective_admission_config(),
            school_logo_url: self.school_logo_url(),
            app_logo_url: self.app_logo_url(),
        }
    }

    pub fn effective_admission_config(&self) -> AdmissionWorkflowConfig {
        self.admission_config_json.clone().unwrap_or_default().normalized()
    }

    pub fn effective_form_config(&self) -> FormConfig {
        self.form_config_json.clone().unwrap_or_default()
    }

    pub fn effective_new_applicant_wa_config(&self) -> NewApplicantWaConfig {
        self.new_applicant_wa_config_json.clone().unwrap_or_default()
    }

    pub fn effective_backup_config(&self) -> DatabaseBackupConfig {
        let mut cfg = self.backup_config_json.clone().unwrap_or_default();
        cfg.schedule_hour = cfg.schedule_hour.min(23);
        cfg.retention_count = cfg.retention_count.clamp(3, 90);
        if cfg.preferred_engine != "pg_dump" {
            cfg.preferred_engine = "native".to_owned();
        }
        cfg
    }

    pub fn effective_print_form_config(&self) -> PrintFormConfig {
        let mut cfg = self.print_form_config_json.clone().unwrap_or_default();
        cfg.kop_logo_size_px = cfg.kop_logo_size_px.clamp(42, 72);
        cfg.kop_banner_height_px = cfg.kop_banner_height_px.clamp(60, 130);
        cfg.signature_columns = if cfg.signature_columns == 2 { 2 } else { 3 };
        cfg
    }

    pub fn print_form_config_view(&self) -> PrintFormConfigView {
        let cfg = self.effective_print_form_config();
        let ver = self.updated_at.as_second();
        PrintFormConfigView {
            kop_mode: cfg.kop_mode,
            kop_align: cfg.kop_align,
            kop_divider_style: cfg.kop_divider_style,
            kop_line_1: cfg.kop_line_1,
            kop_line_2: cfg.kop_line_2,
            kop_line_3: cfg.kop_line_3,
            kop_line_4: cfg.kop_line_4,
            kop_left_logo_source: cfg.kop_left_logo_source,
            kop_right_logo_source: cfg.kop_right_logo_source,
            kop_logo_size_px: cfg.kop_logo_size_px,
            kop_banner_height_px: cfg.kop_banner_height_px,
            paper_size: cfg.paper_size,
            layout_density: cfg.layout_density,
            print_form_title: cfg.print_form_title,
            print_form_subtitle: cfg.print_form_subtitle,
            show_photo_box: cfg.show_photo_box,
            show_qr_code: cfg.show_qr_code,
            show_document_checklist: cfg.show_document_checklist,
            show_declaration: cfg.show_declaration,
            show_signature_block: cfg.show_signature_block,
            signature_columns: cfg.signature_columns,
            signature_city: cfg.signature_city,
            signature_left_label: cfg.signature_left_label,
            signature_center_label: cfg.signature_center_label,
            signature_right_label: cfg.signature_right_label,
            footer_note: cfg.footer_note,
            allow_public_blank_form: cfg.allow_public_blank_form,
            kop_left_custom_url: cfg
                .kop_left_custom_path
                .as_deref()
                .filter(|p| !p.trim().is_empty())
                .map(|_| format!("/branding/print-asset/kop_left?v={ver}")),
            kop_right_custom_url: cfg
                .kop_right_custom_path
                .as_deref()
                .filter(|p| !p.trim().is_empty())
                .map(|_| format!("/branding/print-asset/kop_right?v={ver}")),
            kop_banner_url: cfg
                .kop_banner_path
                .as_deref()
                .filter(|p| !p.trim().is_empty())
                .map(|_| format!("/branding/print-asset/kop_banner?v={ver}")),
        }
    }
    pub fn school_logo_url(&self) -> Option<String> {
        self.school_logo_path
            .as_deref()
            .filter(|p| !p.trim().is_empty())
            .map(|_| format!("/branding/school-logo?v={}", self.updated_at.as_second()))
    }

    pub fn app_logo_url(&self) -> Option<String> {
        self.app_logo_path
            .as_deref()
            .filter(|p| !p.trim().is_empty())
            .map(|_| format!("/branding/app-logo?v={}", self.updated_at.as_second()))
    }

    pub async fn current() -> laravel::Result<Self> {
        if let Some(setting) = Self::query().order_by(Self::id.asc()).first().await? {
            return Ok(setting);
        }

        create!(SchoolSetting {
            app_name: "Portal SPMB",
            school_name: "Sekolah / Lembaga",
            school_level: "Umum",
            regional_locale: "id-ID",
            timezone: "Asia/Jakarta",
            date_format: "dd/MM/yyyy",
            use_24_hour_clock: true,
            default_theme_mode: "light",
            enforce_global_theme: false,
            payment_module_enabled: false,
            openwa_enabled: false,
            admin_wa_otp_enabled: false,
            admin_wa_password_reset_enabled: false,
            openwa_endpoint_send_text: "/sendText",
            openwa_auth_mode: "both",
            openwa_timeout_seconds: 15,
        })
        .await
    }
}

#[model(table = "audit_logs")]
pub struct AuditLog {
    pub id: u64,
    pub actor_user_id: Option<u64>,
    pub action: String,
    pub entity_type: String,
    pub entity_id: Option<String>,
    pub description: Option<String>,
    pub before_json: Option<Value>,
    pub after_json: Option<Value>,
    pub ip_address: Option<String>,
    pub created_at: Timestamp,
}
