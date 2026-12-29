use laravel::auth::Authenticated;
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::storage;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::rbac;
use crate::http::handlers::branding;
use crate::models::{
    AcademicYear, AdmissionWave, PortalBanner, PortalBannerView, PortalContent, PortalFaqItem, PortalFaqItemList,
    PortalFeaturedProgram, PortalFeaturedProgramList, PortalFlowStep, PortalFlowStepList, PortalHighlight,
    PortalHighlightList, PortalSlide, PortalSlideView, PortalSocialLink, PortalSocialLinkList, PortalSpotlightPeriod,
    PortalSpotlightPeriodList, PortalStringList, PortalTimelineItem, PortalTimelineItemList, SchoolSetting, User,
    sanitize_gmaps_embed_url, sanitize_gmaps_link_url, sanitize_portal_cta_url, sanitize_seo_origin,
    sanitize_social_url, sanitize_twitter_handle, sanitize_verification_token,
};
use crate::support::digits;

#[laravel::input]
pub struct FlowStepInput {
    pub title: String,
    pub description: String,
}

#[laravel::input]
pub struct HighlightInput {
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub icon: Option<String>,
}

#[laravel::input]
pub struct FaqInput {
    pub question: String,
    pub answer: String,
}

#[laravel::input]
pub struct SocialLinkInput {
    pub platform: String,
    #[serde(default)]
    pub label: Option<String>,
    pub url: String,
}

#[laravel::input]
pub struct TimelineItemInput {
    pub date_label: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
}

#[laravel::input]
pub struct SpotlightPeriodInput {
    pub title: String,
    pub date_range: String,
    #[serde(default)]
    pub badge_text: Option<String>,
    #[serde(default)]
    pub badge_tone: Option<String>,
    #[serde(default)]
    pub marker_color: Option<String>,
}

