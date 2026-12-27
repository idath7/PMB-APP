use laravel::auth::Authenticated;
use laravel::http::UploadedFile;
use laravel::inertia;
use laravel::model::update;
use laravel::prelude::*;
use laravel::storage;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::models::{PortalBanner, PortalContent, PortalSlide, SchoolSetting, User};

#[laravel::input]
#[validate(authenticated)]
pub struct UploadLogoInput {
    #[validate(required, max_length(32))]
    pub kind: String,
    #[validate(required, max_kilobytes(2048))]
    pub file: UploadedFile,
    #[validate(max_kilobytes(2048))]
    pub pdf_jpeg: Option<UploadedFile>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadPortalFontInput {
    #[validate(required, max_length(16))]
    pub slot: String,
    #[validate(required, max_kilobytes(2048))]
    pub file: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadPrintAssetInput {
    #[validate(required, max_length(24))]
    pub slot: String,
    #[validate(required, max_kilobytes(3072))]
    pub file: UploadedFile,
    #[validate(max_kilobytes(3072))]
    pub pdf_jpeg: Option<UploadedFile>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadOgImageInput {
    #[validate(required, max_kilobytes(3072))]
    pub image: UploadedFile,
}

/// Validates uploaded web font magic bytes strictly (WOFF2, TTF, OTF only).
pub fn detect_safe_font_format(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 4 && &bytes[..4] == b"wOF2" {
        return Some(("font/woff2", "woff2"));
    }
    if bytes.len() >= 4 && &bytes[..4] == b"OTTO" {
        return Some(("font/otf", "otf"));
    }
    if bytes.len() >= 4 && (&bytes[..4] == b"\x00\x01\x00\x00" || &bytes[..4] == b"true") {
        return Some(("font/ttf", "ttf"));
    }
    None
}

fn font_mime_from_path(path: &str) -> &'static str {
    let lower = path.to_lowercase();
    if lower.ends_with(".woff2") {
        "font/woff2"
    } else if lower.ends_with(".otf") {
        "font/otf"
    } else {
        "font/ttf"
    }
}

/// Validates image file magic bytes strictly (PNG, JPEG, WEBP only — rejects SVG/HTML/scripts).
pub fn detect_safe_raster_mime(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 8 && &bytes[..8] == b"\x89PNG\r\n\x1a\n" {
        return Some(("image/png", "png"));
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(("image/jpeg", "jpg"));
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("image/webp", "webp"));
    }
    None
}

pub fn mime_from_path(path: &str) -> &'static str {
    let lower = path.to_lowercase();
    if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else {
        "image/jpeg"
    }
}

async fn serve_local_image(rel_path: &str) -> laravel::Result<Response> {
    let disk = storage::disk("local")?;
    if !disk.exists(rel_path).await? {
        laravel::abort!(404);
    }

    let bytes = disk.get(rel_path).await?;
    let mime = detect_safe_raster_mime(&bytes)
        .map(|(m, _)| m)
        .unwrap_or_else(|| mime_from_path(rel_path));

    Ok(bytes.with_headers([
        ("content-type", mime),
        ("cache-control", "public, max-age=86400"),
        ("x-content-type-options", "nosniff"),
    ]))
}

pub async fn show(Params(kind): Params<String>) -> laravel::Result<Response> {
    let path_opt = match kind.as_str() {
        "school-logo" => SchoolSetting::current().await?.school_logo_path,
        "app-logo" => SchoolSetting::current().await?.app_logo_path,
        "portal-banner" => PortalContent::current().await?.hero_banner_path,
        _ => laravel::abort!(404),
    };

    let Some(rel_path) = path_opt.filter(|p| !p.trim().is_empty()) else {
        laravel::abort!(404);
    };

    serve_local_image(&rel_path).await
}

pub async fn show_slide(portal_slide: PortalSlide) -> laravel::Result<Response> {
    let Some(rel_path) = portal_slide.image_path.filter(|p| !p.trim().is_empty()) else {
        laravel::abort!(404);
    };

    serve_local_image(&rel_path).await
}

