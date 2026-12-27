//! Strict numeric validation & Indonesian WhatsApp phone normalization helpers.
//! Rejects letters, spaces, and stray symbols so NIK, NISN, NPSN, and phone numbers
//! remain clean and typo-free.

pub fn validate_digits_only(raw: &str, label: &str, min_len: usize, max_len: usize) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(format!("{label} wajib diisi."));
    }
    if !trimmed.chars().all(|c| c.is_ascii_digit()) {
        return Err(format!(
            "{label} hanya boleh berisi angka tanpa huruf, spasi, atau simbol."
        ));
    }
    let len = trimmed.len();
    if min_len == max_len && len != min_len {
        return Err(format!("{label} harus terdiri dari tepat {min_len} digit angka."));
    }
    if len < min_len || len > max_len {
        return Err(format!(
            "{label} harus terdiri dari {min_len} sampai {max_len} digit angka."
        ));
    }
    Ok(trimmed.to_owned())
}

pub fn validate_optional_digits(
    raw: Option<&str>,
    label: &str,
    min_len: usize,
    max_len: usize,
) -> Result<Option<String>, String> {
    let Some(trimmed) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    validate_digits_only(trimmed, label, min_len, max_len).map(Some)
}

/// Validates and canonicalizes an Indonesian phone / WhatsApp number to local `08...` digit-only form.
/// Accepts `08...`, `628...`, or `+628...`, and strictly rejects letters, spaces, or dashes.
pub fn normalize_wa_phone(raw: &str, label: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(format!("{label} wajib diisi."));
    }

    let without_plus = trimmed.strip_prefix('+').unwrap_or(trimmed);
    if without_plus.is_empty() || !without_plus.chars().all(|c| c.is_ascii_digit()) {
        return Err(format!(
            "{label} hanya boleh berisi angka tanpa huruf atau spasi (contoh: 081234567890)."
        ));
    }

    let canonical = if let Some(rest) = without_plus.strip_prefix("62") {
        if rest.starts_with('0') {
            rest.to_owned()
        } else {
            format!("0{rest}")
        }
    } else if without_plus.starts_with('8') {
        format!("0{without_plus}")
    } else {
        without_plus.to_owned()
    };

    if canonical.len() < 9 || canonical.len() > 15 {
        return Err(format!(
            "{label} harus terdiri dari 9 sampai 15 digit angka yang valid."
        ));
    }

    Ok(canonical)
}

pub fn normalize_optional_wa_phone(raw: Option<&str>, label: &str) -> Result<Option<String>, String> {
    let Some(trimmed) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    normalize_wa_phone(trimmed, label).map(Some)
}

/// Produces canonical lookup variants (`08...`, `628...`, `+628...`) so flexible login & duplicate
/// checks match regardless of whether an older record stored `08...` or `628...`.
pub fn phone_lookup_variants(raw: &str) -> Vec<String> {
    let trimmed = raw.trim();
    let mut variants = Vec::new();
    if trimmed.is_empty() {
        return variants;
    }

    variants.push(trimmed.to_owned());

    if let Ok(local) = normalize_wa_phone(trimmed, "Nomor WhatsApp") {
        if !variants.contains(&local) {
            variants.push(local.clone());
        }
        if let Some(rest) = local.strip_prefix('0') {
            let intl = format!("62{rest}");
            let plus_intl = format!("+62{rest}");
            if !variants.contains(&intl) {
                variants.push(intl);
            }
            if !variants.contains(&plus_intl) {
                variants.push(plus_intl);
            }
        }
    }

    variants
}

pub fn is_valid_digits_identifier(raw: &str) -> bool {
    let trimmed = raw.trim();
    let stripped = trimmed.strip_prefix('+').unwrap_or(trimmed);
    !stripped.is_empty() && stripped.chars().all(|c| c.is_ascii_digit())
}

pub const MAX_NOTIFY_RECIPIENT_PHONES: usize = 20;
pub const MAX_NOTIFY_GROUP_IDS: usize = 10;

