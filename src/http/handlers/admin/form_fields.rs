use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::{form_fields as ff_actions, form_print, rbac};
use crate::models::{
    FormConfig, FormField, FormFieldOption, FormFieldOptionList, PrintFormConfig, SchoolSetting, User,
};
use crate::support::digits;

#[laravel::input]
pub struct OptionItemInput {
    pub value: String,
    pub label: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreFormFieldInput {
    #[validate(required, max_length(32))]
    pub section: String,
    #[validate(max_length(64))]
    pub field_key: Option<String>,
    #[validate(required, max_length(150))]
    pub label: String,
    #[validate(required, max_length(24))]
    pub field_type: String,
    #[validate(max_length(16))]
    pub column_width: Option<String>,
    #[validate(max_length(24))]
    pub input_mask: Option<String>,
    pub min_length: Option<i32>,
    pub max_length: Option<i32>,
    #[validate(max_length(255))]
    pub default_value: Option<String>,
    #[validate(max_length(255))]
    pub placeholder: Option<String>,
    #[validate(max_length(500))]
    pub help_text: Option<String>,
    #[serde(default)]
    pub options: Vec<OptionItemInput>,
    #[serde(default)]
    pub is_required: bool,
    #[serde(default)]
    pub is_visible: bool,
    pub sort_order: Option<i32>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateFormFieldInput {
    #[validate(required, max_length(32))]
    pub section: String,
    #[validate(required, max_length(150))]
    pub label: String,
    #[validate(required, max_length(24))]
    pub field_type: String,
    #[validate(max_length(16))]
    pub column_width: Option<String>,
    #[validate(max_length(24))]
    pub input_mask: Option<String>,
    pub min_length: Option<i32>,
    pub max_length: Option<i32>,
    #[validate(max_length(255))]
    pub default_value: Option<String>,
    #[validate(max_length(255))]
    pub placeholder: Option<String>,
    #[validate(max_length(500))]
    pub help_text: Option<String>,
    #[serde(default)]
    pub options: Vec<OptionItemInput>,
    #[serde(default)]
    pub is_required: bool,
    #[serde(default)]
    pub is_visible: bool,
    pub sort_order: Option<i32>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateFormSettingsInput {
    #[validate(required, max_length(180))]
    pub form_title: String,
    #[validate(required, max_length(400))]
    pub form_subtitle: String,
    #[validate(max_length(800))]
    pub form_intro_notice: Option<String>,
    #[validate(required, max_length(120))]
    pub section_biodata_title: String,
    #[validate(required, max_length(120))]
    pub section_asal_sekolah_title: String,
    #[validate(required, max_length(120))]
    pub section_orang_tua_title: String,
    #[validate(required, max_length(120))]
    pub section_tambahan_title: String,
    #[validate(required, max_length(600))]
    pub declaration_text: String,
    #[serde(default)]
    pub register_show_email: bool,
    #[serde(default)]
    pub register_require_email: bool,
    #[serde(default)]
    pub register_show_nisn: bool,
    #[serde(default)]
    pub register_require_nisn: bool,
    #[serde(default = "default_true_flag")]
    pub register_show_birth_date: bool,
    #[serde(default = "default_true_flag")]
    pub register_require_birth_date: bool,
    #[serde(default = "default_true_flag")]
    pub allow_shared_wa_registration: bool,
    pub max_accounts_per_phone: Option<u16>,
    #[validate(max_length(4000))]
    pub unlimited_wa_phones_text: Option<String>,
    #[serde(default)]
    pub allow_wa_otp_login: bool,
    #[serde(default)]
    pub allow_wa_password_reset: bool,
    #[validate(max_length(160))]
    pub register_title: Option<String>,
    #[validate(max_length(300))]
    pub register_subtitle: Option<String>,
    #[validate(max_length(120))]
    pub register_email_label: Option<String>,
    #[validate(max_length(255))]
    pub register_email_placeholder: Option<String>,
    #[validate(max_length(255))]
    pub register_phone_help: Option<String>,
    #[validate(max_length(255))]
    pub register_nisn_help: Option<String>,
    #[validate(max_length(255))]
    pub register_birth_date_help: Option<String>,
    #[validate(max_length(160))]
    pub login_title: Option<String>,
    #[validate(max_length(300))]
    pub login_subtitle: Option<String>,
    #[validate(max_length(255))]
    pub login_identifier_placeholder: Option<String>,
    #[validate(max_length(150))]
    pub reg_full_name_label: Option<String>,
    #[validate(max_length(255))]
    pub reg_full_name_placeholder: Option<String>,
    #[validate(max_length(150))]
    pub reg_previous_school_label: Option<String>,
    #[validate(max_length(255))]
    pub reg_previous_school_placeholder: Option<String>,
    #[validate(max_length(500))]
    pub reg_previous_school_help: Option<String>,
    #[validate(max_length(150))]
    pub reg_phone_label: Option<String>,
    #[validate(max_length(255))]
    pub reg_phone_placeholder: Option<String>,
    #[validate(max_length(150))]
    pub reg_birth_date_label: Option<String>,
    #[validate(max_length(255))]
    pub reg_birth_date_placeholder: Option<String>,
    #[validate(max_length(150))]
    pub reg_nisn_label: Option<String>,
    #[validate(max_length(255))]
    pub reg_nisn_placeholder: Option<String>,
}

fn default_true_flag() -> bool {
    true
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdatePrintFormSettingsInput {
    #[validate(max_length(16))]
    pub kop_mode: Option<String>,
    #[validate(max_length(16))]
    pub kop_align: Option<String>,
    #[validate(max_length(16))]
    pub kop_divider_style: Option<String>,
    #[validate(max_length(180))]
    pub kop_line_1: Option<String>,
    #[validate(max_length(180))]
    pub kop_line_2: Option<String>,
    #[validate(max_length(220))]
    pub kop_line_3: Option<String>,
    #[validate(max_length(300))]
    pub kop_line_4: Option<String>,
    #[validate(max_length(16))]
    pub kop_left_logo_source: Option<String>,
    #[validate(max_length(16))]
    pub kop_right_logo_source: Option<String>,
    pub kop_logo_size_px: Option<i32>,
    pub kop_banner_height_px: Option<i32>,
    #[validate(max_length(8))]
    pub paper_size: Option<String>,
    #[validate(max_length(16))]
    pub layout_density: Option<String>,
    #[validate(required, max_length(160))]
    pub print_form_title: String,
    #[validate(max_length(260))]
    pub print_form_subtitle: Option<String>,
    #[serde(default)]
    pub show_photo_box: bool,
    #[serde(default)]
    pub show_qr_code: bool,
    #[serde(default)]
    pub show_document_checklist: bool,
    #[serde(default)]
    pub show_declaration: bool,
    #[serde(default)]
    pub show_signature_block: bool,
    pub signature_columns: Option<i32>,
    #[validate(max_length(100))]
    pub signature_city: Option<String>,
    #[validate(max_length(80))]
    pub signature_left_label: Option<String>,
    #[validate(max_length(80))]
    pub signature_center_label: Option<String>,
    #[validate(max_length(80))]
    pub signature_right_label: Option<String>,
    #[validate(max_length(240))]
    pub footer_note: Option<String>,
    #[serde(default)]
    pub allow_public_blank_form: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ReorderFormFieldInput {
    pub field_id: u64,
    #[validate(required, max_length(8))]
    pub direction: String,
}

fn clean_options(field_type: &str, items: Vec<OptionItemInput>) -> Option<FormFieldOptionList> {
    if field_type != "select" && field_type != "radio" {
        return None;
    }

    let cleaned: Vec<FormFieldOption> = items
        .into_iter()
        .filter_map(|item| {
            let label = item.label.trim().to_owned();
            if label.is_empty() {
                return None;
            }
            let value = if item.value.trim().is_empty() {
                ff_actions::slugify_field_key(&label)
            } else {
                item.value.trim().to_owned()
            };
            Some(FormFieldOption { value, label })
        })
        .collect();

    Some(FormFieldOptionList(cleaned))
}

fn sanitize_len_bounds(min_len: Option<i32>, max_len: Option<i32>) -> Result<(Option<i32>, Option<i32>), &'static str> {
    let min_v = min_len.filter(|&v| v > 0).map(|v| v.min(1000));
    let max_v = max_len.filter(|&v| v > 0).map(|v| v.min(2000));
    if let (Some(lo), Some(hi)) = (min_v, max_v)
        && lo > hi
    {
        return Err("Panjang minimum tidak boleh melebihi panjang maksimum.");
    }
    Ok((min_v, max_v))
}

pub async fn index() -> laravel::Result<Page> {
    let fields = FormField::ensure_defaults().await?;
    let school = SchoolSetting::current().await?;
    let form_config = school.effective_form_config();
    let print_form_config = school.print_form_config_view();
    let blank_form_preview = form_print::build_blank_form_sheet().await?;

    Ok(inertia::render(
        "Admin/FormFields/Index",
        props! {
            fields => fields,
            formConfig => form_config,
            printFormConfig => print_form_config,
            blankFormPreview => blank_form_preview,
            openwaEnabled => school.openwa_enabled,
        },
    ))
}

fn opt_trim(raw: Option<String>) -> Option<String> {
    raw.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty())
}

pub async fn update_print_settings(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UpdatePrintFormSettingsInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let mut school = SchoolSetting::current().await?;
    let existing = school.effective_print_form_config();

    let kop_mode = match form.kop_mode.as_deref().unwrap_or(&existing.kop_mode) {
        "image" => "image",
        "minimal" => "minimal",
        _ => "standard",
    }
    .to_owned();
    let kop_align = match form.kop_align.as_deref().unwrap_or(&existing.kop_align) {
        "left" => "left",
        _ => "center",
    }
    .to_owned();
    let kop_divider_style = match form.kop_divider_style.as_deref().unwrap_or(&existing.kop_divider_style) {
        "single" => "single",
        "accent" => "accent",
        _ => "double",
    }
    .to_owned();

    let norm_logo_src = |raw: Option<&str>, fallback: &str, has_custom: bool| -> String {
        match raw.unwrap_or(fallback) {
            "school" => "school",
            "app" => "app",
            "custom" if has_custom => "custom",
            "none" => "none",
            _ => "none",
        }
        .to_owned()
    };

    let kop_left_logo_source = norm_logo_src(
        form.kop_left_logo_source.as_deref(),
        &existing.kop_left_logo_source,
        existing.kop_left_custom_path.is_some(),
    );
    let kop_right_logo_source = norm_logo_src(
        form.kop_right_logo_source.as_deref(),
        &existing.kop_right_logo_source,
        existing.kop_right_custom_path.is_some(),
    );

    let paper_size = match form.paper_size.as_deref().unwrap_or(&existing.paper_size) {
        "f4" => "f4",
        _ => "a4",
    }
    .to_owned();
    let layout_density = match form.layout_density.as_deref().unwrap_or(&existing.layout_density) {
        "standard" => "standard",
        _ => "compact",
    }
    .to_owned();

    let next = PrintFormConfig {
        kop_mode,
        kop_align,
        kop_divider_style,
        kop_line_1: opt_trim(form.kop_line_1),
        kop_line_2: opt_trim(form.kop_line_2),
        kop_line_3: opt_trim(form.kop_line_3),
        kop_line_4: opt_trim(form.kop_line_4),
        kop_left_logo_source,
        kop_right_logo_source,
        kop_logo_size_px: form.kop_logo_size_px.unwrap_or(existing.kop_logo_size_px).clamp(42, 72),
        kop_banner_height_px: form
            .kop_banner_height_px
            .unwrap_or(existing.kop_banner_height_px)
            .clamp(60, 130),
        paper_size,
        layout_density,
        print_form_title: form.print_form_title.trim().to_owned(),
        print_form_subtitle: opt_trim(form.print_form_subtitle),
        show_photo_box: form.show_photo_box,
        show_qr_code: form.show_qr_code,
        show_document_checklist: form.show_document_checklist,
        show_declaration: form.show_declaration,
        show_signature_block: form.show_signature_block,
        signature_columns: if form.signature_columns.unwrap_or(existing.signature_columns) == 2 {
            2
        } else {
            3
        },
        signature_city: opt_trim(form.signature_city),
        signature_left_label: opt_trim(form.signature_left_label).unwrap_or_else(|| "Orang Tua / Wali".to_owned()),
        signature_center_label: opt_trim(form.signature_center_label).unwrap_or_else(|| "Calon Murid".to_owned()),
        signature_right_label: opt_trim(form.signature_right_label).unwrap_or_else(|| "Panitia Penerima".to_owned()),
        footer_note: opt_trim(form.footer_note),
        allow_public_blank_form: form.allow_public_blank_form,
        // Always preserve uploaded asset paths safely
        kop_left_custom_path: existing.kop_left_custom_path,
        kop_left_custom_pdf_path: existing.kop_left_custom_pdf_path,
        kop_right_custom_path: existing.kop_right_custom_path,
        kop_right_custom_pdf_path: existing.kop_right_custom_pdf_path,
        kop_banner_path: existing.kop_banner_path,
        kop_banner_pdf_path: existing.kop_banner_pdf_path,
    };

    update!(school {
        print_form_config_json: Some(next.clone()),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "print_form_config.update",
        "SchoolSetting",
        Some(school.id.to_string()),
        "Memperbarui pengaturan cetak, kop surat, dan logo formulir SPMB",
        None,
        Some(json!({
            "kop_mode": next.kop_mode,
            "paper_size": next.paper_size,
            "layout_density": next.layout_density,
            "allow_public_blank_form": next.allow_public_blank_form,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        "Pengaturan cetak, kop surat, dan logo formulir berhasil disimpan.",
    )?;

    Ok(redirect!(index))
}

pub async fn download_blank_form_pdf(Query(query): Query<form_print::PdfDownloadQuery>) -> laravel::Result<Response> {
    let as_download = query.download.as_deref() == Some("1");
    crate::http::handlers::applicant::portal::render_blank_form_pdf_response(as_download).await
}

pub async fn show_blank_form_print() -> laravel::Result<Page> {
    let sheet = form_print::build_blank_form_sheet().await?;
    Ok(inertia::render(
        "Print/RegistrationFormPrint",
        props! {
            sheet => sheet,
            pdfUrl => "/admin/form-fields/blank-form.pdf?download=1",
            backUrl => "/admin/form-fields",
            backLabel => "Kembali ke Kelola Formulir",
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<StoreFormFieldInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let _ = FormField::ensure_defaults().await?;

    let section = ff_actions::normalize_section(&form.section).to_owned();
    let field_type = ff_actions::normalize_field_type(&form.field_type).to_owned();
    let column_width = ff_actions::normalize_column_width(form.column_width.as_deref()).to_owned();
    let input_mask = ff_actions::normalize_input_mask(form.input_mask.as_deref(), &field_type);
    let (min_length, max_length) = match sanitize_len_bounds(form.min_length, form.max_length) {
        Ok(b) => b,
        Err(msg) => invalid!(min_length => msg),
    };

    let raw_key = form
        .field_key
        .as_deref()
        .filter(|k| !k.trim().is_empty())
        .unwrap_or(&form.label);
    let field_key = ff_actions::slugify_field_key(raw_key);
    if field_key.is_empty() {
        invalid!(field_key => "Kode field tidak valid. Gunakan huruf atau angka.");
    }

    let exists = FormField::query()
        .filter(FormField::field_key.eq(&field_key))
        .exists()
        .await?;
    if exists {
        invalid!(field_key => "Kode field sudah terdaftar. Gunakan nama atau kode lain.");
    }

    let options_json = clean_options(&field_type, form.options);
    if matches!(field_type.as_str(), "select" | "radio") && options_json.as_ref().is_none_or(|l| l.0.is_empty()) {
        invalid!(options => "Minimal isi 1 opsi pilihan untuk tipe Dropdown atau Radio.");
    }

    let max_order = FormField::query()
        .filter(FormField::section.eq(&section))
        .order_by(FormField::sort_order.desc())
        .first()
        .await?
        .map(|f| f.sort_order + 10)
        .unwrap_or(100);

    let created = create!(FormField {
        section: section.clone(),
        field_key: field_key.clone(),
        label: form.label.trim().to_owned(),
        field_type: field_type.clone(),
        column_width: column_width,
        input_mask: input_mask,
        min_length: min_length,
        max_length: max_length,
        default_value: form
            .default_value
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        placeholder: form.placeholder.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty()),
        help_text: form.help_text.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty()),
        options_json: options_json,
        is_system: false,
        is_locked: false,
        is_required: if form.is_visible { form.is_required } else { false },
        is_visible: form.is_visible,
        sort_order: form.sort_order.unwrap_or(max_order),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "form_field.create",
        "FormField",
        Some(created.id.to_string()),
        format!("Menambahkan field formulir '{}' ({})", created.label, created.field_key),
        None,
        Some(json!({
            "field_key": created.field_key,
            "section": created.section,
            "type": created.field_type,
            "column_width": created.column_width,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Field formulir '{}' berhasil ditambahkan.", created.label),
    )?;

    Ok(redirect!(index))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut form_field: FormField,
    input: ValidRequest<UpdateFormFieldInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let next_section = if form_field.is_system {
        form_field.section.clone()
    } else {
        ff_actions::normalize_section(&form.section).to_owned()
    };

    let next_type = if form_field.is_system {
        form_field.field_type.clone()
    } else {
        ff_actions::normalize_field_type(&form.field_type).to_owned()
    };

    let column_width =
        ff_actions::normalize_column_width(form.column_width.as_deref().or(Some(form_field.column_width.as_str())))
            .to_owned();

    let input_mask = if form_field.is_system {
        form_field.input_mask.clone()
    } else {
        ff_actions::normalize_input_mask(form.input_mask.as_deref(), &next_type)
    };

    let (min_length, max_length) = if form_field.is_system {
        (form_field.min_length, form_field.max_length)
    } else {
        match sanitize_len_bounds(form.min_length, form.max_length) {
            Ok(b) => b,
            Err(msg) => invalid!(min_length => msg),
        }
    };

    let options_json = if form_field.is_system {
        form_field.options_json.clone()
    } else {
        let cleaned = clean_options(&next_type, form.options);
        if matches!(next_type.as_str(), "select" | "radio") && cleaned.as_ref().is_none_or(|l| l.0.is_empty()) {
            invalid!(options => "Minimal isi 1 opsi pilihan untuk tipe Dropdown atau Radio.");
        }
        cleaned
    };

    let (is_visible, is_required) = if form_field.is_locked {
        // Locked core fields stay visible & required for valid SPMB selection
        (true, true)
    } else {
        (form.is_visible, if form.is_visible { form.is_required } else { false })
    };

    update!(form_field {
        section: next_section,
        label: form.label.trim().to_owned(),
        field_type: next_type,
        column_width: column_width,
        input_mask: input_mask,
        min_length: min_length,
        max_length: max_length,
        default_value: form
            .default_value
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        placeholder: form.placeholder.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty()),
        help_text: form.help_text.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty()),
        options_json: options_json,
        is_required: is_required,
        is_visible: is_visible,
        sort_order: form.sort_order.unwrap_or(form_field.sort_order),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "form_field.update",
        "FormField",
        Some(form_field.id.to_string()),
        format!("Memperbarui pengaturan field formulir '{}'", form_field.label),
        None,
        Some(json!({
            "field_key": form_field.field_key,
            "column_width": form_field.column_width,
            "is_visible": form_field.is_visible,
            "is_required": form_field.is_required,
            "sort_order": form_field.sort_order,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Field formulir '{}' berhasil diperbarui.", form_field.label),
    )?;

    Ok(redirect!(index))
}

pub async fn update_settings(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UpdateFormSettingsInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let mut school = SchoolSetting::current().await?;
    let current_cfg = school.effective_form_config();

    let pick_or_keep = |incoming: Option<String>, fallback: String| -> String {
        incoming
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or(fallback)
    };

    let max_accounts_per_phone = match form.max_accounts_per_phone {
        Some(v) if v > 500 => {
            invalid!(max_accounts_per_phone => "Batas maksimal akun per nomor WA harus antara 0 (tanpa batas) sampai 500.");
        }
        Some(v) => v,
        None => current_cfg.max_accounts_per_phone,
    };

    let unlimited_wa_phones = match form.unlimited_wa_phones_text.as_deref() {
        Some(raw) => {
            let mut cleaned = Vec::new();
            for token in raw.split(['\n', '\r', ',', ';']) {
                let t = token.trim();
                if t.is_empty() {
                    continue;
                }
                match digits::normalize_wa_phone(t, "Nomor WA kolektif") {
                    Ok(canon) => {
                        if !cleaned.contains(&canon) {
                            cleaned.push(canon);
                        }
                    }
                    Err(msg) => {
                        invalid!(unlimited_wa_phones_text => format!("Baris '{t}': {msg}"));
                    }
                }
                if cleaned.len() > 100 {
                    invalid!(unlimited_wa_phones_text => "Maksimal 100 nomor WA kolektif dapat ditambahkan.");
                }
            }
            cleaned
        }
        None => current_cfg.unlimited_wa_phones,
    };

    let next_config = FormConfig {
        form_title: form.form_title.trim().to_owned(),
        form_subtitle: form.form_subtitle.trim().to_owned(),
        form_intro_notice: form
            .form_intro_notice
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        section_biodata_title: form.section_biodata_title.trim().to_owned(),
        section_asal_sekolah_title: form.section_asal_sekolah_title.trim().to_owned(),
        section_orang_tua_title: form.section_orang_tua_title.trim().to_owned(),
        section_tambahan_title: form.section_tambahan_title.trim().to_owned(),
        declaration_text: form.declaration_text.trim().to_owned(),
        register_show_email: form.register_show_email,
        register_require_email: form.register_show_email && form.register_require_email,
        register_show_nisn: form.register_show_nisn,
        register_require_nisn: form.register_show_nisn && form.register_require_nisn,
        register_show_birth_date: form.register_show_birth_date,
        register_require_birth_date: form.register_show_birth_date && form.register_require_birth_date,
        allow_shared_wa_registration: form.allow_shared_wa_registration,
        max_accounts_per_phone,
        unlimited_wa_phones,
        allow_wa_otp_login: form.allow_wa_otp_login,
        allow_wa_password_reset: form.allow_wa_password_reset,
        register_title: pick_or_keep(form.register_title, current_cfg.register_title),
        register_subtitle: pick_or_keep(form.register_subtitle, current_cfg.register_subtitle),
        register_email_label: pick_or_keep(form.register_email_label, current_cfg.register_email_label),
        register_email_placeholder: pick_or_keep(
            form.register_email_placeholder,
            current_cfg.register_email_placeholder,
        ),
        register_phone_help: pick_or_keep(form.register_phone_help, current_cfg.register_phone_help),
        register_nisn_help: pick_or_keep(form.register_nisn_help, current_cfg.register_nisn_help),
        register_birth_date_help: pick_or_keep(form.register_birth_date_help, current_cfg.register_birth_date_help),
        login_title: pick_or_keep(form.login_title, current_cfg.login_title),
        login_subtitle: pick_or_keep(form.login_subtitle, current_cfg.login_subtitle),
        login_identifier_placeholder: pick_or_keep(
            form.login_identifier_placeholder,
            current_cfg.login_identifier_placeholder,
        ),
    };

    update!(school {
        form_config_json: Some(next_config.clone()),
    })
    .await?;

    struct FieldSyncUpdate {
        key: &'static str,
        label: Option<String>,
        placeholder: Option<String>,
        help_text: Option<Option<String>>,
    }

    // Sync /daftar inline field labels & placeholders directly into `form_fields` (single source of truth)
    let sync_updates = [
        FieldSyncUpdate {
            key: "full_name",
            label: form.reg_full_name_label,
            placeholder: form.reg_full_name_placeholder,
            help_text: None,
        },
        FieldSyncUpdate {
            key: "previous_school_name",
            label: form.reg_previous_school_label,
            placeholder: form.reg_previous_school_placeholder,
            help_text: form.reg_previous_school_help.map(|s| {
                let t = s.trim().to_owned();
                if t.is_empty() { None } else { Some(t) }
            }),
        },
        FieldSyncUpdate {
            key: "phone_wa",
            label: form.reg_phone_label,
            placeholder: form.reg_phone_placeholder,
            help_text: None,
        },
        FieldSyncUpdate {
            key: "birth_date",
            label: form.reg_birth_date_label,
            placeholder: form.reg_birth_date_placeholder,
            help_text: None,
        },
        FieldSyncUpdate {
            key: "nisn",
            label: form.reg_nisn_label,
            placeholder: form.reg_nisn_placeholder,
            help_text: None,
        },
    ];

    let has_any_sync = sync_updates
        .iter()
        .any(|u| u.label.is_some() || u.placeholder.is_some() || u.help_text.is_some());
    if has_any_sync {
        let _ = FormField::ensure_defaults().await?;
        let keys = ["full_name", "previous_school_name", "phone_wa", "birth_date", "nisn"];
        let rows = FormField::query()
            .filter(FormField::field_key.is_in(keys))
            .get()
            .await?;

        for mut row in rows {
            let Some(spec) = sync_updates.iter().find(|u| u.key == row.field_key.as_str()) else {
                continue;
            };
            let next_lbl = &spec.label;
            let next_ph = &spec.placeholder;
            let next_help = &spec.help_text;

            let updated_label = next_lbl
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| row.label.clone());
            let updated_placeholder = match next_ph {
                Some(raw) => {
                    let t = raw.trim().to_owned();
                    if t.is_empty() { None } else { Some(t) }
                }
                None => row.placeholder.clone(),
            };
            let updated_help = match next_help {
                Some(opt) => opt.clone(),
                None => row.help_text.clone(),
            };

            if updated_label != row.label || updated_placeholder != row.placeholder || updated_help != row.help_text {
                let _ = update!(row {
                    label: updated_label,
                    placeholder: updated_placeholder,
                    help_text: updated_help,
                })
                .await;
            }
        }
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "form_config.update",
        "SchoolSetting",
        Some(school.id.to_string()),
        "Memperbarui kustomisasi tampilan formulir dan pengaturan registrasi/login peserta",
        None,
        Some(json!({
            "register_show_email": next_config.register_show_email,
            "register_require_email": next_config.register_require_email,
            "register_show_nisn": next_config.register_show_nisn,
            "register_require_nisn": next_config.register_require_nisn,
            "register_show_birth_date": next_config.register_show_birth_date,
            "register_require_birth_date": next_config.register_require_birth_date,
            "allow_shared_wa_registration": next_config.allow_shared_wa_registration,
            "max_accounts_per_phone": next_config.max_accounts_per_phone,
            "unlimited_wa_phones_count": next_config.unlimited_wa_phones.len(),
            "allow_wa_otp_login": next_config.allow_wa_otp_login,
            "allow_wa_password_reset": next_config.allow_wa_password_reset,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        "Kustomisasi tampilan formulir dan opsi registrasi berhasil disimpan.",
    )?;

    Ok(redirect!(index))
}

pub async fn reorder(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<ReorderFormFieldInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let target = FormField::find_or_fail(form.field_id).await?;

    let mut siblings = FormField::query()
        .filter(FormField::section.eq(&target.section))
        .order_by(FormField::sort_order.asc())
        .order_by(FormField::id.asc())
        .get()
        .await?;

    let Some(pos) = siblings.iter().position(|f| f.id == target.id) else {
        return Ok(redirect!(index));
    };

    let swap_idx = match form.direction.as_str() {
        "up" if pos > 0 => Some(pos - 1),
        "down" if pos + 1 < siblings.len() => Some(pos + 1),
        _ => None,
    };

    if let Some(other_idx) = swap_idx {
        siblings.swap(pos, other_idx);
        for (idx, item) in siblings.into_iter().enumerate() {
            let mut row = item;
            let next_order = ((idx as i32) + 1) * 10;
            if row.sort_order != next_order {
                let _ = update!(row { sort_order: next_order }).await;
            }
        }

        let _ = rbac::record_audit(
            Some(actor.id),
            "form_field.reorder",
            "FormField",
            Some(target.id.to_string()),
            format!("Mengubah urutan field formulir '{}'", target.label),
            None,
            Some(json!({ "direction": form.direction })),
            Some(request.ip().to_string()),
        )
        .await;
    }

    Ok(redirect!(index))
}

pub async fn destroy(
    Authenticated(actor): Authenticated<User>,
    form_field: FormField,
    request: Request,
) -> laravel::Result<Redirect> {
    if form_field.is_system {
        invalid!(field => "Field bawaan sistem tidak dapat dihapus, namun kolom non-inti dapat disembunyikan.");
    }

    let id = form_field.id;
    let label = form_field.label.clone();
    let key = form_field.field_key.clone();
    form_field.delete().await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "form_field.delete",
        "FormField",
        Some(id.to_string()),
        format!("Menghapus field kustom '{}' ({key})", label),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Field kustom '{label}' berhasil dihapus."))?;

    Ok(redirect!(index))
}