pub async fn show_banner(portal_banner: PortalBanner) -> laravel::Result<Response> {
    let Some(rel_path) = portal_banner.image_path.filter(|p| !p.trim().is_empty()) else {
        laravel::abort!(404);
    };

    serve_local_image(&rel_path).await
}

pub async fn upload_logo(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadLogoInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let target_kind = match form.kind.as_str() {
        "school_logo" | "app_logo" => form.kind.as_str(),
        _ => invalid!(kind => "Jenis logo tidak valid."),
    };

    let raw_bytes = form.file.bytes().await?;
    let Some((_mime, ext)) = detect_safe_raster_mime(&raw_bytes) else {
        invalid!(file => "Format gambar harus PNG, JPG/JPEG, atau WEBP yang valid (SVG tidak diperbolehkan demi keamanan).");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("branding/{target_kind}-{ts}.{ext}");
    disk.put(&stored_path, raw_bytes.clone()).await?;

    let mut pdf_jpeg_path: Option<String> = None;
    if target_kind == "school_logo" {
        if ext == "jpg" {
            pdf_jpeg_path = Some(stored_path.clone());
        } else if let Some(ref jpeg_file) = form.pdf_jpeg {
            let jpeg_bytes = jpeg_file.bytes().await?;
            if matches!(detect_safe_raster_mime(&jpeg_bytes), Some((_, "jpg"))) {
                let p = format!("branding/school_logo_pdf-{ts}.jpg");
                disk.put(&p, jpeg_bytes).await?;
                pdf_jpeg_path = Some(p);
            }
        }
    }

    let mut settings = SchoolSetting::current().await?;

    if target_kind == "school_logo" {
        let old_path = settings.school_logo_path.clone();
        let old_pdf_path = settings.school_logo_pdf_path.clone();
        update!(settings {
            school_logo_path: Some(stored_path.clone()),
            school_logo_pdf_path: pdf_jpeg_path,
        })
        .await?;
        if let Some(old) = old_path {
            let _ = disk.delete(&old).await;
        }
        if let Some(old_pdf) = old_pdf_path {
            let _ = disk.delete(&old_pdf).await;
        }
    } else {
        let old_path = settings.app_logo_path.clone();
        update!(settings {
            app_logo_path: Some(stored_path.clone()),
        })
        .await?;
        if let Some(old) = old_path {
            let _ = disk.delete(&old).await;
        }
    }

    let label = if target_kind == "school_logo" {
        "Logo Sekolah"
    } else {
        "Logo Aplikasi SPMB"
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "settings.logo_upload",
        "SchoolSetting",
        Some(settings.id.to_string()),
        format!("Mengunggah {label} baru"),
        None,
        Some(json!({ "kind": target_kind, "path": stored_path })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("{label} berhasil diperbarui."))?;

    Ok(Redirect::to("/admin/settings"))
}

pub async fn delete_logo(
    Authenticated(actor): Authenticated<User>,
    Params(kind): Params<String>,
    request: Request,
) -> laravel::Result<Redirect> {
    let mut settings = SchoolSetting::current().await?;
    let disk = storage::disk("local")?;

    let label = match kind.as_str() {
        "school_logo" => {
            if let Some(old) = settings.school_logo_path.clone() {
                let _ = disk.delete(&old).await;
            }
            if let Some(old_pdf) = settings.school_logo_pdf_path.clone() {
                let _ = disk.delete(&old_pdf).await;
            }
            update!(settings {
                school_logo_path: None,
                school_logo_pdf_path: None,
            })
            .await?;
            "Logo Sekolah"
        }
        "app_logo" => {
            if let Some(old) = settings.app_logo_path.clone() {
                let _ = disk.delete(&old).await;
            }
            update!(settings { app_logo_path: None }).await?;
            "Logo Aplikasi SPMB"
        }
        _ => laravel::abort!(404),
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "settings.logo_delete",
        "SchoolSetting",
        Some(settings.id.to_string()),
        format!("Menghapus {label} (kembali ke bawaan)"),
        None,
        Some(json!({ "kind": kind })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("{label} berhasil dihapus."))?;

    Ok(Redirect::to("/admin/settings"))
}

pub async fn show_portal_font(Params(slot): Params<String>) -> laravel::Result<Response> {
    let content = PortalContent::current().await?;
    let typo = content.effective_typography();
    let rel_path = match slot.as_str() {
        "body" => typo.custom_body_font_path,
        "heading" => typo.custom_heading_font_path,
        _ => laravel::abort!(404),
    };
    let Some(path) = rel_path.filter(|p| !p.trim().is_empty()) else {
        laravel::abort!(404);
    };

    let disk = storage::disk("local")?;
    if !disk.exists(&path).await? {
        laravel::abort!(404);
    }

    let bytes = disk.get(&path).await?;
    let mime = detect_safe_font_format(&bytes)
        .map(|(m, _)| m)
        .unwrap_or_else(|| font_mime_from_path(&path));

    Ok(bytes.with_headers([
        ("content-type", mime),
        ("cache-control", "public, max-age=86400"),
        ("x-content-type-options", "nosniff"),
    ]))
}

pub async fn upload_portal_font(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadPortalFontInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let slot = match form.slot.as_str() {
        "body" | "heading" => form.slot.as_str(),
        _ => invalid!(slot => "Slot font tidak valid."),
    };

    let raw_bytes = form.file.bytes().await?;
    let Some((_mime, ext)) = detect_safe_font_format(&raw_bytes) else {
        invalid!(file => "Format font harus WOFF2, TTF, atau OTF yang valid.");
    };

    let original_name = form
        .file
        .client_name()
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(80)
        .collect::<String>();
    let display_name = if original_name.is_empty() {
        format!("Font Kustom ({ext})")
    } else {
        original_name
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("branding/fonts/portal-{slot}-{ts}.{ext}");
    disk.put(&stored_path, raw_bytes).await?;

    let mut content = PortalContent::current().await?;
    let mut typo = content.effective_typography();
    let old_path = if slot == "body" {
        let prev = typo.custom_body_font_path.clone();
        typo.custom_body_font_path = Some(stored_path.clone());
        typo.custom_body_font_name = Some(display_name.clone());
        typo.body_font_family = "custom-body".to_owned();
        prev
    } else {
        let prev = typo.custom_heading_font_path.clone();
        typo.custom_heading_font_path = Some(stored_path.clone());
        typo.custom_heading_font_name = Some(display_name.clone());
        typo.heading_font_family = "custom-heading".to_owned();
        prev
    };

    update!(content {
        portal_typography_json: Some(typo),
    })
    .await?;

    if let Some(old) = old_path {
        let _ = disk.delete(&old).await;
    }

    let slot_label = if slot == "body" {
        "Font Isi Portal"
    } else {
        "Font Judul Portal"
    };

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_font.upload",
        "PortalContent",
        Some(content.id.to_string()),
        format!("Mengunggah {slot_label} kustom ({display_name})"),
        None,
        Some(json!({ "slot": slot, "ext": ext })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("{slot_label} kustom berhasil diunggah."))?;

    Ok(Redirect::to("/admin/portal-manager"))
}

pub async fn delete_portal_font(
    Authenticated(actor): Authenticated<User>,
    Params(slot): Params<String>,
    request: Request,
) -> laravel::Result<Redirect> {
    if slot != "body" && slot != "heading" {
        laravel::abort!(404);
    }

    let mut content = PortalContent::current().await?;
    let mut typo = content.effective_typography();
    let disk = storage::disk("local")?;

    let old_path = if slot == "body" {
        let prev = typo.custom_body_font_path.take();
        typo.custom_body_font_name = None;
        if typo.body_font_family == "custom-body" {
            typo.body_font_family = content.portal_font_family.clone();
            if typo.body_font_family == "custom-body" || typo.body_font_family.trim().is_empty() {
                typo.body_font_family = "open-sans".to_owned();
            }
        }
        prev
    } else {
        let prev = typo.custom_heading_font_path.take();
        typo.custom_heading_font_name = None;
        if typo.heading_font_family == "custom-heading" {
            typo.heading_font_family = "same".to_owned();
        }
        prev
    };

    update!(content {
        portal_typography_json: Some(typo),
    })
    .await?;

    if let Some(old) = old_path {
        let _ = disk.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_font.delete",
        "PortalContent",
        Some(content.id.to_string()),
        format!("Menghapus font kustom portal (slot {slot})"),
        None,
        Some(json!({ "slot": slot })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Font kustom berhasil dihapus.")?;

    Ok(Redirect::to("/admin/portal-manager"))
}

pub async fn show_print_asset(Params(slot): Params<String>) -> laravel::Result<Response> {
    let settings = SchoolSetting::current().await?;
    let cfg = settings.effective_print_form_config();
    let rel_path = match slot.as_str() {
        "kop_left" => cfg.kop_left_custom_path,
        "kop_right" => cfg.kop_right_custom_path,
        "kop_banner" => cfg.kop_banner_path,
        _ => laravel::abort!(404),
    };
    let Some(path) = rel_path.filter(|p| !p.trim().is_empty()) else {
        laravel::abort!(404);
    };

    serve_local_image(&path).await
}

pub async fn upload_print_asset(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadPrintAssetInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let slot = match form.slot.as_str() {
        "kop_left" | "kop_right" | "kop_banner" => form.slot.as_str(),
        _ => invalid!(slot => "Slot aset kop surat tidak valid."),
    };

    let raw_bytes = form.file.bytes().await?;
    let Some((_mime, ext)) = detect_safe_raster_mime(&raw_bytes) else {
        invalid!(file => "Format gambar kop/logo harus PNG, JPG/JPEG, atau WEBP yang valid (SVG tidak diperbolehkan).");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("branding/print/{slot}-{ts}.{ext}");
    disk.put(&stored_path, raw_bytes).await?;

    let mut pdf_jpeg_path: Option<String> = None;
    if ext == "jpg" {
        pdf_jpeg_path = Some(stored_path.clone());
    } else if let Some(ref jpeg_file) = form.pdf_jpeg {
        let jpeg_bytes = jpeg_file.bytes().await?;
        if matches!(detect_safe_raster_mime(&jpeg_bytes), Some((_, "jpg"))) {
            let p = format!("branding/print/{slot}-pdf-{ts}.jpg");
            disk.put(&p, jpeg_bytes).await?;
            pdf_jpeg_path = Some(p);
        }
    }

    let mut settings = SchoolSetting::current().await?;
    let mut cfg = settings.effective_print_form_config();

    let (old_path, old_pdf, label) = match slot {
        "kop_left" => {
            let prev = (cfg.kop_left_custom_path.take(), cfg.kop_left_custom_pdf_path.take());
            cfg.kop_left_custom_path = Some(stored_path.clone());
            cfg.kop_left_custom_pdf_path = pdf_jpeg_path;
            cfg.kop_left_logo_source = "custom".to_owned();
            (prev.0, prev.1, "Logo Kiri Kop Formulir")
        }
        "kop_right" => {
            let prev = (cfg.kop_right_custom_path.take(), cfg.kop_right_custom_pdf_path.take());
            cfg.kop_right_custom_path = Some(stored_path.clone());
            cfg.kop_right_custom_pdf_path = pdf_jpeg_path;
            cfg.kop_right_logo_source = "custom".to_owned();
            (prev.0, prev.1, "Logo Kanan Kop Formulir")
        }
        _ => {
            let prev = (cfg.kop_banner_path.take(), cfg.kop_banner_pdf_path.take());
            cfg.kop_banner_path = Some(stored_path.clone());
            cfg.kop_banner_pdf_path = pdf_jpeg_path;
            cfg.kop_mode = "image".to_owned();
            (prev.0, prev.1, "Gambar Kop Surat Utuh")
        }
    };

    update!(settings {
        print_form_config_json: Some(cfg),
    })
    .await?;

    if let Some(old) = old_path {
        let _ = disk.delete(&old).await;
    }
    if let Some(old_pdf_file) = old_pdf {
        let _ = disk.delete(&old_pdf_file).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "print_asset.upload",
        "SchoolSetting",
        Some(settings.id.to_string()),
        format!("Mengunggah {label}"),
        None,
        Some(json!({ "slot": slot, "ext": ext })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("{label} berhasil diunggah."))?;

    Ok(Redirect::to("/admin/form-fields"))
}

pub async fn delete_print_asset(
    Authenticated(actor): Authenticated<User>,
    Params(slot): Params<String>,
    request: Request,
) -> laravel::Result<Redirect> {
    if !matches!(slot.as_str(), "kop_left" | "kop_right" | "kop_banner") {
        laravel::abort!(404);
    }

    let mut settings = SchoolSetting::current().await?;
    let mut cfg = settings.effective_print_form_config();
    let disk = storage::disk("local")?;

    let (old_path, old_pdf, label) = match slot.as_str() {
        "kop_left" => {
            let prev = (cfg.kop_left_custom_path.take(), cfg.kop_left_custom_pdf_path.take());
            if cfg.kop_left_logo_source == "custom" {
                cfg.kop_left_logo_source = "school".to_owned();
            }
            (prev.0, prev.1, "Logo Kiri Khusus Kop")
        }
        "kop_right" => {
            let prev = (cfg.kop_right_custom_path.take(), cfg.kop_right_custom_pdf_path.take());
            if cfg.kop_right_logo_source == "custom" {
                cfg.kop_right_logo_source = "none".to_owned();
            }
            (prev.0, prev.1, "Logo Kanan Khusus Kop")
        }
        _ => {
            let prev = (cfg.kop_banner_path.take(), cfg.kop_banner_pdf_path.take());
            if cfg.kop_mode == "image" {
                cfg.kop_mode = "standard".to_owned();
            }
            (prev.0, prev.1, "Gambar Kop Surat Utuh")
        }
    };

    update!(settings {
        print_form_config_json: Some(cfg),
    })
    .await?;

    if let Some(old) = old_path {
        let _ = disk.delete(&old).await;
    }
    if let Some(old_pdf_file) = old_pdf {
        let _ = disk.delete(&old_pdf_file).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "print_asset.delete",
        "SchoolSetting",
        Some(settings.id.to_string()),
        format!("Menghapus {label}"),
        None,
        Some(json!({ "slot": slot })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("{label} berhasil dihapus."))?;

    Ok(Redirect::to("/admin/form-fields"))
}

pub async fn show_og_image() -> laravel::Result<Response> {
    let content = PortalContent::current().await?;
    let Some(rel_path) = content
        .effective_seo_config()
        .og_image_path
        .filter(|p| !p.trim().is_empty())
    else {
        laravel::abort!(404);
    };

    serve_local_image(&rel_path).await
}

pub async fn upload_og_image(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadOgImageInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let raw_bytes = form.image.bytes().await?;
    let Some((_mime, ext)) = detect_safe_raster_mime(&raw_bytes) else {
        invalid!(image => "Format gambar pratinjau Open Graph harus PNG, JPG/JPEG, atau WEBP yang valid (SVG tidak diperbolehkan).");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("portal/og-image-{ts}.{ext}");
    disk.put(&stored_path, raw_bytes).await?;

    let mut content = PortalContent::current().await?;
    let mut seo_cfg = content.effective_seo_config();
    let old_path = seo_cfg.og_image_path.replace(stored_path.clone());

    update!(content {
        seo_config_json: Some(seo_cfg),
    })
    .await?;

    if let Some(old) = old_path {
        let _ = disk.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_seo.og_image_upload",
        "PortalContent",
        Some(content.id.to_string()),
        "Mengunggah gambar pratinjau Open Graph portal publik",
        None,
        Some(json!({ "ext": ext })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar pratinjau Open Graph berhasil disimpan.")?;
    Ok(Redirect::to("/admin/portal-manager"))
}

pub async fn delete_og_image(Authenticated(actor): Authenticated<User>, request: Request) -> laravel::Result<Redirect> {
    let mut content = PortalContent::current().await?;
    let mut seo_cfg = content.effective_seo_config();
    let old_path = seo_cfg.og_image_path.take();

    update!(content {
        seo_config_json: Some(seo_cfg),
    })
    .await?;

    if let Some(old) = old_path {
        let disk = storage::disk("local")?;
        let _ = disk.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_seo.og_image_delete",
        "PortalContent",
        Some(content.id.to_string()),
        "Menghapus gambar pratinjau Open Graph kustom (kembali ke fallback otomatis)",
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar pratinjau Open Graph kustom dihapus.")?;
    Ok(Redirect::to("/admin/portal-manager"))
}
