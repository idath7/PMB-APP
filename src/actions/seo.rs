use laravel::cache;
use laravel::head::schema::{Faq, Thing};
use laravel::head::{self, Head, Icon, ImageType, Media, Meta, OgImage, OgType, Robots, TwitterCard};
use laravel::http::Request;
use laravel::time::ToSpan;

use crate::models::{
    PortalContent, PortalFaqItem, PortalSeoConfig, PortalSlide, SchoolSetting, sanitize_seo_origin,
    sanitize_social_url, sanitize_twitter_handle, sanitize_verification_token,
};

pub const SITEMAP_CACHE_KEY: &str = "seo:sitemap_xml";

fn truncate_chars(raw: &str, max_chars: usize) -> String {
    let normalized = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if normalized.chars().count() <= max_chars {
        return normalized;
    }
    let mut out: String = normalized.chars().take(max_chars.saturating_sub(1)).collect();
    out.push('…');
    out
}

fn origin_from_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let (scheme, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        ("https://", r)
    } else {
        let r = trimmed.strip_prefix("http://")?;
        ("http://", r)
    };
    let authority = rest.split(['/', '?', '#']).next()?;
    if authority.is_empty()
        || authority.contains('@')
        || authority
            .chars()
            .any(|c| c.is_whitespace() || c == '\\' || c.is_control())
    {
        return None;
    }
    Some(format!("{scheme}{authority}"))
}

fn is_local_origin(origin: &str) -> bool {
    let lower = origin.to_ascii_lowercase();
    lower.contains("://localhost") || lower.contains("://127.0.0.1") || lower.contains("://[::1]")
}

/// Resolves a local fallback origin honoring `APP_PORT` (then `SERVER_PORT`),
/// never hardcoding a fixed port.
pub fn local_origin_for_ports(app_port: Option<&str>, server_port: Option<&str>) -> String {
    fn valid_port(raw: Option<&str>) -> Option<&str> {
        raw.map(str::trim)
            .filter(|v| !v.is_empty() && v.parse::<u16>().is_ok_and(|p| p > 0))
    }
    match valid_port(app_port).or_else(|| valid_port(server_port)) {
        Some(p) => format!("http://localhost:{p}"),
        None => "http://localhost".to_owned(),
    }
}

pub fn default_local_origin() -> String {
    let app_port = std::env::var("APP_PORT").ok();
    let server_port = std::env::var("SERVER_PORT").ok();
    local_origin_for_ports(app_port.as_deref(), server_port.as_deref())
}

