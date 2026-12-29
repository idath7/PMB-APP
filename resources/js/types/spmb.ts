export type ThemeMode = 'light' | 'dark' | 'system';

export interface RoleSummary {
    id: number;
    slug: string;
    name: string;
    is_system: boolean;
    scoped_major_id: number | null;
}

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    nip?: string | null;
    avatar_url?: string | null;
    user_type: string;
    is_super_admin: boolean;
    is_active: boolean;
    must_change_password?: boolean;
}

export interface AuthState {
    user: AuthUser | null;
    roles: RoleSummary[];
    permissions: string[];
}

export interface AdmissionWorkflowConfig {
    flow_mode: 'direct_accept' | 'auto_accept' | 'selection_ranking';
    selection_module_enabled: boolean;
    reregistration_module_enabled: boolean;
    strict_quota_enforcement: boolean;
    major_selection_enabled: boolean;
    allow_accept_from_draft: boolean;
}

export interface SchoolSummary {
    app_name: string;
    school_name: string;
    school_level: string;
    npsn: string | null;
    school_logo_url: string | null;
    app_logo_url: string | null;
    regional_locale: string;
    timezone: string;
    date_format: string;
    use_24_hour_clock: boolean;
    payment_module_enabled: boolean;
    admission_config?: AdmissionWorkflowConfig;
    openwa_enabled: boolean;
    default_theme_mode: ThemeMode;
    enforce_global_theme: boolean;
}

export interface ThemePreferenceState {
    mode: ThemeMode;
    force_mode: boolean;
    sidebar_theme: 'dark' | 'light';
    header_theme: 'light' | 'dark';
    active_accent: string;
    sidebar_collapsed: boolean;
}

export interface ChangelogSection {
    title: string;
    items: string[];
}

export interface ChangelogRelease {
    version: string;
    date: string;
    sections: ChangelogSection[];
}

export type CustomFieldValue = string | number | boolean | null;
export type CustomFieldValues = Record<string, CustomFieldValue>;

export type FormFieldOption = {
    value: string;
    label: string;
};

export interface FormFieldItem {
    id: number;
    section: string;
    field_key: string;
    label: string;
    field_type: string;
    column_width: string;
    input_mask: string | null;
    min_length: number | null;
    max_length: number | null;
    default_value: string | null;
    placeholder: string | null;
    help_text: string | null;
    options_json: FormFieldOption[] | null;
    is_system: boolean;
    is_locked: boolean;
    is_required: boolean;
    is_visible: boolean;
    sort_order: number;
}

export interface FormConfigData {
    form_title: string;
    form_subtitle: string;
    form_intro_notice: string | null;
    section_biodata_title: string;
    section_asal_sekolah_title: string;
    section_orang_tua_title: string;
    section_tambahan_title: string;
    declaration_text: string;
    register_show_email: boolean;
    register_require_email: boolean;
    register_show_nisn: boolean;
    register_require_nisn: boolean;
    register_show_birth_date: boolean;
    register_require_birth_date: boolean;
    allow_shared_wa_registration: boolean;
    max_accounts_per_phone: number;
    unlimited_wa_phones: string[];
    allow_wa_otp_login: boolean;
    allow_wa_password_reset: boolean;
    register_title: string;
    register_subtitle: string;
    register_email_label: string;
    register_email_placeholder: string;
    register_phone_help: string;
    register_nisn_help: string;
    register_birth_date_help: string;
    login_title: string;
    login_subtitle: string;
    login_identifier_placeholder: string;
}

export interface PortalTypographyData {
    body_font_family: string;
    heading_font_family: string;
    body_font_size_px: number;
    heading_scale_percent: number;
    heading_weight: number;
    line_height: string;
    heading_letter_spacing: string;
    apply_to_auth_pages: boolean;
    custom_body_font_url: string | null;
    custom_body_font_name: string | null;
    custom_heading_font_url: string | null;
    custom_heading_font_name: string | null;
}

export interface PortalSeoData {
    meta_title: string | null;
    meta_description: string | null;
    meta_keywords: string | null;
    og_title: string | null;
    og_description: string | null;
    og_image_alt: string | null;
    og_image_url: string | null;
    has_custom_og_image: boolean;
    twitter_card: 'summary_large_image' | 'summary';
    twitter_site: string | null;
    site_url_override: string | null;
    allow_indexing: boolean;
    enable_faq_schema: boolean;
    google_site_verification: string | null;
    bing_site_verification: string | null;
}

export interface PrintFormConfigData {
    kop_mode: string;
    kop_align: string;
    kop_divider_style: string;
    kop_line_1: string | null;
    kop_line_2: string | null;
    kop_line_3: string | null;
    kop_line_4: string | null;
    kop_left_logo_source: string;
    kop_right_logo_source: string;
    kop_logo_size_px: number;
    kop_banner_height_px: number;
    paper_size: string;
    layout_density: string;
    print_form_title: string;
    print_form_subtitle: string | null;
    show_photo_box: boolean;
    show_qr_code: boolean;
    show_document_checklist: boolean;
    show_declaration: boolean;
    show_signature_block: boolean;
    signature_columns: number;
    signature_city: string | null;
    signature_left_label: string;
    signature_center_label: string;
    signature_right_label: string;
    footer_note: string | null;
    allow_public_blank_form: boolean;
    kop_left_custom_url: string | null;
    kop_right_custom_url: string | null;
    kop_banner_url: string | null;
}

