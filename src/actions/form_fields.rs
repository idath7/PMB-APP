use std::collections::HashMap;

use serde_json::{Map, Value};

use crate::models::FormField;
use crate::support::digits;

pub const ALLOWED_SECTIONS: &[&str] = &["biodata", "orang_tua", "asal_sekolah", "tambahan"];
pub const ALLOWED_FIELD_TYPES: &[&str] = &[
    "text", "textarea", "digits", "phone", "email", "number", "date", "select", "radio", "checkbox",
];

pub fn normalize_section(raw: &str) -> &'static str {
    match raw.trim() {
        "biodata" => "biodata",
        "orang_tua" => "orang_tua",
        "asal_sekolah" => "asal_sekolah",
        _ => "tambahan",
    }
}

pub fn normalize_field_type(raw: &str) -> &'static str {
    match raw.trim() {
        "textarea" => "textarea",
        "digits" => "digits",
        "phone" => "phone",
        "email" => "email",
        "number" => "number",
        "date" => "date",
        "select" => "select",
        "radio" => "radio",
        "checkbox" => "checkbox",
        _ => "text",
    }
}

pub fn normalize_column_width(raw: Option<&str>) -> &'static str {
    match raw.map(str::trim).unwrap_or("half") {
        "full" => "full",
        "third" => "third",
        _ => "half",
    }
}

pub fn normalize_input_mask(raw: Option<&str>, field_type: &str) -> Option<String> {
    if field_type == "digits" {
        return Some("digits_only".to_owned());
    }
    if field_type == "phone" {
        return Some("phone_wa".to_owned());
    }
    match raw.map(str::trim).filter(|s| !s.is_empty()) {
        Some("digits_only") => Some("digits_only".to_owned()),
        Some("phone_wa") => Some("phone_wa".to_owned()),
        Some("nik") => Some("nik".to_owned()),
        Some("nisn") => Some("nisn".to_owned()),
        Some("npsn") => Some("npsn".to_owned()),
        Some("year") => Some("year".to_owned()),
        _ => None,
    }
}

pub fn slugify_field_key(raw: &str) -> String {
    let mut out = String::new();
    let mut prev_underscore = false;

    for ch in raw.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_underscore = false;
        } else if !prev_underscore && !out.is_empty() {
            out.push('_');
            prev_underscore = true;
        }
    }

    let cleaned = out.trim_matches('_').to_owned();
    if cleaned.len() > 56 {
        cleaned.chars().take(56).collect()
    } else {
        cleaned
    }
}