fn has_explicit_port(origin: &str) -> bool {
    let Some(rest) = origin
        .strip_prefix("http://")
        .or_else(|| origin.strip_prefix("https://"))
    else {
        return false;
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if let Some(after_bracket) = authority.strip_prefix('[') {
        after_bracket.split_once("]:").is_some()
    } else {
        authority.contains(':')
    }
}

/// Resolves the active base origin for multi-domain deployments.
/// Honors `APP_URL` when locked to a non-local domain; when `APP_URL` is unset,
/// empty, or points to localhost/loopback, automatically adapts to the incoming
/// request's origin (`scheme://host[:port]`) and falls back to `APP_PORT`.
pub fn resolve_request_origin(request: &Request) -> String {
    let req_origin = origin_from_url(&request.full_url());

    if let Ok(app_url) = std::env::var("APP_URL")
        && let Some(env_origin) = origin_from_url(&app_url)
    {
        if !is_local_origin(&env_origin) {
            return env_origin;
        }
        if req_origin.is_none() {
            return if has_explicit_port(&env_origin) {
                env_origin
            } else {
                default_local_origin()
            };
        }
    }

    req_origin.unwrap_or_else(default_local_origin)
}

pub fn fallback_origin_from_env() -> String {
    if let Ok(app_url) = std::env::var("APP_URL")
        && let Some(env_origin) = origin_from_url(&app_url)
        && (!is_local_origin(&env_origin) || has_explicit_port(&env_origin))
    {
        return env_origin;
    }
    default_local_origin()
}

/// Resolves the canonical public origin for `<link rel="canonical">`, `og:url`, `og:image`,
/// `robots.txt`, and `sitemap.xml` across local dev, Docker HTTPS proxies, and multiple domains.
pub fn resolve_public_origin(request: &Request, seo: &PortalSeoConfig) -> String {
    if let Some(override_origin) = sanitize_seo_origin(seo.site_url_override.as_deref()) {
        return override_origin;
    }

    resolve_request_origin(request)
}

fn infer_image_type(path: &str) -> Option<ImageType> {
    let lower = path.to_ascii_lowercase();
    if lower.ends_with(".png") {
        Some(ImageType::Png)
    } else if lower.ends_with(".webp") {
        Some(ImageType::Webp)
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        Some(ImageType::Jpeg)
    } else {
        None
    }
}

pub fn resolve_og_image(
    portal: &PortalContent,
    first_slide: Option<&PortalSlide>,
    school: &SchoolSetting,
) -> Option<(String, Option<ImageType>, bool)> {
    let seo = portal.effective_seo_config();
    if let Some(ref p) = seo.og_image_path
        && !p.trim().is_empty()
    {
        let ver = portal.updated_at.as_second();
        return Some((format!("/branding/og-image?v={ver}"), infer_image_type(p), true));
    }

    if let Some(ref p) = portal.hero_banner_path
        && !p.trim().is_empty()
    {
        let ver = portal.updated_at.as_second();
        return Some((format!("/branding/portal-banner?v={ver}"), infer_image_type(p), false));
    }

    if let Some(slide) = first_slide
        && let Some(ref p) = slide.image_path
        && !p.trim().is_empty()
        && let Some(url) = slide.image_url()
    {
        return Some((url, infer_image_type(p), false));
    }

    if let Some(ref p) = school.school_logo_path
        && !p.trim().is_empty()
        && let Some(url) = school.school_logo_url()
    {
        return Some((url, infer_image_type(p), false));
    }

    None
}

pub fn default_portal_title(school: &SchoolSetting, seo: &PortalSeoConfig) -> String {
    if let Some(custom) = seo.meta_title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        return truncate_chars(custom, 120);
    }
    let app = if school.app_name.trim().is_empty() {
        "Portal SPMB"
    } else {
        school.app_name.trim()
    };
    format!("{app} — {}", school.school_name.trim())
}

pub fn default_portal_description(school: &SchoolSetting, portal: &PortalContent, seo: &PortalSeoConfig) -> String {
    if let Some(custom) = seo.meta_description.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        return truncate_chars(custom, 200);
    }
    if let Some(sub) = portal.hero_subtitle.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        return truncate_chars(sub, 160);
    }
    truncate_chars(
        &format!(
            "Portal Sistem Penerimaan Murid Baru (SPMB) {}. Lihat jadwal gelombang, jurusan, persyaratan berkas, dan daftar online dengan mudah.",
            school.school_name.trim()
        ),
        160,
    )
}

struct BaseHeadSpec<'a> {
    origin: &'a str,
    canonical_path: &'a str,
    title: &'a str,
    description: &'a str,
    exact_title: bool,
}

pub struct SubpageHeadSpec<'a> {
    pub canonical_path: &'a str,
    pub page_title: &'a str,
    pub description: &'a str,
    pub force_noindex: bool,
    pub follow_links: bool,
}

