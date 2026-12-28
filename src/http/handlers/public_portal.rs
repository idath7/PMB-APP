use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::actions::{documents, seo};
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, PortalContent, PortalSlide, Registration,
    RegistrationMajorChoice, Reregistration, SchoolSetting,
};

#[laravel::query]
pub struct StatusSearchQuery {
    pub q: Option<String>,
}

#[laravel::query]
pub struct VerifyQrQuery {
    pub sig: Option<String>,
}

#[derive(Serialize)]
struct PublicRegistrationResult {
    registration_number: String,
    full_name: String,
    nisn: Option<String>,
    wave_name: String,
    track_name: String,
    major_choices: Vec<String>,
    accepted_major: Option<String>,
    status: String,
    submitted_at: Option<String>,
    qr_token: String,
}

async fn build_public_summary(reg: &Registration) -> laravel::Result<PublicRegistrationResult> {
    let wave_name = AdmissionWave::find(reg.wave_id)
        .await?
        .map(|w| w.name)
        .unwrap_or_else(|| "—".to_owned());
    let track_name = AdmissionTrack::find(reg.track_id)
        .await?
        .map(|t| t.name)
        .unwrap_or_else(|| "—".to_owned());

    let choices = RegistrationMajorChoice::query()
        .filter(RegistrationMajorChoice::registration_id.eq(reg.id))
        .order_by(RegistrationMajorChoice::priority.asc())
        .get()
        .await?;

    let major_ids: Vec<u64> = choices.iter().map(|c| c.major_id).collect();
    let major_map: std::collections::HashMap<u64, Major> = if major_ids.is_empty() {
        std::collections::HashMap::new()
    } else {
        Major::query()
            .filter(Major::id.is_in(&major_ids))
            .get()
            .await?
            .into_iter()
            .map(|m| (m.id, m))
            .collect()
    };

    let major_names: Vec<String> = choices
        .iter()
        .filter_map(|choice| {
            major_map
                .get(&choice.major_id)
                .map(|major| format!("Pilihan {}: {} ({})", choice.priority, major.name, major.code))
        })
        .collect();

    let accepted_major = if let Some(rr) = Reregistration::query()
        .filter(Reregistration::registration_id.eq(reg.id))
        .first()
        .await?
    {
        if let Some(mid) = rr.accepted_major_id {
            Major::find(mid).await?.map(|m| format!("{} ({})", m.name, m.code))
        } else {
            None
        }
    } else {
        None
    };

    Ok(PublicRegistrationResult {
        registration_number: reg
            .registration_number
            .clone()
            .unwrap_or_else(|| format!("DRAFT-{}", reg.id)),
        full_name: reg.full_name.clone(),
        nisn: reg.nisn.clone(),
        wave_name,
        track_name,
        major_choices: major_names,
        accepted_major,
        status: reg.status.clone(),
        submitted_at: reg.submitted_at.map(|ts| ts.to_string()),
        qr_token: reg.qr_token.clone(),
    })
}

pub async fn check_status(Query(query): Query<StatusSearchQuery>, request: Request) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let portal_content = PortalContent::current().await?;
    let portal_chrome = portal_content.chrome_view(&school);
    let announcement_enabled = portal_content.announcement_feature_enabled;
    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;

    let waves = if !announcement_enabled {
        if let Some(ref year) = active_year {
            AdmissionWave::query()
                .filter(AdmissionWave::academic_year_id.eq(year.id))
                .order_by(AdmissionWave::registration_start_date.asc())
                .get()
                .await?
        } else {
            Vec::new()
        }
    } else {
        Vec::new()
    };

    let search_term = query.q.unwrap_or_default().trim().to_owned();

    let result = if announcement_enabled && !search_term.is_empty() {
        let reg = Registration::query()
            .filter(
                Registration::status.ne("draft")
                    & (Registration::registration_number.eq(&search_term) | Registration::nisn.eq(&search_term)),
            )
            .first()
            .await?;

        if let Some(reg) = reg {
            Some(build_public_summary(&reg).await?)
        } else {
            None
        }
    } else {
        None
    };

    let selection_enabled = school.effective_admission_config().selection_module_enabled;
    let status_title = if announcement_enabled && selection_enabled {
        "Cek Status & Pengumuman Seleksi"
    } else if announcement_enabled {
        "Cek Status Pendaftaran"
    } else {
        "Informasi Jadwal & Gelombang Pendaftaran"
    };
    let status_desc = if announcement_enabled && selection_enabled {
        format!(
            "Pantau status verifikasi berkas dan pengumuman hasil seleksi SPMB {}.",
            school.school_name.trim()
        )
    } else if announcement_enabled {
        format!(
            "Pantau status pendaftaran dan verifikasi berkas SPMB {}.",
            school.school_name.trim()
        )
    } else {
        format!(
            "Lihat jadwal dan informasi pendaftaran SPMB {}.",
            school.school_name.trim()
        )
    };
    let first_slide = PortalSlide::active_list().await.ok().and_then(|list| {
        list.into_iter()
            .find(|s| s.image_path.as_deref().is_some_and(|p| !p.trim().is_empty()))
    });
    seo::apply_subpage_head(
        &request,
        &school,
        &portal_content,
        first_slide.as_ref(),
        &seo::SubpageHeadSpec {
            canonical_path: "/cek-status",
            page_title: status_title,
            description: &status_desc,
            force_noindex: !search_term.is_empty(),
            follow_links: true,
        },
    );

    Ok(inertia::render(
        "Public/CheckStatus",
        props! {
            schoolDetail => school.public_detail(),
            portalChrome => portal_chrome,
            activeYear => active_year,
            announcementEnabled => announcement_enabled,
            selectionEnabled => selection_enabled,
            waves => waves,
            query => search_term,
            result => result,
        },
    ))
}