export interface PrintableFieldItemData {
    field_key: string;
    label: string;
    field_type: string;
    column_width: string;
    value: string;
    options: string[];
    is_required: boolean;
    is_checked: boolean;
}

export interface PrintableSectionData {
    key: string;
    title: string;
    fields: PrintableFieldItemData[];
}

export interface PrintableDocumentItemData {
    label: string;
    is_required: boolean;
    uploaded_status: string | null;
}

export interface PrintableChoiceOptionData {
    code: string;
    label: string;
}

export interface PrintableFormSheetData {
    is_blank: boolean;
    print_config: PrintFormConfigData;
    school_name: string;
    school_level: string;
    school_npsn: string;
    school_address: string;
    school_phone: string;
    school_email: string;
    school_website: string;
    school_logo_url: string | null;
    app_logo_url: string | null;
    academic_year_name: string;
    registration_number: string | null;
    status_label: string | null;
    wave_name: string | null;
    track_name: string | null;
    major_choices_summary: string | null;
    submitted_at: string | null;
    generated_at: string;
    available_waves: PrintableChoiceOptionData[];
    available_tracks: PrintableChoiceOptionData[];
    available_majors: PrintableChoiceOptionData[];
    sections: PrintableSectionData[];
    documents: PrintableDocumentItemData[];
    declaration_text: string;
    qr_token: string | null;
    qr_svg: string | null;
    qr_validation_code: string | null;
    applicant_name_for_sig: string | null;
    parent_name_for_sig: string | null;
}

export interface AuthPageContext {
    form_config: FormConfigData;
    portal_typography?: PortalTypographyData;
    active_year_name: string | null;
    open_wave_name: string | null;
    open_wave_free: boolean;
    openwa_enabled: boolean;
    helpdesk_whatsapp: string | null;
    contact_hours: string | null;
    previous_school_label?: string;
    previous_school_placeholder?: string;
    previous_school_help_text?: string | null;
    full_name_label?: string;
    full_name_placeholder?: string;
    phone_label?: string;
    phone_placeholder?: string;
    birth_date_label?: string;
    birth_date_placeholder?: string;
    birth_date_help_text?: string | null;
    nisn_label?: string;
    nisn_placeholder?: string;
}

export interface AccountPickerItem {
    id: number;
    name: string;
    previous_school_name: string | null;
    birth_date_label: string | null;
    nisn_masked: string | null;
    status_label: string;
}

export interface RegisterRecoveryFlash {
    reason: 'phone_shared_prompt' | 'phone_shared_disabled' | 'phone_limit_reached' | 'nisn_exists' | 'email_exists';
    phone?: string;
    masked_phone?: string;
    identifier?: string;
    existing_count?: number;
    is_collective_phone?: boolean;
    max_accounts?: number;
    can_continue_shared_phone: boolean;
    openwa_otp_available: boolean;
    password_reset_available: boolean;
}

export interface PortalDuplicateHelpFlash {
    field: 'nisn' | 'nik';
    value: string;
    message: string;
}

export interface PortalHeroAltCardData {
    title: string;
    subtitle: string | null;
    points: string[];
}

export type PortalFlowStep = {
    title: string;
    description: string;
};

export type PortalHighlight = {
    title: string;
    description: string;
    icon?: string | null;
};

export interface PortalSlideItem {
    id: number;
    badge: string;
    title: string;
    subtitle: string | null;
    cta_primary_label: string | null;
    cta_primary_url: string | null;
    cta_secondary_label: string | null;
    cta_secondary_url: string | null;
    image_url: string | null;
    theme_preset: string;
    is_active: boolean;
    sort_order: number;
}

export interface PortalBannerItem {
    id: number;
    badge: string | null;
    title: string;
    description: string | null;
    cta_label: string | null;
    cta_url: string | null;
    image_url: string | null;
    accent_theme: string;
    is_active: boolean;
    sort_order: number;
}

export type PortalFaqItem = {
    question: string;
    answer: string;
};

export type PortalSocialLink = {
    platform: string;
    label?: string | null;
    url: string;
};

export type PortalTimelineItem = {
    date_label: string;
    title: string;
    description: string;
    status: string;
    icon?: string | null;
};

export type PortalSpotlightPeriod = {
    title: string;
    date_range: string;
    badge_text?: string | null;
    badge_tone?: string | null;
    marker_color?: string | null;
};

export interface PortalSpotlightData {
    enabled: boolean;
    flow_title: string;
    flow_steps: string[];
    notes_title: string;
    notes_items: string[];
    periods_title: string;
    periods: PortalSpotlightPeriod[];
}

