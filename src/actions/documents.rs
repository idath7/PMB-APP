use pdf_writer::{Content, Filter, Finish, Name, Pdf, Rect, Ref, Str};
use qrcode::render::svg;
use qrcode::{Color, QrCode};
use rust_xlsxwriter::{Color as XlsxColor, Format, FormatAlign, Workbook};

// ============================================================================
// Pure-Rust FIPS 180-4 SHA-256 + RFC 2104 HMAC-SHA256 (Zero extra crates!)
// Used for offline QR card cryptographic signatures.
// ============================================================================

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
    0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
    0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
    0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
    0xc67178f2,
];

fn sha256(data: &[u8]) -> [u8; 32] {
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];

    let bit_len = (data.len() as u64) * 8;
    let mut padded = data.to_vec();
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0x00);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.as_chunks::<64>().0 {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([chunk[i * 4], chunk[i * 4 + 1], chunk[i * 4 + 2], chunk[i * 4 + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(SHA256_K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = [0u8; 32];
    for (i, word) in h.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

pub fn hmac_sha256_hex(key: &[u8], message: &[u8]) -> String {
    let mut key_block = [0u8; 64];
    if key.len() > 64 {
        let digest = sha256(key);
        key_block[..32].copy_from_slice(&digest);
    } else {
        key_block[..key.len()].copy_from_slice(key);
    }

    let mut o_key_pad = [0x5cu8; 64];
    let mut i_key_pad = [0x36u8; 64];
    for i in 0..64 {
        o_key_pad[i] ^= key_block[i];
        i_key_pad[i] ^= key_block[i];
    }

    let mut inner = Vec::with_capacity(64 + message.len());
    inner.extend_from_slice(&i_key_pad);
    inner.extend_from_slice(message);
    let inner_hash = sha256(&inner);

    let mut outer = Vec::with_capacity(64 + 32);
    outer.extend_from_slice(&o_key_pad);
    outer.extend_from_slice(&inner_hash);
    let mac = sha256(&outer);

    let mut hex = String::with_capacity(64);
    for byte in mac {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    hex
}

pub fn qr_hmac_signature(qr_token: &str) -> String {
    let secret = std::env::var("APP_KEY").unwrap_or_else(|_| "spmb-offline-secret".to_owned());
    let full = hmac_sha256_hex(secret.as_bytes(), qr_token.as_bytes());
    full.chars().take(16).collect()
}

pub fn verify_qr_hmac_signature(qr_token: &str, provided: &str) -> bool {
    let expected = qr_hmac_signature(qr_token);
    if expected.len() != provided.len() {
        return false;
    }
    expected
        .bytes()
        .zip(provided.bytes())
        .fold(0u8, |acc, (a, b)| acc | (a ^ b))
        == 0
}

pub fn qr_verification_url_with_base(qr_token: &str, base_url: Option<&str>) -> String {
    let fallback = std::env::var("APP_URL").unwrap_or_else(|_| "http://localhost:8000".to_owned());
    let base = base_url.map(str::trim).filter(|s| !s.is_empty()).unwrap_or(&fallback);
    let sig = qr_hmac_signature(qr_token);
    format!("{}/verifikasi/{}?sig={}", base.trim_end_matches('/'), qr_token, sig)
}

pub fn qr_verification_url(qr_token: &str) -> String {
    qr_verification_url_with_base(qr_token, None)
}

pub fn render_qr_svg(content: &str, size_px: u32) -> String {
    let Ok(code) = QrCode::new(content.as_bytes()) else {
        return String::new();
    };
    code.render::<svg::Color<'_>>()
        .min_dimensions(size_px, size_px)
        .max_dimensions(size_px, size_px)
        .dark_color(svg::Color("#1e293b"))
        .light_color(svg::Color("#ffffff"))
        .quiet_zone(true)
        .build()
}

// ============================================================================
// Offline Native PDF Generator (pdf-writer + embedded vector QR Code)
// ============================================================================

fn sanitize_pdf_ascii(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for c in input.chars() {
        match c {
            '\u{2013}' | '\u{2014}' => out.push('-'),
            '\u{2018}' | '\u{2019}' => out.push('\''),
            '\u{201c}' | '\u{201d}' => out.push('"'),
            '\u{2022}' | '\u{00b7}' => out.push('*'),
            '\u{00d7}' => out.push('x'),
            '\n' | '\r' | '\t' => out.push(' '),
            ch if ch.is_ascii() && !ch.is_ascii_control() => out.push(ch),
            _ => out.push(' '),
        }
    }
    out
}

fn pdf_estimate_width(text: &str, size: f32, bold: bool) -> f32 {
    let factor = if bold { 0.56 } else { 0.51 };
    let mut sum = 0.0f32;
    for c in text.chars() {
        let w = match c {
            'i' | 'l' | 'I' | '.' | ',' | ':' | ';' | '!' | '|' | '\'' | ' ' => 0.28,
            'f' | 'j' | 'r' | 't' | '(' | ')' | '[' | ']' => 0.34,
            'm' | 'w' | 'M' | 'W' => 0.78,
            'A'..='Z' | '0'..='9' => 0.62,
            _ => factor,
        };
        sum += w * size;
    }
    sum
}

fn pdf_wrap_text(text: &str, max_width: f32, size: f32, bold: bool) -> Vec<String> {
    let clean = sanitize_pdf_ascii(text);
    let trimmed = clean.trim();
    if trimmed.is_empty() {
        return vec![String::new()];
    }
    let mut lines = Vec::new();
    let mut current = String::new();
    for word in trimmed.split_whitespace() {
        let candidate = if current.is_empty() {
            word.to_owned()
        } else {
            format!("{current} {word}")
        };
        if pdf_estimate_width(&candidate, size, bold) <= max_width || current.is_empty() {
            current = candidate;
        } else {
            lines.push(current);
            current = word.to_owned();
        }
    }
    if !current.is_empty() {
        lines.push(current);
    }
    lines
}

fn pdf_draw_centered_text(
    content: &mut Content,
    font: Name<'_>,
    size: f32,
    center_x: f32,
    y: f32,
    text: &str,
    bold: bool,
) {
    let clean = sanitize_pdf_ascii(text);
    let w = pdf_estimate_width(&clean, size, bold);
    pdf_draw_text(content, font, size, center_x - w * 0.5, y, &clean);
}

fn pdf_draw_xobject_fit(
    content: &mut Content,
    name: Name<'_>,
    x: f32,
    y_bottom: f32,
    box_w: f32,
    box_h: f32,
    jpeg: &ParsedJpeg<'_>,
) {
    let aspect = jpeg.width as f32 / jpeg.height.max(1) as f32;
    let box_aspect = box_w / box_h.max(1.0);
    let (draw_w, draw_h) = if aspect >= box_aspect {
        (box_w, box_w / aspect)
    } else {
        (box_h * aspect, box_h)
    };
    let dx = x + (box_w - draw_w) * 0.5;
    let dy = y_bottom + (box_h - draw_h) * 0.5;

    content.save_state();
    content.transform([draw_w, 0.0, 0.0, draw_h, dx, dy]);
    content.x_object(name);
    content.restore_state();
}

fn pdf_draw_text(content: &mut Content, font: Name<'_>, size: f32, x: f32, y: f32, text: &str) {
    let clean = sanitize_pdf_ascii(text);
    content.begin_text();
    content.set_font(font, size);
    content.next_line(x, y);
    content.show(Str(clean.as_bytes()));
    content.end_text();
}

fn pdf_draw_qr(content: &mut Content, qr_payload: &str, x: f32, y_bottom: f32, size_pt: f32) {
    let Ok(code) = QrCode::new(qr_payload.as_bytes()) else {
        return;
    };

    let width = code.width();
    let colors = code.to_colors();
    let module_pt = size_pt / (width as f32 + 4.0);
    let offset = module_pt * 2.0;

    // White quiet zone background
    content.save_state();
    content.set_fill_rgb(1.0, 1.0, 1.0);
    content.rect(x, y_bottom, size_pt, size_pt);
    content.fill_nonzero();
    content.set_stroke_rgb(0.82, 0.85, 0.89);
    content.set_line_width(0.8);
    content.rect(x, y_bottom, size_pt, size_pt);
    content.stroke();

    // Dark QR vector modules
    content.set_fill_rgb(0.12, 0.16, 0.23);
    for row in 0..width {
        for col in 0..width {
            if colors[row * width + col] == Color::Dark {
                let rx = x + offset + (col as f32) * module_pt;
                let ry = y_bottom + size_pt - offset - ((row + 1) as f32) * module_pt;
                content.rect(rx, ry, module_pt, module_pt);
                content.fill_nonzero();
            }
        }
    }
    content.restore_state();
}

struct ParsedJpeg<'a> {
    bytes: &'a [u8],
    width: u32,
    height: u32,
    components: u8,
}

fn parse_jpeg_header(bytes: &[u8]) -> Option<ParsedJpeg<'_>> {
    if bytes.len() < 4 || bytes[0] != 0xFF || bytes[1] != 0xD8 {
        return None;
    }
    let mut i = 2usize;
    while i + 3 < bytes.len() {
        while i < bytes.len() && bytes[i] == 0xFF {
            i += 1;
        }
        if i >= bytes.len() {
            break;
        }
        let marker = bytes[i];
        i += 1;
        if marker == 0xD9 || marker == 0xDA {
            break;
        }
        if i + 1 >= bytes.len() {
            break;
        }
        let seg_len = u16::from_be_bytes([bytes[i], bytes[i + 1]]) as usize;
        if seg_len < 2 || i + seg_len > bytes.len() {
            break;
        }
        if matches!(marker, 0xC0..=0xC2) && seg_len >= 8 {
            let height = u16::from_be_bytes([bytes[i + 3], bytes[i + 4]]) as u32;
            let width = u16::from_be_bytes([bytes[i + 5], bytes[i + 6]]) as u32;
            let components = bytes[i + 7];
            if width > 0 && height > 0 && matches!(components, 1 | 3) {
                return Some(ParsedJpeg {
                    bytes,
                    width,
                    height,
                    components,
                });
            }
        }
        i += seg_len;
    }
    None
}

fn pdf_draw_logo(content: &mut Content, x: f32, y_bottom: f32, box_size: f32, jpeg: &ParsedJpeg<'_>) {
    let aspect = jpeg.width as f32 / jpeg.height.max(1) as f32;
    let (draw_w, draw_h) = if aspect >= 1.0 {
        (box_size, box_size / aspect)
    } else {
        (box_size * aspect, box_size)
    };
    let dx = x + (box_size - draw_w) * 0.5;
    let dy = y_bottom + (box_size - draw_h) * 0.5;

    content.save_state();
    content.set_fill_rgb(1.0, 1.0, 1.0);
    content.rect(x - 2.0, y_bottom - 2.0, box_size + 4.0, box_size + 4.0);
    content.fill_nonzero();
    content.transform([draw_w, 0.0, 0.0, draw_h, dx, dy]);
    content.x_object(Name(b"Im1"));
    content.restore_state();
}

fn finalize_single_page_pdf(content: Content, logo_jpeg: Option<&ParsedJpeg<'_>>) -> Vec<u8> {
    let mut pdf = Pdf::new();

    let catalog_id = Ref::new(1);
    let page_tree_id = Ref::new(2);
    let page_id = Ref::new(3);
    let font_regular_id = Ref::new(4);
    let font_bold_id = Ref::new(5);
    let content_id = Ref::new(6);
    let image_id = Ref::new(7);

    pdf.catalog(catalog_id).pages(page_tree_id);
    pdf.pages(page_tree_id).kids([page_id]).count(1);

    let mut page = pdf.page(page_id);
    page.media_box(Rect::new(0.0, 0.0, 595.28, 841.89)); // A4 Portrait
    page.parent(page_tree_id);
    page.contents(content_id);
    let mut resources = page.resources();
    {
        let mut fonts = resources.fonts();
        fonts.pair(Name(b"F1"), font_regular_id);
        fonts.pair(Name(b"F2"), font_bold_id);
        fonts.finish();
    }
    if logo_jpeg.is_some() {
        let mut x_objects = resources.x_objects();
        x_objects.pair(Name(b"Im1"), image_id);
        x_objects.finish();
    }
    resources.finish();
    page.finish();

    pdf.type1_font(font_regular_id).base_font(Name(b"Helvetica"));
    pdf.type1_font(font_bold_id).base_font(Name(b"Helvetica-Bold"));

    let stream_bytes = content.finish();
    pdf.stream(content_id, &stream_bytes);

    if let Some(jpeg) = logo_jpeg {
        let mut image = pdf.image_xobject(image_id, jpeg.bytes);
        image.filter(Filter::DctDecode);
        image.width(jpeg.width as i32);
        image.height(jpeg.height as i32);
        if jpeg.components == 1 {
            image.color_space().device_gray();
        } else {
            image.color_space().device_rgb();
        }
        image.bits_per_component(8);
        image.finish();
    }

    pdf.finish()
}

pub struct RegistrationCardPdfData {
    pub school_name: String,
    pub school_level: String,
    pub school_npsn: String,
    pub school_address: String,
    pub school_logo_jpeg: Option<Vec<u8>>,
    pub academic_year: String,
    pub registration_number: String,
    pub full_name: String,
    pub nisn: String,
    pub birth_info: String,
    pub gender: String,
    pub phone_wa: String,
    pub previous_school: String,
    pub wave_name: String,
    pub track_name: String,
    pub major_choices: Vec<String>,
    pub status_label: String,
    pub qr_token: String,
    pub qr_base_url: Option<String>,
    pub generated_at: String,
}

pub fn generate_registration_card_pdf(data: &RegistrationCardPdfData) -> Vec<u8> {
    let mut c = Content::new();
    let f_reg = Name(b"F1");
    let f_bold = Name(b"F2");

    // Adminty dark slate header banner (#404E67)
    c.save_state();
    c.set_fill_rgb(0.251, 0.306, 0.404);
    c.rect(36.0, 728.0, 523.28, 78.0);
    c.fill_nonzero();
    // Adminty teal accent stripe (#01a9ac)
    c.set_fill_rgb(0.004, 0.663, 0.675);
    c.rect(36.0, 722.0, 523.28, 6.0);
    c.fill_nonzero();
    c.restore_state();

    let parsed_logo = data.school_logo_jpeg.as_deref().and_then(parse_jpeg_header);
    let text_x = if let Some(ref jpeg) = parsed_logo {
        pdf_draw_logo(&mut c, 50.0, 741.0, 52.0, jpeg);
        114.0
    } else {
        52.0
    };

    c.set_fill_rgb(1.0, 1.0, 1.0);
    pdf_draw_text(&mut c, f_bold, 16.0, text_x, 780.0, &data.school_name);
    pdf_draw_text(
        &mut c,
        f_reg,
        9.5,
        text_x,
        762.0,
        &format!(
            "Jenjang {} | NPSN: {} | Tahun Ajaran {}",
            data.school_level, data.school_npsn, data.academic_year
        ),
    );
    pdf_draw_text(&mut c, f_reg, 8.5, text_x, 746.0, &data.school_address);

    // Document Title
    c.set_fill_rgb(0.18, 0.22, 0.29);
    pdf_draw_text(&mut c, f_bold, 15.0, 42.0, 692.0, "KARTU BUKTI PENDAFTARAN SPMB");
    c.set_fill_rgb(0.004, 0.663, 0.675);
    pdf_draw_text(
        &mut c,
        f_bold,
        12.0,
        42.0,
        672.0,
        &format!("No. Pendaftaran: {}", data.registration_number),
    );

    // Outer detail card box
    c.save_state();
    c.set_stroke_rgb(0.82, 0.85, 0.89);
    c.set_line_width(1.0);
    c.rect(36.0, 345.0, 523.28, 310.0);
    c.stroke();
    c.restore_state();

    let rows: Vec<(&str, String)> = vec![
        ("Nama Lengkap", data.full_name.clone()),
        ("NISN", data.nisn.clone()),
        ("Tempat / Tgl Lahir", data.birth_info.clone()),
        ("Jenis Kelamin", data.gender.clone()),
        ("Nomor WhatsApp", data.phone_wa.clone()),
        ("Asal Sekolah", data.previous_school.clone()),
        ("Gelombang", data.wave_name.clone()),
        ("Jalur Seleksi", data.track_name.clone()),
        ("Pilihan Jurusan", data.major_choices.join(" | ")),
        ("Status Pendaftaran", data.status_label.clone()),
    ];

    let mut y = 628.0;
    for (label, value) in rows {
        c.set_fill_rgb(0.42, 0.46, 0.52);
        pdf_draw_text(&mut c, f_bold, 9.5, 50.0, y, label);
        c.set_fill_rgb(0.14, 0.17, 0.22);
        let truncated: String = value.chars().take(54).collect();
        pdf_draw_text(&mut c, f_reg, 10.0, 185.0, y, &format!(": {truncated}"));

        c.save_state();
        c.set_stroke_rgb(0.92, 0.94, 0.96);
        c.set_line_width(0.5);
        c.move_to(48.0, y - 8.0);
        c.line_to(546.0, y - 8.0);
        c.stroke();
        c.restore_state();

        y -= 28.0;
    }

    // Verification QR Box (Bottom Left)
    let qr_url = qr_verification_url_with_base(&data.qr_token, data.qr_base_url.as_deref());
    let sig = qr_hmac_signature(&data.qr_token);
    pdf_draw_qr(&mut c, &qr_url, 42.0, 185.0, 128.0);

    c.set_fill_rgb(0.18, 0.22, 0.29);
    pdf_draw_text(
        &mut c,
        f_bold,
        10.0,
        186.0,
        294.0,
        "Verifikasi Keaslian Kartu Pendaftaran",
    );
    c.set_fill_rgb(0.35, 0.39, 0.45);
    pdf_draw_text(
        &mut c,
        f_reg,
        8.5,
        186.0,
        276.0,
        "Pindai kode QR di samping atau kunjungi portal resmi sekolah untuk",
    );
    pdf_draw_text(
        &mut c,
        f_reg,
        8.5,
        186.0,
        263.0,
        "memeriksa keabsahan kartu bukti pendaftaran SPMB ini.",
    );
    pdf_draw_text(
        &mut c,
        f_reg,
        8.0,
        186.0,
        240.0,
        &format!("Kode Verifikasi : {}", data.qr_token),
    );
    pdf_draw_text(&mut c, f_reg, 8.0, 186.0, 226.0, &format!("Kode Validasi   : {sig}"));
    pdf_draw_text(
        &mut c,
        f_reg,
        8.0,
        186.0,
        200.0,
        &format!("Dicetak         : {}", data.generated_at),
    );

    // Signature Area
    c.set_fill_rgb(0.22, 0.25, 0.31);
    pdf_draw_text(&mut c, f_reg, 9.5, 42.0, 140.0, "Calon Murid,");
    pdf_draw_text(&mut c, f_reg, 9.5, 360.0, 140.0, "Panitia SPMB,");
    pdf_draw_text(&mut c, f_bold, 9.5, 42.0, 82.0, &data.full_name);
    pdf_draw_text(&mut c, f_bold, 9.5, 360.0, 82.0, &data.school_name);

    finalize_single_page_pdf(c, parsed_logo.as_ref())
}

pub struct AcceptanceLetterPdfData {
    pub school_name: String,
    pub school_level: String,
    pub school_npsn: String,
    pub school_logo_jpeg: Option<Vec<u8>>,
    pub academic_year: String,
    pub registration_number: String,
    pub full_name: String,
    pub nisn: String,
    pub previous_school: String,
    pub wave_name: String,
    pub track_name: String,
    pub accepted_major: String,
    pub final_score: String,
    pub reregistration_status: String,
    pub qr_token: String,
    pub qr_base_url: Option<String>,
    pub generated_at: String,
}

pub fn generate_acceptance_letter_pdf(data: &AcceptanceLetterPdfData) -> Vec<u8> {
    let mut c = Content::new();
    let f_reg = Name(b"F1");
    let f_bold = Name(b"F2");

    // Green success header banner (#0ac282 + #404E67)
    c.save_state();
    c.set_fill_rgb(0.251, 0.306, 0.404);
    c.rect(36.0, 732.0, 523.28, 74.0);
    c.fill_nonzero();
    c.set_fill_rgb(0.039, 0.761, 0.510);
    c.rect(36.0, 726.0, 523.28, 6.0);
    c.fill_nonzero();
    c.restore_state();

    let parsed_logo = data.school_logo_jpeg.as_deref().and_then(parse_jpeg_header);
    let text_x = if let Some(ref jpeg) = parsed_logo {
        pdf_draw_logo(&mut c, 50.0, 744.0, 50.0, jpeg);
        112.0
    } else {
        52.0
    };

    c.set_fill_rgb(1.0, 1.0, 1.0);
    pdf_draw_text(&mut c, f_bold, 16.0, text_x, 780.0, &data.school_name);
    pdf_draw_text(
        &mut c,
        f_reg,
        9.5,
        text_x,
        758.0,
        &format!(
            "PANITIA PENERIMAAN MURID BARU ({}) | NPSN: {} | TA {}",
            data.school_level, data.school_npsn, data.academic_year
        ),
    );

    c.set_fill_rgb(0.14, 0.17, 0.22);
    pdf_draw_text(&mut c, f_bold, 15.0, 128.0, 690.0, "SURAT KETERANGAN DITERIMA SPMB");
    c.set_fill_rgb(0.039, 0.761, 0.510);
    pdf_draw_text(
        &mut c,
        f_bold,
        11.0,
        172.0,
        670.0,
        &format!("Nomor Registrasi: {}", data.registration_number),
    );

    c.set_fill_rgb(0.22, 0.26, 0.32);
    pdf_draw_text(
        &mut c,
        f_reg,
        10.0,
        46.0,
        636.0,
        "Berdasarkan keputusan Panitia Sistem Penerimaan Murid Baru (SPMB),",
    );
    pdf_draw_text(
        &mut c,
        f_reg,
        10.0,
        46.0,
        620.0,
        "dengan ini menerangkan bahwa calon murid berikut DINYATAKAN DITERIMA:",
    );

    let mut rows: Vec<(&str, String)> = vec![
        ("Nama Lengkap", data.full_name.clone()),
        ("NISN", data.nisn.clone()),
        ("Asal Sekolah", data.previous_school.clone()),
        ("Gelombang / Jalur", format!("{} / {}", data.wave_name, data.track_name)),
    ];
    if !data.accepted_major.trim().is_empty() && data.accepted_major.trim() != "-" {
        rows.push(("Jurusan / Peminatan", data.accepted_major.clone()));
    }
    if !data.final_score.trim().is_empty() && data.final_score.trim() != "-" {
        rows.push(("Skor Seleksi Akhir", data.final_score.clone()));
    }
    if !data.reregistration_status.trim().is_empty() && data.reregistration_status.trim() != "-" {
        rows.push(("Status Daftar Ulang", data.reregistration_status.clone()));
    }

    let mut y = 582.0;
    for (label, value) in rows {
        c.set_fill_rgb(0.42, 0.46, 0.52);
        pdf_draw_text(&mut c, f_bold, 10.0, 52.0, y, label);
        c.set_fill_rgb(0.12, 0.15, 0.20);
        pdf_draw_text(&mut c, f_bold, 10.0, 195.0, y, &format!(": {value}"));
        y -= 28.0;
    }

    // Highlight Banner
    c.save_state();
    c.set_fill_rgb(0.92, 0.99, 0.96);
    c.rect(44.0, 340.0, 507.0, 38.0);
    c.fill_nonzero();
    c.set_stroke_rgb(0.039, 0.761, 0.510);
    c.set_line_width(1.2);
    c.rect(44.0, 340.0, 507.0, 38.0);
    c.stroke();
    c.restore_state();

    c.set_fill_rgb(0.02, 0.52, 0.34);
    let decision_banner = if !data.accepted_major.trim().is_empty() && data.accepted_major.trim() != "-" {
        format!("KEPUTUSAN: DITERIMA — {}", data.accepted_major)
    } else {
        format!("KEPUTUSAN: DITERIMA DI {}", data.school_name)
    };
    pdf_draw_text(&mut c, f_bold, 11.0, 60.0, 355.0, &decision_banner);

    // QR Code & Signature
    let qr_url = qr_verification_url_with_base(&data.qr_token, data.qr_base_url.as_deref());
    let sig = qr_hmac_signature(&data.qr_token);
    pdf_draw_qr(&mut c, &qr_url, 46.0, 180.0, 120.0);

    c.set_fill_rgb(0.35, 0.39, 0.45);
    pdf_draw_text(
        &mut c,
        f_bold,
        9.0,
        182.0,
        280.0,
        "Tanda Tangan Digital & Verifikasi QR",
    );
    pdf_draw_text(&mut c, f_reg, 8.5, 182.0, 262.0, &format!("Kode Validasi: {sig}"));
    pdf_draw_text(
        &mut c,
        f_reg,
        8.5,
        182.0,
        246.0,
        &format!("Tanggal Cetak: {}", data.generated_at),
    );
    pdf_draw_text(&mut c, f_reg, 9.5, 370.0, 230.0, "Ketua Panitia SPMB,");
    pdf_draw_text(&mut c, f_bold, 10.0, 370.0, 175.0, &data.school_name);

    finalize_single_page_pdf(c, parsed_logo.as_ref())
}

pub struct CommitteeRecapMajorRow {
    pub code: String,
    pub name: String,
    pub quota: i32,
    pub total_applicants: u64,
    pub verified: u64,
    pub accepted: u64,
    pub reregistered: u64,
}

#[allow(clippy::too_many_arguments)]
pub fn generate_committee_recap_pdf(
    school_name: &str,
    school_logo_jpeg: Option<&[u8]>,
    academic_year: &str,
    wave_label: &str,
    total_applicants: u64,
    total_verified: u64,
    total_accepted: u64,
    total_reregistered: u64,
    majors: &[CommitteeRecapMajorRow],
    generated_at: &str,
) -> Vec<u8> {
    let mut c = Content::new();
    let f_reg = Name(b"F1");
    let f_bold = Name(b"F2");

    c.save_state();
    c.set_fill_rgb(0.251, 0.306, 0.404);
    c.rect(36.0, 742.0, 523.28, 64.0);
    c.fill_nonzero();
    c.set_fill_rgb(0.004, 0.663, 0.675);
    c.rect(36.0, 737.0, 523.28, 5.0);
    c.fill_nonzero();
    c.restore_state();

    let parsed_logo = school_logo_jpeg.and_then(parse_jpeg_header);
    let text_x = if let Some(ref jpeg) = parsed_logo {
        pdf_draw_logo(&mut c, 48.0, 751.0, 46.0, jpeg);
        106.0
    } else {
        50.0
    };

    c.set_fill_rgb(1.0, 1.0, 1.0);
    pdf_draw_text(&mut c, f_bold, 15.0, text_x, 780.0, "LAPORAN REKAPITULASI SPMB PANITIA");
    pdf_draw_text(
        &mut c,
        f_reg,
        9.5,
        text_x,
        758.0,
        &format!("{school_name} | TA {academic_year} | {wave_label}"),
    );

    c.set_fill_rgb(0.18, 0.22, 0.29);
    pdf_draw_text(
        &mut c,
        f_bold,
        10.5,
        42.0,
        708.0,
        &format!(
            "Ringkasan: Total Pendaftar = {total_applicants} | Terverifikasi = {total_verified} | Diterima = {total_accepted} | Daftar Ulang = {total_reregistered}"
        ),
    );

    // Table header
    c.save_state();
    c.set_fill_rgb(0.004, 0.663, 0.675);
    c.rect(36.0, 668.0, 523.28, 22.0);
    c.fill_nonzero();
    c.restore_state();

    c.set_fill_rgb(1.0, 1.0, 1.0);
    pdf_draw_text(&mut c, f_bold, 9.0, 44.0, 675.0, "Kode");
    pdf_draw_text(&mut c, f_bold, 9.0, 92.0, 675.0, "Jurusan / Peminatan");
    pdf_draw_text(&mut c, f_bold, 9.0, 300.0, 675.0, "Kuota");
    pdf_draw_text(&mut c, f_bold, 9.0, 355.0, 675.0, "Peminat");
    pdf_draw_text(&mut c, f_bold, 9.0, 415.0, 675.0, "Verif");
    pdf_draw_text(&mut c, f_bold, 9.0, 465.0, 675.0, "Lolos");
    pdf_draw_text(&mut c, f_bold, 9.0, 512.0, 675.0, "DU Sah");

    let mut y = 648.0;
    for row in majors.iter().take(20) {
        c.set_fill_rgb(0.14, 0.17, 0.22);
        pdf_draw_text(&mut c, f_bold, 9.0, 44.0, y, &row.code);
        let short_name: String = row.name.chars().take(32).collect();
        pdf_draw_text(&mut c, f_reg, 9.0, 92.0, y, &short_name);
        pdf_draw_text(&mut c, f_reg, 9.0, 305.0, y, &row.quota.to_string());
        pdf_draw_text(&mut c, f_reg, 9.0, 362.0, y, &row.total_applicants.to_string());
        pdf_draw_text(&mut c, f_reg, 9.0, 420.0, y, &row.verified.to_string());
        pdf_draw_text(&mut c, f_reg, 9.0, 470.0, y, &row.accepted.to_string());
        pdf_draw_text(&mut c, f_reg, 9.0, 518.0, y, &row.reregistered.to_string());

        c.save_state();
        c.set_stroke_rgb(0.90, 0.92, 0.95);
        c.set_line_width(0.5);
        c.move_to(36.0, y - 7.0);
        c.line_to(559.0, y - 7.0);
        c.stroke();
        c.restore_state();
        y -= 24.0;
    }

    c.set_fill_rgb(0.45, 0.49, 0.55);
    pdf_draw_text(
        &mut c,
        f_reg,
        8.5,
        42.0,
        64.0,
        &format!("Dokumen resmi dicetak melalui Portal SPMB pada {generated_at}."),
    );

    finalize_single_page_pdf(c, parsed_logo.as_ref())
}

// ============================================================================
// Offline Native Multi-Sheet Excel (.xlsx) Generator (rust_xlsxwriter)
// ============================================================================

pub struct ExcelApplicantRow {
    pub registration_number: String,
    pub full_name: String,
    pub nisn: String,
    pub gender: String,
    pub phone_wa: String,
    pub previous_school: String,
    pub wave_name: String,
    pub track_name: String,
    pub choice_1: String,
    pub choice_2: String,
    pub status: String,
    pub final_score: String,
    pub accepted_major: String,
    pub submitted_at: String,
}

pub struct ExcelSelectionRow {
    pub rank: i32,
    pub registration_number: String,
    pub full_name: String,
    pub track_name: String,
    pub final_score: String,
    pub assigned_major: String,
    pub choice_priority: String,
    pub decision: String,
}

pub fn generate_spmb_workbook_xlsx(
    applicants: &[ExcelApplicantRow],
    majors: &[CommitteeRecapMajorRow],
    selection_rows: &[ExcelSelectionRow],
) -> laravel::Result<Vec<u8>> {
    let mut workbook = Workbook::new();

    let header_fmt = Format::new()
        .set_bold()
        .set_font_color(XlsxColor::White)
        .set_background_color(XlsxColor::RGB(0x01A9AC))
        .set_align(FormatAlign::Center);

    // Sheet 1: Data Pendaftar
    let sheet1 = workbook.add_worksheet();
    sheet1.set_name("Data Pendaftar")?;
    let headers1 = [
        "No. Pendaftaran",
        "Nama Lengkap",
        "NISN",
        "L/P",
        "WhatsApp",
        "Asal Sekolah",
        "Gelombang",
        "Jalur",
        "Pilihan 1",
        "Pilihan 2",
        "Status",
        "Skor Akhir",
        "Jurusan Diterima",
        "Waktu Kirim",
    ];
    for (col_idx, h) in headers1.iter().enumerate() {
        sheet1.write_string_with_format(0, col_idx as u16, *h, &header_fmt)?;
    }
    for (row_idx, item) in applicants.iter().enumerate() {
        let r = (row_idx + 1) as u32;
        sheet1.write_string(r, 0, &item.registration_number)?;
        sheet1.write_string(r, 1, &item.full_name)?;
        sheet1.write_string(r, 2, &item.nisn)?;
        sheet1.write_string(r, 3, &item.gender)?;
        sheet1.write_string(r, 4, &item.phone_wa)?;
        sheet1.write_string(r, 5, &item.previous_school)?;
        sheet1.write_string(r, 6, &item.wave_name)?;
        sheet1.write_string(r, 7, &item.track_name)?;
        sheet1.write_string(r, 8, &item.choice_1)?;
        sheet1.write_string(r, 9, &item.choice_2)?;
        sheet1.write_string(r, 10, &item.status)?;
        sheet1.write_string(r, 11, &item.final_score)?;
        sheet1.write_string(r, 12, &item.accepted_major)?;
        sheet1.write_string(r, 13, &item.submitted_at)?;
    }
    sheet1.autofit();

    // Sheet 2: Rekap Kuota & Jurusan
    let sheet2 = workbook.add_worksheet();
    sheet2.set_name("Rekap Jurusan")?;
    let headers2 = [
        "Kode",
        "Jurusan / Peminatan",
        "Daya Tampung",
        "Total Peminat",
        "Terverifikasi",
        "Diterima",
        "Daftar Ulang Sah",
        "Sisa Kursi",
    ];
    for (col_idx, h) in headers2.iter().enumerate() {
        sheet2.write_string_with_format(0, col_idx as u16, *h, &header_fmt)?;
    }
    for (row_idx, item) in majors.iter().enumerate() {
        let r = (row_idx + 1) as u32;
        let remaining = (item.quota as i64 - item.accepted as i64).max(0);
        sheet2.write_string(r, 0, &item.code)?;
        sheet2.write_string(r, 1, &item.name)?;
        sheet2.write_number(r, 2, item.quota as f64)?;
        sheet2.write_number(r, 3, item.total_applicants as f64)?;
        sheet2.write_number(r, 4, item.verified as f64)?;
        sheet2.write_number(r, 5, item.accepted as f64)?;
        sheet2.write_number(r, 6, item.reregistered as f64)?;
        sheet2.write_number(r, 7, remaining as f64)?;
    }
    sheet2.autofit();

    // Sheet 3: Hasil Seleksi Terakhir
    let sheet3 = workbook.add_worksheet();
    sheet3.set_name("Hasil Seleksi")?;
    let headers3 = [
        "Peringkat",
        "No. Pendaftaran",
        "Nama Lengkap",
        "Jalur",
        "Skor Akhir",
        "Jurusan Penempatan",
        "Pilihan Ke-",
        "Keputusan",
    ];
    for (col_idx, h) in headers3.iter().enumerate() {
        sheet3.write_string_with_format(0, col_idx as u16, *h, &header_fmt)?;
    }
    for (row_idx, item) in selection_rows.iter().enumerate() {
        let r = (row_idx + 1) as u32;
        sheet3.write_number(r, 0, item.rank as f64)?;
        sheet3.write_string(r, 1, &item.registration_number)?;
        sheet3.write_string(r, 2, &item.full_name)?;
        sheet3.write_string(r, 3, &item.track_name)?;
        sheet3.write_string(r, 4, &item.final_score)?;
        sheet3.write_string(r, 5, &item.assigned_major)?;
        sheet3.write_string(r, 6, &item.choice_priority)?;
        sheet3.write_string(r, 7, &item.decision)?;
    }
    sheet3.autofit();

    let buffer = workbook.save_to_buffer()?;
    Ok(buffer)
}

// ============================================================================
// Paper-Saving Multi-Page Registration Form PDF (Filled & Blank)
// Supports A4 / F4, custom Kop Surat (0/1/2 logos or full banner), 100% offline.
// ============================================================================

fn finalize_multi_page_pdf(
    pages_content: Vec<Content>,
    page_w: f32,
    page_h: f32,
    left_logo: Option<&ParsedJpeg<'_>>,
    right_logo: Option<&ParsedJpeg<'_>>,
    banner_img: Option<&ParsedJpeg<'_>>,
) -> Vec<u8> {
    let mut pdf = Pdf::new();
    let catalog_id = Ref::new(1);
    let page_tree_id = Ref::new(2);
    let font_regular_id = Ref::new(3);
    let font_bold_id = Ref::new(4);
    let left_img_id = Ref::new(5);
    let right_img_id = Ref::new(6);
    let banner_img_id = Ref::new(7);

    let mut next_id = 8i32;
    let mut page_ids = Vec::with_capacity(pages_content.len());
    let mut content_ids = Vec::with_capacity(pages_content.len());
    for _ in &pages_content {
        page_ids.push(Ref::new(next_id));
        next_id += 1;
        content_ids.push(Ref::new(next_id));
        next_id += 1;
    }

    pdf.catalog(catalog_id).pages(page_tree_id);
    pdf.pages(page_tree_id)
        .kids(page_ids.iter().copied())
        .count(page_ids.len() as i32);

    pdf.type1_font(font_regular_id).base_font(Name(b"Helvetica"));
    pdf.type1_font(font_bold_id).base_font(Name(b"Helvetica-Bold"));

    let write_jpeg_xobject = |pdf: &mut Pdf, id: Ref, jpeg: &ParsedJpeg<'_>| {
        let mut image = pdf.image_xobject(id, jpeg.bytes);
        image.filter(Filter::DctDecode);
        image.width(jpeg.width as i32);
        image.height(jpeg.height as i32);
        if jpeg.components == 1 {
            image.color_space().device_gray();
        } else {
            image.color_space().device_rgb();
        }
        image.bits_per_component(8);
        image.finish();
    };

    if let Some(j) = left_logo {
        write_jpeg_xobject(&mut pdf, left_img_id, j);
    }
    if let Some(j) = right_logo {
        write_jpeg_xobject(&mut pdf, right_img_id, j);
    }
    if let Some(j) = banner_img {
        write_jpeg_xobject(&mut pdf, banner_img_id, j);
    }

    for (idx, content) in pages_content.into_iter().enumerate() {
        let page_id = page_ids[idx];
        let content_id = content_ids[idx];

        let mut page = pdf.page(page_id);
        page.media_box(Rect::new(0.0, 0.0, page_w, page_h));
        page.parent(page_tree_id);
        page.contents(content_id);

        let mut resources = page.resources();
        {
            let mut fonts = resources.fonts();
            fonts.pair(Name(b"F1"), font_regular_id);
            fonts.pair(Name(b"F2"), font_bold_id);
            fonts.finish();
        }
        if left_logo.is_some() || right_logo.is_some() || banner_img.is_some() {
            let mut xobjs = resources.x_objects();
            if left_logo.is_some() {
                xobjs.pair(Name(b"ImL"), left_img_id);
            }
            if right_logo.is_some() {
                xobjs.pair(Name(b"ImR"), right_img_id);
            }
            if banner_img.is_some() {
                xobjs.pair(Name(b"ImB"), banner_img_id);
            }
            xobjs.finish();
        }
        resources.finish();
        page.finish();

        let stream_bytes = content.finish();
        pdf.stream(content_id, &stream_bytes);
    }

    pdf.finish()
}

fn draw_checkbox(c: &mut Content, x: f32, y_bottom: f32, size: f32, checked: bool) {
    c.save_state();
    c.set_stroke_rgb(0.25, 0.30, 0.38);
    c.set_line_width(0.65);
    c.rect(x, y_bottom, size, size);
    c.stroke();
    if checked {
        c.set_stroke_rgb(0.004, 0.663, 0.675);
        c.set_line_width(1.1);
        c.move_to(x + 1.4, y_bottom + size * 0.45);
        c.line_to(x + size * 0.42, y_bottom + 1.5);
        c.line_to(x + size - 1.3, y_bottom + size - 1.5);
        c.stroke();
    }
    c.restore_state();
}

pub fn generate_registration_form_pdf(
    sheet: &crate::actions::form_print::PrintableFormSheet,
    assets: &crate::actions::form_print::PrintPdfAssets,
) -> Vec<u8> {
    let f_reg = Name(b"F1");
    let f_bold = Name(b"F2");
    let cfg = &sheet.print_config;
    let is_compact = cfg.layout_density != "standard";

    // A4 (210x297mm) or F4/Folio (215x330mm)
    let (page_w, page_h) = if cfg.paper_size == "f4" {
        (609.45f32, 935.43f32)
    } else {
        (595.28f32, 841.89f32)
    };
    let margin_x = if is_compact { 26.0f32 } else { 32.0f32 };
    let margin_top = if is_compact { 22.0f32 } else { 28.0f32 };
    let footer_reserve = 28.0f32;
    let inner_w = page_w - margin_x * 2.0;

    let left_logo = assets.kop_left_jpeg.as_deref().and_then(parse_jpeg_header);
    let right_logo = assets.kop_right_jpeg.as_deref().and_then(parse_jpeg_header);
    let banner_img = assets.kop_banner_jpeg.as_deref().and_then(parse_jpeg_header);

    let mut pages: Vec<Content> = Vec::new();
    let mut c = Content::new();
    let mut y = page_h - margin_top;

    // --- 1. KOP SURAT ---
    match cfg.kop_mode.as_str() {
        "image" if banner_img.is_some() => {
            let b_h = (cfg.kop_banner_height_px as f32 * 0.72).clamp(48.0, 96.0);
            if let Some(ref b) = banner_img {
                pdf_draw_xobject_fit(&mut c, Name(b"ImB"), margin_x, y - b_h, inner_w, b_h, b);
            }
            y -= b_h + 6.0;
        }
        "minimal" => {
            let school_line = cfg
                .kop_line_2
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or(&sheet.school_name);
            c.set_fill_rgb(0.12, 0.16, 0.23);
            pdf_draw_text(&mut c, f_bold, 11.5, margin_x, y - 10.0, school_line);
            let meta = format!("NPSN {} | TA {}", sheet.school_npsn, sheet.academic_year_name);
            let mw = pdf_estimate_width(&meta, 8.0, false);
            c.set_fill_rgb(0.35, 0.40, 0.48);
            pdf_draw_text(&mut c, f_reg, 8.0, margin_x + inner_w - mw, y - 10.0, &meta);
            y -= 15.0;
            c.save_state();
            c.set_stroke_rgb(0.25, 0.31, 0.40);
            c.set_line_width(1.2);
            c.move_to(margin_x, y);
            c.line_to(margin_x + inner_w, y);
            c.stroke();
            c.restore_state();
            y -= 8.0;
        }
        _ => {
            // Standard structured letterhead (0, 1, or 2 logos + up to 4 lines)
            let logo_box = (cfg.kop_logo_size_px as f32 * 0.82).clamp(36.0, 56.0);
            let kop_h = logo_box.max(46.0);
            let align_left = cfg.kop_align == "left";

            let pad_l = if left_logo.is_some() { logo_box + 10.0 } else { 0.0 };
            let pad_r = if right_logo.is_some() { logo_box + 10.0 } else { 0.0 };
            let text_x_left = margin_x + pad_l;
            let text_area_w = (inner_w - pad_l - pad_r).max(160.0);
            let center_x = if align_left {
                text_x_left
            } else {
                margin_x + inner_w * 0.5
            };

            if let Some(ref jl) = left_logo {
                pdf_draw_xobject_fit(
                    &mut c,
                    Name(b"ImL"),
                    margin_x,
                    y - kop_h + (kop_h - logo_box) * 0.5,
                    logo_box,
                    logo_box,
                    jl,
                );
            }
            if let Some(ref jr) = right_logo {
                pdf_draw_xobject_fit(
                    &mut c,
                    Name(b"ImR"),
                    margin_x + inner_w - logo_box,
                    y - kop_h + (kop_h - logo_box) * 0.5,
                    logo_box,
                    logo_box,
                    jr,
                );
            }

            let line1 = cfg.kop_line_1.as_deref().unwrap_or("").trim();
            let line2 = cfg
                .kop_line_2
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or(&sheet.school_name);
            let line3 = cfg.kop_line_3.as_deref().filter(|s| !s.trim().is_empty());
            let default_line4 = [
                sheet.school_address.as_str(),
                sheet.school_phone.as_str(),
                sheet.school_email.as_str(),
            ]
            .into_iter()
            .filter(|s| !s.trim().is_empty())
            .collect::<Vec<_>>()
            .join(" | ");
            let line4 = cfg
                .kop_line_4
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or(&default_line4);

            let mut ly = y - 10.0;
            let draw_kop_line = |c: &mut Content, text: &str, font: Name<'_>, sz: f32, bold: bool, ly: f32| {
                let capped = pdf_wrap_text(text, text_area_w, sz, bold)
                    .into_iter()
                    .next()
                    .unwrap_or_default();
                if align_left {
                    pdf_draw_text(c, font, sz, text_x_left, ly, &capped);
                } else {
                    pdf_draw_centered_text(c, font, sz, center_x, ly, &capped, bold);
                }
            };

            if !line1.is_empty() {
                c.set_fill_rgb(0.24, 0.29, 0.37);
                draw_kop_line(&mut c, line1, f_bold, 8.2, true, ly);
                ly -= 11.5;
            }
            c.set_fill_rgb(0.09, 0.13, 0.20);
            draw_kop_line(&mut c, line2, f_bold, 12.2, true, ly);
            ly -= 11.5;
            if let Some(l3) = line3 {
                c.set_fill_rgb(0.22, 0.27, 0.35);
                draw_kop_line(&mut c, l3, f_reg, 7.6, false, ly);
                ly -= 9.8;
            }
            if !line4.trim().is_empty() {
                c.set_fill_rgb(0.32, 0.37, 0.45);
                draw_kop_line(&mut c, line4, f_reg, 7.1, false, ly);
                ly -= 8.0;
            }

            let kop_bottom = (y - kop_h).min(ly - 2.0);
            y = kop_bottom - 3.0;
            c.save_state();
            match cfg.kop_divider_style.as_str() {
                "accent" => {
                    c.set_fill_rgb(0.004, 0.663, 0.675);
                    c.rect(margin_x, y - 2.5, inner_w, 2.5);
                    c.fill_nonzero();
                    y -= 6.0;
                }
                "single" => {
                    c.set_stroke_rgb(0.20, 0.26, 0.34);
                    c.set_line_width(1.0);
                    c.move_to(margin_x, y);
                    c.line_to(margin_x + inner_w, y);
                    c.stroke();
                    y -= 6.0;
                }
                _ => {
                    // Official double line
                    c.set_stroke_rgb(0.12, 0.16, 0.23);
                    c.set_line_width(1.5);
                    c.move_to(margin_x, y);
                    c.line_to(margin_x + inner_w, y);
                    c.stroke();
                    c.set_line_width(0.6);
                    c.move_to(margin_x, y - 2.6);
                    c.line_to(margin_x + inner_w, y - 2.6);
                    c.stroke();
                    y -= 7.5;
                }
            }
            c.restore_state();
        }
    }

    // --- 2. DOCUMENT TITLE + INLINE PAS FOTO 3x4 ---
    let photo_w = if is_compact { 54.0f32 } else { 64.0f32 };
    let photo_h = if is_compact { 72.0f32 } else { 85.0f32 };
    let header_left_w = if cfg.show_photo_box {
        inner_w - photo_w - 10.0
    } else {
        inner_w
    };

    let header_top = y;
    c.set_fill_rgb(0.09, 0.13, 0.20);
    pdf_draw_text(&mut c, f_bold, 11.0, margin_x, y - 9.0, &cfg.print_form_title);
    let mode_tag = if sheet.is_blank {
        format!("TAHUN AJARAN {}", sheet.academic_year_name)
    } else {
        format!(
            "No. {} | TA {} | {}",
            sheet.registration_number.as_deref().unwrap_or("-"),
            sheet.academic_year_name,
            sheet.status_label.as_deref().unwrap_or("-")
        )
    };
    c.set_fill_rgb(0.004, 0.56, 0.57);
    pdf_draw_text(&mut c, f_bold, 7.6, margin_x, y - 20.0, &mode_tag);
    if let Some(sub) = cfg.print_form_subtitle.as_deref().filter(|s| !s.trim().is_empty()) {
        c.set_fill_rgb(0.36, 0.41, 0.48);
        let sub_line = pdf_wrap_text(sub, header_left_w, 7.0, false)
            .into_iter()
            .next()
            .unwrap_or_default();
        pdf_draw_text(&mut c, f_reg, 7.0, margin_x, y - 29.0, &sub_line);
    }

    // Registration summary box (Wave / Track / Major) inline beside photo box
    let meta_box_top = y
        - (if cfg.print_form_subtitle.as_deref().is_some_and(|s| !s.trim().is_empty()) {
            34.0
        } else {
            26.0
        });
    let mut meta_bottom: f32;

    if sheet.is_blank {
        let mut my = meta_box_top - 8.5;
        c.set_fill_rgb(0.20, 0.24, 0.30);
        // Wave checkboxes
        pdf_draw_text(&mut c, f_bold, 6.8, margin_x, my, "Gelombang :");
        let mut cx = margin_x + 52.0;
        for w in sheet.available_waves.iter().take(4) {
            let lbl = w.label.chars().take(18).collect::<String>();
            let item_w = pdf_estimate_width(&lbl, 6.6, false) + 14.0;
            if cx + item_w > margin_x + header_left_w {
                break;
            }
            draw_checkbox(&mut c, cx, my - 1.2, 6.2, false);
            pdf_draw_text(&mut c, f_reg, 6.6, cx + 8.5, my, &lbl);
            cx += item_w;
        }
        my -= 10.5;
        // Track checkboxes
        pdf_draw_text(&mut c, f_bold, 6.8, margin_x, my, "Jalur     :");
        let mut cx = margin_x + 52.0;
        for t in sheet.available_tracks.iter().take(5) {
            let lbl = t.label.chars().take(18).collect::<String>();
            let item_w = pdf_estimate_width(&lbl, 6.6, false) + 14.0;
            if cx + item_w > margin_x + header_left_w {
                break;
            }
            draw_checkbox(&mut c, cx, my - 1.2, 6.2, false);
            pdf_draw_text(&mut c, f_reg, 6.6, cx + 8.5, my, &lbl);
            cx += item_w;
        }
        my -= 10.5;
        // Major choices line
        pdf_draw_text(&mut c, f_bold, 6.8, margin_x, my, "Jurusan   :");
        let majors_txt = sheet
            .available_majors
            .iter()
            .take(6)
            .map(|m| format!("[ ] {}", m.code))
            .collect::<Vec<_>>()
            .join("  ");
        let mj_line = format!("Pil. 1: ______  Pil. 2: ______  ({majors_txt})");
        let mj_clipped = pdf_wrap_text(&mj_line, header_left_w - 54.0, 6.4, false)
            .into_iter()
            .next()
            .unwrap_or_default();
        pdf_draw_text(&mut c, f_reg, 6.4, margin_x + 52.0, my, &mj_clipped);
        meta_bottom = my - 4.0;
    } else {
        c.save_state();
        c.set_fill_rgb(0.955, 0.972, 0.985);
        c.rect(margin_x, meta_box_top - 32.0, header_left_w, 32.0);
        c.fill_nonzero();
        c.set_stroke_rgb(0.78, 0.84, 0.88);
        c.set_line_width(0.5);
        c.rect(margin_x, meta_box_top - 32.0, header_left_w, 32.0);
        c.stroke();
        c.restore_state();

        c.set_fill_rgb(0.15, 0.20, 0.28);
        pdf_draw_text(
            &mut c,
            f_bold,
            7.2,
            margin_x + 6.0,
            meta_box_top - 11.0,
            &format!(
                "Gelombang: {}   |   Jalur: {}",
                sheet.wave_name.as_deref().unwrap_or("-"),
                sheet.track_name.as_deref().unwrap_or("-")
            ),
        );
        let choices = sheet.major_choices_summary.as_deref().unwrap_or("-");
        let ch_line = pdf_wrap_text(&format!("Jurusan: {choices}"), header_left_w - 12.0, 7.0, false)
            .into_iter()
            .next()
            .unwrap_or_default();
        pdf_draw_text(&mut c, f_reg, 7.0, margin_x + 6.0, meta_box_top - 22.5, &ch_line);
        meta_bottom = meta_box_top - 34.0;
    }

    if cfg.show_photo_box {
        let px = margin_x + inner_w - photo_w;
        let py = header_top - photo_h;
        c.save_state();
        c.set_stroke_rgb(0.35, 0.40, 0.48);
        c.set_line_width(0.7);
        c.rect(px, py, photo_w, photo_h);
        c.stroke();
        c.restore_state();
        c.set_fill_rgb(0.42, 0.47, 0.54);
        pdf_draw_centered_text(
            &mut c,
            f_bold,
            7.0,
            px + photo_w * 0.5,
            py + photo_h * 0.54,
            "PAS FOTO",
            true,
        );
        pdf_draw_centered_text(
            &mut c,
            f_reg,
            6.8,
            px + photo_w * 0.5,
            py + photo_h * 0.38,
            "3 x 4 cm",
            false,
        );
        meta_bottom = meta_bottom.min(py);
    }

    y = meta_bottom - (if is_compact { 7.0 } else { 10.0 });

    let ensure_space = |needed: f32, y: &mut f32, c: &mut Content, pages: &mut Vec<Content>| {
        if *y - needed < footer_reserve {
            let finished = std::mem::replace(c, Content::new());
            pages.push(finished);
            *y = page_h - margin_top;
        }
    };

    // --- 3. DYNAMIC FORM SECTIONS (Smart 2/3-Column Grid Packing) ---
    let row_gap = if is_compact { 15.2f32 } else { 18.8f32 };
    let font_lbl = if is_compact { 6.6f32 } else { 7.2f32 };
    let font_val = if is_compact { 7.4f32 } else { 8.0f32 };

    for (sec_idx, section) in sheet.sections.iter().enumerate() {
        ensure_space(34.0, &mut y, &mut c, &mut pages);

        // Section Header Strip
        let sec_h = if is_compact { 13.5f32 } else { 16.0f32 };
        c.save_state();
        c.set_fill_rgb(0.91, 0.94, 0.96);
        c.rect(margin_x, y - sec_h, inner_w, sec_h);
        c.fill_nonzero();
        c.set_fill_rgb(0.004, 0.663, 0.675);
        c.rect(margin_x, y - sec_h, 3.0, sec_h);
        c.fill_nonzero();
        c.restore_state();

        c.set_fill_rgb(0.11, 0.16, 0.23);
        let sec_letter = (b'A' + (sec_idx as u8).min(25)) as char;
        pdf_draw_text(
            &mut c,
            f_bold,
            if is_compact { 7.4 } else { 8.0 },
            margin_x + 7.5,
            y - sec_h + (if is_compact { 3.8 } else { 4.8 }),
            &format!("{sec_letter}. {}", section.title.to_uppercase()),
        );
        y -= sec_h + 4.5;

        // Pack fields into 6-unit rows (third = 2, half = 3, full = 6)
        let mut idx = 0usize;
        while idx < section.fields.len() {
            let mut row_items = Vec::new();
            let mut used = 0i32;
            while idx < section.fields.len() {
                let f = &section.fields[idx];
                let units = if f.field_type == "textarea" {
                    6
                } else {
                    match f.column_width.as_str() {
                        "third" => 2,
                        "full" => 6,
                        _ => 3,
                    }
                };
                if used > 0 && used + units > 6 {
                    break;
                }
                row_items.push((f, units));
                used += units;
                idx += 1;
                if used >= 6 {
                    break;
                }
            }

            // Compute required row height (handles textarea wrap and checkbox option wrap)
            let mut row_h = row_gap;
            for (f, units) in &row_items {
                let cell_w = inner_w * (*units as f32 / 6.0) - 6.0;
                if !sheet.is_blank && f.field_type == "textarea" {
                    let lines = pdf_wrap_text(&f.value, cell_w - 4.0, font_val, false);
                    let needed = 9.0 + (lines.len().clamp(1, 4) as f32) * (font_val + 2.0);
                    row_h = row_h.max(needed);
                } else if sheet.is_blank && f.field_type == "textarea" {
                    row_h = row_h.max(if is_compact { 26.0 } else { 32.0 });
                }
            }

            ensure_space(row_h + 4.0, &mut y, &mut c, &mut pages);

            let mut cur_x = margin_x;
            for (f, units) in row_items {
                let cell_w = inner_w * (units as f32 / 6.0);
                let inner_cell_w = cell_w - 8.0;

                // Label
                c.set_fill_rgb(0.36, 0.41, 0.49);
                let req_mark = if sheet.is_blank && f.is_required { " *" } else { "" };
                let lbl = pdf_wrap_text(&format!("{}{req_mark}", f.label), inner_cell_w, font_lbl, true)
                    .into_iter()
                    .next()
                    .unwrap_or_default();
                pdf_draw_text(&mut c, f_bold, font_lbl, cur_x + 2.0, y - 6.0, &lbl);

                if sheet.is_blank {
                    if !f.options.is_empty() {
                        let mut ox = cur_x + 2.0;
                        let oy = y - 13.0;
                        for opt in f.options.iter().take(6) {
                            let ol = opt.chars().take(12).collect::<String>();
                            let ow = pdf_estimate_width(&ol, 6.4, false) + 12.0;
                            if ox + ow > cur_x + inner_cell_w {
                                break;
                            }
                            draw_checkbox(&mut c, ox, oy - 0.8, 5.8, false);
                            c.set_fill_rgb(0.15, 0.20, 0.27);
                            pdf_draw_text(&mut c, f_reg, 6.4, ox + 7.8, oy, &ol);
                            ox += ow;
                        }
                    } else if f.field_type == "checkbox" {
                        draw_checkbox(&mut c, cur_x + 2.0, y - 13.8, 6.0, false);
                        c.set_fill_rgb(0.18, 0.22, 0.28);
                        pdf_draw_text(&mut c, f_reg, 6.6, cur_x + 11.0, y - 13.0, "Ya");
                        draw_checkbox(&mut c, cur_x + 34.0, y - 13.8, 6.0, false);
                        pdf_draw_text(&mut c, f_reg, 6.6, cur_x + 43.0, y - 13.0, "Tidak");
                    } else {
                        c.save_state();
                        c.set_stroke_rgb(0.70, 0.74, 0.80);
                        c.set_line_width(0.45);
                        c.move_to(cur_x + 2.0, y - row_h + 2.2);
                        c.line_to(cur_x + inner_cell_w, y - row_h + 2.2);
                        c.stroke();
                        c.restore_state();
                    }
                } else {
                    c.set_fill_rgb(0.09, 0.12, 0.18);
                    let display = if f.value.trim().is_empty() {
                        "-".to_owned()
                    } else {
                        f.value.clone()
                    };
                    let lines = pdf_wrap_text(&display, inner_cell_w, font_val, false);
                    let max_lines = if f.field_type == "textarea" { 4 } else { 1 };
                    let mut vy = y - (if is_compact { 12.8 } else { 15.0 });
                    for line in lines.into_iter().take(max_lines) {
                        pdf_draw_text(&mut c, f_reg, font_val, cur_x + 2.0, vy, &line);
                        vy -= font_val + 1.8;
                    }
                    c.save_state();
                    c.set_stroke_rgb(0.86, 0.89, 0.92);
                    c.set_line_width(0.4);
                    c.move_to(cur_x + 2.0, y - row_h + 1.8);
                    c.line_to(cur_x + inner_cell_w, y - row_h + 1.8);
                    c.stroke();
                    c.restore_state();
                }

                cur_x += cell_w;
            }
            y -= row_h;
        }
        y -= if is_compact { 4.5 } else { 7.0 };
    }

    // --- 4. COMPACT 2-COLUMN DOCUMENT CHECKLIST ---
    if cfg.show_document_checklist && !sheet.documents.is_empty() {
        let doc_rows = sheet.documents.len().div_ceil(2);
        let needed = 20.0 + (doc_rows as f32) * 10.5;
        ensure_space(needed, &mut y, &mut c, &mut pages);

        let sec_h = if is_compact { 13.5f32 } else { 15.5f32 };
        c.save_state();
        c.set_fill_rgb(0.91, 0.94, 0.96);
        c.rect(margin_x, y - sec_h, inner_w, sec_h);
        c.fill_nonzero();
        c.set_fill_rgb(0.004, 0.663, 0.675);
        c.rect(margin_x, y - sec_h, 3.0, sec_h);
        c.fill_nonzero();
        c.restore_state();
        c.set_fill_rgb(0.11, 0.16, 0.23);
        pdf_draw_text(
            &mut c,
            f_bold,
            7.4,
            margin_x + 7.5,
            y - sec_h + 3.8,
            "KELENGKAPAN BERKAS PERSYARATAN",
        );
        y -= sec_h + 5.0;

        let half_w = inner_w * 0.5;
        for (i, doc) in sheet.documents.iter().enumerate() {
            let col = i % 2;
            let dx = margin_x + (col as f32) * half_w;
            let checked = !sheet.is_blank && doc.uploaded_status.is_some();
            draw_checkbox(&mut c, dx + 2.0, y - 7.5, 6.2, checked);
            let status_suffix = match doc.uploaded_status.as_deref() {
                Some(s) => format!(" ({s})"),
                None if doc.is_required => " (Wajib)".to_owned(),
                None => " (Opsional)".to_owned(),
            };
            let txt = pdf_wrap_text(&format!("{}{status_suffix}", doc.label), half_w - 16.0, 6.8, false)
                .into_iter()
                .next()
                .unwrap_or_default();
            c.set_fill_rgb(0.18, 0.22, 0.29);
            pdf_draw_text(&mut c, f_reg, 6.8, dx + 11.0, y - 6.8, &txt);
            if col == 1 || i + 1 == sheet.documents.len() {
                y -= 10.5;
            }
        }
        y -= 4.0;
    }

    // --- 5. DECLARATION + QR + SIGNATURE BLOCK (Never Split Across Pages) ---
    let sig_block_h = if cfg.show_signature_block {
        if is_compact { 58.0 } else { 70.0 }
    } else {
        0.0
    };
    let qr_h = if !sheet.is_blank && cfg.show_qr_code && sheet.qr_token.is_some() {
        50.0
    } else {
        0.0
    };
    let decl_lines = if cfg.show_declaration {
        pdf_wrap_text(&sheet.declaration_text, inner_w - qr_h - 14.0, 6.9, false)
    } else {
        Vec::new()
    };
    let decl_h = if decl_lines.is_empty() {
        0.0
    } else {
        (decl_lines.len() as f32) * 9.0 + 10.0
    };

    ensure_space(decl_h.max(qr_h) + sig_block_h + 10.0, &mut y, &mut c, &mut pages);

    if !decl_lines.is_empty() || qr_h > 0.0 {
        let box_top = y;
        let box_h = decl_h.max(qr_h);
        if let Some(token) = sheet.qr_token.as_ref().filter(|_| !sheet.is_blank && cfg.show_qr_code) {
            let qr_url = qr_verification_url_with_base(token, sheet.qr_base_url.as_deref());
            pdf_draw_qr(&mut c, &qr_url, margin_x + inner_w - 46.0, box_top - 46.0, 44.0);
        }
        if !decl_lines.is_empty() {
            c.set_fill_rgb(0.24, 0.29, 0.36);
            pdf_draw_text(&mut c, f_bold, 6.8, margin_x + 2.0, box_top - 7.5, "PERNYATAAN:");
            let mut dy = box_top - 16.5;
            for line in decl_lines {
                pdf_draw_text(&mut c, f_reg, 6.8, margin_x + 2.0, dy, &line);
                dy -= 8.8;
            }
        }
        y -= box_h + 4.0;
    }

    if cfg.show_signature_block {
        let city = cfg
            .signature_city
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("........................");
        let date_str = if sheet.is_blank {
            "............................".to_owned()
        } else {
            sheet.generated_at.clone()
        };
        let sig_date_line = format!("{city}, {date_str}");
        let cols = if cfg.signature_columns == 2 { 2 } else { 3 };
        let col_w = inner_w / cols as f32;

        c.set_fill_rgb(0.18, 0.22, 0.29);
        pdf_draw_text(
            &mut c,
            f_reg,
            7.0,
            margin_x + inner_w - col_w + 4.0,
            y - 6.0,
            &sig_date_line,
        );

        let role_y = y - 15.5;
        let line_y = y - (if is_compact { 46.0 } else { 56.0 });

        let labels: Vec<(&str, String)> = if cols == 2 {
            vec![
                (
                    cfg.signature_left_label.as_str(),
                    sheet
                        .applicant_name_for_sig
                        .clone()
                        .unwrap_or_else(|| "................................".to_owned()),
                ),
                (
                    cfg.signature_right_label.as_str(),
                    "................................".to_owned(),
                ),
            ]
        } else {
            vec![
                (
                    cfg.signature_left_label.as_str(),
                    sheet
                        .parent_name_for_sig
                        .clone()
                        .unwrap_or_else(|| "............................".to_owned()),
                ),
                (
                    cfg.signature_center_label.as_str(),
                    sheet
                        .applicant_name_for_sig
                        .clone()
                        .unwrap_or_else(|| "............................".to_owned()),
                ),
                (
                    cfg.signature_right_label.as_str(),
                    "............................".to_owned(),
                ),
            ]
        };

        for (i, (role, name)) in labels.into_iter().enumerate() {
            let cx = margin_x + (i as f32 + 0.5) * col_w;
            pdf_draw_centered_text(&mut c, f_reg, 7.2, cx, role_y, role, false);
            pdf_draw_centered_text(&mut c, f_bold, 7.2, cx, line_y, &format!("( {name} )"), true);
        }
    }

    pages.push(c);

    // Stamp consistent compact footer + "Halaman X / N" on every page
    let total_pages = pages.len();
    let custom_footer = cfg
        .footer_note
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("Formulir Resmi Sistem Pendaftaran Murid Baru (SPMB)");
    for (i, pc) in pages.iter_mut().enumerate() {
        pc.save_state();
        pc.set_stroke_rgb(0.84, 0.87, 0.90);
        pc.set_line_width(0.4);
        pc.move_to(margin_x, 20.0);
        pc.line_to(margin_x + inner_w, 20.0);
        pc.stroke();
        pc.restore_state();
        pc.set_fill_rgb(0.42, 0.47, 0.54);
        pdf_draw_text(
            pc,
            f_reg,
            6.5,
            margin_x,
            11.0,
            &format!("{custom_footer} | Dicetak: {}", sheet.generated_at),
        );
        let pg_lbl = format!("Halaman {} / {}", i + 1, total_pages);
        let pw = pdf_estimate_width(&pg_lbl, 6.5, false);
        pdf_draw_text(pc, f_reg, 6.5, margin_x + inner_w - pw, 11.0, &pg_lbl);
    }

    finalize_multi_page_pdf(
        pages,
        page_w,
        page_h,
        left_logo.as_ref(),
        right_logo.as_ref(),
        banner_img.as_ref(),
    )
}

// ============================================================================
// Accepted Students Official Directory Exports (.xlsx & Multi-Page PDF)
// ============================================================================

pub struct AcceptedStudentExportRow {
    pub registration_number: String,
    pub full_name: String,
    pub nisn: String,
    pub gender: String,
    pub phone_wa: String,
    pub previous_school: String,
    pub wave_name: String,
    pub track_name: String,
    pub accepted_major_code: String,
    pub accepted_major_name: String,
    pub final_score: String,
    pub reregistration_status_label: String,
    pub confirmed_at: String,
    pub verified_at: String,
}

pub struct AcceptedMajorSummaryRow {
    pub code: String,
    pub name: String,
    pub quota: i32,
    pub accepted_count: u64,
    pub rereg_verified_count: u64,
}

pub struct AcceptedPdfHeader<'a> {
    pub school_name: &'a str,
    pub school_logo_jpeg: Option<&'a [u8]>,
    pub academic_year: &'a str,
    pub filter_label: &'a str,
    pub total_accepted: u64,
    pub total_rereg_verified: u64,
    pub generated_at: &'a str,
}

pub fn generate_accepted_students_xlsx(
    rows: &[AcceptedStudentExportRow],
    major_summaries: &[AcceptedMajorSummaryRow],
) -> laravel::Result<Vec<u8>> {
    let mut workbook = Workbook::new();

    let header_fmt = Format::new()
        .set_bold()
        .set_font_color(XlsxColor::White)
        .set_background_color(XlsxColor::RGB(0x0AC282))
        .set_align(FormatAlign::Center);

    let sheet1 = workbook.add_worksheet();
    sheet1.set_name("Murid Diterima")?;
    let headers = [
        "No",
        "No. Pendaftaran",
        "Nama Lengkap",
        "NISN",
        "L/P",
        "WhatsApp",
        "Asal Sekolah",
        "Gelombang",
        "Jalur",
        "Kode Jurusan",
        "Jurusan Diterima",
        "Skor Akhir",
        "Status Daftar Ulang",
        "Tgl Konfirmasi DU",
        "Tgl Pengesahan DU",
    ];
    for (col_idx, h) in headers.iter().enumerate() {
        sheet1.write_string_with_format(0, col_idx as u16, *h, &header_fmt)?;
    }
    for (idx, item) in rows.iter().enumerate() {
        let r = (idx + 1) as u32;
        sheet1.write_number(r, 0, (idx + 1) as f64)?;
        sheet1.write_string(r, 1, &item.registration_number)?;
        sheet1.write_string(r, 2, &item.full_name)?;
        sheet1.write_string(r, 3, &item.nisn)?;
        sheet1.write_string(r, 4, &item.gender)?;
        sheet1.write_string(r, 5, &item.phone_wa)?;
        sheet1.write_string(r, 6, &item.previous_school)?;
        sheet1.write_string(r, 7, &item.wave_name)?;
        sheet1.write_string(r, 8, &item.track_name)?;
        sheet1.write_string(r, 9, &item.accepted_major_code)?;
        sheet1.write_string(r, 10, &item.accepted_major_name)?;
        sheet1.write_string(r, 11, &item.final_score)?;
        sheet1.write_string(r, 12, &item.reregistration_status_label)?;
        sheet1.write_string(r, 13, &item.confirmed_at)?;
        sheet1.write_string(r, 14, &item.verified_at)?;
    }
    let widths = [
        5.0, 18.0, 26.0, 14.0, 5.0, 16.0, 24.0, 18.0, 16.0, 12.0, 26.0, 11.0, 20.0, 18.0, 18.0,
    ];
    for (col_idx, w) in widths.iter().enumerate() {
        let _ = sheet1.set_column_width(col_idx as u16, *w);
    }

    let sheet2 = workbook.add_worksheet();
    sheet2.set_name("Rekap per Jurusan")?;
    let header_fmt2 = Format::new()
        .set_bold()
        .set_font_color(XlsxColor::White)
        .set_background_color(XlsxColor::RGB(0x404E67))
        .set_align(FormatAlign::Center);
    let headers2 = [
        "Kode",
        "Jurusan / Peminatan",
        "Kuota",
        "Diterima",
        "Daftar Ulang Sah",
        "Sisa Kuota",
    ];
    for (col_idx, h) in headers2.iter().enumerate() {
        sheet2.write_string_with_format(0, col_idx as u16, *h, &header_fmt2)?;
    }
    for (idx, m) in major_summaries.iter().enumerate() {
        let r = (idx + 1) as u32;
        let rem = (m.quota.max(0) as u64).saturating_sub(m.accepted_count);
        sheet2.write_string(r, 0, &m.code)?;
        sheet2.write_string(r, 1, &m.name)?;
        sheet2.write_number(r, 2, f64::from(m.quota))?;
        sheet2.write_number(r, 3, m.accepted_count as f64)?;
        sheet2.write_number(r, 4, m.rereg_verified_count as f64)?;
        sheet2.write_number(r, 5, rem as f64)?;
    }
    let _ = sheet2.set_column_width(0, 12.0);
    let _ = sheet2.set_column_width(1, 30.0);
    let _ = sheet2.set_column_width(2, 10.0);
    let _ = sheet2.set_column_width(3, 16.0);
    let _ = sheet2.set_column_width(4, 18.0);
    let _ = sheet2.set_column_width(5, 12.0);

    let buffer = workbook.save_to_buffer()?;
    Ok(buffer)
}

pub fn generate_accepted_students_pdf(header: &AcceptedPdfHeader<'_>, rows: &[AcceptedStudentExportRow]) -> Vec<u8> {
    let page_w = 595.28_f32;
    let page_h = 841.89_f32;
    let margin_x = 32.0_f32;
    let inner_w = page_w - 2.0 * margin_x;
    let f_reg = Name(b"F1");
    let f_bold = Name(b"F2");

    let parsed_logo = header.school_logo_jpeg.and_then(parse_jpeg_header);

    let draw_page_header = |c: &mut Content, include_banner: bool| -> f32 {
        if include_banner {
            c.save_state();
            c.set_fill_rgb(0.251, 0.306, 0.404);
            c.rect(margin_x, 750.0, inner_w, 60.0);
            c.fill_nonzero();
            c.set_fill_rgb(0.039, 0.761, 0.510);
            c.rect(margin_x, 745.0, inner_w, 5.0);
            c.fill_nonzero();
            c.restore_state();

            let text_x = if let Some(ref jpeg) = parsed_logo {
                pdf_draw_logo(c, margin_x + 12.0, 758.0, 44.0, jpeg);
                margin_x + 66.0
            } else {
                margin_x + 14.0
            };

            c.set_fill_rgb(1.0, 1.0, 1.0);
            pdf_draw_text(c, f_bold, 13.5, text_x, 786.0, "DAFTAR MURID BARU DITERIMA");
            pdf_draw_text(
                c,
                f_reg,
                8.5,
                text_x,
                768.0,
                &format!(
                    "{} | TA {} | {}",
                    header.school_name, header.academic_year, header.filter_label
                ),
            );
            pdf_draw_text(
                c,
                f_reg,
                8.0,
                text_x,
                756.0,
                &format!(
                    "Total Diterima: {}  |  Daftar Ulang Sah: {}",
                    header.total_accepted, header.total_rereg_verified
                ),
            );
            728.0
        } else {
            c.set_fill_rgb(0.25, 0.30, 0.38);
            pdf_draw_text(
                c,
                f_bold,
                9.5,
                margin_x,
                805.0,
                &format!("DAFTAR MURID DITERIMA — {} (Lanjutan)", header.school_name),
            );
            786.0
        }
    };

    let draw_table_header = |c: &mut Content, y: f32| -> f32 {
        c.save_state();
        c.set_fill_rgb(0.039, 0.761, 0.510);
        c.rect(margin_x, y - 15.0, inner_w, 19.0);
        c.fill_nonzero();
        c.restore_state();

        c.set_fill_rgb(1.0, 1.0, 1.0);
        pdf_draw_text(c, f_bold, 7.8, margin_x + 5.0, y - 9.0, "No");
        pdf_draw_text(c, f_bold, 7.8, margin_x + 26.0, y - 9.0, "No. Daftar");
        pdf_draw_text(c, f_bold, 7.8, margin_x + 106.0, y - 9.0, "Nama Lengkap");
        pdf_draw_text(c, f_bold, 7.8, margin_x + 234.0, y - 9.0, "NISN");
        pdf_draw_text(c, f_bold, 7.8, margin_x + 294.0, y - 9.0, "Asal Sekolah");
        pdf_draw_text(c, f_bold, 7.8, margin_x + 392.0, y - 9.0, "Jurusan");
        pdf_draw_text(c, f_bold, 7.8, margin_x + 454.0, y - 9.0, "Status DU");
        y - 26.0
    };

    let mut pages: Vec<Content> = Vec::new();
    let mut c = Content::new();
    let mut y = draw_page_header(&mut c, true);
    y = draw_table_header(&mut c, y);

    if rows.is_empty() {
        c.set_fill_rgb(0.42, 0.46, 0.52);
        pdf_draw_text(
            &mut c,
            f_reg,
            9.0,
            margin_x + 8.0,
            y - 6.0,
            "Belum ada murid baru diterima yang sesuai filter saat ini.",
        );
    } else {
        for (idx, item) in rows.iter().enumerate() {
            if y < 56.0 {
                pages.push(c);
                c = Content::new();
                y = draw_page_header(&mut c, false);
                y = draw_table_header(&mut c, y);
            }

            if idx % 2 == 1 {
                c.save_state();
                c.set_fill_rgb(0.965, 0.975, 0.985);
                c.rect(margin_x, y - 5.0, inner_w, 17.5);
                c.fill_nonzero();
                c.restore_state();
            }

            c.set_fill_rgb(0.16, 0.20, 0.27);
            let reg_short: String = item.registration_number.chars().take(15).collect();
            let name_short: String = item.full_name.chars().take(24).collect();
            let nisn_short: String = item.nisn.chars().take(11).collect();
            let school_short: String = item.previous_school.chars().take(19).collect();
            let major_short: String = item.accepted_major_code.chars().take(10).collect();
            let du_short: String = item.reregistration_status_label.chars().take(16).collect();

            pdf_draw_text(&mut c, f_reg, 7.6, margin_x + 5.0, y, &(idx + 1).to_string());
            pdf_draw_text(&mut c, f_reg, 7.6, margin_x + 26.0, y, &reg_short);
            pdf_draw_text(&mut c, f_bold, 7.6, margin_x + 106.0, y, &name_short);
            pdf_draw_text(&mut c, f_reg, 7.6, margin_x + 234.0, y, &nisn_short);
            pdf_draw_text(&mut c, f_reg, 7.6, margin_x + 294.0, y, &school_short);
            pdf_draw_text(&mut c, f_bold, 7.6, margin_x + 392.0, y, &major_short);
            pdf_draw_text(&mut c, f_reg, 7.4, margin_x + 454.0, y, &du_short);

            c.save_state();
            c.set_stroke_rgb(0.89, 0.91, 0.94);
            c.set_line_width(0.4);
            c.move_to(margin_x, y - 5.0);
            c.line_to(margin_x + inner_w, y - 5.0);
            c.stroke();
            c.restore_state();

            y -= 18.0;
        }
    }

    pages.push(c);

    let total_pages = pages.len();
    for (i, pc) in pages.iter_mut().enumerate() {
        pc.save_state();
        pc.set_stroke_rgb(0.84, 0.87, 0.90);
        pc.set_line_width(0.4);
        pc.move_to(margin_x, 26.0);
        pc.line_to(margin_x + inner_w, 26.0);
        pc.stroke();
        pc.restore_state();

        pc.set_fill_rgb(0.42, 0.47, 0.54);
        pdf_draw_text(
            pc,
            f_reg,
            7.0,
            margin_x,
            15.0,
            &format!("Dicetak melalui Portal SPMB pada {}", header.generated_at),
        );
        let pg_lbl = format!("Halaman {} / {}", i + 1, total_pages);
        let pw = pdf_estimate_width(&pg_lbl, 7.0, false);
        pdf_draw_text(pc, f_reg, 7.0, margin_x + inner_w - pw, 15.0, &pg_lbl);
    }

    finalize_multi_page_pdf(pages, page_w, page_h, parsed_logo.as_ref(), None, None)
}