pub async fn verify_qr(
    Params(token): Params<String>,
    Query(query): Query<VerifyQrQuery>,
    request: Request,
) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let portal_content = PortalContent::current().await?;
    let portal_chrome = portal_content.chrome_view(&school);
    let clean_token = token.trim().to_lowercase();

    let reg = Registration::query()
        .filter(Registration::qr_token.eq(&clean_token) & Registration::status.ne("draft"))
        .first()
        .await?;

    let hmac_verified = query
        .sig
        .as_deref()
        .map(|sig| documents::verify_qr_hmac_signature(&clean_token, sig.trim()));

    let (verified, card, qr_svg) = if let Some(reg) = reg {
        let valid_sig = hmac_verified.unwrap_or(true);
        let origin = seo::resolve_request_origin(&request);
        let url = documents::qr_verification_url_with_base(&reg.qr_token, Some(&origin));
        let svg = documents::render_qr_svg(&url, 140);
        (valid_sig, Some(build_public_summary(&reg).await?), Some(svg))
    } else {
        (false, None, None)
    };

    // Privacy rule: QR verification pages hold personal student data and must NEVER be indexed
    // or leak student names/NISN into Open Graph preview tags.
    let verify_desc = format!(
        "Halaman verifikasi keaslian dokumen resmi SPMB {}.",
        school.school_name.trim()
    );
    seo::apply_subpage_head(
        &request,
        &school,
        &portal_content,
        None,
        &seo::SubpageHeadSpec {
            canonical_path: "/verifikasi",
            page_title: "Verifikasi Keaslian Dokumen SPMB",
            description: &verify_desc,
            force_noindex: true,
            follow_links: false,
        },
    );

    Ok(inertia::render(
        "Public/VerifyQr",
        props! {
            schoolDetail => school.public_detail(),
            portalChrome => portal_chrome,
            token => token,
            verified => verified,
            hmacVerified => hmac_verified,
            card => card,
            qrSvg => qr_svg,
        },
    ))
}

pub async fn download_blank_form_pdf(
    Query(query): Query<crate::actions::form_print::PdfDownloadQuery>,
) -> laravel::Result<Response> {
    let school = SchoolSetting::current().await?;
    if !school.effective_print_form_config().allow_public_blank_form {
        laravel::abort!(404);
    }
    let as_download = query.download.as_deref() == Some("1");
    crate::http::handlers::applicant::portal::render_blank_form_pdf_response(as_download).await
}

pub async fn show_blank_form_print(request: Request) -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    if !school.effective_print_form_config().allow_public_blank_form {
        laravel::abort!(404);
    }
    let portal_content = PortalContent::current().await?;
    let blank_desc = format!(
        "Cetak atau unduh formulir pendaftaran resmi SPMB {}.",
        school.school_name.trim()
    );
    seo::apply_subpage_head(
        &request,
        &school,
        &portal_content,
        None,
        &seo::SubpageHeadSpec {
            canonical_path: "/formulir-kosong",
            page_title: "Formulir Pendaftaran SPMB",
            description: &blank_desc,
            force_noindex: false,
            follow_links: true,
        },
    );
    let sheet = crate::actions::form_print::build_blank_form_sheet().await?;
    Ok(inertia::render(
        "Print/RegistrationFormPrint",
        props! {
            sheet => sheet,
            pdfUrl => "/formulir-kosong.pdf?download=1",
            backUrl => "/",
            backLabel => "Kembali ke Beranda Portal",
        },
    ))
}

pub async fn robots_txt(request: Request) -> laravel::Result<Response> {
    let portal = PortalContent::current().await?;
    let seo_cfg = portal.effective_seo_config();
    let origin = seo::resolve_public_origin(&request, &seo_cfg);
    let body = seo::build_robots_txt(&origin, seo_cfg.allow_indexing);

    Ok(body.with_headers([
        ("content-type", "text/plain; charset=utf-8"),
        ("cache-control", "public, max-age=300"),
    ]))
}

pub async fn sitemap_xml(request: Request) -> laravel::Result<Response> {
    let school = SchoolSetting::current().await?;
    let portal = PortalContent::current().await?;
    let seo_cfg = portal.effective_seo_config();
    let origin = seo::resolve_public_origin(&request, &seo_cfg);
    let allow_blank = school.effective_print_form_config().allow_public_blank_form;
    let lastmod = portal.updated_at.to_string();
    let lastmod_date = lastmod.get(0..10).unwrap_or("2026-01-01");
    let xml = seo::build_sitemap_xml_cached(&origin, seo_cfg.allow_indexing, allow_blank, lastmod_date).await;

    Ok(xml.with_headers([
        ("content-type", "application/xml; charset=utf-8"),
        ("cache-control", "public, max-age=300"),
    ]))
}