export type PortalFeaturedProgramItem = {
    title: string;
    description?: string | null;
};

export interface PortalFeaturedProgramsData {
    enabled: boolean;
    title: string;
    subtitle: string | null;
    items: PortalFeaturedProgramItem[];
}

export interface PortalChromeData {
    portal_font_family: string;
    portal_font_scale: string;
    typography?: PortalTypographyData;
    topbar_enabled: boolean;
    topbar_whatsapp: string | null;
    topbar_email: string | null;
    social_links: PortalSocialLink[];
    navbar_autohide: boolean;
    helpdesk_enabled: boolean;
    helpdesk_title: string;
    helpdesk_subtitle: string | null;
    helpdesk_whatsapp: string | null;
    helpdesk_prefill_message: string | null;
    contact_hours: string | null;
    announcement_feature_enabled: boolean;
}

export interface PortalMapData {
    enabled: boolean;
    visible: boolean;
    title: string;
    subtitle: string;
    address_override: string | null;
    display_address: string | null;
    landmark_note: string | null;
    embed_url: string | null;
    resolved_embed_url: string | null;
    directions_url: string | null;
    resolved_directions_url: string | null;
    latitude: number | null;
    longitude: number | null;
}

export interface PortalContentData {
    id: number;
    hero_badge: string;
    hero_title: string;
    hero_subtitle: string | null;
    hero_cta_primary_label: string;
    hero_cta_secondary_label: string;
    hero_banner_path: string | null;
    announcement_banner_enabled: boolean;
    announcement_banner_text: string | null;
    announcement_banner_type: string;
    show_stats_strip: boolean;
    show_waves_section: boolean;
    show_quotas_section: boolean;
    show_tracks_section: boolean;
    show_flow_section: boolean;
    show_faq_section: boolean;
    slider_autoplay: boolean;
    slider_interval_ms: number;
    show_banners_section: boolean;
    banners_section_title: string;
    show_highlights_section: boolean;
    show_quick_check_widget: boolean;
    portal_font_family: string;
    portal_font_scale: string;
    stats_card_style: string;
    show_quota_capacity: boolean;
    topbar_enabled: boolean;
    topbar_whatsapp: string | null;
    topbar_email: string | null;
    social_links_json: PortalSocialLink[] | null;
    navbar_autohide: boolean;
    show_timeline_section: boolean;
    timeline_section_title: string;
    timeline_items_json: PortalTimelineItem[] | null;
    helpdesk_enabled: boolean;
    helpdesk_title: string;
    helpdesk_subtitle: string | null;
    helpdesk_whatsapp: string | null;
    helpdesk_prefill_message: string | null;
    show_spotlight_info_section: boolean;
    spotlight_flow_title: string;
    spotlight_flow_steps_json: string[] | null;
    spotlight_notes_title: string;
    spotlight_notes_items_json: string[] | null;
    spotlight_periods_title: string;
    spotlight_periods_json: PortalSpotlightPeriod[] | null;
    show_featured_programs_section: boolean;
    featured_programs_title: string;
    featured_programs_subtitle: string | null;
    featured_programs_json: PortalFeaturedProgramItem[] | null;
    announcement_feature_enabled: boolean;
    hero_alt_card_title: string;
    hero_alt_card_subtitle: string | null;
    hero_alt_card_points_json: string[] | null;
    flow_steps_json: PortalFlowStep[] | null;
    highlights_json: PortalHighlight[] | null;
    faq_items_json: PortalFaqItem[] | null;
    contact_hours: string | null;
    contact_whatsapp: string | null;
    footer_note: string | null;
}

export interface SweetAlertPayload {
    icon?: 'success' | 'info' | 'warning' | 'error';
    title: string;
    message: string;
    badge?: string;
    confirmLabel?: string;
    timer?: number;
}

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastPayload {
    type?: ToastVariant;
    title?: string;
    message: string;
    duration?: number;
}

export interface PaginatedData<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    first_page_url?: string | null;
    last_page_url?: string | null;
    next_page_url?: string | null;
    prev_page_url?: string | null;
    path?: string;
}

export interface AppNotificationItem {
    id: number;
    audience: 'admin' | 'applicant';
    category: string;
    severity: 'info' | 'success' | 'warning' | 'danger';
    title: string;
    body: string;
    action_url: string | null;
    entity_type: string | null;
    entity_id: number | null;
    read_at: string | null;
    is_read: boolean;
    created_at: string;
}

export interface NotificationsSummary {
    unread_count: number;
}

export interface RecentViewItem {
    url: string;
    base_path: string;
    label: string;
    section: string;
    visited_at: number;
}

export interface SharedProps {
    name: string;
    appVersion: string;
    changelog: ChangelogRelease[];
    lastViewUrl: string | null;
    lastWorkingView?: RecentViewItem | null;
    recentViews?: RecentViewItem[];
    auth: AuthState;
    school: SchoolSummary;
    themePreference: ThemePreferenceState;
    notificationsSummary?: NotificationsSummary;
    status: string | null;
    [key: string]: unknown;
}
