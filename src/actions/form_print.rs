use std::collections::{HashMap, HashSet};

use laravel::storage;
use serde::Serialize;

#[laravel::query]
pub struct PdfDownloadQuery {
    pub download: Option<String>,
}

use crate::actions::documents;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, FormField, Major, PrintFormConfigView, Registration,
    RegistrationDocument, RegistrationMajorChoice, SchoolSetting, TrackDocumentRequirement,
};
use crate::support::datetime::{self, RegionalDateTimeConfig};

#[derive(Clone, Debug, Serialize)]
pub struct PrintableFieldItem {
    pub field_key: String,
    pub label: String,
    pub field_type: String,
    pub column_width: String,
    pub value: String,
    pub options: Vec<String>,
    pub is_required: bool,
    pub is_checked: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct PrintableSection {
    pub key: String,
    pub title: String,
    pub fields: Vec<PrintableFieldItem>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PrintableDocumentItem {
    pub label: String,
    pub is_required: bool,
    pub uploaded_status: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PrintableChoiceOption {
    pub code: String,
    pub label: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct PrintableFormSheet {
    pub is_blank: bool,
    pub print_config: PrintFormConfigView,
    pub school_name: String,
    pub school_level: String,
    pub school_npsn: String,
    pub school_address: String,
    pub school_phone: String,
    pub school_email: String,
    pub school_website: String,
    pub school_logo_url: Option<String>,
    pub app_logo_url: Option<String>,
    pub academic_year_name: String,
    pub registration_number: Option<String>,
    pub status_label: Option<String>,
    pub wave_name: Option<String>,
    pub track_name: Option<String>,
    pub major_choices_summary: Option<String>,
    pub submitted_at: Option<String>,
    pub generated_at: String,
    pub available_waves: Vec<PrintableChoiceOption>,
    pub available_tracks: Vec<PrintableChoiceOption>,
    pub available_majors: Vec<PrintableChoiceOption>,
    pub sections: Vec<PrintableSection>,
    pub documents: Vec<PrintableDocumentItem>,
    pub declaration_text: String,
    pub qr_token: Option<String>,
    #[serde(skip)]
    pub qr_base_url: Option<String>,
    pub qr_svg: Option<String>,
    pub qr_validation_code: Option<String>,
    pub applicant_name_for_sig: Option<String>,
    pub parent_name_for_sig: Option<String>,
}

#[derive(Default)]
pub struct PrintPdfAssets {
    pub kop_left_jpeg: Option<Vec<u8>>,
    pub kop_right_jpeg: Option<Vec<u8>>,
    pub kop_banner_jpeg: Option<Vec<u8>>,
}

async fn read_local_jpeg(path: Option<&str>) -> Option<Vec<u8>> {
    let rel = path?.trim();
    if rel.is_empty() {
        return None;
    }
    let disk = storage::disk("local").ok()?;
    let bytes = disk.get(rel).await.ok()?.to_vec();
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        Some(bytes)
    } else {
        None
    }
}

async fn resolve_logo_jpeg(source: &str, custom_pdf: Option<&str>, school: &SchoolSetting) -> Option<Vec<u8>> {
    match source {
        "school" => read_local_jpeg(school.school_logo_pdf_path.as_deref()).await,
        "app" => {
            let p = school.app_logo_path.as_deref()?;
            let lower = p.to_ascii_lowercase();
            if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
                read_local_jpeg(Some(p)).await
            } else {
                None
            }
        }
        "custom" => read_local_jpeg(custom_pdf).await,
        _ => None,
    }
}

pub async fn load_print_pdf_assets(school: &SchoolSetting) -> PrintPdfAssets {
    let cfg = school.effective_print_form_config();
    if cfg.kop_mode == "image" {
        return PrintPdfAssets {
            kop_left_jpeg: None,
            kop_right_jpeg: None,
            kop_banner_jpeg: read_local_jpeg(cfg.kop_banner_pdf_path.as_deref()).await,
        };
    }
    if cfg.kop_mode == "minimal" {
        return PrintPdfAssets::default();
    }

    PrintPdfAssets {
        kop_left_jpeg: resolve_logo_jpeg(
            &cfg.kop_left_logo_source,
            cfg.kop_left_custom_pdf_path.as_deref(),
            school,
        )
        .await,
        kop_right_jpeg: resolve_logo_jpeg(
            &cfg.kop_right_logo_source,
            cfg.kop_right_custom_pdf_path.as_deref(),
            school,
        )
        .await,
        kop_banner_jpeg: None,
    }
}

fn format_status_label(status: &str) -> String {
    match status {
        "draft" => "Draft (Belum Dikirim)",
        "pending_payment" => "Menunggu Pembayaran",
        "submitted" => "Terkirim",
        "under_review" => "Sedang Diverifikasi",
        "revision_required" => "Perlu Revisi",
        "verified" => "Terverifikasi",
        "accepted" => "Diterima",
        "reregistered" => "Daftar Ulang Selesai",
        "rejected" => "Ditolak",
        _ => status,
    }
    .to_owned()
}

fn resolve_option_labels(field: &FormField) -> Vec<String> {
    if let Some(ref opts) = field.options_json
        && !opts.0.is_empty()
    {
        return opts.0.iter().map(|o| o.label.clone()).collect();
    }
    match field.field_key.as_str() {
        "gender" => vec!["Laki-laki".to_owned(), "Perempuan".to_owned()],
        "religion" => vec![
            "Islam".to_owned(),
            "Kristen".to_owned(),
            "Katolik".to_owned(),
            "Hindu".to_owned(),
            "Buddha".to_owned(),
            "Konghucu".to_owned(),
        ],
        _ => Vec::new(),
    }
}

fn format_option_value(field: &FormField, raw: &str) -> String {
    if let Some(ref opts) = field.options_json
        && let Some(found) = opts.0.iter().find(|o| o.value == raw)
    {
        return found.label.clone();
    }
    if field.field_key == "gender" {
        return match raw {
            "L" | "l" => "Laki-laki".to_owned(),
            "P" | "p" => "Perempuan".to_owned(),
            _ => raw.to_owned(),
        };
    }
    raw.to_owned()
}

fn extract_field_display_value(
    field: &FormField,
    reg: &Registration,
    dt_cfg: &RegionalDateTimeConfig,
) -> (String, bool) {
    let parents = reg.parents_json.as_ref();
    let direct: Option<String> = match field.field_key.as_str() {
        "full_name" => Some(reg.full_name.clone()),
        "nisn" => reg.nisn.clone(),
        "nik" => reg.nik.clone(),
        "gender" => reg.gender.as_deref().map(|g| format_option_value(field, g)),
        "religion" => reg.religion.as_deref().map(|r| format_option_value(field, r)),
        "birth_place" => reg.birth_place.clone(),
        "birth_date" => reg.birth_date.map(|d| datetime::format_date_long(d, dt_cfg)),
        "phone_wa" => reg.phone_wa.clone(),
        "address_full" => reg.address_full.clone(),
        "previous_school_name" => reg.previous_school_name.clone(),
        "previous_school_npsn" => reg.previous_school_npsn.clone(),
        "graduation_year" => reg.graduation_year.map(|y| y.to_string()),
        "father_name" => parents.and_then(|p| p.father_name.clone()),
        "father_phone" => parents.and_then(|p| p.father_phone.clone()),
        "father_job" => parents.and_then(|p| p.father_job.clone()),
        "mother_name" => parents.and_then(|p| p.mother_name.clone()),
        "mother_phone" => parents.and_then(|p| p.mother_phone.clone()),
        "mother_job" => parents.and_then(|p| p.mother_job.clone()),
        "guardian_name" => parents.and_then(|p| p.guardian_name.clone()),
        "guardian_phone" => parents.and_then(|p| p.guardian_phone.clone()),
        _ => None,
    };

    if let Some(val) = direct {
        let trimmed = val.trim().to_owned();
        if !trimmed.is_empty() {
            return (trimmed, false);
        }
    }

    if let Some(map) = reg.custom_fields_json.as_ref().and_then(|v| v.as_object())
        && let Some(raw) = map.get(&field.field_key)
    {
        match raw {
            serde_json::Value::Bool(b) => {
                return (if *b { "Ya" } else { "Tidak" }.to_owned(), *b);
            }
            serde_json::Value::Number(n) => return (n.to_string(), false),
            serde_json::Value::String(s) => {
                let t = s.trim();
                if t.is_empty() {
                    return (String::new(), false);
                }
                let display = match field.field_type.as_str() {
                    "select" | "radio" => format_option_value(field, t),
                    "checkbox" => {
                        let checked = matches!(t, "true" | "1" | "ya" | "Ya");
                        return (if checked { "Ya" } else { "Tidak" }.to_owned(), checked);
                    }
                    _ => t.to_owned(),
                };
                return (display, false);
            }
            _ => {}
        }
    }

    (String::new(), false)
}

fn build_sections(
    fields: Vec<FormField>,
    form_config: &crate::models::FormConfig,
    registration: Option<&Registration>,
    dt_cfg: &RegionalDateTimeConfig,
) -> Vec<PrintableSection> {
    let section_defs = [
        ("biodata", form_config.section_biodata_title.as_str()),
        ("asal_sekolah", form_config.section_asal_sekolah_title.as_str()),
        ("orang_tua", form_config.section_orang_tua_title.as_str()),
        ("tambahan", form_config.section_tambahan_title.as_str()),
    ];

    let mut grouped: HashMap<String, Vec<PrintableFieldItem>> = HashMap::new();
    for field in fields {
        if !field.is_visible {
            continue;
        }
        let options = if registration.is_none() && matches!(field.field_type.as_str(), "select" | "radio") {
            resolve_option_labels(&field)
        } else {
            Vec::new()
        };
        let (value, is_checked) = match registration {
            Some(reg) => extract_field_display_value(&field, reg, dt_cfg),
            None => (String::new(), false),
        };
        grouped
            .entry(field.section.clone())
            .or_default()
            .push(PrintableFieldItem {
                field_key: field.field_key,
                label: field.label,
                field_type: field.field_type,
                column_width: field.column_width,
                value,
                options,
                is_required: field.is_required,
                is_checked,
            });
    }

    section_defs
        .into_iter()
        .filter_map(|(key, title)| {
            let items = grouped.remove(key)?;
            if items.is_empty() {
                None
            } else {
                Some(PrintableSection {
                    key: key.to_owned(),
                    title: title.to_owned(),
                    fields: items,
                })
            }
        })
        .collect()
}

pub async fn build_filled_form_sheet(
    registration: &Registration,
    qr_base_url: Option<&str>,
) -> laravel::Result<PrintableFormSheet> {
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();
    let print_config = school.print_form_config_view();
    let dt_cfg = RegionalDateTimeConfig::from_school(&school);

    let wave = AdmissionWave::find_or_fail(registration.wave_id).await?;
    let year = AcademicYear::find_or_fail(wave.academic_year_id).await?;
    let track = AdmissionTrack::find_or_fail(registration.track_id).await?;

    let choices_raw = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(registration.id))
        .order_by(RegistrationMajorChoice::priority.asc())
        .get()
        .await?;
    let majors_all = Major::query().get().await?;
    let major_map: HashMap<u64, &Major> = majors_all.iter().map(|m| (m.id, m)).collect();
    let major_choices_summary: Vec<String> = choices_raw
        .iter()
        .filter_map(|ch| {
            major_map
                .get(&ch.major_id)
                .map(|m| format!("Pilihan {}: {} ({})", ch.priority, m.name, m.code))
        })
        .collect();

    let fields = FormField::ensure_defaults().await?;
    let sections = build_sections(fields, &form_config, Some(registration), &dt_cfg);

    let doc_reqs = TrackDocumentRequirement::query()
        .filter(TrackDocumentRequirement::track_id.eq(track.id))
        .order_by(TrackDocumentRequirement::sort_order.asc())
        .get()
        .await?;
    let uploaded_docs = RegistrationDocument::query()
        .filter(RegistrationDocument::registration_id.eq(registration.id))
        .get()
        .await?;
    let uploaded_map: HashMap<u64, &RegistrationDocument> =
        uploaded_docs.iter().map(|d| (d.requirement_id, d)).collect();

    let documents_list: Vec<PrintableDocumentItem> = doc_reqs
        .into_iter()
        .map(|req| {
            let status = uploaded_map.get(&req.id).map(|u| match u.status.as_str() {
                "valid" => "Valid".to_owned(),
                "invalid" => "Perlu Perbaikan".to_owned(),
                _ => "Sudah Diunggah".to_owned(),
            });
            PrintableDocumentItem {
                label: req.label,
                is_required: req.is_required,
                uploaded_status: status,
            }
        })
        .collect();

    let qr_enabled = print_config.show_qr_code;
    let (qr_token, qr_svg, qr_validation_code) = if qr_enabled {
        let url = documents::qr_verification_url_with_base(&registration.qr_token, qr_base_url);
        let svg = documents::render_qr_svg(&url, 110);
        let code = documents::qr_hmac_signature(&registration.qr_token);
        (Some(registration.qr_token.clone()), Some(svg), Some(code))
    } else {
        (None, None, None)
    };

    let parent_name = registration
        .parents_json
        .as_ref()
        .and_then(|p| {
            p.father_name
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| p.mother_name.as_deref().filter(|s| !s.trim().is_empty()))
                .or_else(|| p.guardian_name.as_deref().filter(|s| !s.trim().is_empty()))
        })
        .map(ToOwned::to_owned);