/// Validates and sanitizes custom field submissions against active non-system `FormField` definitions.
/// Returns `Ok(cleaned_json_object)` or `Err((field_key, error_message))`.
pub fn validate_custom_fields(fields: &[FormField], submitted: Option<&Value>) -> Result<Value, (String, String)> {
    let submitted_map: HashMap<&str, &Value> = submitted
        .and_then(Value::as_object)
        .map(|obj| obj.iter().map(|(k, v)| (k.as_str(), v)).collect())
        .unwrap_or_default();

    let mut clean = Map::new();

    for field in fields.iter().filter(|f| !f.is_system && f.is_visible) {
        let raw_val = submitted_map.get(field.field_key.as_str()).copied();
        let min_len = field
            .min_length
            .and_then(|v| usize::try_from(v).ok())
            .filter(|&v| v > 0);
        let max_len = field
            .max_length
            .and_then(|v| usize::try_from(v).ok())
            .filter(|&v| v > 0)
            .unwrap_or(1000)
            .min(2000);

        match field.field_type.as_str() {
            "checkbox" => {
                let checked = match raw_val {
                    Some(Value::Bool(b)) => *b,
                    Some(Value::String(s)) => {
                        matches!(s.trim().to_lowercase().as_str(), "true" | "1" | "ya" | "yes" | "on")
                    }
                    Some(Value::Number(n)) => n.as_i64() == Some(1),
                    _ => false,
                };
                if field.is_required && !checked {
                    return Err((
                        field.field_key.clone(),
                        format!("Kolom '{}' wajib dicentang.", field.label),
                    ));
                }
                clean.insert(field.field_key.clone(), Value::Bool(checked));
            }
            "digits" => {
                let text = value_to_trimmed_string(raw_val);
                if text.is_empty() {
                    if field.is_required {
                        return Err((field.field_key.clone(), format!("Kolom '{}' wajib diisi.", field.label)));
                    }
                    continue;
                }
                let lo = min_len.unwrap_or(1);
                let hi = max_len.max(lo).min(64);
                let valid = digits::validate_digits_only(&text, &field.label, lo, hi)
                    .map_err(|msg| (field.field_key.clone(), msg))?;
                clean.insert(field.field_key.clone(), Value::String(valid));
            }
            "phone" => {
                let text = value_to_trimmed_string(raw_val);
                if text.is_empty() {
                    if field.is_required {
                        return Err((field.field_key.clone(), format!("Kolom '{}' wajib diisi.", field.label)));
                    }
                    continue;
                }
                let valid =
                    digits::normalize_wa_phone(&text, &field.label).map_err(|msg| (field.field_key.clone(), msg))?;
                clean.insert(field.field_key.clone(), Value::String(valid));
            }
            "email" => {
                let text = value_to_trimmed_string(raw_val).to_ascii_lowercase();
                if text.is_empty() {
                    if field.is_required {
                        return Err((field.field_key.clone(), format!("Kolom '{}' wajib diisi.", field.label)));
                    }
                    continue;
                }
                let valid_email = text.contains('@')
                    && !text.contains(char::is_whitespace)
                    && text
                        .split_once('@')
                        .is_some_and(|(local, domain)| !local.is_empty() && domain.contains('.'));
                if !valid_email {
                    return Err((
                        field.field_key.clone(),
                        format!("Kolom '{}' harus berupa alamat email yang valid.", field.label),
                    ));
                }
                clean.insert(field.field_key.clone(), Value::String(text));
            }
            "number" => {
                let text = value_to_trimmed_string(raw_val);
                if text.is_empty() {
                    if field.is_required {
                        return Err((field.field_key.clone(), format!("Kolom '{}' wajib diisi.", field.label)));
                    }
                    continue;
                }
                let normalized = text.replace(',', ".");
                if normalized.parse::<f64>().is_err() {
                    return Err((
                        field.field_key.clone(),
                        format!("Kolom '{}' harus berupa angka yang valid.", field.label),
                    ));
                }
                clean.insert(field.field_key.clone(), Value::String(normalized));
            }
            "date" => {
                let text = value_to_trimmed_string(raw_val);
                if text.is_empty() {
                    if field.is_required {
                        return Err((field.field_key.clone(), format!("Kolom '{}' wajib diisi.", field.label)));
                    }
                    continue;
                }
                if text.parse::<laravel::time::civil::Date>().is_err() {
                    return Err((
                        field.field_key.clone(),
                        format!("Format tanggal pada kolom '{}' tidak valid.", field.label),
                    ));
                }
                clean.insert(field.field_key.clone(), Value::String(text));
            }
            "select" | "radio" => {
                let text = value_to_trimmed_string(raw_val);
                if text.is_empty() {
                    if field.is_required {
                        return Err((
                            field.field_key.clone(),
                            format!("Pilihan '{}' wajib dipilih.", field.label),
                        ));
                    }
                    continue;
                }
                if let Some(ref opts) = field.options_json {
                    if !opts.0.is_empty() && !opts.0.iter().any(|o| o.value == text) {
                        return Err((
                            field.field_key.clone(),
                            format!("Pilihan untuk '{}' tidak valid.", field.label),
                        ));
                    }
                }
                clean.insert(field.field_key.clone(), Value::String(text));
            }
            _ => {
                let text = value_to_trimmed_string(raw_val);
                if text.is_empty() {
                    if field.is_required {
                        return Err((field.field_key.clone(), format!("Kolom '{}' wajib diisi.", field.label)));
                    }
                    continue;
                }
                if field.input_mask.as_deref() == Some("digits_only") {
                    let lo = min_len.unwrap_or(1);
                    let hi = max_len.max(lo);
                    let valid = digits::validate_digits_only(&text, &field.label, lo, hi)
                        .map_err(|msg| (field.field_key.clone(), msg))?;
                    clean.insert(field.field_key.clone(), Value::String(valid));
                    continue;
                }
                let count = text.chars().count();
                if let Some(min) = min_len
                    && count < min
                {
                    return Err((
                        field.field_key.clone(),
                        format!("Kolom '{}' minimal {min} karakter.", field.label),
                    ));
                }
                if count > max_len {
                    return Err((
                        field.field_key.clone(),
                        format!("Kolom '{}' maksimal {max_len} karakter.", field.label),
                    ));
                }
                clean.insert(field.field_key.clone(), Value::String(text));
            }
        }
    }

    Ok(Value::Object(clean))
}

fn value_to_trimmed_string(val: Option<&Value>) -> String {
    match val {
        Some(Value::String(s)) => s.trim().to_owned(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Bool(b)) => {
            if *b {
                "Ya".to_owned()
            } else {
                String::new()
            }
        }
        _ => String::new(),
    }
}

/// Validates required optional system fields that admin has marked `is_visible && is_required`.
pub fn validate_required_system_fields(
    fields: &[FormField],
    values: &HashMap<&str, Option<&str>>,
) -> Result<(), (String, String)> {
    for field in fields
        .iter()
        .filter(|f| f.is_system && !f.is_locked && f.is_visible && f.is_required)
    {
        if !values.contains_key(field.field_key.as_str()) {
            continue;
        }
        let is_empty = values
            .get(field.field_key.as_str())
            .and_then(|v| *v)
            .map(str::trim)
            .unwrap_or("")
            .is_empty();
        if is_empty {
            return Err((
                field.field_key.clone(),
                format!("Kolom '{}' wajib diisi sesuai ketentuan formulir.", field.label),
            ));
        }
    }
    Ok(())
}