fn build_base_head(
    spec: &BaseHeadSpec<'_>,
    school: &SchoolSetting,
    portal: &PortalContent,
    first_slide: Option<&PortalSlide>,
) -> Head {
    let origin = spec.origin;
    let canonical_path = spec.canonical_path;
    let title = spec.title;
    let description = spec.description;
    let exact_title = spec.exact_title;
    let seo = portal.effective_seo_config();
    let canonical_url = format!("{origin}{canonical_path}");
    let site_name = if school.app_name.trim().is_empty() {
        school.school_name.trim().to_owned()
    } else {
        format!("{} — {}", school.app_name.trim(), school.school_name.trim())
    };
    let og_title = seo
        .og_title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && canonical_path == "/")
        .map(|s| truncate_chars(s, 120))
        .unwrap_or_else(|| title.to_owned());
    let og_description = seo
        .og_description
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && canonical_path == "/")
        .map(|s| truncate_chars(s, 200))
        .unwrap_or_else(|| description.to_owned());

    let mut head = Head::new();
    head = if exact_title {
        head.exact_title(title)
    } else {
        head.title(title)
    };

    head = head
        .description(description)
        .canonical_url(&canonical_url)
        .og_type(OgType::Website)
        .og_site_name(site_name)
        .og_locale("id_ID")
        .og_title(og_title)
        .og_description(og_description)
        .meta_tag(Meta::property("og:url", &canonical_url))
        .twitter_card(if seo.twitter_card == "summary" {
            TwitterCard::Summary
        } else {
            TwitterCard::SummaryLargeImage
        })
        .theme_color("#01a9ac")
        .theme_color_for(Media::Dark, "#222b3b");

    if let Some(handle) = sanitize_twitter_handle(seo.twitter_site.as_deref()) {
        head = head.twitter_site(handle);
    }

    if let Some(keywords) = seo
        .meta_keywords
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && canonical_path == "/")
    {
        head = head.meta("keywords", truncate_chars(keywords, 255));
    }

    if let Some((img_path, img_mime, is_custom_og)) = resolve_og_image(portal, first_slide, school) {
        let abs_img = format!("{origin}{img_path}");
        let alt_text = seo
            .og_image_alt
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| truncate_chars(s, 140))
            .unwrap_or_else(|| format!("SPMB {}", school.school_name.trim()));
        let mut og_img = OgImage::new(abs_img).alt(alt_text);
        if let Some(mime) = img_mime {
            og_img = og_img.mime(mime);
        }
        if is_custom_og {
            og_img = og_img.size(1200, 630);
        }
        head = head.og_image(og_img);
    }

    if let Some(icon_url) = school.app_logo_url().or_else(|| school.school_logo_url()) {
        let icon_mime = infer_image_type(
            school
                .app_logo_path
                .as_deref()
                .or(school.school_logo_path.as_deref())
                .unwrap_or(""),
        );
        let mut icon = Icon::new(icon_url.clone());
        let mut touch = Icon::new(icon_url);
        if let Some(m) = icon_mime {
            icon = icon.mime(m);
            touch = touch.mime(m);
        }
        head = head.icon(icon).apple_touch_icon(touch);
    }

    if canonical_path == "/" {
        if let Some(g_token) = sanitize_verification_token(seo.google_site_verification.as_deref()) {
            head = head.meta("google-site-verification", g_token);
        }
        if let Some(b_token) = sanitize_verification_token(seo.bing_site_verification.as_deref()) {
            head = head.meta("msvalidate.01", b_token);
        }
    }

    head
}

/// Applies full SEO, Open Graph, Twitter Card, and JSON-LD structured data to `/`.
pub fn apply_welcome_head(
    request: &Request,
    school: &SchoolSetting,
    portal: &PortalContent,
    first_slide: Option<&PortalSlide>,
    public_faqs: &[PortalFaqItem],
) {
    let seo = portal.effective_seo_config();
    let origin = resolve_public_origin(request, &seo);
    let title = default_portal_title(school, &seo);
    let description = default_portal_description(school, portal, &seo);

    let mut head = build_base_head(
        &BaseHeadSpec {
            origin: &origin,
            canonical_path: "/",
            title: &title,
            description: &description,
            exact_title: true,
        },
        school,
        portal,
        first_slide,
    );

    if !seo.allow_indexing {
        head = head.hidden_from_robots();
    }

    // JSON-LD: School (non-empty fields only)
    let mut school_schema = Thing::new("School")
        .set("name", school.school_name.trim())
        .set("url", &origin);
    if let Some(addr) = school.address.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        school_schema = school_schema.set("address", addr);
    }
    if let Some(phone) = school.phone.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        school_schema = school_schema.set("telephone", phone);
    }
    if let Some(email) = school.email.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        school_schema = school_schema.set("email", email);
    }
    if let Some(npsn) = school.npsn.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        school_schema = school_schema.set("identifier", format!("NPSN:{npsn}"));
    }
    if let Some(logo_rel) = school.school_logo_url() {
        school_schema = school_schema.set("logo", format!("{origin}{logo_rel}"));
    }
    let same_as: Vec<String> = portal
        .social_links_json
        .as_ref()
        .map(|list| {
            list.0
                .iter()
                .filter_map(|item| sanitize_social_url(&item.url))
                .collect()
        })
        .unwrap_or_default();
    if !same_as.is_empty() {
        school_schema = school_schema.set("sameAs", same_as);
    }

    let website_schema = Thing::new("WebSite")
        .set("name", &title)
        .set("url", &origin)
        .set("inLanguage", "id-ID");

    head = head.schema(school_schema).schema(website_schema);

    if portal.show_faq_section && seo.enable_faq_schema && !public_faqs.is_empty() {
        let mut faq_schema = Faq::new();
        let mut added = 0_usize;
        for item in public_faqs.iter().take(20) {
            let q = item.question.trim();
            let a = item.answer.trim();
            if !q.is_empty() && !a.is_empty() {
                faq_schema = faq_schema.question(q, a);
                added += 1;
            }
        }
        if added > 0 {
            head = head.schema(faq_schema);
        }
    }

    head::merge(head);
}