    let submitted_at = registration
        .submitted_at
        .map(|ts| datetime::format_datetime_long(ts, &dt_cfg));

    Ok(PrintableFormSheet {
        is_blank: false,
        print_config,
        school_logo_url: school.school_logo_url(),
        app_logo_url: school.app_logo_url(),
        school_name: school.school_name,
        school_level: school.school_level,
        school_npsn: school.npsn.unwrap_or_else(|| "-".to_owned()),
        school_address: school.address.unwrap_or_default(),
        school_phone: school.phone.unwrap_or_default(),
        school_email: school.email.unwrap_or_default(),
        school_website: school.website.unwrap_or_default(),
        academic_year_name: year.name,
        registration_number: registration
            .registration_number
            .clone()
            .or_else(|| Some(format!("DRAFT-{}", registration.id))),
        status_label: Some(format_status_label(&registration.status)),
        wave_name: Some(wave.name),
        track_name: Some(track.name),
        major_choices_summary: if major_choices_summary.is_empty() {
            None
        } else {
            Some(major_choices_summary.join("  |  "))
        },
        submitted_at,
        generated_at: datetime::format_now_long(&dt_cfg),
        available_waves: Vec::new(),
        available_tracks: Vec::new(),
        available_majors: Vec::new(),
        sections,
        documents: documents_list,
        declaration_text: form_config.declaration_text,
        qr_token,
        qr_base_url: qr_base_url.map(str::to_owned),
        qr_svg,
        qr_validation_code,
        applicant_name_for_sig: Some(registration.full_name.clone()),
        parent_name_for_sig: parent_name,
    })
}