#[laravel::input]
pub struct FeaturedProgramInput {
    pub title: String,
    #[serde(default)]
    pub description: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdatePortalContentInput {
    #[validate(max_length(120))]
    pub hero_badge: Option<String>,
    #[validate(max_length(200))]
    pub hero_title: Option<String>,
    #[validate(max_length(1500))]
    pub hero_subtitle: Option<String>,
    #[validate(max_length(80))]
    pub hero_cta_primary_label: Option<String>,
    #[validate(max_length(80))]
    pub hero_cta_secondary_label: Option<String>,
    #[serde(default)]
    pub announcement_banner_enabled: bool,
    #[validate(max_length(500))]
    pub announcement_banner_text: Option<String>,
    #[validate(max_length(20))]
    pub announcement_banner_type: Option<String>,
    #[serde(default)]
    pub show_stats_strip: bool,
    #[serde(default)]
    pub show_waves_section: bool,
    #[serde(default)]
    pub show_quotas_section: bool,
    #[serde(default)]
    pub show_tracks_section: bool,
    #[serde(default)]
    pub show_flow_section: bool,
    #[serde(default)]
    pub show_faq_section: bool,
    pub slider_autoplay: Option<bool>,
    pub slider_interval_ms: Option<i32>,
    pub show_banners_section: Option<bool>,
    #[validate(max_length(160))]
    pub banners_section_title: Option<String>,
    pub show_highlights_section: Option<bool>,
    pub show_quick_check_widget: Option<bool>,
    #[validate(max_length(48))]
    pub portal_font_family: Option<String>,
    #[validate(max_length(16))]
    pub portal_font_scale: Option<String>,
    #[validate(max_length(48))]
    pub body_font_family: Option<String>,
    #[validate(max_length(48))]
    pub heading_font_family: Option<String>,
    pub body_font_size_px: Option<i32>,
    pub heading_scale_percent: Option<i32>,
    pub heading_weight: Option<i32>,
    #[validate(max_length(16))]
    pub line_height: Option<String>,
    #[validate(max_length(16))]
    pub heading_letter_spacing: Option<String>,
    pub apply_to_auth_pages: Option<bool>,
    #[validate(max_length(16))]
    pub stats_card_style: Option<String>,
    pub show_quota_capacity: Option<bool>,
    pub topbar_enabled: Option<bool>,
    #[validate(max_length(32))]
    pub topbar_whatsapp: Option<String>,
    #[validate(max_length(150))]
    pub topbar_email: Option<String>,
    pub social_links: Option<Vec<SocialLinkInput>>,
    pub navbar_autohide: Option<bool>,
    pub show_timeline_section: Option<bool>,
    #[validate(max_length(160))]
    pub timeline_section_title: Option<String>,
    pub timeline_items: Option<Vec<TimelineItemInput>>,
    pub helpdesk_enabled: Option<bool>,
    #[validate(max_length(120))]
    pub helpdesk_title: Option<String>,
    #[validate(max_length(200))]
    pub helpdesk_subtitle: Option<String>,
    #[validate(max_length(32))]
    pub helpdesk_whatsapp: Option<String>,
    #[validate(max_length(300))]
    pub helpdesk_prefill_message: Option<String>,
    pub show_spotlight_info_section: Option<bool>,
    #[validate(max_length(120))]
    pub spotlight_flow_title: Option<String>,
    pub spotlight_flow_steps: Option<Vec<String>>,
    #[validate(max_length(120))]
    pub spotlight_notes_title: Option<String>,
    pub spotlight_notes_items: Option<Vec<String>>,
    #[validate(max_length(120))]
    pub spotlight_periods_title: Option<String>,
    pub spotlight_periods: Option<Vec<SpotlightPeriodInput>>,
    pub show_featured_programs_section: Option<bool>,
    #[validate(max_length(120))]
    pub featured_programs_title: Option<String>,
    #[validate(max_length(240))]
    pub featured_programs_subtitle: Option<String>,
    pub featured_programs: Option<Vec<FeaturedProgramInput>>,
    pub announcement_feature_enabled: Option<bool>,
    #[validate(max_length(160))]
    pub hero_alt_card_title: Option<String>,
    #[validate(max_length(300))]
    pub hero_alt_card_subtitle: Option<String>,
    pub hero_alt_card_points: Option<Vec<String>>,
    #[serde(default)]
    pub flow_steps: Vec<FlowStepInput>,
    #[serde(default)]
    pub highlights: Vec<HighlightInput>,
    #[serde(default)]
    pub faq_items: Vec<FaqInput>,
    #[validate(max_length(200))]
    pub contact_hours: Option<String>,
    #[validate(max_length(32))]
    pub contact_whatsapp: Option<String>,
    #[validate(max_length(500))]
    pub footer_note: Option<String>,
    // v1.19: SEO & Open Graph
    #[validate(max_length(120))]
    pub seo_meta_title: Option<String>,
    #[validate(max_length(220))]
    pub seo_meta_description: Option<String>,
    #[validate(max_length(255))]
    pub seo_meta_keywords: Option<String>,
    #[validate(max_length(120))]
    pub seo_og_title: Option<String>,
    #[validate(max_length(220))]
    pub seo_og_description: Option<String>,
    #[validate(max_length(140))]
    pub seo_og_image_alt: Option<String>,
    #[validate(max_length(24))]
    pub seo_twitter_card: Option<String>,
    #[validate(max_length(32))]
    pub seo_twitter_site: Option<String>,
    #[validate(max_length(200))]
    pub seo_site_url_override: Option<String>,
    pub seo_allow_indexing: Option<bool>,
    pub seo_enable_faq_schema: Option<bool>,
    #[validate(max_length(128))]
    pub seo_google_site_verification: Option<String>,
    #[validate(max_length(128))]
    pub seo_bing_site_verification: Option<String>,
    // v1.21: Google Maps Lokasi Sekolah (Click-to-Load)
    pub map_config_present: Option<bool>,
    pub map_enabled: Option<bool>,
    #[validate(max_length(120))]
    pub map_title: Option<String>,
    #[validate(max_length(300))]
    pub map_subtitle: Option<String>,
    #[validate(max_length(400))]
    pub map_address_override: Option<String>,
    #[validate(max_length(300))]
    pub map_landmark_note: Option<String>,
    #[validate(max_length(2500))]
    pub map_embed_url: Option<String>,
    #[validate(max_length(1000))]
    pub map_directions_url: Option<String>,
    #[validate(max_length(32))]
    pub map_latitude: Option<String>,
    #[validate(max_length(32))]
    pub map_longitude: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadPortalBannerInput {
    #[validate(required, max_kilobytes(4096))]
    pub banner: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadPortalMediaInput {
    #[validate(required, max_kilobytes(4096))]
    pub image: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SaveSlideInput {
    #[validate(max_length(120))]
    pub badge: Option<String>,
    #[validate(required, max_length(200))]
    pub title: String,
    #[validate(max_length(1200))]
    pub subtitle: Option<String>,
    #[validate(max_length(80))]
    pub cta_primary_label: Option<String>,
    #[validate(max_length(255))]
    pub cta_primary_url: Option<String>,
    #[validate(max_length(80))]
    pub cta_secondary_label: Option<String>,
    #[validate(max_length(255))]
    pub cta_secondary_url: Option<String>,
    #[validate(max_length(24))]
    pub theme_preset: Option<String>,
    #[serde(default = "default_true")]
    pub is_active: bool,
    pub sort_order: Option<i32>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SaveBannerInput {
    #[validate(max_length(80))]
    pub badge: Option<String>,
    #[validate(required, max_length(180))]
    pub title: String,
    #[validate(max_length(800))]
    pub description: Option<String>,
    #[validate(max_length(80))]
    pub cta_label: Option<String>,
    #[validate(max_length(255))]
    pub cta_url: Option<String>,
    #[validate(max_length(24))]
    pub accent_theme: Option<String>,
    #[serde(default = "default_true")]
    pub is_active: bool,
    pub sort_order: Option<i32>,
}

fn default_true() -> bool {
    true
}

fn normalize_slide_theme(raw: Option<&str>) -> String {
    match raw.unwrap_or("teal") {
        "navy" => "navy",
        "emerald" => "emerald",
        "warm" => "warm",
        "royal" => "royal",
        "crimson" => "crimson",
        "ocean" => "ocean",
        "gold" => "gold",
        _ => "teal",
    }
    .to_owned()
}

fn normalize_banner_accent(raw: Option<&str>) -> String {
    match raw.unwrap_or("teal") {
        "emerald" => "emerald",
        "orange" => "orange",
        "coral" => "coral",
        "navy" => "navy",
        "royal" => "royal",
        "ocean" => "ocean",
        "gold" => "gold",
        _ => "teal",
    }
    .to_owned()
}

fn normalize_highlight_icon(raw: Option<&str>) -> Option<String> {
    let icon = match raw.unwrap_or("sparkles") {
        "shield" => "shield",
        "award" => "award",
        "graduation" => "graduation",
        "book" => "book",
        "users" => "users",
        "clock" => "clock",
        "check" => "check",
        _ => "sparkles",
    };
    Some(icon.to_owned())
}

fn normalize_font_family(raw: Option<&str>) -> String {
    match raw.unwrap_or("open-sans") {
        "plus-jakarta-sans" => "plus-jakarta-sans",
        "poppins" => "poppins",
        "inter" => "inter",
        "montserrat" => "montserrat",
        "nunito" => "nunito",
        "roboto" => "roboto",
        "merriweather" => "merriweather",
        "editorial-serif" => "editorial-serif",
        "custom-body" => "custom-body",
        _ => "open-sans",
    }
    .to_owned()
}

fn normalize_heading_font_family(raw: Option<&str>) -> String {
    match raw.unwrap_or("same") {
        "open-sans" => "open-sans",
        "plus-jakarta-sans" => "plus-jakarta-sans",
        "poppins" => "poppins",
        "inter" => "inter",
        "montserrat" => "montserrat",
        "nunito" => "nunito",
        "roboto" => "roboto",
        "merriweather" => "merriweather",
        "editorial-serif" => "editorial-serif",
        "custom-heading" => "custom-heading",
        _ => "same",
    }
    .to_owned()
}

fn normalize_line_height(raw: Option<&str>) -> String {
    match raw.unwrap_or("normal") {
        "compact" => "compact",
        "relaxed" => "relaxed",
        _ => "normal",
    }
    .to_owned()
}

fn normalize_letter_spacing(raw: Option<&str>) -> String {
    match raw.unwrap_or("tight") {
        "normal" => "normal",
        "wide" => "wide",
        _ => "tight",
    }
    .to_owned()
}

fn normalize_font_scale(raw: Option<&str>) -> String {
    match raw.unwrap_or("normal") {
        "compact" => "compact",
        "comfortable" => "comfortable",
        "large" => "large",
        _ => "normal",
    }
    .to_owned()
}

fn normalize_stats_style(raw: Option<&str>) -> String {
    match raw.unwrap_or("colorful") {
        "solid" => "solid",
        _ => "colorful",
    }
    .to_owned()
}

fn normalize_social_platform(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "instagram" => "instagram",
        "facebook" => "facebook",
        "youtube" => "youtube",
        "tiktok" => "tiktok",
        "x" | "twitter" => "x",
        _ => "website",
    }
    .to_owned()
}

fn normalize_timeline_status(raw: Option<&str>) -> String {
    match raw.unwrap_or("upcoming") {
        "completed" => "completed",
        "active" => "active",
        _ => "upcoming",
    }
    .to_owned()
}

fn normalize_timeline_icon(raw: Option<&str>) -> Option<String> {
    let icon = match raw.unwrap_or("calendar") {
        "user-plus" => "user-plus",
        "file-check" => "file-check",
        "clipboard-check" => "clipboard-check",
        "award" => "award",
        "check-circle" => "check-circle",
        _ => "calendar",
    };
    Some(icon.to_owned())
}

fn normalize_spotlight_badge_tone(raw: Option<&str>) -> Option<String> {
    let tone = match raw.unwrap_or("pink") {
        "orange" => "orange",
        "emerald" => "emerald",
        "teal" => "teal",
        "amber" => "amber",
        "slate" => "slate",
        _ => "pink",
    };
    Some(tone.to_owned())
}

fn normalize_spotlight_marker_color(raw: Option<&str>) -> Option<String> {
    let color = match raw.unwrap_or("emerald") {
        "amber" => "amber",
        "teal" => "teal",
        "orange" => "orange",
        "slate" => "slate",
        _ => "emerald",
    };
    Some(color.to_owned())
}

fn trim_non_empty(value: Option<String>) -> Option<String> {
    value.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty())
}

fn validate_cta_url_or_none(raw: Option<String>) -> Result<Option<String>, &'static str> {
    let Some(trimmed) = trim_non_empty(raw) else {
        return Ok(None);
    };
    sanitize_portal_cta_url(Some(&trimmed))
        .map(Some)
        .ok_or("Tautan tujuan hanya boleh mengarah ke halaman portal publik, bagian halaman (#...), atau WhatsApp (https://wa.me/...) — tidak boleh mengarah ke area admin.")
}

async fn is_media_path_shared(path: &str, ignore_slide_id: Option<u64>) -> laravel::Result<bool> {
    let content = PortalContent::current().await?;
    if content.hero_banner_path.as_deref() == Some(path) {
        return Ok(true);
    }
    let slides = PortalSlide::query()
        .filter(PortalSlide::image_path.eq(path))
        .get()
        .await?;
    Ok(slides.iter().any(|s| Some(s.id) != ignore_slide_id))
}

pub async fn edit() -> laravel::Result<Page> {
    let school = SchoolSetting::current().await?;
    let content = PortalContent::current().await?;
    let banner_url = content.banner_url();
    let timeline_items = content.effective_timeline_items();
    let spotlight_info = content.spotlight_view();
    let featured_programs = content.featured_programs_view();
    let slides: Vec<PortalSlideView> = PortalSlide::ensure_defaults()
        .await?
        .iter()
        .map(PortalSlideView::from)
        .collect();
    let banners: Vec<PortalBannerView> = PortalBanner::ensure_defaults()
        .await?
        .iter()
        .map(PortalBannerView::from)
        .collect();

    let active_year = AcademicYear::query()
        .filter(AcademicYear::is_active.eq(true))
        .first()
        .await?;
    let waves = if let Some(ref year) = active_year {
        AdmissionWave::query()
            .filter(AdmissionWave::academic_year_id.eq(year.id))
            .order_by(AdmissionWave::registration_start_date.asc())
            .get()
            .await?
    } else {
        Vec::new()
    };

    let hero_alt_card = content.hero_alt_card_view();
    let portal_typography = content.typography_view();
    let portal_seo = content.seo_view();
    let portal_map = content.map_view(&school);

    Ok(inertia::render(
        "Admin/PortalManager/Index",
        props! {
            portalContent => content,
            portalTypography => portal_typography,
            portalSeo => portal_seo,
            portalMap => portal_map,
            timelineItems => timeline_items,
            spotlightInfo => spotlight_info,
            featuredPrograms => featured_programs,
            heroAltCard => hero_alt_card,
            bannerUrl => banner_url,
            slides => slides,
            banners => banners,
            waves => waves,
        },
    ))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UpdatePortalContentInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let mut content = PortalContent::current().await?;

    let banner_type = match form.announcement_banner_type.as_deref().unwrap_or("info") {
        "success" => "success",
        "warning" => "warning",
        _ => "info",
    }
    .to_owned();

    let flow_steps: Vec<PortalFlowStep> = form
        .flow_steps
        .into_iter()
        .filter(|s| !s.title.trim().is_empty())
        .take(8)
        .map(|s| PortalFlowStep {
            title: s.title.trim().to_owned(),
            description: s.description.trim().to_owned(),
        })
        .collect();

    let highlights: Vec<PortalHighlight> = form
        .highlights
        .into_iter()
        .filter(|h| !h.title.trim().is_empty())
        .take(6)
        .map(|h| PortalHighlight {
            title: h.title.trim().to_owned(),
            description: h.description.trim().to_owned(),
            icon: normalize_highlight_icon(h.icon.as_deref()),
        })
        .collect();

    let faq_items: Vec<PortalFaqItem> = form
        .faq_items
        .into_iter()
        .filter(|f| !f.question.trim().is_empty() && !f.answer.trim().is_empty())
        .take(15)
        .map(|f| PortalFaqItem {
            question: f.question.trim().to_owned(),
            answer: f.answer.trim().to_owned(),
        })
        .collect();

    let hero_badge = trim_non_empty(form.hero_badge).unwrap_or_else(|| content.hero_badge.clone());
    let hero_title = trim_non_empty(form.hero_title).unwrap_or_else(|| content.hero_title.clone());
    let hero_subtitle = form
        .hero_subtitle
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty())
        .or_else(|| content.hero_subtitle.clone());
    let hero_cta_primary_label =
        trim_non_empty(form.hero_cta_primary_label).unwrap_or_else(|| content.hero_cta_primary_label.clone());
    let hero_cta_secondary_label =
        trim_non_empty(form.hero_cta_secondary_label).unwrap_or_else(|| content.hero_cta_secondary_label.clone());

    let slider_autoplay = form.slider_autoplay.unwrap_or(content.slider_autoplay);
    let slider_interval_ms = form
        .slider_interval_ms
        .unwrap_or(content.slider_interval_ms)
        .clamp(3000, 15000);
    let show_banners_section = form.show_banners_section.unwrap_or(content.show_banners_section);
    let banners_section_title =
        trim_non_empty(form.banners_section_title).unwrap_or_else(|| content.banners_section_title.clone());
    let show_highlights_section = form.show_highlights_section.unwrap_or(content.show_highlights_section);
    let show_quick_check_widget = form.show_quick_check_widget.unwrap_or(content.show_quick_check_widget);

    let mut next_typo = content.effective_typography();
    let portal_font_family = if let Some(ref body_raw) = form.body_font_family {
        let f = normalize_font_family(Some(body_raw));
        if f == "custom-body" && next_typo.custom_body_font_path.is_none() {
            "open-sans".to_owned()
        } else {
            f
        }
    } else {
        form.portal_font_family
            .as_deref()
            .map(|s| normalize_font_family(Some(s)))
            .unwrap_or_else(|| content.portal_font_family.clone())
    };
    let portal_font_scale = form
        .portal_font_scale
        .as_deref()
        .map(|s| normalize_font_scale(Some(s)))
        .unwrap_or_else(|| content.portal_font_scale.clone());

    next_typo.body_font_family = portal_font_family.clone();
    if let Some(ref heading_raw) = form.heading_font_family {
        let hf = normalize_heading_font_family(Some(heading_raw));
        next_typo.heading_font_family = if hf == "custom-heading" && next_typo.custom_heading_font_path.is_none() {
            "same".to_owned()
        } else {
            hf
        };
    }
    if let Some(px) = form.body_font_size_px {
        next_typo.body_font_size_px = px.clamp(13, 18);
    } else if form.portal_font_scale.is_some() {
        next_typo.body_font_size_px = match portal_font_scale.as_str() {
            "compact" => 13,
            "comfortable" => 15,
            "large" => 16,
            _ => 14,
        };
    }
    if let Some(sc) = form.heading_scale_percent {
        next_typo.heading_scale_percent = sc.clamp(85, 125);
    } else if form.portal_font_scale.is_some() {
        next_typo.heading_scale_percent = match portal_font_scale.as_str() {
            "compact" => 93,
            "comfortable" => 106,
            "large" => 112,
            _ => 100,
        };
    }
    if let Some(w) = form.heading_weight {
        next_typo.heading_weight = match w {
            600 | 700 | 800 => w,
            _ => 800,
        };
    }
    if let Some(ref lh) = form.line_height {
        next_typo.line_height = normalize_line_height(Some(lh));
    }
    if let Some(ref ls) = form.heading_letter_spacing {
        next_typo.heading_letter_spacing = normalize_letter_spacing(Some(ls));
    }
    if let Some(apply_auth) = form.apply_to_auth_pages {
        next_typo.apply_to_auth_pages = apply_auth;
    }

    let portal_font_family_col = if portal_font_family == "custom-body" {
        "custom-body".to_owned()
    } else {
        portal_font_family
    };
    let stats_card_style = form
        .stats_card_style
        .as_deref()
        .map(|s| normalize_stats_style(Some(s)))
        .unwrap_or_else(|| content.stats_card_style.clone());
    let show_quota_capacity = form.show_quota_capacity.unwrap_or(content.show_quota_capacity);
    let topbar_enabled = form.topbar_enabled.unwrap_or(content.topbar_enabled);
    let topbar_whatsapp = match form.topbar_whatsapp {
        Some(v) => match digits::normalize_optional_wa_phone(Some(&v), "Nomor WhatsApp Topbar") {
            Ok(clean) => clean,
            Err(msg) => invalid!(topbar_whatsapp => msg),
        },
        None => content.topbar_whatsapp.clone(),
    };
    let topbar_email = match form.topbar_email {
        Some(v) => trim_non_empty(Some(v)),
        None => content.topbar_email.clone(),
    };
    let navbar_autohide = form.navbar_autohide.unwrap_or(content.navbar_autohide);
    let show_timeline_section = form.show_timeline_section.unwrap_or(content.show_timeline_section);
    let timeline_section_title =
        trim_non_empty(form.timeline_section_title).unwrap_or_else(|| content.timeline_section_title.clone());
    let helpdesk_enabled = form.helpdesk_enabled.unwrap_or(content.helpdesk_enabled);
    let helpdesk_title = trim_non_empty(form.helpdesk_title).unwrap_or_else(|| content.helpdesk_title.clone());
    let helpdesk_subtitle = match form.helpdesk_subtitle {
        Some(v) => trim_non_empty(Some(v)),
        None => content.helpdesk_subtitle.clone(),
    };
    let helpdesk_whatsapp = match form.helpdesk_whatsapp {
        Some(v) => match digits::normalize_optional_wa_phone(Some(&v), "Nomor WhatsApp Helpdesk") {
            Ok(clean) => clean,
            Err(msg) => invalid!(helpdesk_whatsapp => msg),
        },
        None => content.helpdesk_whatsapp.clone(),
    };
    let contact_whatsapp = match form.contact_whatsapp {
        Some(v) => match digits::normalize_optional_wa_phone(Some(&v), "Nomor WhatsApp Kontak") {
            Ok(clean) => clean,
            Err(msg) => invalid!(contact_whatsapp => msg),
        },
        None => content.contact_whatsapp.clone(),
    };
    let announcement_feature_enabled = form
        .announcement_feature_enabled
        .unwrap_or(content.announcement_feature_enabled);
    let hero_alt_card_title =
        trim_non_empty(form.hero_alt_card_title).unwrap_or_else(|| content.hero_alt_card_title.clone());
    let hero_alt_card_subtitle = match form.hero_alt_card_subtitle {
        Some(v) => trim_non_empty(Some(v)),
        None => content.hero_alt_card_subtitle.clone(),
    };
    let hero_alt_card_points_json = if let Some(points) = form.hero_alt_card_points {
        let cleaned: Vec<String> = points
            .into_iter()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .take(6)
            .collect();
        Some(PortalStringList(cleaned))
    } else {
        content.hero_alt_card_points_json.clone()
    };
    let helpdesk_prefill_message = match form.helpdesk_prefill_message {
        Some(v) => trim_non_empty(Some(v)),
        None => content.helpdesk_prefill_message.clone(),
    };

    let show_spotlight_info_section = form
        .show_spotlight_info_section
        .unwrap_or(content.show_spotlight_info_section);
    let spotlight_flow_title =
        trim_non_empty(form.spotlight_flow_title).unwrap_or_else(|| content.spotlight_flow_title.clone());
    let spotlight_flow_steps_json = if let Some(steps) = form.spotlight_flow_steps {
        let cleaned: Vec<String> = steps
            .into_iter()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .take(8)
            .collect();
        Some(PortalStringList(cleaned))
    } else {
        content.spotlight_flow_steps_json.clone()
    };
    let spotlight_notes_title =
        trim_non_empty(form.spotlight_notes_title).unwrap_or_else(|| content.spotlight_notes_title.clone());
    let spotlight_notes_items_json = if let Some(notes) = form.spotlight_notes_items {
        let cleaned: Vec<String> = notes
            .into_iter()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .take(10)
            .collect();
        Some(PortalStringList(cleaned))
    } else {
        content.spotlight_notes_items_json.clone()
    };
    let spotlight_periods_title =
        trim_non_empty(form.spotlight_periods_title).unwrap_or_else(|| content.spotlight_periods_title.clone());
    let spotlight_periods_json = if let Some(periods) = form.spotlight_periods {
        let cleaned: Vec<PortalSpotlightPeriod> = periods
            .into_iter()
            .filter(|p| !p.title.trim().is_empty())
            .take(8)
            .map(|p| PortalSpotlightPeriod {
                title: p.title.trim().to_owned(),
                date_range: p.date_range.trim().to_owned(),
                badge_text: trim_non_empty(p.badge_text),
                badge_tone: normalize_spotlight_badge_tone(p.badge_tone.as_deref()),
                marker_color: normalize_spotlight_marker_color(p.marker_color.as_deref()),
            })
            .collect();
        Some(PortalSpotlightPeriodList(cleaned))
    } else {
        content.spotlight_periods_json.clone()
    };

    let show_featured_programs_section = form
        .show_featured_programs_section
        .unwrap_or(content.show_featured_programs_section);
    let featured_programs_title =
        trim_non_empty(form.featured_programs_title).unwrap_or_else(|| content.featured_programs_title.clone());
    let featured_programs_subtitle = match form.featured_programs_subtitle {
        Some(v) => trim_non_empty(Some(v)),
        None => content.featured_programs_subtitle.clone(),
    };
    let featured_programs_json = if let Some(programs) = form.featured_programs {
        let cleaned: Vec<PortalFeaturedProgram> = programs
            .into_iter()
            .filter(|p| !p.title.trim().is_empty())
            .take(12)
            .map(|p| PortalFeaturedProgram {
                title: p.title.trim().to_owned(),
                description: trim_non_empty(p.description),
            })
            .collect();
        Some(PortalFeaturedProgramList(cleaned))
    } else {
        content.featured_programs_json.clone()
    };

    let social_links_json = if let Some(items) = form.social_links {
        let mut clean_links: Vec<PortalSocialLink> = Vec::new();
        for item in items.into_iter().take(8) {
            if item.url.trim().is_empty() {
                continue;
            }
            let Some(safe_url) = sanitize_social_url(&item.url) else {
                invalid!(social_links => "Tautan media sosial harus berupa URL https:// atau http:// yang valid dan aman.");
            };
            clean_links.push(PortalSocialLink {
                platform: normalize_social_platform(&item.platform),
                label: trim_non_empty(item.label),
                url: safe_url,
            });
        }
        Some(PortalSocialLinkList(clean_links))
    } else {
        content.social_links_json.clone()
    };

    let timeline_items_json = if let Some(items) = form.timeline_items {
        let cleaned: Vec<PortalTimelineItem> = items
            .into_iter()
            .filter(|item| !item.title.trim().is_empty())
            .take(10)
            .map(|item| PortalTimelineItem {
                date_label: item.date_label.trim().to_owned(),
                title: item.title.trim().to_owned(),
                description: item.description.trim().to_owned(),
                status: normalize_timeline_status(item.status.as_deref()),
                icon: normalize_timeline_icon(item.icon.as_deref()),
            })
            .collect();
        Some(PortalTimelineItemList(cleaned))
    } else {
        content.timeline_items_json.clone()
    };

    let mut next_seo = content.effective_seo_config();
    if let Some(v) = form.seo_meta_title {
        next_seo.meta_title = trim_non_empty(Some(v));
    }
    if let Some(v) = form.seo_meta_description {
        next_seo.meta_description = trim_non_empty(Some(v));
    }
    if let Some(v) = form.seo_meta_keywords {
        next_seo.meta_keywords = trim_non_empty(Some(v));
    }
    if let Some(v) = form.seo_og_title {
        next_seo.og_title = trim_non_empty(Some(v));
    }
    if let Some(v) = form.seo_og_description {
        next_seo.og_description = trim_non_empty(Some(v));
    }
    if let Some(v) = form.seo_og_image_alt {
        next_seo.og_image_alt = trim_non_empty(Some(v));
    }
    if let Some(ref card) = form.seo_twitter_card {
        next_seo.twitter_card = if card == "summary" {
            "summary".to_owned()
        } else {
            "summary_large_image".to_owned()
        };
    }
    if let Some(v) = form.seo_twitter_site {
        let trimmed = v.trim();
        if trimmed.is_empty() {
            next_seo.twitter_site = None;
        } else if let Some(clean) = sanitize_twitter_handle(Some(trimmed)) {
            next_seo.twitter_site = Some(clean);
        } else {
            invalid!(seo_twitter_site => "Username X/Twitter hanya boleh berisi huruf, angka, dan garis bawah (contoh: @namasekolah).");
        }
    }
    if let Some(v) = form.seo_site_url_override {
        let trimmed = v.trim();
        if trimmed.is_empty() {
            next_seo.site_url_override = None;
        } else if let Some(clean) = sanitize_seo_origin(Some(trimmed)) {
            next_seo.site_url_override = Some(clean);
        } else {
            invalid!(seo_site_url_override => "URL domain kanonis harus diawali https:// atau http:// tanpa path/query (contoh: https://spmb.sekolah.sch.id).");
        }
    }
    if let Some(v) = form.seo_allow_indexing {
        next_seo.allow_indexing = v;
    }
    if let Some(v) = form.seo_enable_faq_schema {
        next_seo.enable_faq_schema = v;
    }
    if let Some(v) = form.seo_google_site_verification {
        let trimmed = v.trim();
        if trimmed.is_empty() {
            next_seo.google_site_verification = None;
        } else if let Some(clean) = sanitize_verification_token(Some(trimmed)) {
            next_seo.google_site_verification = Some(clean);
        } else {
            invalid!(seo_google_site_verification => "Kode verifikasi Google hanya boleh berisi huruf, angka, tanda hubung, titik, atau garis bawah.");
        }
    }
    if let Some(v) = form.seo_bing_site_verification {
        let trimmed = v.trim();
        if trimmed.is_empty() {
            next_seo.bing_site_verification = None;
        } else if let Some(clean) = sanitize_verification_token(Some(trimmed)) {
            next_seo.bing_site_verification = Some(clean);
        } else {
            invalid!(seo_bing_site_verification => "Kode verifikasi Bing hanya boleh berisi huruf, angka, tanda hubung, titik, atau garis bawah.");
        }
    }

    let mut next_map = content.effective_map_config();
    let map_full_update = form.map_config_present == Some(true);
    if let Some(v) = form.map_enabled {
        next_map.enabled = v;
    }
    if map_full_update || form.map_title.is_some() {
        next_map.title = trim_non_empty(form.map_title);
    }
    if map_full_update || form.map_subtitle.is_some() {
        next_map.subtitle = trim_non_empty(form.map_subtitle);
    }
    if map_full_update || form.map_address_override.is_some() {
        next_map.address_override = trim_non_empty(form.map_address_override);
    }
    if map_full_update || form.map_landmark_note.is_some() {
        next_map.landmark_note = trim_non_empty(form.map_landmark_note);
    }
    if map_full_update || form.map_embed_url.is_some() {
        let trimmed = form.map_embed_url.as_deref().map(str::trim).unwrap_or("");
        if trimmed.is_empty() {
            next_map.embed_url = None;
        } else if let Some(clean) = sanitize_gmaps_embed_url(Some(trimmed)) {
            next_map.embed_url = Some(clean);
        } else {
            invalid!(map_embed_url => "Tempel kode <iframe> atau URL sematan (embed) resmi HTTPS dari Google Maps (Bagikan → Sematkan peta), atau isi kolom Koordinat Latitude & Longitude.");
        }
    }
    if map_full_update || form.map_directions_url.is_some() {
        let trimmed = form.map_directions_url.as_deref().map(str::trim).unwrap_or("");
        if trimmed.is_empty() {
            next_map.directions_url = None;
        } else if let Some(clean) = sanitize_gmaps_link_url(Some(trimmed)) {
            next_map.directions_url = Some(clean);
        } else {
            invalid!(map_directions_url => "Tautan petunjuk arah harus berupa URL HTTPS resmi Google Maps (contoh: https://maps.app.goo.gl/...).");
        }
    }
    if map_full_update || form.map_latitude.is_some() || form.map_longitude.is_some() {
        let raw_lat = form.map_latitude.as_deref().map(str::trim).unwrap_or("");
        let raw_lng = form.map_longitude.as_deref().map(str::trim).unwrap_or("");
        if raw_lat.is_empty() && raw_lng.is_empty() {
            next_map.latitude = None;
            next_map.longitude = None;
        } else {
            let parsed_lat = raw_lat.replace(',', ".").parse::<f64>();
            let parsed_lng = raw_lng.replace(',', ".").parse::<f64>();
            match parsed_lat {
                Ok(lat) if lat.is_finite() && (-90.0..=90.0).contains(&lat) => {
                    next_map.latitude = Some(lat);
                }
                _ => {
                    invalid!(map_latitude => "Latitude harus berupa angka desimal antara -90 hingga 90 (contoh: -8.294123).");
                }
            }
            match parsed_lng {
                Ok(lng) if lng.is_finite() && (-180.0..=180.0).contains(&lng) => {
                    next_map.longitude = Some(lng);
                }
                _ => {
                    invalid!(map_longitude => "Longitude harus berupa angka desimal antara -180 hingga 180 (contoh: 113.532456).");
                }
            }
        }
    }
    let map_enabled_audit = next_map.enabled;

    update!(content {
        hero_badge: hero_badge,
        hero_title: hero_title,
        hero_subtitle: hero_subtitle,
        hero_cta_primary_label: hero_cta_primary_label,
        hero_cta_secondary_label: hero_cta_secondary_label,
        announcement_banner_enabled: form.announcement_banner_enabled,
        announcement_banner_text: trim_non_empty(form.announcement_banner_text),
        announcement_banner_type: banner_type,
        show_stats_strip: form.show_stats_strip,
        show_waves_section: form.show_waves_section,
        show_quotas_section: form.show_quotas_section,
        show_tracks_section: form.show_tracks_section,
        show_flow_section: form.show_flow_section,
        show_faq_section: form.show_faq_section,
        slider_autoplay: slider_autoplay,
        slider_interval_ms: slider_interval_ms,
        show_banners_section: show_banners_section,
        banners_section_title: banners_section_title,
        show_highlights_section: show_highlights_section,
        show_quick_check_widget: show_quick_check_widget,
        portal_font_family: portal_font_family_col,
        portal_font_scale: portal_font_scale,
        portal_typography_json: Some(next_typo),
        seo_config_json: Some(next_seo),
        map_config_json: Some(next_map),
        stats_card_style: stats_card_style,
        show_quota_capacity: show_quota_capacity,
        topbar_enabled: topbar_enabled,
        topbar_whatsapp: topbar_whatsapp,
        topbar_email: topbar_email,
        social_links_json: social_links_json,
        navbar_autohide: navbar_autohide,
        show_timeline_section: show_timeline_section,
        timeline_section_title: timeline_section_title,
        timeline_items_json: timeline_items_json,
        helpdesk_enabled: helpdesk_enabled,
        helpdesk_title: helpdesk_title,
        helpdesk_subtitle: helpdesk_subtitle,
        helpdesk_whatsapp: helpdesk_whatsapp,
        helpdesk_prefill_message: helpdesk_prefill_message,
        show_spotlight_info_section: show_spotlight_info_section,
        spotlight_flow_title: spotlight_flow_title,
        spotlight_flow_steps_json: spotlight_flow_steps_json,
        spotlight_notes_title: spotlight_notes_title,
        spotlight_notes_items_json: spotlight_notes_items_json,
        spotlight_periods_title: spotlight_periods_title,
        spotlight_periods_json: spotlight_periods_json,
        show_featured_programs_section: show_featured_programs_section,
        featured_programs_title: featured_programs_title,
        featured_programs_subtitle: featured_programs_subtitle,
        featured_programs_json: featured_programs_json,
        announcement_feature_enabled: announcement_feature_enabled,
        hero_alt_card_title: hero_alt_card_title,
        hero_alt_card_subtitle: hero_alt_card_subtitle,
        hero_alt_card_points_json: hero_alt_card_points_json,
        flow_steps_json: Some(PortalFlowStepList(flow_steps)),
        highlights_json: Some(PortalHighlightList(highlights)),
        faq_items_json: Some(PortalFaqItemList(faq_items)),
        contact_hours: trim_non_empty(form.contact_hours),
        contact_whatsapp: contact_whatsapp,
        footer_note: trim_non_empty(form.footer_note),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_content.update",
        "PortalContent",
        Some(content.id.to_string()),
        "Memperbarui konten, tipografi, navbar, linimasa, dan helpdesk portal publik SPMB",
        None,
        Some(json!({
            "portal_font_family": content.portal_font_family,
            "portal_font_scale": content.portal_font_scale,
            "stats_card_style": content.stats_card_style,
            "show_quota_capacity": content.show_quota_capacity,
            "topbar_enabled": content.topbar_enabled,
            "navbar_autohide": content.navbar_autohide,
            "show_timeline_section": content.show_timeline_section,
            "helpdesk_enabled": content.helpdesk_enabled,
            "map_enabled": map_enabled_audit,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Pengaturan halaman portal publik berhasil disimpan.")?;

    Ok(redirect!(edit))
}

pub async fn store_slide(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<SaveSlideInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let count = PortalSlide::query().count().await?;
    if count >= 12 {
        invalid!(title => "Maksimal 12 slide hero dapat disimpan agar halaman tetap ringan.");
    }

    let primary_url = match validate_cta_url_or_none(form.cta_primary_url) {
        Ok(url) => url,
        Err(msg) => invalid!(cta_primary_url => msg),
    };
    let secondary_url = match validate_cta_url_or_none(form.cta_secondary_url) {
        Ok(url) => url,
        Err(msg) => invalid!(cta_secondary_url => msg),
    };

    let next_order = PortalSlide::query()
        .order_by(PortalSlide::sort_order.desc())
        .first()
        .await?
        .map(|s| s.sort_order + 10)
        .unwrap_or(10);

    let created = create!(PortalSlide {
        badge: form.badge.map(|s| s.trim().to_owned()).unwrap_or_default(),
        title: form.title.trim().to_owned(),
        subtitle: trim_non_empty(form.subtitle),
        cta_primary_label: trim_non_empty(form.cta_primary_label),
        cta_primary_url: primary_url,
        cta_secondary_label: trim_non_empty(form.cta_secondary_label),
        cta_secondary_url: secondary_url,
        theme_preset: normalize_slide_theme(form.theme_preset.as_deref()),
        is_active: form.is_active,
        sort_order: form.sort_order.unwrap_or(next_order),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_slide.create",
        "PortalSlide",
        Some(created.id.to_string()),
        format!("Menambahkan slide hero portal '{}'", created.title),
        None,
        Some(json!({ "title": created.title, "theme_preset": created.theme_preset })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Slide hero '{}' berhasil ditambahkan.", created.title))?;

    Ok(redirect!(edit))
}

pub async fn update_slide(
    Authenticated(actor): Authenticated<User>,
    mut portal_slide: PortalSlide,
    input: ValidRequest<SaveSlideInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let primary_url = match validate_cta_url_or_none(form.cta_primary_url) {
        Ok(url) => url,
        Err(msg) => invalid!(cta_primary_url => msg),
    };
    let secondary_url = match validate_cta_url_or_none(form.cta_secondary_url) {
        Ok(url) => url,
        Err(msg) => invalid!(cta_secondary_url => msg),
    };

    let sort_order = form.sort_order.unwrap_or(portal_slide.sort_order);

    update!(portal_slide {
        badge: form.badge.map(|s| s.trim().to_owned()).unwrap_or_default(),
        title: form.title.trim().to_owned(),
        subtitle: trim_non_empty(form.subtitle),
        cta_primary_label: trim_non_empty(form.cta_primary_label),
        cta_primary_url: primary_url,
        cta_secondary_label: trim_non_empty(form.cta_secondary_label),
        cta_secondary_url: secondary_url,
        theme_preset: normalize_slide_theme(form.theme_preset.as_deref()),
        is_active: form.is_active,
        sort_order: sort_order,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_slide.update",
        "PortalSlide",
        Some(portal_slide.id.to_string()),
        format!("Memperbarui slide hero portal '{}'", portal_slide.title),
        None,
        Some(json!({
            "title": portal_slide.title,
            "is_active": portal_slide.is_active,
            "sort_order": portal_slide.sort_order,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Slide hero '{}' berhasil diperbarui.", portal_slide.title),
    )?;

    Ok(redirect!(edit))
}

pub async fn destroy_slide(
    Authenticated(actor): Authenticated<User>,
    portal_slide: PortalSlide,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = portal_slide.id;
    let title = portal_slide.title.clone();
    let old_path = portal_slide.image_path.clone();

    portal_slide.delete().await?;

    if let Some(old) = old_path
        && !is_media_path_shared(&old, Some(id)).await?
    {
        let _ = storage::disk("local")?.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_slide.delete",
        "PortalSlide",
        Some(id.to_string()),
        format!("Menghapus slide hero portal '{}'", title),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Slide hero '{}' berhasil dihapus.", title))?;

    Ok(redirect!(edit))
}

pub async fn upload_slide_image(
    Authenticated(actor): Authenticated<User>,
    mut portal_slide: PortalSlide,
    input: ValidRequest<UploadPortalMediaInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let raw_bytes = form.image.bytes().await?;
    let Some((_mime, ext)) = branding::detect_safe_raster_mime(&raw_bytes) else {
        invalid!(image => "Format gambar slide harus PNG, JPG/JPEG, atau WEBP yang valid.");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("branding/slides/slide-{}-{ts}.{ext}", portal_slide.id);
    disk.put(&stored_path, raw_bytes).await?;

    let old_path = portal_slide.image_path.clone();
    let slide_id = portal_slide.id;
    update!(portal_slide {
        image_path: Some(stored_path.clone()),
    })
    .await?;

    if let Some(old) = old_path
        && !is_media_path_shared(&old, Some(slide_id)).await?
    {
        let _ = disk.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_slide.image_upload",
        "PortalSlide",
        Some(slide_id.to_string()),
        format!("Mengunggah gambar slide hero '{}'", portal_slide.title),
        None,
        Some(json!({ "path": stored_path })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar slide hero berhasil diperbarui.")?;

    Ok(redirect!(edit))
}

pub async fn delete_slide_image(
    Authenticated(actor): Authenticated<User>,
    mut portal_slide: PortalSlide,
    request: Request,
) -> laravel::Result<Redirect> {
    let slide_id = portal_slide.id;
    let old_path = portal_slide.image_path.clone();

    update!(portal_slide { image_path: None }).await?;

    if let Some(old) = old_path
        && !is_media_path_shared(&old, Some(slide_id)).await?
    {
        let _ = storage::disk("local")?.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_slide.image_delete",
        "PortalSlide",
        Some(slide_id.to_string()),
        format!("Menghapus gambar slide hero '{}'", portal_slide.title),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar slide dikembalikan ke latar tema warna.")?;

    Ok(redirect!(edit))
}

pub async fn store_banner(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<SaveBannerInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let count = PortalBanner::query().count().await?;
    if count >= 10 {
        invalid!(title => "Maksimal 10 banner informasi dapat disimpan.");
    }

    let cta_url = match validate_cta_url_or_none(form.cta_url) {
        Ok(url) => url,
        Err(msg) => invalid!(cta_url => msg),
    };

    let next_order = PortalBanner::query()
        .order_by(PortalBanner::sort_order.desc())
        .first()
        .await?
        .map(|b| b.sort_order + 10)
        .unwrap_or(10);

    let created = create!(PortalBanner {
        badge: trim_non_empty(form.badge),
        title: form.title.trim().to_owned(),
        description: trim_non_empty(form.description),
        cta_label: trim_non_empty(form.cta_label),
        cta_url: cta_url,
        accent_theme: normalize_banner_accent(form.accent_theme.as_deref()),
        is_active: form.is_active,
        sort_order: form.sort_order.unwrap_or(next_order),
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_banner.create",
        "PortalBanner",
        Some(created.id.to_string()),
        format!("Menambahkan banner informasi portal '{}'", created.title),
        None,
        Some(json!({ "title": created.title, "accent_theme": created.accent_theme })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Banner '{}' berhasil ditambahkan.", created.title))?;

    Ok(redirect!(edit))
}

pub async fn update_banner(
    Authenticated(actor): Authenticated<User>,
    mut portal_banner: PortalBanner,
    input: ValidRequest<SaveBannerInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();

    let cta_url = match validate_cta_url_or_none(form.cta_url) {
        Ok(url) => url,
        Err(msg) => invalid!(cta_url => msg),
    };

    let sort_order = form.sort_order.unwrap_or(portal_banner.sort_order);

    update!(portal_banner {
        badge: trim_non_empty(form.badge),
        title: form.title.trim().to_owned(),
        description: trim_non_empty(form.description),
        cta_label: trim_non_empty(form.cta_label),
        cta_url: cta_url,
        accent_theme: normalize_banner_accent(form.accent_theme.as_deref()),
        is_active: form.is_active,
        sort_order: sort_order,
    })
    .await?;

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_banner.update",
        "PortalBanner",
        Some(portal_banner.id.to_string()),
        format!("Memperbarui banner informasi portal '{}'", portal_banner.title),
        None,
        Some(json!({
            "title": portal_banner.title,
            "is_active": portal_banner.is_active,
            "sort_order": portal_banner.sort_order,
        })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash(
        "toast",
        format!("Banner '{}' berhasil diperbarui.", portal_banner.title),
    )?;

    Ok(redirect!(edit))
}

pub async fn destroy_banner(
    Authenticated(actor): Authenticated<User>,
    portal_banner: PortalBanner,
    request: Request,
) -> laravel::Result<Redirect> {
    let id = portal_banner.id;
    let title = portal_banner.title.clone();
    let old_path = portal_banner.image_path.clone();

    portal_banner.delete().await?;

    if let Some(old) = old_path {
        let _ = storage::disk("local")?.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_banner.delete",
        "PortalBanner",
        Some(id.to_string()),
        format!("Menghapus banner informasi portal '{}'", title),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", format!("Banner '{}' berhasil dihapus.", title))?;

    Ok(redirect!(edit))
}

pub async fn upload_banner_image(
    Authenticated(actor): Authenticated<User>,
    mut portal_banner: PortalBanner,
    input: ValidRequest<UploadPortalMediaInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let raw_bytes = form.image.bytes().await?;
    let Some((_mime, ext)) = branding::detect_safe_raster_mime(&raw_bytes) else {
        invalid!(image => "Format gambar banner harus PNG, JPG/JPEG, atau WEBP yang valid.");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("branding/banners/banner-{}-{ts}.{ext}", portal_banner.id);
    disk.put(&stored_path, raw_bytes).await?;

    let old_path = portal_banner.image_path.clone();
    let banner_id = portal_banner.id;
    update!(portal_banner {
        image_path: Some(stored_path.clone()),
    })
    .await?;

    if let Some(old) = old_path {
        let _ = disk.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_banner.image_upload",
        "PortalBanner",
        Some(banner_id.to_string()),
        format!("Mengunggah gambar banner '{}'", portal_banner.title),
        None,
        Some(json!({ "path": stored_path })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar banner informasi berhasil diperbarui.")?;

    Ok(redirect!(edit))
}

pub async fn delete_banner_image(
    Authenticated(actor): Authenticated<User>,
    mut portal_banner: PortalBanner,
    request: Request,
) -> laravel::Result<Redirect> {
    let banner_id = portal_banner.id;
    let old_path = portal_banner.image_path.clone();

    update!(portal_banner { image_path: None }).await?;

    if let Some(old) = old_path {
        let _ = storage::disk("local")?.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_banner.image_delete",
        "PortalBanner",
        Some(banner_id.to_string()),
        format!("Menghapus gambar banner '{}'", portal_banner.title),
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar banner dikembalikan ke gaya visual warna.")?;

    Ok(redirect!(edit))
}

pub async fn upload_banner(
    Authenticated(actor): Authenticated<User>,
    input: ValidRequest<UploadPortalBannerInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let raw_bytes = form.banner.bytes().await?;
    let Some((_mime, ext)) = branding::detect_safe_raster_mime(&raw_bytes) else {
        invalid!(banner => "Format banner harus PNG, JPG/JPEG, atau WEBP yang valid.");
    };

    let disk = storage::disk("local")?;
    let ts = laravel::now().timestamp().as_second();
    let stored_path = format!("branding/portal_banner-{ts}.{ext}");
    disk.put(&stored_path, raw_bytes).await?;

    let mut content = PortalContent::current().await?;
    let old_path = content.hero_banner_path.clone();
    update!(content {
        hero_banner_path: Some(stored_path.clone()),
    })
    .await?;

    if let Some(old) = old_path
        && !is_media_path_shared(&old, None).await?
    {
        let _ = disk.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_content.banner_upload",
        "PortalContent",
        Some(content.id.to_string()),
        "Mengunggah gambar banner default portal publik",
        None,
        Some(json!({ "path": stored_path })),
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Gambar banner portal berhasil diperbarui.")?;

    Ok(redirect!(edit))
}

pub async fn delete_banner(Authenticated(actor): Authenticated<User>, request: Request) -> laravel::Result<Redirect> {
    let mut content = PortalContent::current().await?;
    let old_path = content.hero_banner_path.clone();

    update!(content { hero_banner_path: None }).await?;

    if let Some(old) = old_path
        && !is_media_path_shared(&old, None).await?
    {
        let _ = storage::disk("local")?.delete(&old).await;
    }

    let _ = rbac::record_audit(
        Some(actor.id),
        "portal_content.banner_delete",
        "PortalContent",
        Some(content.id.to_string()),
        "Menghapus gambar banner default portal publik",
        None,
        None,
        Some(request.ip().to_string()),
    )
    .await;

    inertia::flash("toast", "Banner portal dikembalikan ke warna gradien standar.")?;

    Ok(redirect!(edit))
}