/// Applies clean SEO/OG metadata to secondary public pages (`/cek-status`, `/daftar`, `/login`, etc.).
pub fn apply_subpage_head(
    request: &Request,
    school: &SchoolSetting,
    portal: &PortalContent,
    first_slide: Option<&PortalSlide>,
    spec: &SubpageHeadSpec<'_>,
) {
    let seo = portal.effective_seo_config();
    let origin = resolve_public_origin(request, &seo);

    let mut head = build_base_head(
        &BaseHeadSpec {
            origin: &origin,
            canonical_path: spec.canonical_path,
            title: spec.page_title,
            description: spec.description,
            exact_title: false,
        },
        school,
        portal,
        first_slide,
    );

    if spec.force_noindex || !seo.allow_indexing {
        let directives = if spec.follow_links && seo.allow_indexing {
            [Robots::NoIndex, Robots::Follow]
        } else {
            [Robots::NoIndex, Robots::NoFollow]
        };
        head = head.robots(directives);
    }

    head::merge(head);
}

pub fn build_robots_txt(origin: &str, allow_indexing: bool) -> String {
    if !allow_indexing {
        return "User-agent: *\nDisallow: /\n".to_owned();
    }

    format!(
        "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /panitia\nDisallow: /portal\nDisallow: /verifikasi\nDisallow: /lupa-sandi\nDisallow: /cek-status?\n\nSitemap: {origin}/sitemap.xml\n"
    )
}

fn xml_escape(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

pub async fn build_sitemap_xml_cached(
    origin: &str,
    allow_indexing: bool,
    allow_blank_form: bool,
    lastmod_date: &str,
) -> String {
    let cache_key = format!("{SITEMAP_CACHE_KEY}:{allow_indexing}:{allow_blank_form}:{origin}:{lastmod_date}");
    cache::remember(&cache_key, 5.minutes(), async move || {
        Ok::<String, laravel::Error>(render_sitemap_xml(
            origin,
            allow_indexing,
            allow_blank_form,
            lastmod_date,
        ))
    })
    .await
    .unwrap_or_else(|_| render_sitemap_xml(origin, allow_indexing, allow_blank_form, lastmod_date))
}

fn render_sitemap_xml(origin: &str, allow_indexing: bool, allow_blank_form: bool, lastmod_date: &str) -> String {
    let mut xml = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n",
    );

    if allow_indexing {
        let mut urls = vec![
            ("/", "1.0", "daily"),
            ("/cek-status", "0.8", "daily"),
            ("/daftar", "0.9", "weekly"),
            ("/login", "0.5", "monthly"),
        ];
        if allow_blank_form {
            urls.push(("/formulir-kosong", "0.6", "monthly"));
        }

        let safe_origin = origin.trim_end_matches('/');
        for (path, priority, changefreq) in urls {
            let loc = xml_escape(&format!("{safe_origin}{path}"));
            let lastmod = xml_escape(lastmod_date);
            xml.push_str(&format!(
                "  <url>\n    <loc>{loc}</loc>\n    <lastmod>{lastmod}</lastmod>\n    <changefreq>{changefreq}</changefreq>\n    <priority>{priority}</priority>\n  </url>\n"
            ));
        }
    }

    xml.push_str("</urlset>\n");
    xml
}
