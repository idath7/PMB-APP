use std::collections::HashMap;

use laravel::http::Request;
use laravel::inertia::{self, Page, props};
use serde::Serialize;

use crate::actions::seo;
use crate::models::{
    AcademicYear, AdmissionTrack, AdmissionWave, Major, PortalBanner, PortalBannerView, PortalContent,
    PortalFaqItemList, PortalFlowStepList, PortalSlide, PortalSlideView, SchoolSetting, TrackDocumentRequirement,
    TrackMajorQuota, TrackScoringComponent, WaveTrack, filter_faq_for_public, filter_flow_steps_for_public,
    filter_slides_for_public, filter_timeline_for_public,
};

#[derive(Serialize)]
struct PublicTrackSummary {
    id: u64,
    code: String,
    name: String,
    description: Option<String>,
    max_major_choices: i16,
    allow_second_choice_spillover: bool,
    is_free_override: bool,
    wave_ids: Vec<u64>,
    documents: Vec<TrackDocumentRequirement>,
    scoring_components: Vec<TrackScoringComponent>,
}

pub async fn show(request: Request) -> laravel::Result<Page> {
    let (school, active_year, majors, mut portal_content, raw_slide_models, raw_banner_models) = tokio::try_join!(
        SchoolSetting::current(),
        AcademicYear::query().filter(AcademicYear::is_active.eq(true)).first(),
        Major::query()
            .filter(Major::is_active.eq(true))
            .order_by(Major::sort_order.asc())
            .order_by(Major::id.asc())
            .get(),
        PortalContent::current(),
        PortalSlide::active_list(),
        PortalBanner::active_list(),
    )?;

    let (waves, tracks) = if let Some(ref year) = active_year {
        tokio::try_join!(
            AdmissionWave::query()
                .filter(AdmissionWave::academic_year_id.eq(year.id))
                .order_by(AdmissionWave::registration_start_date.asc())
                .get(),
            AdmissionTrack::query()
                .filter(AdmissionTrack::academic_year_id.eq(year.id) & AdmissionTrack::is_active.eq(true))
                .order_by(AdmissionTrack::sort_order.asc())
                .order_by(AdmissionTrack::id.asc())
                .get(),
        )?
    } else {
        (Vec::new(), Vec::new())
    };

    let active_wave = waves.iter().find(|w| w.status == "open").or_else(|| waves.first());
    let track_ids: Vec<u64> = tracks.iter().map(|t| t.id).collect();
    let mut docs_map: HashMap<u64, Vec<TrackDocumentRequirement>> = HashMap::new();
    let mut scores_map: HashMap<u64, Vec<TrackScoringComponent>> = HashMap::new();

    let docs_fut = async {
        if track_ids.is_empty() {
            Ok(Vec::new())
        } else {
            TrackDocumentRequirement::query()
                .filter(TrackDocumentRequirement::track_id.is_in(&track_ids))
                .order_by(TrackDocumentRequirement::sort_order.asc())
                .get()
                .await
        }
    };
    let scores_fut = async {
        if track_ids.is_empty() {
            Ok(Vec::new())
        } else {
            TrackScoringComponent::query()
                .filter(TrackScoringComponent::track_id.is_in(&track_ids) & TrackScoringComponent::is_active.eq(true))
                .order_by(TrackScoringComponent::tie_breaker_priority.asc())
                .get()
                .await
        }
    };
    let quotas_fut = async {
        if let Some(wave) = active_wave {
            TrackMajorQuota::query()
                .filter(TrackMajorQuota::wave_id.eq(wave.id))
                .get()
                .await
        } else {
            Ok(Vec::new())
        }
    };

    let (docs_list, scores_list, quotas, mut wave_links_map) = tokio::try_join!(
        docs_fut,
        scores_fut,
        quotas_fut,
        WaveTrack::wave_ids_by_track(&track_ids)
    )?;
    for doc in docs_list {
        docs_map.entry(doc.track_id).or_default().push(doc);
    }
    for comp in scores_list {
        scores_map.entry(comp.track_id).or_default().push(comp);
    }

    let public_tracks: Vec<PublicTrackSummary> = tracks
        .into_iter()
        .map(|t| PublicTrackSummary {
            id: t.id,
            code: t.code,
            name: t.name,
            description: t.description,
            max_major_choices: t.max_major_choices,
            allow_second_choice_spillover: t.allow_second_choice_spillover,
            is_free_override: t.is_free_override,
            wave_ids: wave_links_map.remove(&t.id).unwrap_or_default(),
            documents: docs_map.remove(&t.id).unwrap_or_default(),
            scoring_components: scores_map.remove(&t.id).unwrap_or_default(),
        })
        .collect();

    let banner_url = portal_content.banner_url();
    let portal_chrome = portal_content.chrome_view(&school);
    let announcement_enabled = portal_content.announcement_feature_enabled;
    let allow_blank_form_download = school.effective_print_form_config().allow_public_blank_form;
    let timeline_items = filter_timeline_for_public(portal_content.effective_timeline_items(), announcement_enabled);
    portal_content.flow_steps_json = portal_content
        .flow_steps_json
        .map(|list| PortalFlowStepList(filter_flow_steps_for_public(list.0, announcement_enabled)));
    portal_content.faq_items_json = portal_content
        .faq_items_json
        .map(|list| PortalFaqItemList(filter_faq_for_public(list.0, announcement_enabled)));
    let spotlight_info = portal_content.spotlight_view();
    let featured_programs = portal_content.featured_programs_view();
    let hero_alt_card = portal_content.hero_alt_card_view();
    let portal_map = portal_content.map_view(&school);
    let public_faqs = portal_content
        .faq_items_json
        .as_ref()
        .map(|l| l.0.clone())
        .unwrap_or_default();
    let first_slide_model = raw_slide_models
        .iter()
        .find(|s| s.image_path.as_deref().is_some_and(|p| !p.trim().is_empty()));
    seo::apply_welcome_head(&request, &school, &portal_content, first_slide_model, &public_faqs);
    let raw_slides: Vec<PortalSlideView> = raw_slide_models.iter().map(PortalSlideView::from).collect();
    let slides = filter_slides_for_public(raw_slides, announcement_enabled);
    let banners: Vec<PortalBannerView> = raw_banner_models.iter().map(PortalBannerView::from).collect();

    Ok(inertia::render(
        "Welcome",
        props! {
            schoolDetail => school.public_detail(),
            portalContent => portal_content,
            portalChrome => portal_chrome,
            portalMap => portal_map,
            timelineItems => timeline_items,
            spotlightInfo => spotlight_info,
            featuredPrograms => featured_programs,
            heroAltCard => hero_alt_card,
            announcementEnabled => announcement_enabled,
            allowBlankFormDownload => allow_blank_form_download,
            bannerUrl => banner_url,
            slides => slides,
            banners => banners,
            activeYear => active_year,
            waves => waves,
            majors => majors,
            tracks => public_tracks,
            quotas => quotas,
        },
    ))
}