/// Validates and normalizes an OpenWA group ID (`120363...@g.us` or legacy `628xxx-1600000000@g.us`).
/// Accepts raw digits/hyphen form and appends `@g.us` automatically; rejects personal `@c.us` IDs and invalid text.
pub fn normalize_openwa_group_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("ID grup WhatsApp wajib diisi.".to_owned());
    }
    if trimmed.ends_with("@c.us") {
        return Err("Masukkan ID grup WhatsApp (@g.us), bukan ID nomor pribadi (@c.us).".to_owned());
    }

    let core = trimmed.strip_suffix("@g.us").unwrap_or(trimmed);
    let parts: Vec<&str> = core.split('-').collect();
    let valid_shape = match parts.as_slice() {
        [single] => single.len() >= 10 && single.len() <= 30 && single.chars().all(|c| c.is_ascii_digit()),
        [left, right] => {
            left.len() >= 6
                && right.len() >= 6
                && core.len() <= 32
                && left.chars().all(|c| c.is_ascii_digit())
                && right.chars().all(|c| c.is_ascii_digit())
        }
        _ => false,
    };

    if !valid_shape {
        return Err(format!(
            "Format ID grup WhatsApp '{trimmed}' tidak valid. Contoh yang benar: 120363042859123456@g.us"
        ));
    }

    Ok(format!("{core}@g.us"))
}

/// Validates a test WhatsApp target accepting either a personal number (`08...`/`628...`)
/// or an OpenWA group ID (`120363...@g.us`).
pub fn normalize_wa_target(raw: &str) -> Result<(String, bool), String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Nomor WhatsApp atau ID grup tujuan wajib diisi.".to_owned());
    }
    if trimmed.ends_with("@g.us") {
        return normalize_openwa_group_id(trimmed).map(|gid| (gid, true));
    }
    if trimmed.ends_with("@c.us") {
        let base = trimmed.strip_suffix("@c.us").unwrap_or(trimmed);
        return normalize_wa_phone(base, "Nomor WhatsApp").map(|p| (p, false));
    }
    if trimmed.contains('-') {
        return normalize_openwa_group_id(trimmed).map(|gid| (gid, true));
    }
    normalize_wa_phone(trimmed, "Nomor WhatsApp").map(|p| (p, false))
}

/// Parses newline/comma/semicolon-separated personal WhatsApp numbers, deduplicating canonical `08...` forms.
pub fn parse_notify_phones_list(raw: Option<&str>) -> Result<Vec<String>, String> {
    let Some(text) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(Vec::new());
    };

    let mut phones: Vec<String> = Vec::new();
    for entry in text.split(['\n', '\r', ',', ';']) {
        let item = entry.trim();
        if item.is_empty() {
            continue;
        }
        if item.ends_with("@g.us") {
            return Err(format!(
                "'{item}' adalah ID grup WhatsApp. Masukkan ke kolom ID Grup WhatsApp, bukan nomor pribadi."
            ));
        }
        let normalized = normalize_wa_phone(item, "Nomor WA penerima notifikasi")?;
        if !phones.contains(&normalized) {
            phones.push(normalized);
        }
    }

    if phones.len() > MAX_NOTIFY_RECIPIENT_PHONES {
        return Err(format!(
            "Maksimal {MAX_NOTIFY_RECIPIENT_PHONES} nomor WA penerima notifikasi."
        ));
    }

    Ok(phones)
}

/// Parses newline/comma/semicolon-separated OpenWA group IDs (`@g.us`), deduplicating entries.
pub fn parse_notify_group_ids_list(raw: Option<&str>) -> Result<Vec<String>, String> {
    let Some(text) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(Vec::new());
    };

    let mut groups: Vec<String> = Vec::new();
    for entry in text.split(['\n', '\r', ',', ';']) {
        let item = entry.trim();
        if item.is_empty() {
            continue;
        }
        let normalized = normalize_openwa_group_id(item)?;
        if !groups.contains(&normalized) {
            groups.push(normalized);
        }
    }

    if groups.len() > MAX_NOTIFY_GROUP_IDS {
        return Err(format!(
            "Maksimal {MAX_NOTIFY_GROUP_IDS} ID grup WhatsApp tujuan notifikasi."
        ));
    }

    Ok(groups)
}