pub async fn build_blank_form_sheet() -> laravel::Result<PrintableFormSheet> {
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();
    let print_config = school.print_form_config_view();
    let dt_cfg = RegionalDateTimeConfig::from_school(&school);

    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;

    let (waves, tracks) = if let Some(ref year) = active_year {
        let w = AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(year.id))
            .order_by(AdmissionWave::registration_start_date.asc())
            .get()
            .await?;
        let t = AdmissionTrack::query()
            .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::is_active.eq(true))
            .order_by(AdmissionTrack::sort_order.asc())
            .get()
            .await?;
        (w, t)
    } else {
        (Vec::new(), Vec::new())
    };

    let majors = Major::query()
        .filter(Major::is_active.eq(true))
        .order_by(Major::sort_order.asc())
        .get()
        .await?;

    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let mut seen_docs = HashSet::new();
    let mut documents_list = Vec::new();
    if !track_ids.is_empty() {
        for req in TrackDocumentRequirement::query()
            .filter(TrackDocumentRequirement::track_id.is_in(&track_ids))
            .order_by(TrackDocumentRequirement::sort_order.asc())
            .get()
            .await?
        {
            let key = req.label.trim().to_ascii_lowercase();
            if seen_docs.insert(key) {
                documents_list.push(PrintableDocumentItem {
                    label: req.label,
                    is_required: req.is_required,
                    uploaded_status: None,
                });
            }
        }
    }

    let fields = FormField::ensure_defaults().await?;
    let sections = build_sections(fields, &form_config, None, &dt_cfg);

    Ok(PrintableFormSheet {
        is_blank: true,
        print_config,
        school_logo_url: school.school_logo_url(),
        app_logo_url: school.app_logo_url(),
        school_name: school.school_name,
        school_level: school.school_level,
        school_npsn: school.npsn.unwrap_or_else(|| "-".to_owned()),
        school_address: school.address.unwrap_or_default(),
        school_phone: school.phone.unwrap_or_default(),
        school_email: school.email.unwrap_or_default(),
        school_website: school.website.unwrap_or_default(),
        academic_year_name: active_year
            .map(|y| y.name)
            .unwrap_or_else(|| "Tahun Ajaran Aktif".to_owned()),
        registration_number: None,
        status_label: None,
        wave_name: None,
        track_name: None,
        major_choices_summary: None,
        submitted_at: None,
        generated_at: datetime::format_now_long(&dt_cfg),
        available_waves: waves
            .into_iter()
            .map(|w| PrintableChoiceOption {
                code: w.code,
                label: w.name,
            })
            .collect(),
        available_tracks: tracks
            .into_iter()
            .map(|t| PrintableChoiceOption {
                code: t.code,
                label: t.name,
            })
            .collect(),
        available_majors: majors
            .into_iter()
            .map(|m| PrintableChoiceOption {
                code: m.code,
                label: m.name,
            })
            .collect(),
        sections,
        documents: documents_list,
        declaration_text: form_config.declaration_text,
        qr_token: None,
        qr_base_url: None,
        qr_svg: None,
        qr_validation_code: None,
        applicant_name_for_sig: None,
        parent_name_for_sig: None,
    })
}
